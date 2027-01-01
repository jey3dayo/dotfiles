local mic_rules = require "mic_rules"
local window_drag = require "window_drag"
local window_keys = require "window_keys"

local DEBOUNCE_SECONDS = 1.5
local AUDIO_RETRY_LIMIT = 2
local ZOOM_POLL_SECONDS = 5
local ZOOM_BUNDLE_ID = "us.zoom.xos"

local apply_timer = nil
local in_zoom_meeting = false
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

local function apply_output_settings(plan, output)
  if plan.level == nil or plan.settings_done then return false end

  local previous = plan.settings_failure
  if
    previous and (previous.volume ~= output:outputVolume() or plan.unmute and previous.muted ~= output:outputMuted())
  then
    plan.settings_done = true
    return false
  end

  plan.volume_set = plan.volume_set or output:setOutputVolume(plan.level)
  if plan.volume_set and (not plan.unmute or output:setOutputMuted(false)) then
    plan.settings_done = true
    return false
  end

  local volume = output:outputVolume()
  local muted = plan.unmute and output:outputMuted()
  plan.settings_failure = { volume = volume, muted = muted }
  plan.settings_attempts = (plan.settings_attempts or 0) + 1
  plan.settings_done = plan.settings_attempts > AUDIO_RETRY_LIMIT or volume == nil or (plan.volume_set and muted == nil)
  return not plan.settings_done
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
  if not listed or type(outputs) ~= "table" then return true end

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

  local retry_output = false
  if output_plan and (switch_output or current_output == output_plan.key or output_plan.settings_failure) then
    retry_output = apply_output_settings(output_plan, output)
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

  return retry_output
end

local function schedule_audio(callback)
  if apply_timer then apply_timer:stop() end
  apply_timer = hs.timer.doAfter(DEBOUNCE_SECONDS, function()
    apply_timer = nil
    callback()
  end)
end

local function refresh_audio(retries_left)
  local retry = apply_audio()
  if not retry or retries_left == 0 then return end

  schedule_audio(function()
    refresh_audio(retries_left - 1)
  end)
end

local function apply_audio_debounced()
  schedule_audio(function()
    refresh_audio(AUDIO_RETRY_LIMIT)
  end)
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

refresh_audio(AUDIO_RETRY_LIMIT)

window_drag_tap = window_drag.new(hs)
window_drag_tap:start()
window_keys.bind(hs)
