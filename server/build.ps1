# Run on your laptop (npm run build or build.bat). Creates dist\server and dist\server.zip.
$ErrorActionPreference = 'Stop'
$dist = Join-Path $PSScriptRoot 'dist'
$out = Join-Path $dist 'server'
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Force $out, "$out\logs", "$out\data" | Out-Null

foreach ($f in 'src', 'package.json', 'package-lock.json', 'web.config') { Copy-Item (Join-Path $PSScriptRoot $f) $out -Recurse -Force }
# placeholder files keep the two empty folders in the zip
'Node writes its log files here.' | Set-Content "$out\logs\readme.txt"
'The database and login secret are created here. Never delete on the server.' | Set-Content "$out\data\readme.txt"

Push-Location $out
npm ci --omit=dev
$npmExit = $LASTEXITCODE
Pop-Location
if ($npmExit -ne 0) { throw 'npm ci failed.' }

Compress-Archive -Path "$out\*" -DestinationPath "$dist\server.zip" -Force
Write-Host "OK: built $out and $dist\server.zip" -ForegroundColor Green
Write-Host @"

NEXT STEPS:
  1. Copy $dist\server.zip to the VPS
  2. Extract it into C:\inetpub\wwwroot\XigmaTech\LiveLocator (replace files)
  3. In IIS Manager, recycle the LiveLocator application pool
  4. Check https://livelocator.xigmatech.com/health
"@ -ForegroundColor Cyan
