local function watcher_api()
  local watcher = { start = spy.new(function() end) }
  return {
    new = spy.new(function()
      return watcher
    end),
  }, watcher
end

describe("hammerspoon mic watchers", function()
  for _, kind in ipairs { "screen", "caffeinate" } do
    it("starts the " .. kind .. " watcher and retains it in the config globals", function()
      local screen_api, screen_watcher = watcher_api()
      local caffeinate_api, caffeinate_watcher = watcher_api()
      local hs = {
        screen = {
          allScreens = function()
            return {}
          end,
          watcher = screen_api,
        },
        caffeinate = { watcher = caffeinate_api },
        audiodevice = {
          allInputDevices = function()
            return {}
          end,
          watcher = { setCallback = function() end, start = function() end },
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

      local watchers = { screen = screen_watcher, caffeinate = caffeinate_watcher }
      local watcher = watchers[kind]
      assert.spy(hs[kind].watcher.new).was.called()
      assert.spy(watcher.start).was.called_with(watcher)
      assert.are.equal(watcher, rawget(env, "mic_" .. kind .. "_watcher"))
    end)
  end
end)
