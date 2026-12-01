local M = {}

-- Echo buffer for colored output
local echo_buffer = {}

local function echo(text, hlgroup)
  table.insert(echo_buffer, { text, hlgroup or "Normal" })
end

local function echo_newline()
  table.insert(echo_buffer, { "\n", "Normal" })
end

local function flush_echo()
  vim.api.nvim_echo(echo_buffer, false, {})
  echo_buffer = {}
end

local function echo_header(text)
  echo(string.format("=== %s ===", text), "Title")
  echo_newline()
end

local capability_names = {
  { "textDocumentSync", "sync" },
  { "completionProvider", "completion" },
  { "hoverProvider", "hover" },
  { "signatureHelpProvider", "signature" },
  { "definitionProvider", "definition" },
  { "referencesProvider", "references" },
  { "documentFormattingProvider", "format" },
  { "codeActionProvider", "codeAction" },
}

local function echo_buffer_info(bufnr)
  echo_header "Buffer Information"
  local bufname = vim.api.nvim_buf_get_name(bufnr)
  echo("• File: ", "Normal")
  echo(bufname ~= "" and bufname or "[No Name]", "DiagnosticInfo")
  echo_newline()
  echo("• Filetype: ", "Normal")
  echo(vim.bo.filetype, "DiagnosticInfo")
  echo_newline()
  echo("• Buffer: ", "Normal")
  echo(tostring(bufnr), "DiagnosticInfo")
  echo_newline()
end

local function echo_client_capabilities(client)
  if not client.server_capabilities then return end
  local caps = {}
  for _, capability_spec in ipairs(capability_names) do
    local capability, label = capability_spec[1], capability_spec[2]
    if client.server_capabilities[capability] then table.insert(caps, label) end
  end
  if #caps > 0 then
    echo("    Capabilities: ", "Normal")
    echo(table.concat(caps, ", "), "Normal")
    echo_newline()
  end
end

local function echo_client_status(client)
  local status_icon = client.initialized and "✓" or "○"
  local status_hl = client.initialized and "DiagnosticOk" or "DiagnosticWarn"
  echo(status_icon .. " ", status_hl)
  echo(client.name, "DiagnosticInfo")
  echo(string.format(" (id: %d)", client.id), "Normal")
  echo_newline()
  echo_client_capabilities(client)
end

local function echo_active_clients(bufnr)
  local clients = vim.lsp.get_clients { bufnr = bufnr }
  echo_newline()
  echo_header "Active LSP Clients"
  if #clients == 0 then
    echo("  No LSP clients attached to this buffer", "DiagnosticError")
    echo_newline()
  else
    for _, client in ipairs(clients) do
      echo_client_status(client)
    end
  end
end

local function echo_diagnostics_summary(bufnr)
  echo_newline()
  echo_header "Diagnostics Summary"
  local diagnostic_specs = {
    { vim.diagnostic.severity.ERROR, "  ✗ Errors: ", "DiagnosticError" },
    { vim.diagnostic.severity.WARN, "  ⚠ Warnings: ", "DiagnosticWarn" },
    { vim.diagnostic.severity.INFO, "  ℹ Info: ", "DiagnosticInfo" },
    { vim.diagnostic.severity.HINT, "  💡 Hints: ", "Normal" },
  }

  local has_diagnostics = false
  for _, spec in ipairs(diagnostic_specs) do
    local severity, label, hlgroup = spec[1], spec[2], spec[3]
    local count = #vim.diagnostic.get(bufnr, { severity = severity })
    if count > 0 then
      echo(label, hlgroup)
      echo(tostring(count), hlgroup)
      echo_newline()
      has_diagnostics = true
    end
  end

  if not has_diagnostics then
    echo("  ✓ No diagnostics found", "DiagnosticOk")
    echo_newline()
  end
end

