local DRAG_THRESHOLD = 4
local REPOSTED = 0x77647261

local window_drag = {}

function window_drag.new(hs)
  local types = hs.eventtap.event.types
  local user_data = hs.eventtap.event.properties.eventSourceUserData
  local axuielement = hs.axuielement
  local pending = nil
  local offset = nil
  local window = nil

  local function reset()
    pending, window, offset = nil, nil, nil
  end

  local function report(err)
    hs.printf("window_drag: %s", tostring(err))
  end

  local function marked_copy(event)
    return event:copy():setProperty(user_data, REPOSTED)
  end

  local function window_at(point)
    local element = axuielement.systemElementAtPosition(point)
    if not element then return nil end

    local found = element:asHSWindow()
    if found then return found end

    local parent = element:attributeValue "AXWindow"
    return parent and parent:asHSWindow()
  end

  local function grab(point)
    local target = window_at(point)
    if not target or target:isFullScreen() then return nil end

    local top_left = target:topLeft()
    return target, { x = point.x - top_left.x, y = point.y - top_left.y }
  end

  local function move(event)
    local point = event:location()
    local ok, err = pcall(window.setTopLeft, window, { x = point.x - offset.x, y = point.y - offset.y })
    if not ok then report(err) end
    return true
  end

  local function start_drag(event)
    local point = event:location()
    local origin = pending.point
    if (point.x - origin.x) ^ 2 + (point.y - origin.y) ^ 2 <= DRAG_THRESHOLD ^ 2 then return true end

    local down = pending.down
    pending = nil
    local flags = event:getFlags()
    if not flags.ctrl then return true, { down:setFlags(flags), marked_copy(event) } end

    local ok, target, grabbed = pcall(grab, origin)
    if not ok then report(target) end
    if not ok or not target then return true, { down, marked_copy(event) } end

    window, offset = target, grabbed
    return move(event)
  end

  local function handle(event)
    if event:getProperty(user_data) == REPOSTED then return false end

    local kind = event:getType()
    if kind == types.leftMouseDown then
      reset()
      local flags = event:getFlags()
      if not flags.ctrl or flags.cmd or flags.alt or flags.shift then return false end

      pending = { point = event:location(), down = marked_copy(event) }
      return true
    end

    if kind == types.leftMouseDragged then
      if window then return move(event) end
      if pending then return start_drag(event) end
      return false
    end

    if window then
      reset()
      return true
    end
    if pending then
      local down = pending.down
      reset()
      return true, { down, marked_copy(event) }
    end
    return false
  end

  return hs.eventtap.new({ types.leftMouseDown, types.leftMouseDragged, types.leftMouseUp }, function(event)
    local ok, delete, events = pcall(handle, event)
    if ok then return delete, events end

    report(delete)
    return false
  end)
end

return window_drag
