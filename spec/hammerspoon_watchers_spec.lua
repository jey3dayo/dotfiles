local function watcher_api()
  return {
    new = spy.new(function()
      return { start = spy.new(function() end) }
    end),
  }
end

local function load_config()
  local audio_callback
  local hs = {
    screen = {
      allScreens = function()
        return {}
      end,
      watcher = watcher_api(),
    },
    caffeinate = { watcher = watcher_api() },
    audiodevice = {
      allInputDevices = function()
        return {}
      end,
      allOutputDevices = function()
        return {}
      end,
      watcher = {
        setCallback = function(callback)
          audio_callback = callback
        end,
        start = function() end,
      },
    },
    window = {
      filter = {
        windowCreated = "windowCreated",
        windowDestroyed = "windowDestroyed",
        windowTitleChanged = "windowTitleChanged",
        new = spy.new(function()
          return {
            subscribe = spy.new(function() end),
            getWindows = function()
              return {}
            end,
          }
        end),
      },
    },
    timer = {
      doAfter = spy.new(function() end),
      doEvery = spy.new(function()
        return {
          running = function()
            return true
          end,
        }
      end),
    },
  }
  local env = setmetatable({
    hs = hs,
    require = function(name)
      return require("hammerspoon." .. name)
    end,
  }, { __index = _G })
  env._G = env

  assert(loadfile("hammerspoon/init.lua", "t", env))()

  return env, audio_callback
end

