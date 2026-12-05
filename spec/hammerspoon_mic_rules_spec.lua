local mic_rules = require "hammerspoon.mic_rules"

local HOME_DISPLAY = "DELL P3425WE"
local BUILT_IN_DISPLAY = "Built-in Retina Display"
local OFFICE_DISPLAY = "DELL S3423DWC"

describe("hammerspoon mic_rules", function()
  describe("自宅ディスプレイが接続されている", function()
    it("USB audio CODEC を選ぶ", function()
      local inputs = { "MacBook Proのマイク", "USB audio CODEC", "Anker PowerConf C200" }
      local index = mic_rules.select_input({ BUILT_IN_DISPLAY, HOME_DISPLAY }, inputs)
      assert.are.equal("USB audio CODEC", inputs[index])
    end)

    it("内蔵ディスプレイがなくても USB audio CODEC を選ぶ", function()
      local inputs = { "MacBook Proのマイク", "USB audio CODEC" }
      local index = mic_rules.select_input({ HOME_DISPLAY }, inputs)
      assert.are.equal("USB audio CODEC", inputs[index])
    end)

    it("USB audio CODEC がなければ何も選ばない", function()
      local inputs = { "MacBook Proのマイク", "Anker PowerConf C200" }
      assert.is_nil(mic_rules.select_input({ BUILT_IN_DISPLAY, HOME_DISPLAY }, inputs))
    end)

    it("会社ディスプレイが同時に接続されていても自宅ルールを優先する", function()
      local inputs = { "MacBook Proのマイク", "USB audio CODEC" }
      local index = mic_rules.select_input({ BUILT_IN_DISPLAY, HOME_DISPLAY, OFFICE_DISPLAY }, inputs)
      assert.are.equal("USB audio CODEC", inputs[index])
    end)
  end)

  describe("MacBook 単体（ディスプレイ 1 枚）", function()
    it("MacBook Proのマイク を選ぶ", function()
      local inputs = { "USB audio CODEC", "MacBook Proのマイク" }
      local index = mic_rules.select_input({ BUILT_IN_DISPLAY }, inputs)
      assert.are.equal("MacBook Proのマイク", inputs[index])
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
    it("会社ディスプレイでは何も選ばない", function()
      local inputs = { "MacBook Proのマイク", "USB audio CODEC" }
      assert.is_nil(mic_rules.select_input({ BUILT_IN_DISPLAY, OFFICE_DISPLAY }, inputs))
    end)

    it("外部ディスプレイが複数あっても何も選ばない", function()
      local inputs = { "MacBook Proのマイク", "USB audio CODEC" }
      assert.is_nil(mic_rules.select_input({ BUILT_IN_DISPLAY, OFFICE_DISPLAY, "LG HDR 4K" }, inputs))
    end)
  end)

  describe("デバイス名の照合", function()
    it("接尾辞が付いた名前も部分一致で選ぶ", function()
      local inputs = { "USB audio CODEC (2)" }
      local index = mic_rules.select_input({ HOME_DISPLAY }, inputs)
      assert.are.equal(1, index)
    end)

    it("適合する候補が複数あれば先頭を選ぶ", function()
      local inputs = { "Aux", "USB audio CODEC", "USB audio CODEC (2)" }
      local index = mic_rules.select_input({ HOME_DISPLAY }, inputs)
      assert.are.equal(2, index)
    end)
  end)

  describe("入力デバイスの一覧が空", function()
    it("何も選ばない", function()
      assert.is_nil(mic_rules.select_input({ BUILT_IN_DISPLAY }, {}))
      assert.is_nil(mic_rules.select_input({ HOME_DISPLAY }, {}))
    end)
  end)
end)
