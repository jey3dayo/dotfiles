local M = {}

-- Module cache to avoid redundant require calls
local _cache = {}
local _failed_cache = {}

-- Safe require with caching
function M.safe_require(module_name)
  -- Return cached result if available
  if _cache[module_name] ~= nil then return _cache[module_name] end

  -- Return nil if previously failed
  if _failed_cache[module_name] then return nil end

  -- Try to require the module
  local ok, result = pcall(require, module_name)

  if ok then
    _cache[module_name] = result
    return result
  else
    _failed_cache[module_name] = true
    return nil
  end
end

-- Preload commonly used modules
function M.preload_common()
  local common_modules = {
    "core.utils",
    "core.filetypes",
    "lsp.config",
    "lsp.utils",
    "lsp.client_utils",
  }

  for _, module in ipairs(common_modules) do
    M.safe_require(module)
  end
end

return M
