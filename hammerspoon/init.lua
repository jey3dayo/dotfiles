local mic_rules = require "mic_rules"

local DEBOUNCE_SECONDS = 1.5
local ZOOM_POLL_SECONDS = 5
local ZOOM_BUNDLE_ID = "us.zoom.xos"

local apply_timer = nil
local in_zoom_meeting = false

local function screen_names()
  local names = {}
  for _, screen in ipairs(hs.screen.allScreens()) do
    table.insert(names, screen:name() or "")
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
  local app = hs.application.get(ZOOM_BUNDLE_ID)
  if not is_zoom_app(app) then return false end

  local titles = {}
  for _, window in ipairs(app:allWindows()) do
    table.insert(titles, window:title() or "")
  end
  return mic_rules.has_zoom_meeting(titles)
end

local function apply_mic()
  in_zoom_meeting = zoom_meeting_active()
  local devices = hs.audiodevice.allInputDevices()
  local input_names = {}
  for _, device in ipairs(devices) do
    table.insert(input_names, device:name() or "")
  end

  local index = mic_rules.select_input(screen_names(), input_names, in_zoom_meeting)
  if not index then return end
  local target = devices[index]

  local current = hs.audiodevice.defaultInputDevice()
  if current and is_same_device(current, target) then return end

  if target:setDefaultInputDevice() then
    hs.notify.new({ title = "マイク切替", informativeText = target:name() }):send()
  end
end

local function apply_mic_debounced()
  if apply_timer then apply_timer:stop() end
  apply_timer = hs.timer.doAfter(DEBOUNCE_SECONDS, apply_mic)
end

local function update_zoom_meeting()
  local active = zoom_meeting_active()
  if active == in_zoom_meeting then return end

  in_zoom_meeting = active
  apply_mic_debounced()
end

mic_screen_watcher = hs.screen.watcher.new(apply_mic_debounced)
mic_screen_watcher:start()

hs.audiodevice.watcher.setCallback(apply_mic_debounced)
hs.audiodevice.watcher.start()

mic_caffeinate_watcher = hs.caffeinate.watcher.new(function(event)
  if event == hs.caffeinate.watcher.systemDidWake or event == hs.caffeinate.watcher.screensDidWake then
    apply_mic_debounced()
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

apply_mic()
