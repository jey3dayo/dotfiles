local function watcher_api()
  return {
    new = spy.new(function()
      return { start = spy.new(function() end) }
    end),
  }
end

describe("hammerspoon mic watchers", function()
  for _, kind in ipairs { "screen", "caffeinate" } do
    it("starts the " .. kind .. " watcher and retains it in the config globals", function()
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
      }
      local env = setmetatable({
        hs = hs,
        require = function(name)
          return require("hammerspoon." .. name)
        end,
      }, { __index = _G })
      env._G = env

      assert(loadfile("hammerspoon/init.lua", "t", env))()

      local watcher = rawget(env._G, "mic_" .. kind .. "_watcher")
      assert.is_not_nil(watcher)
      assert.spy(hs[kind].watcher.new).was.returned_with(watcher)
      assert.spy(watcher.start).was.called_with(watcher)
    end)
  end
end)
