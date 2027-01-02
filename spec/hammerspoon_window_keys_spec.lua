local window_keys = require "hammerspoon.window_keys"

local function setup(frame)
  local context = { bindings = {}, count = 0 }
  context.window = {
    isFullScreen = function()
      return false
    end,
    screen = function()
      return {
        frame = function()
          return frame or { x = 0, y = 25, w = 1440, h = 875 }
        end,
      }
    end,
    setFrame = spy.new(function() end),
    frame = function()
      return { x = 10, y = 40, w = 801, h = 600 }
    end,
  }
  context.focused = context.window
  window_keys.bind {
    hotkey = {
      bind = function(modifiers, key, callback)
        context.count = context.count + 1
        context.bindings[key] = { modifiers = modifiers, press = callback }
      end,
    },
    window = {
      focusedWindow = function()
        return context.focused
      end,
    },
  }
  return context
end

describe("hammerspoon window keys", function()
  it("binds only ctrl+shift H, J, K, L and M", function()
    local context = setup()
    assert.are.equal(5, context.count)
    for _, key in ipairs { "H", "J", "K", "L", "M" } do
      assert.are.same({ "ctrl", "shift" }, context.bindings[key].modifiers)
    end
  end)

  for name, case in pairs {
    ["a primary screen"] = {
      screen = { x = 0, y = 25, w = 1440, h = 875 },
      H = { x = 0, y = 25, w = 720, h = 875 },
      J = { x = 0, y = 462, w = 1440, h = 438 },
      K = { x = 0, y = 25, w = 1440, h = 437 },
      L = { x = 720, y = 25, w = 720, h = 875 },
      M = { x = 319, y = 162, w = 801, h = 600 },
    },
    ["an external screen with a non-zero origin and odd size"] = {
      screen = { x = -1921, y = -300, w = 1921, h = 1055 },
      H = { x = -1921, y = -300, w = 960, h = 1055 },
      J = { x = -1921, y = 227, w = 1921, h = 528 },
      K = { x = -1921, y = -300, w = 1921, h = 527 },
      L = { x = -961, y = -300, w = 961, h = 1055 },
      M = { x = -1361, y = -73, w = 801, h = 600 },
    },
  } do
    for _, key in ipairs { "H", "J", "K", "L", "M" } do
      it("places the focused window with " .. key .. " on " .. name .. " without animation", function()
        local context = setup(case.screen)
        context.bindings[key].press()
        assert.spy(context.window.setFrame).was.called(1)
        assert.spy(context.window.setFrame).was.called_with(context.window, case[key], 0)
      end)
    end
  end

  it("does nothing without a focused window", function()
    local context = setup()
    context.focused = nil
    for _, binding in pairs(context.bindings) do
      binding.press()
    end
    assert.spy(context.window.setFrame).was_not.called()
  end)

  it("leaves a fullscreen window alone", function()
    local context = setup()
    context.window.isFullScreen = function()
      return true
    end
    for _, binding in pairs(context.bindings) do
      binding.press()
    end
    assert.spy(context.window.setFrame).was_not.called()
  end)
end)
