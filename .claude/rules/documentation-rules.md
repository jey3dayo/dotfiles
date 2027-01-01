---
paths:
  - "docs/**/*.md"
  - "README.md"
  - "CLAUDE.md"
---

# Documentation Rules

Sources: docs/documentation.md.

## Metadata

- Follow the [metadata rules](../../docs/documentation.md#メタデータ規約) for OKF fields, tags, and index pages. Keep document metadata in YAML frontmatter only. Remove legacy metadata blocks from the body when frontmatter is present.

## Rule authoring

- Keep `.claude/rules/**/*.md` compact
- When a rule is derived from `docs/`, keep `source:` or `Sources:` aligned with that canonical file
- Store long procedures, examples, tables, and histories in `docs/`, not in rules

## Update workflow

- Follow the [update order and Markdown checks](../../docs/documentation.md#更新ルール). Refresh `timestamp` and keep links consistent.
- Avoid bold-only headings and labels; see [Documentation Governance](../../docs/documentation.md).
- Search for duplicate text before adding new prose

## Size guidance

- Target <=500 lines per doc; warn at 1000, mandatory split plan at 2000.

## Duplication control

- Keep only the reasons for tool version pins in docs; see the [version policy](../../docs/documentation.md#更新ルール).

## Frontmatter note

- Use YAML frontmatter with `paths` as a list in rule files
- Keep brace globs quoted
