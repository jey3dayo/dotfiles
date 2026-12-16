local mic_rules = require "mic_rules"

local DEBOUNCE_SECONDS = 1.5
local ZOOM_POLL_SECONDS = 5
local ZOOM_BUNDLE_ID = "us.zoom.xos"

local apply_timer = nil
local in_zoom_meeting = false
local applied_volume = nil
local input_plan = nil
local output_plan = nil

local function device_names(devices)
  local names = {}
  for _, device in ipairs(devices) do
    table.insert(names, device:name() or "")
  end
  return names
end

local function device_key(device)
  return device and (device:uid() or device)
end

local function track_plan(previous, device, level, unmute)
  if not device then return nil end

  local key = device_key(device)
  if previous and previous.key == key and previous.level == level and previous.unmute == unmute then return previous end
  return { key = key, level = level, unmute = unmute, pending = true }
end

local function should_switch(plan, current)
  if not plan.pending then return false end
  if current == plan.key or (plan.attempted and current ~= plan.before) then
    plan.pending = false
    return false
  end

  plan.attempted = true
  plan.before = current
  return true
end

local function is_zoom_app(app)
  return app ~= nil and app:bundleID() == ZOOM_BUNDLE_ID
end

local function zoom_meeting_active()
  local titles = {}
  for _, window in ipairs(mic_zoom_window_filter:getWindows()) do
    table.insert(titles, window:title() or "")
  end
  return mic_rules.has_zoom_meeting(titles)
end

local function apply_audio()
  in_zoom_meeting = zoom_meeting_active()
  local listed, outputs = pcall(hs.audiodevice.allOutputDevices)
  if not listed then return end

  local inputs = hs.audiodevice.allInputDevices()
  local input_index, output_index, volume_percent, unmute, input_volume_percent = mic_rules.select_devices(
    device_names(hs.screen.allScreens()),
    device_names(inputs),
    device_names(outputs),
    in_zoom_meeting
  )

  local output = output_index and outputs[output_index]
  output_plan = track_plan(output_plan, output, volume_percent, unmute)
  local current_output = output_plan and device_key(hs.audiodevice.defaultOutputDevice())
  local switch_output = output_plan and should_switch(output_plan, current_output)

  if volume_percent == nil or not output_plan then
    applied_volume = nil
  elseif
    (switch_output or current_output == output_plan.key)
    and (
      not applied_volume
      or applied_volume.level ~= volume_percent
      or applied_volume.unmute ~= unmute
      or applied_volume.key ~= output_plan.key
    )
  then
    local applied = output:setOutputVolume(volume_percent) and (not unmute or output:setOutputMuted(false))
    applied_volume = applied and { key = output_plan.key, level = volume_percent, unmute = unmute } or nil
  end

  if switch_output and output:setDefaultOutputDevice() then
    output_plan.pending = false
    hs.notify.new({ title = "出力切替", informativeText = output:name() }):send()
  end

  local input = input_index and inputs[input_index]
  input_plan = track_plan(input_plan, input, input_volume_percent)
  if
    input_plan
    and input_plan.pending
    and should_switch(input_plan, device_key(hs.audiodevice.defaultInputDevice()))
    and input:setDefaultInputDevice()
  then
    input_plan.pending = false
    if input_volume_percent then input:setInputVolume(input_volume_percent) end
    hs.notify.new({ title = "マイク切替", informativeText = input:name() }):send()
  end
end

local function apply_audio_debounced()
  if apply_timer then apply_timer:stop() end
  apply_timer = hs.timer.doAfter(DEBOUNCE_SECONDS, apply_audio)
end

local function update_zoom_meeting()
  local active = zoom_meeting_active()
  if active == in_zoom_meeting then return end

  in_zoom_meeting = active
  apply_audio_debounced()
end

mic_screen_watcher = hs.screen.watcher.new(apply_audio_debounced)
mic_screen_watcher:start()

hs.audiodevice.watcher.setCallback(function(event)
  if event == "dev#" then apply_audio_debounced() end
end)
hs.audiodevice.watcher.start()

mic_caffeinate_watcher = hs.caffeinate.watcher.new(function(event)
  if event == hs.caffeinate.watcher.systemDidWake or event == hs.caffeinate.watcher.screensDidWake then
    apply_audio_debounced()
  end
end)
mic_caffeinate_watcher:start()

local window_filter = hs.window.filter
mic_zoom_window_filter = window_filter.new(function(window)
  return is_zoom_app(window:application())
end)
mic_zoom_window_filter:subscribe({
  window_filter.windowCreated,
  window_filter.windowDestroyed,
  window_filter.windowTitleChanged,
}, update_zoom_meeting)
mic_zoom_poll_timer = hs.timer.doEvery(ZOOM_POLL_SECONDS, update_zoom_meeting)

apply_audio()