local function echo_all_clients()
  local all_clients = vim.lsp.get_clients()
  echo_newline()
  echo_header "All LSP Clients in Session"
  for _, client in ipairs(all_clients) do
    local attached_buffers = vim.tbl_filter(function(b)
      return vim.lsp.buf_is_attached(b, client.id)
    end, vim.api.nvim_list_bufs())
    echo("• ", "Normal")
    echo(client.name, "DiagnosticInfo")
    echo(string.format(" (buffers: %d)", #attached_buffers), "Normal")
    echo_newline()
  end
end

-- root_markers decide LSP activation now; this only reports whether
-- conform's formatter-selection config is found
local function echo_formatter_config_detection()
  local utils = require "core.utils"
  local config = require "lsp.config"

  echo_newline()
  echo_header "Formatter Config Detection"

  local eslint_files = config.formatters.eslint.config_files
  local eslint_has_files = utils.has_config_files(eslint_files)

  echo("• eslint: ", "Normal")
  echo(eslint_has_files and "found" or "not found", eslint_has_files and "DiagnosticOk" or "DiagnosticError")
  echo_newline()

  local biome_files = config.formatters.biome.config_files
  local biome_has_files = utils.has_config_files(biome_files)
  echo("• biome: ", "Normal")
  if biome_has_files then
    echo("found (may override other formatters)", "DiagnosticWarn")
  else
    echo("not found", "Normal")
  end
  echo_newline()
end

local function echo_tooling_status()
  echo_newline()
  echo_header "Tooling Status"
  local mason_registry = require "mason-registry"
  local eslint_pkg = mason_registry.get_package "eslint-lsp"

  echo("• eslint-lsp: ", "Normal")
  echo(
    eslint_pkg:is_installed() and "✓ installed" or "✗ not installed",
    eslint_pkg:is_installed() and "DiagnosticOk" or "DiagnosticError"
  )
  echo_newline()

  local tsserver_path =
    require("lsp.utils").get_mason_package_path("typescript-language-server", "node_modules/typescript/lib/tsserver.js")
  echo("• ts_ls (typescript-language-server): ", "Normal")
  if tsserver_path then
    echo("using Mason TypeScript (tsserver): ", "DiagnosticOk")
    echo(tsserver_path, "DiagnosticInfo")
  else
    echo("TypeScript not found (install via Mason or workspace node_modules)", "DiagnosticWarn")
  end
  echo_newline()
end

local function echo_toggle(name, disabled)
  echo(name, "Normal")
  echo(disabled and "✗ OFF" or "✓ ON", disabled and "DiagnosticError" or "DiagnosticOk")
  echo_newline()
end

local function echo_available_formatters(format_clients, active)
  if #format_clients == 0 then
    echo("  No formatters available for this buffer", "DiagnosticWarn")
    echo_newline()
    return
  end
  echo("• Available formatters:", "Normal")
  echo_newline()
  for _, client in ipairs(format_clients) do
    local status_icon = active and "✓" or "○"
    local status_hl = active and "DiagnosticOk" or "DiagnosticWarn"
    echo("    " .. status_icon .. " ", status_hl)
    echo(client.name, "DiagnosticInfo")
    echo_newline()
  end
end

local function echo_formatter_priorities(format_clients)
  if #format_clients <= 1 then return end
  local formatters = require("lsp.config").formatters
  echo_newline()
  echo("• Formatter priorities:", "Normal")
  echo_newline()
  for _, client in ipairs(format_clients) do
    local formatter_config = formatters[client.name]
    if formatter_config and formatter_config.formatter_priority then
      echo("    ", "Normal")
      echo(client.name, "DiagnosticInfo")
      echo(string.format(": priority %d", formatter_config.formatter_priority.priority), "Normal")
      echo_newline()
    end
  end
end

local function echo_formatter_status(bufnr)
  echo_newline()
  echo_header "Formatter Status"
  local autoformat = require "lsp.autoformat"
  local format_state = autoformat.state(bufnr)
  local global_format_disabled = format_state.global_disabled
  local buffer_format_disabled = format_state.buffer_disabled

  echo_toggle("• Global formatting: ", global_format_disabled)
  echo_toggle("• Buffer formatting: ", buffer_format_disabled)

  local format_clients = require("lsp.client_utils").get_format_clients(bufnr)
  echo_available_formatters(format_clients, not (global_format_disabled or buffer_format_disabled))
  echo_formatter_priorities(format_clients)

  -- no format-on-save; this gates manual :Format when not forced,
  -- see lsp/formatter.lua
  local autoformat_enabled = not (global_format_disabled or buffer_format_disabled)
  echo_newline()
  echo("• Autoformat gate (:Format): ", "Normal")
  echo(autoformat_enabled and "enabled" or "disabled", autoformat_enabled and "DiagnosticOk" or "DiagnosticWarn")
  echo_newline()
end

local function echo_useful_commands()
  echo_newline()
  echo_header "Useful Commands"
  local commands = {
    { ":LspInfo", "Show detailed LSP information" },
    { ":LspRestart", "Restart LSP servers" },
    { ":LspLog", "View LSP log file" },
    { ":Mason", "Manage LSP installations" },
    { ":LspStartManual <server>", "Manually start a server" },
    { "[d / ]d", "Navigate diagnostics" },
    { "K", "Show hover information" },
    { "gd", "Go to definition" },
    { "gr", "Find references" },
    { "<leader>tf", "Toggle formatting (buffer)" },
    { "<leader>tF", "Toggle formatting (global)" },
  }

  for _, cmd in ipairs(commands) do
    echo("• ", "Normal")
    echo(cmd[1], "DiagnosticInfo")
    echo(" - " .. cmd[2], "Normal")
    echo_newline()
  end
end

function M.check_lsp_status()
  vim.cmd "echo ''"
  echo_buffer = {}

  local bufnr = vim.api.nvim_get_current_buf()
  echo_buffer_info(bufnr)
  echo_active_clients(bufnr)
  echo_diagnostics_summary(bufnr)
  echo_all_clients()
  echo_formatter_config_detection()
  echo_tooling_status()
  echo_formatter_status(bufnr)
  echo_useful_commands()

  flush_echo()
end

-- Manual LSP start function
function M.start_lsp_manually(server_name)
  -- Enable debug logging
  vim.lsp.log.set_level "debug"

  if server_name == "eslint" then
    -- Server config (capabilities/on_attach/settings) comes from lsp.setup's
    -- vim.lsp.config("*", ...) plus nvim/after/lsp/eslint.lua; nothing to rebuild here.
    vim.cmd "LspStart eslint"
    print "Manually started eslint"
  else
    print("Unknown server: " .. server_name)
  end
end

local function echo_client_diagnostic_support(clients)
  echo_newline()
  echo_header "LSP Client Diagnostic Support"
  for _, client in ipairs(clients) do
    echo("• ", "Normal")
    echo(client.name, "DiagnosticInfo")
    echo(": ", "Normal")

    local supports_diag = client.server_capabilities and client.server_capabilities.diagnosticProvider
    if supports_diag then
      echo("supports diagnostics", "DiagnosticOk")
    else
      echo("no diagnostic support", "DiagnosticWarn")
    end
    echo_newline()
  end
end

-- Function to check diagnostic configuration
function M.check_diagnostics()
  vim.cmd "echo ''"
  echo_buffer = {}

  echo_header "Diagnostic Configuration"

  -- Check if diagnostics are enabled
  local diag_config = vim.diagnostic.config() or {}
  echo("• Diagnostics enabled: ", "Normal")
  echo(diag_config.virtual_text and "Yes" or "No", diag_config.virtual_text and "DiagnosticOk" or "DiagnosticError")
  echo_newline()

  -- Check diagnostic handlers
  for _, handler in ipairs {
    { "Virtual text", "virtual_text" },
    { "Signs", "signs" },
    { "Underline", "underline" },
  } do
    echo("• " .. handler[1] .. ": ", "Normal")
    echo(tostring(diag_config[handler[2]] ~= false), "DiagnosticInfo")
    echo_newline()
  end

  -- Check LSP client diagnostic capabilities
  local bufnr = vim.api.nvim_get_current_buf()
  local clients = vim.lsp.get_clients { bufnr = bufnr }

  echo_client_diagnostic_support(clients)

  -- Force refresh diagnostics
  echo_newline()
  echo("Running vim.diagnostic.reset()...", "DiagnosticInfo")
  echo_newline()
  vim.diagnostic.reset()

  echo("Running vim.lsp.buf.document_diagnostics()...", "DiagnosticInfo")
  echo_newline()
  for _, client in ipairs(clients) do
    if client.server_capabilities.diagnosticProvider then vim.lsp.diagnostic.refresh(nil, { client_id = client.id }) end
  end

  flush_echo()
end

-- Function to test formatter
function M.test_formatter()
  vim.cmd "echo ''"
  echo_buffer = {}

  local bufnr = vim.api.nvim_get_current_buf()
  local format_clients = require("lsp.client_utils").get_format_clients(bufnr)

  echo_header "Formatter Test"
  if #format_clients == 0 then
    echo("No formatters available for this buffer", "DiagnosticError")
    echo_newline()
  else
    echo("Available formatters:", "Normal")
    echo_newline()
    for i, client in ipairs(format_clients) do
      echo(string.format("%d. ", i), "Normal")
      echo(client.name, "DiagnosticInfo")
      echo_newline()
    end

    echo_newline()
    echo("Formatting would use: ", "Normal")
    echo(format_clients[1].name, "DiagnosticOk")
    echo_newline()
    echo_newline()
    echo("Run :lua vim.lsp.buf.format() to format the buffer", "Normal")
    echo_newline()
  end

  flush_echo()
end

-- Create user commands
vim.api.nvim_create_user_command("LspDebug", M.check_lsp_status, {})
vim.api.nvim_create_user_command("LspStartManual", function(opts)
  M.start_lsp_manually(opts.args)
end, {
  nargs = 1,
  complete = function()
    return { "eslint" }
  end,
})
vim.api.nvim_create_user_command("LspTestFormatter", M.test_formatter, {})
vim.api.nvim_create_user_command("LspCheckDiagnostics", M.check_diagnostics, {})

return M
