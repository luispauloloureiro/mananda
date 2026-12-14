# Teste de fumaça: abre o Electron, espera alguns segundos e registra se o app continuou vivo.
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$out = Join-Path $root 'smoke.log'
$err = Join-Path $root 'smoke.err.log'
Remove-Item $out, $err -ErrorAction SilentlyContinue
$exe = Join-Path $root 'node_modules\electron\dist\electron.exe'
$p = Start-Process -FilePath $exe -ArgumentList '.' -WorkingDirectory $root -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
Start-Sleep -Seconds 12
$alive = -not $p.HasExited
Get-Process electron -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 1
Add-Content $out ("ALIVE=" + $alive)
