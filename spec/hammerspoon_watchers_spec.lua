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
      setOutputVolume = spy.new(function()
        return true
      end),
    }
  end

  local function watch_outputs()
    local env, audio_callback = load_config()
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

    return env, function(devices)
      outputs = devices
      audio_callback "dev#"
    end
  end

  it("sets the home DAC volume once and leaves other outputs alone", function()
    local env, refresh = watch_outputs()
    env.hs.screen.allScreens = function()
      return { {
        name = function()
          return "DELL P3425WE"
        end,
      } }
    end
    local speaker = output_device "MacBook Pro Speakers"
    local dac = output_device "TX-384Khz Hifi Type-C Audio"
    local airpods = output_device "AirPods Pro"

    refresh { speaker }
    assert.spy(speaker.setOutputVolume).was_not.called()
    refresh { dac }
    refresh { dac }
    assert.spy(dac.setOutputVolume).was.called_with(dac, 100)
    refresh { airpods, dac }
    assert.spy(airpods.setOutputVolume).was_not.called()
    assert.spy(dac.setOutputVolume).was.called(1)
  end)

  it("sets the solo AirPods volume once per connection", function()
    local _, refresh = watch_outputs()
    local output = output_device "AirPods Pro"
    refresh { output }
    refresh { output }
    assert.spy(output.setOutputVolume).was.called(1)
    assert.spy(output.setOutputVolume).was.called_with(output, 75)

    refresh {}
    refresh { output }
    assert.spy(output.setOutputVolume).was.called(2)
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
