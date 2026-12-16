local M = {}

local HOME_DISPLAY_PATTERNS = { "DELL P3425WE" }
local OFFICE_DISPLAY_PATTERNS = { "DELL S3423DWC" }
local ANKER_MIC_PATTERNS = { "Anker PowerConf C200" }
local USB_MIC_PATTERNS = { "USB audio CODEC" }
local OFFICE_MIC_PATTERNS = { "Logicool Webcam C930e" }
local LAPTOP_MIC_PATTERNS = { "MacBook Proのマイク", "MacBook Pro Microphone" }
local LAPTOP_OUTPUT_PATTERNS = { "MacBook Proのスピーカー", "MacBook Pro Speakers" }
local AIRPODS_NAME = "AirPods"
local AIRPODS_PATTERNS = { AIRPODS_NAME }

M.HOME_OUTPUT_PATTERNS = { "TX-384Khz Hifi Type-C Audio" }

local function find_index(names, patterns, excluded_fragment)
  for index, name in ipairs(names) do
    if not excluded_fragment or not name:find(excluded_fragment, 1, true) then
      for _, pattern in ipairs(patterns) do
        if name:find(pattern, 1, true) then return index end
      end
    end
  end
  return nil
end

function M.has_zoom_meeting(window_titles)
  for _, title in ipairs(window_titles) do
    local normalized = title:lower()
    if normalized:find "^zoom meeting%f[%W]" or normalized:find "^zoom ミーティング" then return true end
  end
  return false
end

function M.select_devices(screen_names, input_names, output_names, in_zoom_meeting)
  local airpods = find_index(output_names, AIRPODS_PATTERNS)
  local input_patterns, output_patterns
  local volume_percent, unmute
  if find_index(screen_names, HOME_DISPLAY_PATTERNS) then
    input_patterns = (airpods or in_zoom_meeting) and USB_MIC_PATTERNS or ANKER_MIC_PATTERNS
    output_patterns = M.HOME_OUTPUT_PATTERNS
    if not airpods then
      volume_percent, unmute = 100, true
    end
  elseif find_index(screen_names, OFFICE_DISPLAY_PATTERNS) then
    input_patterns, output_patterns = OFFICE_MIC_PATTERNS, OFFICE_DISPLAY_PATTERNS
    if not airpods then volume_percent = 0 end
  elseif #screen_names <= 1 then
    input_patterns, output_patterns = LAPTOP_MIC_PATTERNS, LAPTOP_OUTPUT_PATTERNS
    volume_percent = airpods and 75 or 0
  else
    return nil, nil, nil
  end

  local input_index = find_index(input_names, input_patterns, AIRPODS_NAME)
  local output_index = airpods or find_index(output_names, output_patterns)
  local input_volume_percent = input_index and input_patterns == USB_MIC_PATTERNS and 100 or nil
  return input_index, output_index, volume_percent, output_index and unmute, input_volume_percent
end

return M
