@echo off
setlocal
chcp 65001 >nul
set "ANAN_SETUP_DIR=%~dp0"
set "ANAN_NODE_CACHE=%LOCALAPPDATA%\AnanPatch\runtime\node-v24.21.0"
powershell.exe -NoLogo -NoProfile -Command "$ErrorActionPreference = 'Stop'; $exe = Join-Path $env:ANAN_NODE_CACHE 'node.exe'; $expected = 'ba4e6d110e8c1592a1ecd390f6b05f3da124b13871a5be62b341a07a853c6c32'; if (!(Test-Path -LiteralPath $exe) -or (Get-FileHash -LiteralPath $exe).Hash -ne $expected) { Write-Host 'Downloading the official Node.js portable runtime (first run only)...'; [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; $temp = Join-Path ([IO.Path]::GetTempPath()) ('anan-node-' + [Guid]::NewGuid()); $zip = $temp + '.zip'; try { Invoke-WebRequest -UseBasicParsing -Uri 'https://nodejs.org/dist/v24.21.0/node-v24.21.0-win-x64.zip' -OutFile $zip -TimeoutSec 240; if ((Get-FileHash -LiteralPath $zip).Hash -ne '158f7685b44de51f6c0df1d153526cbcd3e1bc739a8dfc607721cef75de9e541') { throw 'Node.js archive checksum mismatch' }; Add-Type -AssemblyName System.IO.Compression.FileSystem; $archive = [IO.Compression.ZipFile]::OpenRead($zip); try { $entry = $archive.GetEntry('node-v24.21.0-win-x64/node.exe'); if (!$entry) { throw 'Node.js executable missing' }; [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $temp) } finally { $archive.Dispose() }; if ((Get-FileHash -LiteralPath $temp).Hash -ne $expected) { throw 'Node.js executable checksum mismatch' }; New-Item -ItemType Directory -Force -Path $env:ANAN_NODE_CACHE | Out-Null; Copy-Item -LiteralPath $temp -Destination $exe -Force } finally { if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip }; if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp } } }; & $exe (Join-Path $env:ANAN_SETUP_DIR 'patch.cjs'); exit $LASTEXITCODE"
set "ANAN_RESULT=%ERRORLEVEL%"
echo.
pause
exit /b %ANAN_RESULT%
