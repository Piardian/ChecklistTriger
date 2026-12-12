param(
  [Parameter(Mandatory = $true)]
  [string]$DatasetZip
)

$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$expectedBranch = "research/xauusd-four-arm-filter-ablation-v1"

Push-Location $repoRoot
try {
  $branch = (& git branch --show-current).Trim()
  if ($LASTEXITCODE -ne 0) { throw "Git branch could not be read." }
  if ($branch -ne $expectedBranch) {
    throw "Wrong branch: '$branch'. Checkout '$expectedBranch' before running."
  }

  $zipPath = (Resolve-Path $DatasetZip).Path
  $staging = Join-Path $env:TEMP ("xauusd-oos-" + [guid]::NewGuid().ToString("N"))
  New-Item -ItemType Directory -Path $staging | Out-Null
  try {
    Expand-Archive -LiteralPath $zipPath -DestinationPath $staging -Force
    foreach ($name in @("source_manifest.json", "XAUUSD_15m.json", "XAUUSD_1h.json", "XAUUSD_4h.json")) {
      if (-not (Test-Path (Join-Path $staging $name))) {
        throw "Dataset ZIP is missing required file: $name"
      }
    }

    $inputDir = Join-Path $repoRoot "xauusd_oos"
    if (Test-Path $inputDir) {
      $backup = Join-Path $repoRoot ("xauusd_oos_backup_" + (Get-Date -Format "yyyyMMdd_HHmmss"))
      Move-Item -LiteralPath $inputDir -Destination $backup
      Write-Host "Existing xauusd_oos moved to: $backup"
    }
    Move-Item -LiteralPath $staging -Destination $inputDir

    if (-not (Test-Path (Join-Path $repoRoot "node_modules\.bin\ts-node.cmd"))) {
      Write-Host "Installing locked project dependencies..."
      & npm ci
      if ($LASTEXITCODE -ne 0) { throw "npm ci failed." }
    }

    $env:GIT_COMMIT = (& git rev-parse HEAD).Trim()
    Write-Host "Running frozen four-arm XAUUSD filter-ablation replay..."
    & npx --no-install ts-node research/oos_xauusd/run_signal_replay.ts
    if ($LASTEXITCODE -ne 0) { throw "XAUUSD replay failed with exit code $LASTEXITCODE." }

    $outputDir = Join-Path $inputDir "replay_run"
    $reportPath = Join-Path $outputDir "xauusd_signal_replay_report.json"
    $snapshotPath = Join-Path $outputDir "xauusd_candidate_feature_snapshots.json"
    foreach ($path in @($reportPath, $snapshotPath)) {
      if (-not (Test-Path $path)) { throw "Expected output was not created: $path" }
    }

    $report = Get-Content -LiteralPath $reportPath -Raw | ConvertFrom-Json
    $snapshots = Get-Content -LiteralPath $snapshotPath -Raw | ConvertFrom-Json
    Write-Host ""
    Write-Host "FROZEN FOUR-ARM XAUUSD FILTER ABLATION REPLAY COMPLETED"
    Write-Host ("Commit: " + $env:GIT_COMMIT)
    Write-Host ("Baseline candidates: " + $report.arms[0].summary.candidates)
    Write-Host ("Risk-only bypass candidates: " + $report.arms[1].summary.candidates)
    Write-Host ("Inducement-only bypass candidates: " + $report.arms[2].summary.candidates)
    Write-Host ("Joint-bypass candidates: " + $report.arms[3].summary.candidates)
    Write-Host ("Baseline closed trades: " + $report.arms[0].summary.closed)
    Write-Host ("Risk-only bypass closed trades: " + $report.arms[1].summary.closed)
    Write-Host ("Inducement-only bypass closed trades: " + $report.arms[2].summary.closed)
    Write-Host ("Joint-bypass closed trades: " + $report.arms[3].summary.closed)
    Write-Host ("Total net-R contrasts: " + ($report.comparison.totalNetRContrasts | ConvertTo-Json -Compress))
    Write-Host ("Snapshots: " + $snapshots.featureSnapshotAudit.snapshotCount)
    Write-Host ("All snapshots versioned: " + $snapshots.featureSnapshotAudit.allSnapshotsVersioned)
    Write-Host ("Report: " + $reportPath)
    Write-Host ("Feature snapshots: " + $snapshotPath)
  }
  finally {
    if (Test-Path $staging) { Remove-Item -LiteralPath $staging -Recurse -Force }
  }
}
finally {
  Pop-Location
}
