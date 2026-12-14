local ok = pcall(function()
  require("pack").load "0x96f.nvim"
  require("0x96f").setup()
  vim.cmd.colorscheme "0x96f"
end)

if not ok then
  vim.cmd "colorscheme default"
  vim.cmd "set background=dark"
  return
end

local highlights = {
  "Normal ctermbg=NONE guibg=NONE",
  "NonText ctermbg=NONE guibg=NONE",
  "SpecialKey ctermbg=NONE guibg=NONE",
  "EndOfBuffer ctermbg=NONE guibg=NONE",
  "SignColumn ctermbg=NONE guibg=NONE",
  "NormalNC ctermbg=NONE guibg=NONE",
  "NvimTreeNormal ctermbg=NONE guibg=NONE",
  "MsgArea ctermbg=NONE guibg=NONE",
  -- MiniPick's default MatchCurrent links to CursorLine, whose bg is
  -- nearly identical to the background and hard to see; brighten it.
  "MiniPickMatchCurrent guibg=#4a454a guifg=#fcfcfc gui=bold",
}

for _, hl in ipairs(highlights) do
  pcall(vim.cmd, "highlight " .. hl)
end
