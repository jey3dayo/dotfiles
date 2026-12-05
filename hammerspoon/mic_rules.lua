local M = {}

M.HOME_DISPLAY_NAME = "DELL P3425WE"
M.HOME_MIC_PATTERNS = { "USB audio CODEC" }
M.LAPTOP_MIC_PATTERNS = { "MacBook Proのマイク", "MacBook Pro Microphone" }

local function matches_any(name, patterns)
  for _, pattern in ipairs(patterns) do
    if name == pattern or name:find(pattern, 1, true) then return true end
  end
  return false
end

local function has_home_display(screen_names)
  for _, name in ipairs(screen_names) do
    if name:find(M.HOME_DISPLAY_NAME, 1, true) then return true end
  end
  return false
end

function M.select_input(screen_names, input_names)
  local home = has_home_display(screen_names)
  if not home and #screen_names > 1 then return nil end

  local patterns = home and M.HOME_MIC_PATTERNS or M.LAPTOP_MIC_PATTERNS
  for index, name in ipairs(input_names) do
    if matches_any(name, patterns) then return index end
  end
  return nil
end

return M
