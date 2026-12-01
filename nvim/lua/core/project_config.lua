local config_file = vim.fn.findfile("nvim.config.lua", ";")
if type(config_file) == "string" and config_file ~= "" then dofile(config_file) end
