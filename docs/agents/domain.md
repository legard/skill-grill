# Domain Docs

How engineering skills consume Skill Grill's domain documentation when exploring the codebase.

## Before exploring, read these

- **`test/fixtures/glossary.json`** — canonical 45-concept trilingual (`en` / `zh` / `ru`) domain glossary enforced by preflight
- **`docs/ARCHITECTURE.md`** & **`docs/LOCALIZATION.md`** — runtime module layout, deterministic zero-DOM core boundaries, and localization contract
- **`GLOSSARY.md`** (if present at the repo root) and **`docs/adr/`** (if present) for architecture decision records

If optional `GLOSSARY.md` or `docs/adr/` files do not exist yet, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill creates them lazily when new terms or architectural decisions are formalized.

## File structure

Single-context repo:

```text
/
├── AGENTS.md
├── test/fixtures/glossary.json
├── docs/
│   ├── ARCHITECTURE.md
│   ├── LOCALIZATION.md
│   └── adr/
│       └── 0001-deterministic-zero-dom-kernel.md   (example)
└── public/
    └── play/
        ├── domain-core.js
        ├── rules.js
        ├── run.js
        ├── daily.js
        └── duels.js
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, refactor proposal, copy update, or test name), use the canonical term from `test/fixtures/glossary.json` (and `GLOSSARY.md` if present): e.g., **Context Stack**, **Repo Files**, **Dumb Zone**, **Tactical Tornado**, **Ship Week**, **Free Run**, **Daily Grill**, **Skill Codex**. Do not drift to synonyms listed under `avoid`.

## Flag ADR conflicts

If a proposal contradicts an existing ADR in `docs/adr/`, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0001 (deterministic zero-DOM kernel), but worth reopening because…_
