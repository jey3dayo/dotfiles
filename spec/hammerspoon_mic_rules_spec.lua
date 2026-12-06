local mic_rules = require "hammerspoon.mic_rules"

local HOME_DISPLAY = "DELL P3425WE"
local BUILT_IN_DISPLAY = "Built-in Retina Display"
local OFFICE_DISPLAY = "DELL S3423DWC"

describe("hammerspoon mic_rules", function()
  describe("自宅ディスプレイが接続されている", function()
    it("Zoom 会議外は Anker PowerConf C200 を選ぶ", function()
      local inputs = { "MacBook Proのマイク", "USB audio CODEC", "Anker PowerConf C200" }
      local index = mic_rules.select_input({ BUILT_IN_DISPLAY, HOME_DISPLAY }, inputs, false)
      assert.are.equal("Anker PowerConf C200", inputs[index])
    end)

    it("Zoom 会議中は USB audio CODEC を選ぶ", function()
      local inputs = { "MacBook Proのマイク", "Anker PowerConf C200", "USB audio CODEC" }
      local index = mic_rules.select_input({ BUILT_IN_DISPLAY, HOME_DISPLAY }, inputs, true)
      assert.are.equal("USB audio CODEC", inputs[index])
    end)

    it("内蔵ディスプレイがなくても自宅ルールを適用する", function()
      local inputs = { "Anker PowerConf C200", "USB audio CODEC" }
      assert.are.equal(1, mic_rules.select_input({ HOME_DISPLAY }, inputs, false))
      assert.are.equal(2, mic_rules.select_input({ HOME_DISPLAY }, inputs, true))
    end)

    it("Zoom 会議外に Anker PowerConf C200 がなければ何も選ばない", function()
      local inputs = { "MacBook Proのマイク", "USB audio CODEC" }
      assert.is_nil(mic_rules.select_input({ BUILT_IN_DISPLAY, HOME_DISPLAY }, inputs, false))
    end)

    it("Zoom 会議中に USB audio CODEC がなければ何も選ばない", function()
      local inputs = { "MacBook Proのマイク", "Anker PowerConf C200" }
      assert.is_nil(mic_rules.select_input({ BUILT_IN_DISPLAY, HOME_DISPLAY }, inputs, true))
    end)

    it("会社ディスプレイが同時に接続されていても自宅ルールを優先する", function()
      local inputs = { "MacBook Proのマイク", "USB audio CODEC" }
      local index = mic_rules.select_input({ BUILT_IN_DISPLAY, HOME_DISPLAY, OFFICE_DISPLAY }, inputs, true)
      assert.are.equal("USB audio CODEC", inputs[index])
    end)
  end)

  describe("MacBook 単体（ディスプレイ 1 枚）", function()
    it("Zoom の会議状態に関わらず MacBook Proのマイクを選ぶ", function()
      local inputs = { "USB audio CODEC", "MacBook Proのマイク" }
      assert.are.equal(2, mic_rules.select_input({ BUILT_IN_DISPLAY }, inputs, false))
      assert.are.equal(2, mic_rules.select_input({ BUILT_IN_DISPLAY }, inputs, true))
    end)

    it("英語名の MacBook Pro Microphone も許容する", function()
      local inputs = { "USB audio CODEC", "MacBook Pro Microphone" }
      local index = mic_rules.select_input({ BUILT_IN_DISPLAY }, inputs)
      assert.are.equal("MacBook Pro Microphone", inputs[index])
    end)

    it("MacBook のマイクがなければ何も選ばない", function()
      local inputs = { "USB audio CODEC", "Anker PowerConf C200" }
      assert.is_nil(mic_rules.select_input({ BUILT_IN_DISPLAY }, inputs))
    end)

    it("iPhone のマイクは選ばない", function()
      local inputs = { "iPhoneのマイク" }
      assert.is_nil(mic_rules.select_input({ BUILT_IN_DISPLAY }, inputs))
    end)
  end)

  describe("それ以外の外部ディスプレイ", function()
    it("会社ディスプレイでは Zoom の会議状態に関わらず何も選ばない", function()
      local inputs = { "MacBook Proのマイク", "USB audio CODEC" }
      assert.is_nil(mic_rules.select_input({ BUILT_IN_DISPLAY, OFFICE_DISPLAY }, inputs, false))
      assert.is_nil(mic_rules.select_input({ BUILT_IN_DISPLAY, OFFICE_DISPLAY }, inputs, true))
    end)

    it("外部ディスプレイが複数あっても何も選ばない", function()
      local inputs = { "MacBook Proのマイク", "USB audio CODEC" }
      assert.is_nil(mic_rules.select_input({ BUILT_IN_DISPLAY, OFFICE_DISPLAY, "LG HDR 4K" }, inputs))
    end)
  end)

  describe("デバイス名の照合", function()
    it("接尾辞が付いた名前も部分一致で選ぶ", function()
      local inputs = { "Anker PowerConf C200 (2)", "USB audio CODEC (2)" }
      assert.are.equal(1, mic_rules.select_input({ HOME_DISPLAY }, inputs, false))
      assert.are.equal(2, mic_rules.select_input({ HOME_DISPLAY }, inputs, true))
    end)

    it("適合する候補が複数あれば先頭を選ぶ", function()
      local inputs = { "Aux", "USB audio CODEC", "USB audio CODEC (2)" }
      local index = mic_rules.select_input({ HOME_DISPLAY }, inputs, true)
      assert.are.equal(2, index)
    end)
  end)

  describe("入力デバイスの一覧が空", function()
    it("何も選ばない", function()
      assert.is_nil(mic_rules.select_input({ BUILT_IN_DISPLAY }, {}))
      assert.is_nil(mic_rules.select_input({ HOME_DISPLAY }, {}))
    end)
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
