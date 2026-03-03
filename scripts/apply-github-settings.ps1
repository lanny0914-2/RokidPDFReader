param(
  [Parameter(Mandatory = $true)]
  [string]$Owner,

  [Parameter(Mandatory = $true)]
  [string]$Repo
)

# Requires: gh auth login with repo admin permissions.
$repoSlug = "$Owner/$Repo"

$protection = @'
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["web", "Analyze"]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "dismiss_stale_reviews": true,
    "require_code_owner_reviews": true,
    "required_approving_review_count": 1
  },
  "restrictions": null,
  "required_linear_history": true,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "block_creations": false,
  "required_conversation_resolution": true,
  "lock_branch": false,
  "allow_fork_syncing": true
}
'@

$protection | gh api --method PUT "repos/$repoSlug/branches/main/protection" --input -
gh api --method PUT "repos/$repoSlug/vulnerability-alerts" -H "Accept: application/vnd.github+json"

Write-Host "Applied baseline settings to $repoSlug"