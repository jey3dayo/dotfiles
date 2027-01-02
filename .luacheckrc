-- .luacheckrc
-- Luacheck configuration for Neovim Lua files

-- Global vim namespace
globals = {
  "vim",
}

-- Read-only globals (for busted testing framework)
read_globals = {
  "describe",
  "it",
  "before_each",
  "after_each",
  "pending",
  "assert",
  "spy",
  "mock",
  "stub",
}

-- Ignore specific warnings
ignore = {
  "211", -- Unused local variable
  "212", -- Unused argument
  "213", -- Unused loop variable
  "631", -- Line is too long
}

-- Exclude directories
exclude_files = {
  ".luarocks/",
  ".git/",
  "result/",
}

files["rex/"] = {
  read_globals = { "rex" },
}

files["hammerspoon/"] = {
  read_globals = { "hs" },
  globals = { "mic_screen_watcher", "mic_caffeinate_watcher", "mic_zoom_window_filter", "mic_zoom_poll_timer", "window_drag_tap" },
}
