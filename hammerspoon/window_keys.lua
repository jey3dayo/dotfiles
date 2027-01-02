local MODIFIERS = { "ctrl", "shift" }

local placements = {
  H = function(screen)
    return { x = screen.x, y = screen.y, w = math.floor(screen.w / 2), h = screen.h }
  end,
  J = function(screen)
    local top = math.floor(screen.h / 2)
    return { x = screen.x, y = screen.y + top, w = screen.w, h = screen.h - top }
  end,
  K = function(screen)
    return { x = screen.x, y = screen.y, w = screen.w, h = math.floor(screen.h / 2) }
  end,
  L = function(screen)
    local left = math.floor(screen.w / 2)
    return { x = screen.x + left, y = screen.y, w = screen.w - left, h = screen.h }
  end,
  M = function(screen, frame)
    return {
      x = screen.x + math.floor((screen.w - frame.w) / 2),
      y = screen.y + math.floor((screen.h - frame.h) / 2),
      w = frame.w,
      h = frame.h,
    }
  end,
}

local window_keys = {}

function window_keys.bind(hs)
  for key, placement in pairs(placements) do
    hs.hotkey.bind(MODIFIERS, key, function()
      local window = hs.window.focusedWindow()
      if not window or window:isFullScreen() then return end

      window:setFrame(placement(window:screen():frame(), window:frame()), 0)
    end)
  end
end

return window_keys
