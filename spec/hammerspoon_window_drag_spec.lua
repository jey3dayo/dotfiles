local window_drag = require "hammerspoon.window_drag"

local USER_DATA = "eventSourceUserData"

local function event(kind, x, y, flags)
  local properties = {}
  return {
    kind = kind,
    getType = function()
      return kind
    end,
    getFlags = function()
      return flags or {}
    end,
    setFlags = function(self, updated)
      flags = updated
      return self
    end,
    location = function()
      return { x = x, y = y }
    end,
    getProperty = function(_, property)
      return properties[property] or 0
    end,
    setProperty = function(self, property, value)
      properties[property] = value
      return self
    end,
    copy = function()
      local copied = event(kind, x, y, flags)
      copied:setProperty(USER_DATA, properties[USER_DATA])
      return copied
    end,
  }
end

local function down(x, y, flags)
  return event("down", x, y, flags or { ctrl = true })
end

local function drag(x, y, flags)
  return event("drag", x, y, flags or { ctrl = true })
end

local function up(x, y, flags)
  return event("up", x, y, flags or { ctrl = true })
end

local function fake_window()
  return {
    topLeft = function()
      return { x = 100, y = 50 }
    end,
    isFullScreen = function()
      return false
    end,
    setTopLeft = spy.new(function() end),
  }
end

local function window_element(window)
  return {
    asHSWindow = function()
      return window
    end,
    attributeValue = function() end,
  }
end

local function setup()
  local context = { window = fake_window(), printf = spy.new(function() end) }
  context.element = window_element(context.window)
  context.element_at = spy.new(function()
    return context.element
  end)
  local tap = { start = function() end }
  local hs = {
    printf = context.printf,
    axuielement = { systemElementAtPosition = context.element_at },
    eventtap = {
      event = {
        types = { leftMouseDown = "down", leftMouseDragged = "drag", leftMouseUp = "up" },
        properties = { eventSourceUserData = USER_DATA },
      },
      new = function(types, callback)
        context.types, context.send = types, callback
        return tap
      end,
    },
  }
  assert.are.equal(tap, window_drag.new(hs))
  return context
end

local function assert_passes(context, sent)
  local delete, events = context.send(sent)
  assert.is_false(delete)
  assert.is_nil(events)
end

local function assert_swallows(context, sent)
  local delete, events = context.send(sent)
  assert.is_true(delete)
  assert.is_nil(events)
end

