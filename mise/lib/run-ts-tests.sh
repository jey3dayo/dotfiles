#!/usr/bin/env bash

set -euo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd -- "${script_dir}/../.." && pwd)"
cd "${repo_root}"

QUIET=${QUIET:-0}

# bun:test compatible test files.
search_roots=()
if [[ -d "scripts" ]]; then
  search_roots+=("scripts")
fi
if [[ -d "bin" ]]; then
  search_roots+=("bin")
fi

test_files=()
if ((${#search_roots[@]} > 0)); then
  test_file_list=$(mktemp "${TMPDIR:-/tmp}/dotfiles-ts-tests.XXXXXX")
  trap 'rm -f -- "$test_file_list"' EXIT

  fd --type f --print0 --glob "*.test.ts" "${search_roots[@]}" | sort -zu >"$test_file_list" || {
    status=$?
    echo "Failed to discover bun test suites." >&2
    exit "$status"
  }

  while IFS= read -r -d '' file; do
    test_files+=("./${file#./}")
  done <"$test_file_list"
fi

if ((${#test_files[@]} > 0)); then
  echo "Running bun test suites (${#test_files[@]} files)..."
  if [[ "$QUIET" == "1" ]]; then
    if output=$(bun test --parallel --timeout=60000 "${test_files[@]}" 2>&1); then
      echo "✅ bun tests passed (${#test_files[@]} files)"
    else
      echo "$output"
      exit 1
    fi
  else
    bun test --parallel --timeout=60000 "${test_files[@]}"
  fi
else
  echo "No bun test suites found."
fi
