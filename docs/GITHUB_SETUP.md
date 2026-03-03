# GitHub Repository Setup

## 1) Create and link remote
From `C:\Users\lanny\Projects\RokidPDFReader`:

```powershell
git init
git add .
git commit -m "chore: initial repository baseline"
git branch -M main
git remote add origin https://github.com/<your-user>/<your-repo>.git
git push -u origin main
```

If the repo already exists locally, skip `git init` and just add/set remote:

```powershell
git remote remove origin 2>$null
git remote add origin https://github.com/<your-user>/<your-repo>.git
git push -u origin main
```

## 2) Branch protection (main)
GitHub -> Settings -> Branches -> Add rule for `main`:
- Require a pull request before merging
- Require approvals: 1+
- Dismiss stale approvals when new commits are pushed
- Require status checks to pass
  - `CI / web`
  - `CodeQL / Analyze`
- Require conversation resolution before merging
- Require linear history
- Do not allow force pushes
- Do not allow deletions

Optional via CLI (after `gh auth login`):

```powershell
.\scripts\apply-github-settings.ps1 -Owner <your-user-or-org> -Repo <your-repo>
```

## 3) Security settings
GitHub -> Settings -> Security & analysis:
- Dependency graph: On
- Dependabot alerts: On
- Dependabot security updates: On
- Secret scanning: On
- Secret scanning push protection: On
- Code scanning default setup: Enable (CodeQL workflow already included)

## 4) OpenSSF Scorecard badge
After first Scorecard run, add this badge URL to README (replace owner/repo):

```md
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/<owner>/<repo>/badge)](https://securityscorecards.dev/viewer/?uri=github.com/<owner>/<repo>)
```