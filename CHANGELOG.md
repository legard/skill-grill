# Changelog

All notable changes to **Skill Grill** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-24

### Added
- Standalone public open-source release of **Skill Grill** as a zero-build HTML5 static application under `public/`.
- Full **Simplified Chinese (`zh-CN`)** localization alongside **English (`en`, primary)** and **Russian (`ru`)**, with 3-way `EN / 中文 / RU` language switching, browser locale auto-detection, CJK font stack, and Chinese measure-word pluralization.
- 3-act **Ship Week** campaign (10 stages with 2-tab Project Brief dossier and office scenes), 5-day branching **Free Run** with **Overtime**, **Daily Grill**, secret **Dark Matt · The Rulemaker** boss arena, and 25-card **Skill Codex**.
- Deterministic game kernel (`public/ga-kernel.js`) with headless solver and reference policies (`agents/policy.mjs`).
- Automated quality pipeline: ESLint flat config, standalone `preflight` (syntax, JSON, asset SHA-256, 3-locale i18n parity & placeholder validation), 400+ deterministic unit tests, Playwright E2E suite, GitHub Actions CI, and automatic GitHub Pages deployment.
- Complete open-source documentation (`README.md`, `README.zh-CN.md`, `README.ru.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `LICENSE`, and `docs/`).
