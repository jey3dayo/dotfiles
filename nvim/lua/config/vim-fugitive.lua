-- Direct <C-g> keymaps without [git] prefix
vim.keymap.set("n", "<C-g><C-g>", "<cmd>DiffviewOpen<CR>", { desc = "DiffviewOpen" })

-- Git status (moved from ,G)
vim.keymap.set("n", "<C-g>s", function()
  local pick_ok = pcall(require, "mini.pick")
  local extra_ok, mini_extra = pcall(require, "mini.extra")
  if pick_ok and extra_ok then
    mini_extra.pickers.git_files()
  else
    vim.cmd "Git"
  end
end, { desc = "Git status" })

vim.keymap.set("n", "<C-g>b", "<cmd>Git blame<CR>", { desc = "Git blame" })
vim.keymap.set("n", "<C-g>d", "<cmd>Gdiffsplit<CR>", { desc = "Git diff split (current file)" })
vim.keymap.set("n", "<C-g>D", "<cmd>DiffviewOpen<CR>", { desc = "Diffview open (全体)" })

local function hunk_action(action, needs_hunks)
  return function()
    local ok, gitsigns = pcall(require, "gitsigns")
    if not ok then
      vim.notify("GitSigns not loaded", vim.log.levels.WARN)
      return
    end

    if needs_hunks and (not gitsigns.get_hunks() or #gitsigns.get_hunks() == 0) then
      vim.notify("No hunks found in current buffer", vim.log.levels.INFO)
      return
    end

    gitsigns[action]()
  end
end

vim.keymap.set("n", "<C-g>h", hunk_action("stage_hunk", true), { desc = "Stage current hunk" })
vim.keymap.set("n", "<C-g>r", hunk_action("reset_hunk", true), { desc = "Reset current hunk" })
vim.keymap.set("n", "<C-g>x", "<cmd>DiffviewClose<CR>", { desc = "Close diff" })
vim.keymap.set("n", "<C-g>n", hunk_action("next_hunk", false), { desc = "Next hunk" })
vim.keymap.set("n", "<C-g>p", hunk_action("prev_hunk", false), { desc = "Previous hunk" })
