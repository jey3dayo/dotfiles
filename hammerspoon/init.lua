local mic_rules = require "mic_rules"

local DEBOUNCE_SECONDS = 1.5
local ZOOM_POLL_SECONDS = 5
local ZOOM_BUNDLE_ID = "us.zoom.xos"

local apply_timer = nil
local in_zoom_meeting = false
local applied_volume = nil

local function device_names(devices)
  local names = {}
  for _, device in ipairs(devices) do
    table.insert(names, device:name() or "")
  end
  return names
end

local function is_same_device(a, b)
  local uid_a, uid_b = a:uid(), b:uid()
  if uid_a and uid_b then return uid_a == uid_b end
  return a == b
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
  local inputs = hs.audiodevice.allInputDevices()
  local listed, outputs = pcall(hs.audiodevice.allOutputDevices)
  if not listed then outputs = {} end
  local input_index, output_index, volume_percent, unmute, input_volume_percent = mic_rules.select_devices(
    device_names(hs.screen.allScreens()),
    device_names(inputs),
    device_names(outputs),
    in_zoom_meeting
  )

  local output = output_index and outputs[output_index]
  if volume_percent == nil or not output then
    if listed then applied_volume = nil end
  elseif
    not applied_volume
    or applied_volume.level ~= volume_percent
    or applied_volume.unmute ~= unmute
    or not is_same_device(applied_volume.device, output)
  then
    local applied = output:setOutputVolume(volume_percent) and (not unmute or output:setOutputMuted(false))
    applied_volume = applied and { device = output, level = volume_percent, unmute = unmute } or nil
  end

  if output then
    local current = hs.audiodevice.defaultOutputDevice()
    if (not current or not is_same_device(current, output)) and output:setDefaultOutputDevice() then
      hs.notify.new({ title = "出力切替", informativeText = output:name() }):send()
    end
  end

  if input_index then
    local target = inputs[input_index]
    local current = hs.audiodevice.defaultInputDevice()
    if (not current or not is_same_device(current, target)) and target:setDefaultInputDevice() then
      if input_volume_percent then target:setInputVolume(input_volume_percent) end
      hs.notify.new({ title = "マイク切替", informativeText = target:name() }):send()
    end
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
