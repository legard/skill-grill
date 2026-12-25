# Changelog

All notable changes to **Skill Grill** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-24

### Added
- Standalone public release of **Skill Grill** as a zero-build HTML5 game deployed on GitHub Pages (`public/` landing page and `public/play/` game runtime).
- Full **Simplified Chinese (`zh-CN`)** localization alongside **English (`en`, primary)** and **Russian (`ru`)**, with live `EN / 中文 / RU` switching, browser locale auto-detection, CJK font stack, and Chinese measure-word units.
- 3-act **Ship Week** campaign (10 stages with stage dossier, office scenes, and interactive engineering workshops), 5-day branching roguelite mode with **Overtime**, **Daily Grill**, unlockable **Dark Matt · The Rulemaker** boss arena, and the 25-card **Skill Codex**.
- Deterministic game kernel (`public/play/ga-kernel.js`) shared with headless Node.js verification and reference policies (`agents/policy.mjs`).
- Automated verification pipeline: ESLint, standalone `preflight` (syntax, SHA-256 asset manifest, 3-locale i18n parity), 412 unit tests, Playwright E2E suite, GitHub Actions CI, and automatic GitHub Pages deployment.
