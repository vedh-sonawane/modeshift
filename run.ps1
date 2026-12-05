# MODESHIFT - one command to launch the whole thing.
# Usage:  powershell -ExecutionPolicy Bypass -File run.ps1
# Starts the FastAPI backend (port 8000) and the Vite frontend (port 5173),
# waits for both, and opens the browser. Ctrl+C in this window stops nothing;
# close the two spawned windows to stop the servers.

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$py = "py"
try { & py -3.12 --version | Out-Null } catch { $py = "python" }

Write-Host "MODESHIFT starting..." -ForegroundColor Cyan

# 1) backend
if (-not (Test-Path "$root\backend\.env")) {
  Copy-Item "$root\backend\.env.example" "$root\backend\.env"
  Write-Host "Created backend\.env - add your ANTHROPIC_API_KEY to enable live AI (demo cache works without it)." -ForegroundColor Yellow
}
Start-Process -FilePath "powershell" -ArgumentList @(
  "-NoExit","-Command",
  "cd '$root\backend'; $py -3.12 -m uvicorn app.main:app --port 8000"
)

# 2) frontend (install deps on first run)
if (-not (Test-Path "$root\frontend\node_modules")) {
  Write-Host "Installing frontend dependencies (first run)..." -ForegroundColor Cyan
  Push-Location "$root\frontend"; npm install --no-audit --no-fund; Pop-Location
}
Start-Process -FilePath "powershell" -ArgumentList @(
  "-NoExit","-Command",
  "cd '$root\frontend'; npm run dev"
)

# 3) wait for the frontend, then open the browser
Write-Host "Waiting for servers..." -ForegroundColor Cyan
for ($i = 0; $i -lt 40; $i++) {
  try {
    $r = Invoke-WebRequest -Uri "http://localhost:5173" -UseBasicParsing -TimeoutSec 2
    if ($r.StatusCode -eq 200) { break }
  } catch { Start-Sleep -Milliseconds 700 }
}
Start-Process "http://localhost:5173"
Write-Host "MODESHIFT is live at http://localhost:5173" -ForegroundColor Green