local function assert_reposts(context, sent, expected)
  local delete, events = context.send(sent)
  assert.is_true(delete)
  assert.are.equal(#expected, #events)
  for index, original in ipairs(expected) do
    assert.are.equal(original.kind, events[index].kind)
    assert.are.same(original:location(), events[index]:location())
    assert.are.same(original:getFlags(), events[index]:getFlags())
    assert.are_not.equal(0, events[index]:getProperty(USER_DATA))
  end
  return events
end

describe("hammerspoon window drag", function()
  it("watches left mouse down, drag and up", function()
    assert.are.same({ "down", "drag", "up" }, setup().types)
  end)

  it("keeps the grab offset and resolves the window once at the pressed point", function()
    local context = setup()
    assert_swallows(context, down(130, 70))
    assert.spy(context.element_at).was_not.called()
    assert_swallows(context, drag(140, 80))
    assert_swallows(context, drag(230, 170))
    assert_swallows(context, up(230, 170))

    assert.spy(context.element_at).was.called(1)
    assert.spy(context.element_at).was.called_with { x = 130, y = 70 }
    assert.spy(context.window.setTopLeft).was.called(2)
    assert.spy(context.window.setTopLeft).was.called_with(context.window, { x = 110, y = 60 })
    assert.spy(context.window.setTopLeft).was.called_with(context.window, { x = 200, y = 150 })
    assert_passes(context, drag(300, 300))
  end)

  it("finds the window through the AXWindow attribute of a child element", function()
    local context = setup()
    local parent = window_element(context.window)
    context.element = {
      asHSWindow = function() end,
      attributeValue = function(_, attribute)
        return attribute == "AXWindow" and parent or nil
      end,
    }
    assert_swallows(context, down(130, 70))
    assert_swallows(context, drag(140, 80))
    assert.spy(context.window.setTopLeft).was.called_with(context.window, { x = 110, y = 60 })
  end)

  it("reposts down and up for a click without a drag", function()
    local context = setup()
    local pressed, released = down(130, 70), up(130, 70, {})
    assert_swallows(context, pressed)
    local events = assert_reposts(context, released, { pressed, released })
    assert_passes(context, events[1])
    assert_passes(context, events[2])
    assert_passes(context, up(130, 70))
  end)

  it("treats jitter within the threshold as a click", function()
    local context = setup()
    local pressed, released = down(130, 70), up(132, 72)
    assert_swallows(context, pressed)
    assert_swallows(context, drag(134, 70))
    assert_swallows(context, drag(132, 72))
    assert_reposts(context, released, { pressed, released })
    assert.spy(context.element_at).was_not.called()
  end)

  for name, flags in pairs {
    ["no modifiers"] = {},
    ["cmd"] = { ctrl = true, cmd = true },
    ["alt"] = { ctrl = true, alt = true },
    ["shift"] = { ctrl = true, shift = true },
  } do
    it("passes a press with " .. name .. " through", function()
      local context = setup()
      assert_passes(context, down(130, 70, flags))
      assert_passes(context, drag(200, 100, flags))
      assert_passes(context, up(200, 100, flags))
      assert.spy(context.element_at).was_not.called()
    end)
  end

  it("ignores marked events without disturbing the current press", function()
    local context = setup()
    local pressed, released = down(130, 70), up(130, 70)
    assert_swallows(context, pressed)
    local marked = down(0, 0, {})
    marked:setProperty(USER_DATA, 0x77647261)
    assert_passes(context, marked)
    assert_reposts(context, released, { pressed, released })
  end)

  local releases = {
    ["there is no element"] = function(context)
      context.element = nil
    end,
    ["the element has no window"] = function(context)
      context.element = window_element(nil)
    end,
    ["the window is fullscreen"] = function(context)
      context.window.isFullScreen = function()
        return true
      end
    end,
    ["the accessibility lookup fails"] = function(context)
      context.element = {
        asHSWindow = function()
          error "accessibility unavailable"
        end,
      }
    end,
    ["the window has no position"] = function(context)
      context.window.topLeft = function() end
    end,
  }

  for name, arrange in pairs(releases) do
    it("releases the press in order when " .. name, function()
      local context = setup()
      arrange(context)
      local pressed, moved = down(130, 70), drag(140, 80)
      assert_swallows(context, pressed)
      assert_reposts(context, moved, { pressed, moved })
      assert_passes(context, drag(150, 90))
      assert_passes(context, up(150, 90))
      assert.spy(context.window.setTopLeft).was_not.called()
    end)
  end

  it("releases the press when ctrl is let go before the drag starts", function()
    local context = setup()
    local pressed, moved = down(130, 70), drag(140, 80, {})
    assert_swallows(context, pressed)
    local delete, events = context.send(moved)
    assert.is_true(delete)
    assert.are.equal(2, #events)
    assert.are.equal("down", events[1].kind)
    assert.are.same({ x = 130, y = 70 }, events[1]:location())
    assert.are.same({}, events[1]:getFlags())
    assert.are.equal("drag", events[2].kind)
    assert_passes(context, events[1])
    assert_passes(context, events[2])
    assert_passes(context, up(140, 80, {}))
    assert.spy(context.element_at).was_not.called()
  end)

  it("keeps moving after ctrl is released", function()
    local context = setup()
    assert_swallows(context, down(130, 70))
    assert_swallows(context, drag(140, 80))
    assert_swallows(context, drag(150, 90, {}))
    assert.spy(context.window.setTopLeft).was.called_with(context.window, { x = 120, y = 70 })
    assert_swallows(context, up(150, 90, {}))
  end)

  it("keeps swallowing the drag when moving the window fails", function()
    local context = setup()
    context.window.setTopLeft = function()
      error "window gone"
    end
    assert_swallows(context, down(130, 70))
    assert_swallows(context, drag(140, 80))
    assert_swallows(context, drag(150, 90))
    assert_swallows(context, up(150, 90))
    assert.spy(context.printf).was.called(2)
  end)

  it("passes an event through when handling it fails", function()
    local context = setup()
    local broken = down(130, 70)
    broken.getFlags = function()
      error "no flags"
    end
    assert_passes(context, broken)
    assert.spy(context.printf).was.called(1)
  end)

  for name, flags in pairs { ["with ctrl"] = { ctrl = true }, ["without ctrl"] = {} } do
    it("resets a drag that missed its mouse up on the next press " .. name, function()
      local context = setup()
      assert_swallows(context, down(130, 70))
      assert_swallows(context, drag(140, 80))
      context.send(down(300, 300, flags))
      context.send(up(300, 300, flags))
      assert_passes(context, drag(400, 400))
      assert.spy(context.window.setTopLeft).was.called(1)
    end)
  end

  it("drops a pending press that missed its mouse up", function()
    local context = setup()
    assert_swallows(context, down(130, 70))
    assert_passes(context, down(300, 300, {}))
    assert_passes(context, up(300, 300, {}))
  end)
end)
