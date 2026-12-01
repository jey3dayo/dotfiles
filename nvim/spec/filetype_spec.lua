require "nvim.spec.spec_helper"

describe("filetype overrides", function()
  local captured

  before_each(function()
    captured = nil

    package.loaded["settings.filetype"] = nil

    vim.filetype = {
      add = function(definitions)
        captured = definitions
      end,
    }
  end)

  it("registers specialized yaml filetypes required by lspconfig", function()
    require "settings.filetype"

    assert.is_table(captured)
    assert.is_table(captured.filename)
    assert.are.equal("yaml.docker-compose", captured.filename["docker-compose.yaml"])
    assert.are.equal("yaml.docker-compose", captured.filename["compose.yml"])
    assert.are.equal("yaml.gitlab", captured.filename[".gitlab-ci.yml"])
    assert.are.equal("yaml.helm-values", captured.filename["values.yaml"])
  end)

  it("registers explicit extensions for nonstandard lsp filetypes", function()
    require "settings.filetype"

    assert.is_table(captured)
    assert.is_table(captured.extension)
    assert.are.equal("gotmpl", captured.extension.gotmpl)
  end)
end)
