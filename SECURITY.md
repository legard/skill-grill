# Security Policy

## Supported Versions

Only the latest release on `main` (deployed to GitHub Pages) receives security fixes:

| Version | Supported |
|---|---|
| `1.x` (`main`) | Yes |
| `< 1.0` | No |

## Scope

Skill Grill is a static client-side HTML5 game deployed from `public/` to GitHub Pages with no backend server, user accounts, or remote telemetry. All game state is stored locally in the browser (`localStorage`).

### In Scope
- Client-side XSS, HTML injection, or Content Security Policy (CSP) bypasses in `public/`
- Unsafe URL query / `?challenge=` duel payload parsing or prototype pollution
- Unsafe handling of `localStorage` data rendered into the DOM (relevant on shared `*.github.io` origins)
- Local dev server path traversal or symlink escape (`scripts/dev-server.mjs`)
- Supply-chain, GitHub Actions workflow permission, or asset manifest SHA-256 verification flaws

### Out of Scope
- Editing your own `localStorage` state or using browser DevTools to alter local scores/unlocks
- Gameplay balance, scoring, or strategy issues without a security impact (please open a normal bug report)
- Availability or infrastructure issues on GitHub Pages itself

## Reporting a Vulnerability

If you discover a security issue:

1. **Do not** open a public GitHub issue.
2. Submit a private report using GitHub **Private Vulnerability Reporting** via the repository's **Security** tab (`Security → Advisories → Report a vulnerability`).
3. If Private Vulnerability Reporting is temporarily unavailable, contact the repository maintainer privately via the contact details listed on the [`@legard`](https://github.com/legard) GitHub profile.
4. Include reproduction steps, affected URL parameters or files, and impact assessment.

We aim to acknowledge reports within 7 days and coordinate a fix before public disclosure.
