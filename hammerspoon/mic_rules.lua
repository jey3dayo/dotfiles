local M = {}

M.HOME_DISPLAY_NAME = "DELL P3425WE"
M.ANKER_MIC_PATTERNS = { "Anker PowerConf C200" }
M.USB_MIC_PATTERNS = { "USB audio CODEC" }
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

function M.has_zoom_meeting(window_titles)
  for _, title in ipairs(window_titles) do
    local normalized = title:lower()
    if normalized:find "^zoom meeting%f[%W]" or normalized:find "^zoom ミーティング" then return true end
  end
  return false
end

function M.select_input(screen_names, input_names, in_zoom_meeting)
  local home = has_home_display(screen_names)
  if not home and #screen_names > 1 then return nil end

  local patterns = M.LAPTOP_MIC_PATTERNS
  if home then patterns = in_zoom_meeting and M.USB_MIC_PATTERNS or M.ANKER_MIC_PATTERNS end
  for index, name in ipairs(input_names) do
    if matches_any(name, patterns) then return index end
  end
  return nil
end

return M
