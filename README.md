# Rokid PDF Reader

A lightweight PDF reader app for Rokid AR glasses, packaged as an Android APK.

[![CI](https://github.com/<owner>/<repo>/actions/workflows/ci.yml/badge.svg)](https://github.com/<owner>/<repo>/actions/workflows/ci.yml)
[![CodeQL](https://github.com/<owner>/<repo>/actions/workflows/codeql.yml/badge.svg)](https://github.com/<owner>/<repo>/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/<owner>/<repo>/badge)](https://securityscorecards.dev/viewer/?uri=github.com/<owner>/<repo>)

Replace `<owner>/<repo>` after creating your GitHub repository.

## Why this exists
Rokid users need a stable, controller-friendly PDF experience on-device. This project focuses on practical reading performance on constrained hardware:
- Native-backed PDF page rendering
- Directory browsing for local PDF files
- Zoom controls with stability guardrails for heavy pages
- D-pad/menu navigation suitable for AR device interaction

## Repository layout
- `app/rokid-pdf-reader/`: Vite + TypeScript + Capacitor app source
- `app/rokid-pdf-reader/android/`: Android project generated for APK builds
- `.github/workflows/`: CI, CodeQL, and OpenSSF Scorecard automation
- `.github/ISSUE_TEMPLATE/`: issue forms
- `.github/pull_request_template.md`: PR quality checklist
- `docs/GITHUB_SETUP.md`: branch protection and security setup checklist

## Local development
Prerequisites:
- Node.js 20+
- npm 10+
- Android Studio + Java 17 (for APK builds)

Install and run:

```powershell
cd app\rokid-pdf-reader
npm ci
npm run dev
```

Quality checks:

```powershell
npm run test
npm run build
```

## Build APK (high level)

```powershell
cd app\rokid-pdf-reader
npm run build
npx cap sync android
cd android
.\gradlew assembleDebug
```

APK output is typically under:
`app/rokid-pdf-reader/android/app/build/outputs/apk/debug/`

## Security and governance
This repository includes:
- `LICENSE` (MIT)
- `SECURITY.md` vulnerability reporting policy
- `CODEOWNERS` for review ownership
- CI checks required for merge
- CodeQL static analysis
- OpenSSF Scorecard workflow for open-source security posture

## GitHub setup
Follow [docs/GITHUB_SETUP.md](docs/GITHUB_SETUP.md) to:
- link your local repo to GitHub
- enable branch protection
- enable security analysis features
- activate Scorecard badge-backed checks

## Status
Current app maturity: MVP with performance tuning for AR hardware.