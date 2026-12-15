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

  it("sets the solo AirPods volume once per connection", function()
    local env, audio_callback = load_config()
    local output = {
      name = function()
        return "AirPods Pro"
      end,
      uid = function()
        return "airpods"
      end,
      setOutputVolume = spy.new(function()
        return true
      end),
    }
    local outputs = { output }
    env.hs.audiodevice.allOutputDevices = function()
      return outputs
    end
    env.hs.audiodevice.defaultOutputDevice = function()
      return output
    end
    env.hs.timer.doAfter = function(_, callback)
      callback()
    end

    audio_callback "dev#"
    audio_callback "dev#"
    assert.spy(output.setOutputVolume).was.called(1)
    assert.spy(output.setOutputVolume).was.called_with(output, 0.75)

    outputs = {}
    audio_callback "dev#"
    outputs = { output }
    audio_callback "dev#"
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