describe("hammerspoon mic watchers", function()
  for _, kind in ipairs { "screen", "caffeinate" } do
    it("starts the " .. kind .. " watcher and retains it in the config globals", function()
      local env = load_config()
      local watcher = rawget(env._G, "mic_" .. kind .. "_watcher")
      assert.is_not_nil(watcher)
      assert.spy(env.hs[kind].watcher.new).was.returned_with(watcher)
      assert.spy(watcher.start).was.called_with(watcher)
    end)
  end

  it("schedules a refresh for audio device list changes only", function()
    local env, audio_callback = load_config()
    for _, event in ipairs { "dIn ", "dOut", "sOut" } do
      audio_callback(event)
    end
    assert.spy(env.hs.timer.doAfter).was_not.called()

    audio_callback "dev#"
    assert.spy(env.hs.timer.doAfter).was.called(1)
  end)

  local function output_device(name)
    return {
      name = function()
        return name
      end,
      uid = function()
        return name
      end,
      setOutputMuted = spy.new(function()
        return true
      end),
      setOutputVolume = spy.new(function()
        return true
      end),
    }
  end

  local function watch_outputs(display)
    local env, audio_callback = load_config()
    if display then
      env.hs.screen.allScreens = function()
        return { {
          name = function()
            return display
          end,
        } }
      end
    end
    local outputs
    env.hs.audiodevice.allOutputDevices = function()
      return outputs
    end
    env.hs.audiodevice.defaultOutputDevice = function()
      return outputs[1]
    end
    env.hs.timer.doAfter = function(_, callback)
      callback()
    end

    return function(devices)
      outputs = devices
      audio_callback "dev#"
    end, env
  end

  local function watch_input(display, name, current, success)
    local refresh, env = watch_outputs(display)
    local target = output_device(name)
    target.setInputVolume = spy.new(function() end)
    target.setDefaultInputDevice = spy.new(function()
      if success == false then return false end
      current = target
      return true
    end)
    env.hs.audiodevice.allInputDevices = function()
      return { target }
    end
    env.hs.audiodevice.defaultInputDevice = function()
      return current
    end
    env.hs.notify = {
      new = function()
        return { send = function() end }
      end,
    }
    return refresh, target
  end

  it("sets USB input volume once after a successful switch", function()
    local airpods = output_device "AirPods Pro"
    local refresh, usb = watch_input("DELL P3425WE", "USB audio CODEC (2)", airpods)
    refresh { airpods }
    assert.spy(usb.setInputVolume).was.called_with(usb, 100)
    refresh { airpods }
    assert.spy(usb.setInputVolume).was.called(1)
  end)

  it("leaves USB input volume alone when already selected or switching fails", function()
    local name = "USB audio CODEC"
    local refresh, usb = watch_input("DELL P3425WE", name, output_device(name))
    refresh { output_device "AirPods Pro" }
    assert.spy(usb.setDefaultInputDevice).was_not.called()
    assert.spy(usb.setInputVolume).was_not.called()
    refresh, usb = watch_input("DELL P3425WE", name, nil, false)
    refresh { output_device "AirPods Pro" }
    assert.spy(usb.setDefaultInputDevice).was.called(1)
    assert.spy(usb.setInputVolume).was_not.called()
  end)

  for _, case in ipairs {
    { "Anker PowerConf C200", "DELL P3425WE" },
    { "Logicool Webcam C930e", "DELL S3423DWC" },
    { "MacBook Pro Microphone" },
    { "AirPods Pro" },
  } do
    it("leaves input volume alone for " .. case[1], function()
      local refresh, input = watch_input(case[2], case[1])
      refresh {}
      assert.spy(input.setDefaultInputDevice).was.called(case[1] == "AirPods Pro" and 0 or 1)
      assert.spy(input.setInputVolume).was_not.called()
    end)
  end

  it("sets the home DAC volume and unmutes once and leaves other outputs alone", function()
    local refresh = watch_outputs "DELL P3425WE"
    local speaker = output_device "MacBook Pro Speakers"
    local dac = output_device "TX-384Khz Hifi Type-C Audio"
    local airpods = output_device "AirPods Pro"

    refresh { speaker }
    assert.spy(speaker.setOutputVolume).was_not.called()
    assert.spy(speaker.setOutputMuted).was_not.called()
    refresh { dac }
    assert.spy(dac.setOutputVolume).was.called_with(dac, 100)
    assert.spy(dac.setOutputMuted).was.called_with(dac, false)
    refresh { dac }
    refresh { airpods, dac }
    assert.spy(airpods.setOutputVolume).was_not.called()
    assert.spy(airpods.setOutputMuted).was_not.called()
    assert.spy(dac.setOutputVolume).was.called(1)
    assert.spy(dac.setOutputMuted).was.called(1)
  end)

  for _, method in ipairs { "setOutputVolume", "setOutputMuted" } do
    it("retries the home DAC settings after a failed " .. method, function()
      local refresh = watch_outputs "DELL P3425WE"
      local dac = output_device "TX-384Khz Hifi Type-C Audio"
      local success = false
      dac[method] = spy.new(function()
        return success
      end)
      refresh { dac }
      if method == "setOutputVolume" then assert.spy(dac.setOutputMuted).was_not.called() end
      success = true
      refresh { dac }
      refresh { dac }
      assert.spy(dac.setOutputVolume).was.called(2)
      assert.spy(dac.setOutputMuted).was.called(method == "setOutputMuted" and 2 or 1)
    end)
  end

  it("leaves mute unchanged at zero volume in the office and on the laptop", function()
    for _, name in ipairs { "DELL S3423DWC", "MacBook Pro Speakers" } do
      local refresh = watch_outputs(name == "DELL S3423DWC" and name or nil)
      local output = output_device(name)
      refresh { output }
      assert.spy(output.setOutputVolume).was.called_with(output, 0)
      assert.spy(output.setOutputMuted).was_not.called()
    end
  end)

  it("sets the solo AirPods volume once per connection", function()
    local refresh = watch_outputs()
    local output = output_device "AirPods Pro"
    refresh { output }
    refresh { output }
    assert.spy(output.setOutputVolume).was.called(1)
    assert.spy(output.setOutputVolume).was.called_with(output, 75)

    refresh {}
    refresh { output }
    assert.spy(output.setOutputVolume).was.called(2)
    assert.spy(output.setOutputMuted).was_not.called()
  end)

  it("subscribes to Zoom window events on the retained filter", function()
    local env = load_config()
    local filter = rawget(env._G, "mic_zoom_window_filter")
    assert.is_not_nil(filter)
    assert.spy(env.hs.window.filter.new).was.returned_with(filter)
    assert.spy(filter.subscribe).was.called(1)
  end)

  it("starts the Zoom poll timer with doEvery and retains it in the config globals", function()
    local env = load_config()
    local timer = rawget(env._G, "mic_zoom_poll_timer")
    assert.is_not_nil(timer)
    assert.spy(env.hs.timer.doEvery).was.returned_with(timer)
    assert.is_true(timer:running())
  end)
end)
