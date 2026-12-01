return {
  settings = {
    gopls = {
      analyses = { unusedparams = true },
      staticcheck = true,
      gofumpt = true,
    },
  },

  -- No custom root_dir: the bundled one is go.work/go.mod/.git aware. Beware
  -- that vim.uri_from_bufnr() returns "file:///..." for normal files, so a
  -- "^%a+://" guard here would skip every buffer and disable gopls.

  on_attach = function(client, bufnr)
    local opts = { noremap = true, silent = true, buffer = bufnr }
    local function jump_diagnostic(count)
      vim.diagnostic.jump {
        count = count,
        on_jump = function(_, local_bufnr)
          vim.diagnostic.open_float { bufnr = local_bufnr, scope = "cursor", focus = false }
        end,
      }
    end

    vim.keymap.set("n", "gd", vim.lsp.buf.definition, opts)
    vim.keymap.set("n", "K", require("lsp.ui").hover, opts)
    vim.keymap.set("n", "gi", vim.lsp.buf.implementation, opts)
    vim.keymap.set("n", "<leader>ca", vim.lsp.buf.code_action, opts)
    vim.keymap.set("n", "<leader>rn", vim.lsp.buf.rename, opts)
    vim.keymap.set("n", "gr", vim.lsp.buf.references, opts)
    vim.keymap.set("n", "[d", function()
      jump_diagnostic(-1)
    end, opts)
    vim.keymap.set("n", "]d", function()
      jump_diagnostic(1)
    end, opts)
    vim.keymap.set("n", "<leader>f", function()
      vim.lsp.buf.format { async = true }
    end, opts)
  end,
}
