local mic_rules = require "hammerspoon.mic_rules"

local HOME_DISPLAY = "DELL P3425WE"
local BUILT_IN_DISPLAY = "Built-in Retina Display"
local OFFICE_DISPLAY = "DELL S3423DWC"
local OTHER_DISPLAY = "LG HDR 4K"
local INPUTS = {
  "AirPods Pro",
  "Anker PowerConf C200 (2)",
  "USB audio CODEC",
  "USB audio CODEC (2)",
  "Logicool Webcam C930e",
  "MacBook Proのマイク",
}
local OUTPUTS = { "DELL S3423DWC", "MacBook Proのスピーカー", "TX-384Khz Hifi Type-C Audio" }
local AIRPODS_OUTPUTS = { OUTPUTS[1], OUTPUTS[2], "自分の AirPods Pro", OUTPUTS[3] }

describe("hammerspoon mic_rules", function()
  for _, case in ipairs {
    {
      "自宅は会議外に Anker と USB DAC を選ぶ",
      { HOME_DISPLAY .. " (1)" },
      false,
      OUTPUTS,
      2,
      3,
      100,
      true,
    },
    {
      "Zoom 中は自宅の最初の USB を優先する",
      { OFFICE_DISPLAY, HOME_DISPLAY },
      true,
      OUTPUTS,
      3,
      3,
      100,
      true,
    },
    { "会社は画面 1 枚でも会社扱い", { OFFICE_DISPLAY .. " (1)" }, false, OUTPUTS, 5, 1, 0 },
    { "単独は会議中も内蔵入出力を選ぶ", { BUILT_IN_DISPLAY }, true, OUTPUTS, 6, 2, 0 },
    { "他の外部画面では何も選ばない", { BUILT_IN_DISPLAY, OTHER_DISPLAY }, false, OUTPUTS },
    { "自宅で AirPods があれば会議外も USB を選ぶ", { HOME_DISPLAY }, false, AIRPODS_OUTPUTS, 3, 3 },
    {
      "会社で AirPods があればカメラを選ぶ",
      { BUILT_IN_DISPLAY, OFFICE_DISPLAY },
      true,
      AIRPODS_OUTPUTS,
      5,
      3,
    },
    {
      "単独で AirPods があれば内蔵マイクを選ぶ",
      { BUILT_IN_DISPLAY },
      false,
      AIRPODS_OUTPUTS,
      6,
      3,
      75,
    },
    { "他の外部画面では AirPods も選ばない", { BUILT_IN_DISPLAY, OTHER_DISPLAY }, true, AIRPODS_OUTPUTS },
  } do
    local title, screens, zoom, outputs, expected_input, expected_output, expected_volume, expected_unmute =
      table.unpack(case, 1, 8)
    it(title, function()
      local input, output, volume, unmute, input_volume = mic_rules.select_devices(screens, INPUTS, outputs, zoom)
      assert.are.equal(expected_input, input)
      assert.are.equal(expected_output, output)
      assert.are.equal(expected_volume, volume)
      assert.are.equal(expected_unmute, unmute)
      assert.are.equal(expected_input == 3 and 100 or nil, input_volume)
    end)
  end

  it("画面がゼロ枚でも内蔵デバイスの英語名を許容する", function()
    local inputs = { "iPhoneのマイク", "MacBook Pro Microphone" }
    local input, output = mic_rules.select_devices({}, inputs, { "MacBook Pro Speakers" }, false)
    assert.are.equal(2, input)
    assert.are.equal(1, output)
  end)

  it("目的のデバイスがなければ該当する側を選ばない", function()
    local input, output = mic_rules.select_devices({ HOME_DISPLAY }, { INPUTS[3] }, { OUTPUTS[1] }, false)
    assert.is_nil(input)
    assert.is_nil(output)
    local usb, dac, _, _, input_volume = mic_rules.select_devices({ HOME_DISPLAY }, { INPUTS[2] }, { OUTPUTS[1] }, true)
    assert.is_nil(usb)
    assert.is_nil(dac)
    assert.is_nil(input_volume)
    input, output = mic_rules.select_devices({ OFFICE_DISPLAY }, INPUTS, {}, false)
    assert.are.equal(5, input)
    assert.is_nil(output)
  end)

  it("AirPods は入力の候補名を含んでいても出力だけに選ぶ", function()
    local input, output = mic_rules.select_devices({}, { "MacBook Pro Microphone AirPods" }, AIRPODS_OUTPUTS, false)
    assert.is_nil(input)
    assert.are.equal(3, output)
  end)

  describe("Zoom の会議ウィンドウ", function()
    it("複数のウィンドウから会議を検出する", function()
      assert.is_true(mic_rules.has_zoom_meeting { "Zoom Workplace", "Zoom Meeting" })
    end)

    it("メインウィンドウだけなら会議外と判定する", function()
      assert.is_false(mic_rules.has_zoom_meeting { "Zoom Workplace", "Zoom" })
    end)

    it("タイトルのないウィンドウは会議外と判定する", function()
      assert.is_false(mic_rules.has_zoom_meeting { "" })
    end)
  end)
end)
