local function watcher_api()
  return {
    new = spy.new(function(callback)
      return { callback = callback, start = spy.new(function() end) }
    end),
  }
end

local function load_config()
  local audio_callback
  local caffeinate = watcher_api()
  caffeinate.systemDidWake = "systemDidWake"
  caffeinate.screensDidWake = "screensDidWake"
  local hs = {
    screen = {
      allScreens = function()
        return {}
      end,
      watcher = watcher_api(),
    },
    caffeinate = { watcher = caffeinate },
    hotkey = { bind = spy.new(function() end) },
    eventtap = {
      event = {
        types = { leftMouseDown = 1, leftMouseUp = 2, leftMouseDragged = 6 },
        properties = { eventSourceUserData = 42 },
      },
      new = spy.new(function()
        return { start = spy.new(function() end) }
      end),
    },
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
      doEvery = spy.new(function(_, callback)
        return {
          callback = callback,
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

local function mock_timers(env)
  local timers = {}
  env.hs.timer.doAfter = function(_, callback)
    local timer = {
      callback = callback,
      stop = function(self)
        self.stopped = true
      end,
    }
    table.insert(timers, timer)
    return timer
  end

  return function()
    while #timers > 0 do
      local timer = table.remove(timers, 1)
      if not timer.stopped then
        timer.callback()
        return true
      end
    end
    return false
  end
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

  it("starts the window drag event tap and retains it in the config globals", function()
    local env = load_config()
    local tap = rawget(env._G, "window_drag_tap")
    assert.is_not_nil(tap)
    assert.spy(env.hs.eventtap.new).was.returned_with(tap)
    assert.spy(tap.start).was.called_with(tap)
  end)

  it("binds the window placement hotkeys", function()
    local env = load_config()
    assert.spy(env.hs.hotkey.bind).was.called(5)
  end)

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
      outputMuted = function(self)
        return self.mute
      end,
      outputVolume = function(self)
        return self.volume
      end,
      mute = true,
      volume = 24,
      name = function()
        return name
      end,
      uid = function()
        return name
      end,
      setOutputMuted = spy.new(function(self, muted)
        if self.mute_fails then return false end
        self.mute = muted
        return true
      end),
      setOutputVolume = spy.new(function(self, level)
        if self.volume_fails then return false end
        self.volume = level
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
    local run_timer = mock_timers(env)

    return function(devices)
      outputs = devices
      audio_callback "dev#"
      run_timer()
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

  local function observe_routing()
    local env, audio_callback = load_config()
    local state = { screens = {}, inputs = {}, outputs = {}, titles = {}, output_listing_attempts = 0 }
    env.hs.screen.allScreens = function()
      local screens = {}
      for _, name in ipairs(state.screens) do
        screens[#screens + 1] = {
          name = function()
            return name
          end,
        }
      end
      return screens
    end
    env.hs.audiodevice.allInputDevices = function()
      return state.inputs
    end
    env.hs.audiodevice.allOutputDevices = function()
      state.output_listing_attempts = state.output_listing_attempts + 1
      if state.output_listing_fails then error "output listing unavailable" end
      return state.outputs
    end
    env.hs.audiodevice.defaultInputDevice = function()
      return state.current_input
    end
    env.hs.audiodevice.defaultOutputDevice = function()
      return state.current_output
    end
    local run_timer = mock_timers(env)
    env.hs.notify = {
      new = function()
        return { send = function() end }
      end,
    }
    env.mic_zoom_window_filter.getWindows = function()
      local windows = {}
      for _, title in ipairs(state.titles) do
        windows[#windows + 1] = {
          title = function()
            return title
          end,
        }
      end
      return windows
    end

    local function device(name, id)
      local target = output_device(name)
      target.uid = function()
        return id or name
      end
      target.setDefaultInputDevice = spy.new(function()
        if target.input_fails then return false end
        state.current_input = target
        return true
      end)
      target.setDefaultOutputDevice = spy.new(function()
        if target.output_fails then return false end
        state.current_output = target
        return true
      end)
      target.setInputVolume = spy.new(function()
        return true
      end)
      return target
    end

    return state,
      device,
      {
        audio = function(kind)
          audio_callback(kind)
          if kind == "dev#" then run_timer() end
        end,
        queue_audio = audio_callback,
        wake = function()
          env.mic_caffeinate_watcher.callback(env.hs.caffeinate.watcher.systemDidWake)
          run_timer()
        end,
        screens = function()
          env.mic_screen_watcher.callback()
          run_timer()
        end,
        poll_zoom = env.mic_zoom_poll_timer.callback,
        run_timer = run_timer,
      }
  end

  it("leaves manual input and output alone across wake and unrelated device changes", function()
    local state, device, event = observe_routing()
    local input = device "Anker PowerConf C200"
    local dac = device "TX-384Khz Hifi Type-C Audio"
    local manual_input, manual_output = device "Manual mic", device "Manual output"
    state.screens, state.inputs, state.outputs = { "DELL P3425WE" }, { input }, { dac }

    event.audio "dev#"
    assert.are.equal(input, state.current_input)
    assert.are.equal(dac, state.current_output)
    state.current_input, state.current_output = manual_input, manual_output
    event.audio "dIn "
    event.audio "dOut"
    event.wake()
    state.inputs, state.outputs = { input, manual_input }, { dac, manual_output }
    event.audio "dev#"

    assert.are.equal(manual_input, state.current_input)
    assert.are.equal(manual_output, state.current_output)
    assert.spy(input.setDefaultInputDevice).was.called(1)
    assert.spy(dac.setDefaultOutputDevice).was.called(1)
    assert.spy(dac.setOutputVolume).was.called(1)
    assert.spy(dac.setOutputMuted).was.called(1)
  end)

  it("applies only the side whose plan changes through Zoom, AirPods, and location transitions", function()
    local state, device, event = observe_routing()
    local anker, usb = device "Anker PowerConf C200", device "USB audio CODEC"
    local dac, airpods = device "TX-384Khz Hifi Type-C Audio", device "AirPods Pro"
    local office_input, office_output = device "Logicool Webcam C930e", device "DELL S3423DWC"
    local manual_input, manual_output = device "Manual mic", device "Manual output"
    state.screens, state.inputs, state.outputs =
      { "DELL P3425WE" }, { anker, usb, office_input }, { dac, office_output }

    event.audio "dev#"
    state.current_input, state.current_output = manual_input, manual_output
    state.titles = { "Zoom Meeting" }
    event.poll_zoom()
    event.run_timer()
    assert.are.equal(usb, state.current_input)
    assert.are.equal(manual_output, state.current_output)
    assert.spy(usb.setInputVolume).was.called_with(usb, 100)

    state.current_input = manual_input
    state.outputs = { dac, airpods, office_output }
    event.audio "dev#"
    assert.are.equal(manual_input, state.current_input)
    assert.are.equal(airpods, state.current_output)
    assert.spy(airpods.setOutputVolume).was_not.called()

    state.outputs = { dac, office_output }
    event.audio "dev#"
    assert.are.equal(manual_input, state.current_input)
    assert.are.equal(dac, state.current_output)

    state.titles = {}
    event.poll_zoom()
    event.run_timer()
    assert.are.equal(anker, state.current_input)
    assert.spy(usb.setInputVolume).was.called(1)

    state.screens = { "DELL S3423DWC" }
    event.screens()
    assert.are.equal(office_input, state.current_input)
    assert.are.equal(office_output, state.current_output)
    assert.are.equal(0, office_output.volume)
    assert.spy(office_output.setOutputMuted).was_not.called()

    state.outputs = { office_output, airpods }
    event.audio "dev#"
    assert.are.equal(airpods, state.current_output)
    state.current_output = manual_output
    state.screens = { "Built-in Retina Display" }
    event.screens()
    assert.are.equal(airpods, state.current_output)
    assert.are.equal(75, airpods.volume)
    assert.spy(airpods.setOutputMuted).was_not.called()

    state.screens, state.outputs = { "Built-in Retina Display", "Unrecognized monitor" }, { office_output, airpods }
    state.current_input, state.current_output = manual_input, manual_output
    event.screens()
    assert.are.equal(manual_input, state.current_input)
    assert.are.equal(manual_output, state.current_output)
  end)

  it("compares devices by UID and applies a target again after it disappears", function()
    local state, device, event = observe_routing()
    local input = device("Anker PowerConf C200", "input-uid")
    local dac = device("TX-384Khz Hifi Type-C Audio", "output-uid")
    local same_input = device("Anker PowerConf C200 (relisted)", "input-uid")
    local same_dac = device("TX-384Khz Hifi Type-C Audio (relisted)", "output-uid")
    local manual_input, manual_output = device "Manual mic", device "Manual output"
    state.screens, state.inputs, state.outputs = { "DELL P3425WE" }, { input }, { dac }
    event.audio "dev#"

    state.current_input, state.current_output = manual_input, manual_output
    state.inputs, state.outputs = { same_input }, { same_dac }
    event.audio "dev#"
    assert.are.equal(manual_input, state.current_input)
    assert.are.equal(manual_output, state.current_output)
    assert.spy(same_input.setDefaultInputDevice).was_not.called()
    assert.spy(same_dac.setDefaultOutputDevice).was_not.called()

    state.inputs, state.outputs = { manual_input }, { manual_output }
    event.audio "dev#"
    assert.are.equal(manual_input, state.current_input)
    assert.are.equal(manual_output, state.current_output)
    state.inputs, state.outputs = { same_input }, { same_dac }
    event.audio "dev#"
    assert.are.equal(same_input, state.current_input)
    assert.are.equal(same_dac, state.current_output)
  end)

  it("retries a failed default change only while the observed default stays the same", function()
    local state, device, event = observe_routing()
    local input = device "Anker PowerConf C200"
    local dac = device "TX-384Khz Hifi Type-C Audio"
    local previous_input, previous_output = device "Old mic", device "Old output"
    local manual_input = device "Manual mic"
    input.input_fails, dac.output_fails = true, true
    state.screens, state.inputs, state.outputs = { "DELL P3425WE" }, { input }, { dac }
    state.current_input, state.current_output = previous_input, previous_output
    event.audio "dev#"

    input.input_fails, dac.output_fails = false, false
    state.current_input = manual_input
    event.wake()
    assert.are.equal(manual_input, state.current_input)
    assert.are.equal(dac, state.current_output)
    assert.spy(input.setDefaultInputDevice).was.called(1)
    assert.spy(dac.setDefaultOutputDevice).was.called(2)
  end)

  it("does not mistake an output listing error for a lost AirPods plan", function()
    local state, device, event = observe_routing()
    local anker, usb = device "Anker PowerConf C200", device "USB audio CODEC"
    local dac, airpods = device "TX-384Khz Hifi Type-C Audio", device "AirPods Pro"
    local manual_output = device "Manual output"
    state.screens, state.inputs, state.outputs = { "DELL P3425WE" }, { anker, usb }, { dac, airpods }
    event.audio "dev#"
    assert.are.equal(usb, state.current_input)
    assert.are.equal(airpods, state.current_output)

    state.current_output = manual_output
    state.output_listing_fails = true
    event.wake()
    assert.are.equal(usb, state.current_input)
    assert.are.equal(manual_output, state.current_output)

    state.output_listing_fails = false
    assert.is_true(event.run_timer())
    assert.are.equal(usb, state.current_input)
    assert.are.equal(manual_output, state.current_output)
    assert.spy(anker.setDefaultInputDevice).was_not.called()
    assert.spy(airpods.setDefaultOutputDevice).was.called(1)
  end)

  it("retries a transient output listing error after the Zoom state has already changed", function()
    local state, device, event = observe_routing()
    local anker, usb = device "Anker PowerConf C200", device "USB audio CODEC"
    local dac = device "TX-384Khz Hifi Type-C Audio"
    state.screens, state.inputs, state.outputs = { "DELL P3425WE" }, { anker, usb }, { dac }
    event.audio "dev#"

    state.titles, state.output_listing_fails = { "Zoom Meeting" }, true
    event.poll_zoom()
    assert.is_true(event.run_timer())
    assert.are.equal(anker, state.current_input)

    state.output_listing_fails = false
    event.poll_zoom()
    assert.is_true(event.run_timer())
    assert.are.equal(usb, state.current_input)
    assert.is_false(event.run_timer())
  end)

  it("coalesces fresh audio events with a pending retry and stops after two retries", function()
    local state, device, event = observe_routing()
    local dac = device "TX-384Khz Hifi Type-C Audio"
    state.screens, state.outputs = { "DELL P3425WE" }, { dac }
    state.output_listing_fails = true
    event.audio "dev#"

    event.queue_audio "dev#"
    event.queue_audio "dev#"
    for _ = 1, 3 do
      assert.is_true(event.run_timer())
    end
    assert.is_false(event.run_timer())
    assert.are.equal(4, state.output_listing_attempts)
    assert.spy(dac.setDefaultOutputDevice).was_not.called()
  end)

  it("does not write a pending output setup after moving to an unknown external display", function()
    local state, device, event = observe_routing()
    local dac = device "TX-384Khz Hifi Type-C Audio"
    state.screens, state.outputs = { "DELL P3425WE" }, { dac }
    dac.volume_fails = true
    event.audio "dev#"

    dac.volume_fails = false
    state.screens = { "Built-in Retina Display", "Unrecognized monitor" }
    assert.is_true(event.run_timer())
    assert.spy(dac.setOutputVolume).was.called(1)
    assert.spy(dac.setOutputMuted).was_not.called()
    assert.is_false(event.run_timer())
  end)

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
    assert.are.equal(100, dac.volume)
    assert.is_false(dac.mute)
    refresh { dac }
    refresh { airpods, dac }
    assert.spy(airpods.setOutputVolume).was_not.called()
    assert.spy(airpods.setOutputMuted).was_not.called()
    assert.spy(dac.setOutputVolume).was.called(1)
    assert.spy(dac.setOutputMuted).was.called(1)
  end)

  for _, property in ipairs { "volume", "mute" } do
    local failure = property .. "_fails"
    it("retries failed " .. property .. " off the default without changing the manually selected device", function()
      local state, device, event = observe_routing()
      local dac = device "TX-384Khz Hifi Type-C Audio"
      local manual = device "Manual output"
      state.screens, state.outputs = { "DELL P3425WE" }, { dac, manual }
      dac[failure] = true
      event.audio "dev#"
      assert.are.equal(dac, state.current_output)
      assert.is_true(dac.mute)

      state.current_output, dac[failure] = manual, false
      assert.is_true(event.run_timer())
      assert.are.equal(manual, state.current_output)
      assert.are.equal(100, dac.volume)
      assert.is_false(dac.mute)
      assert.spy(dac.setOutputVolume).was.called(failure == "volume_fails" and 2 or 1)
      assert.spy(dac.setDefaultOutputDevice).was.called(1)
      assert.is_false(event.run_timer())
    end)
  end

  it("does not reset a manual volume adjustment after unsuccessful automatic setup", function()
    local state, device, event = observe_routing()
    local dac = device "TX-384Khz Hifi Type-C Audio"
    local manual = device "Manual output"
    state.screens, state.outputs = { "DELL P3425WE" }, { dac, manual }
    dac.volume_fails = true
    event.audio "dev#"

    state.current_output, dac.volume, dac.volume_fails = manual, 42, false
    event.run_timer()
    state.current_output = dac
    event.wake()
    assert.are.equal(42, dac.volume)
    assert.spy(dac.setOutputVolume).was.called(1)
    assert.spy(dac.setOutputMuted).was_not.called()
    assert.is_false(event.run_timer())
  end)

  it("leaves mute unchanged at zero volume in the office and on the laptop", function()
    for _, name in ipairs { "DELL S3423DWC", "MacBook Pro Speakers" } do
      local refresh = watch_outputs(name == "DELL S3423DWC" and name or nil)
      local output = output_device(name)
      refresh { output }
      assert.are.equal(0, output.volume)
      assert.spy(output.setOutputMuted).was_not.called()
    end
  end)

  it("sets the solo AirPods volume once per connection", function()
    local refresh = watch_outputs()
    local output = output_device "AirPods Pro"
    refresh { output }
    refresh { output }
    assert.spy(output.setOutputVolume).was.called(1)
    assert.are.equal(75, output.volume)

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
