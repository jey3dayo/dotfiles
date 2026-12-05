local mic_rules = require "mic_rules"

local DEBOUNCE_SECONDS = 1.5

local apply_timer = nil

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

local function apply_mic()
  local devices = hs.audiodevice.allInputDevices()
  local input_names = {}
  for _, device in ipairs(devices) do
    table.insert(input_names, device:name() or "")
  end

  local index = mic_rules.select_input(screen_names(), input_names)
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

apply_mic()
