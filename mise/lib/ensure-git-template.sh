#!/bin/sh
set -eu

git_dir=$(CDPATH='' cd "$(dirname "$0")/../../git" && pwd -P)
hook=$git_dir/hooks/post-checkout
link=$git_dir/template/hooks/post-checkout

if [ ! -f "$hook" ] || [ ! -x "$hook" ]; then
  echo "Missing or non-executable Git hook: $hook" >&2
  exit 1
fi

for dir in "$git_dir/template" "$git_dir/template/hooks"; do
  if [ -L "$dir" ]; then
    echo "Refusing to write through symlink: $dir" >&2
    exit 1
  fi
done

mkdir -p "$git_dir/template/hooks"
if [ -L "$link" ]; then
  [ "$(readlink "$link")" = "$hook" ] && exit 0
  ln -sfn "$hook" "$link"
elif [ -e "$link" ]; then
  echo "Keeping existing Git hook: $link" >&2
else
  ln -s "$hook" "$link"
fi
