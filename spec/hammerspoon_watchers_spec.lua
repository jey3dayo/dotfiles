local function watcher_api()
  return {
    new = spy.new(function()
      return { start = spy.new(function() end) }
    end),
  }
end

local function load_config()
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
      watcher = { setCallback = function() end, start = function() end },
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

  return env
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
