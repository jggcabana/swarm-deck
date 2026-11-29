#Requires -Version 7
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
& npx ng build -c demo
if ($LASTEXITCODE -ne 0) { throw 'Demo build failed.' }
$dist = Join-Path (Split-Path -Parent $PSScriptRoot) 'dist/swarm-deck/browser'
if (-not (Test-Path -LiteralPath (Join-Path $dist 'index.html'))) {
    throw 'Static bundle missing. Run npx ng build -c demo first.'
}
foreach ($bundle in Get-ChildItem -LiteralPath $dist -Filter '*.js' -Recurse) {
    if ([IO.File]::ReadAllText($bundle.FullName) -match 'relay/events|LiveSource') {
        throw "Live transport leaked into demo bundle: $($bundle.Name)"
    }
}
$node = (Get-Command node -CommandType Application -ErrorAction Stop).Source
$scratch = Join-Path ([IO.Path]::GetTempPath()) ('swarm-deck-smoke-' + [guid]::NewGuid())
$null = New-Item -ItemType Directory -Path $scratch
$server = $null
try {
    $serverFile = Join-Path $scratch 'server.cjs'
    $portFile = Join-Path $scratch 'port.txt'
    $errorFile = Join-Path $scratch 'error.txt'
    @'
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.argv[2]);
const types = { '.html': 'text/html', '.js': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
http.createServer((req, res) => {
  let file;
  try {
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    file = path.resolve(root, '.' + (name === '/' ? '/index.html' : name));
    if (!file.startsWith(root + path.sep)) throw new Error('Outside bundle');
  } catch { res.writeHead(400).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(0, '127.0.0.1', function () {
  const portFile = path.join(__dirname, 'port.txt');
  fs.writeFileSync(portFile + '.tmp', String(this.address().port));
  fs.renameSync(portFile + '.tmp', portFile);
});
'@ | Set-Content -LiteralPath $serverFile -Encoding utf8
    $start = @{
        FilePath = $node
        ArgumentList = @(('"' + $serverFile + '"'), ('"' + $dist + '"'))
        RedirectStandardOutput = (Join-Path $scratch 'stdout.txt')
        RedirectStandardError = $errorFile
        PassThru = $true
    }
    if ($IsWindows) { $start.WindowStyle = 'Hidden' }
    $server = Start-Process @start
    $deadline = [DateTime]::UtcNow.AddSeconds(10)
    $port = 0
    while (-not $port) {
        if ($server.HasExited -or [DateTime]::UtcNow -gt $deadline) {
            throw 'Local static server failed to start.'
        }
        if (Test-Path -LiteralPath $portFile) {
            $null = [int]::TryParse(([IO.File]::ReadAllText($portFile)).Trim(), [ref]$port)
        }
        if (-not $port) { Start-Sleep -Milliseconds 100 }
    }
    $base = [uri]"http://127.0.0.1:$port/"
    $page = Invoke-WebRequest -Uri $base -TimeoutSec 10
    if ($page.StatusCode -ne 200 -or $page.Content -notmatch '<app-root>' -or
        $page.Content -notmatch 'SIMULATION / REPLAY') { throw 'Static HTML check failed.' }
    $assets = [regex]::Matches($page.Content, '(?:src|href)="([^"]+\.(?:js|css|svg))"')
    if (-not ($assets | Where-Object { $_.Groups[1].Value -match '\.js$' })) {
        throw 'No JavaScript bundle referenced by the page.'
    }
    foreach ($asset in $assets) {
        $uri = [uri]::new($base, $asset.Groups[1].Value)
        if ($uri.Authority -ne $base.Authority -or $uri.Scheme -ne 'http') {
            throw 'Page references a non-local asset.'
        }
        $response = Invoke-WebRequest -Uri $uri -TimeoutSec 10
        if ($response.StatusCode -ne 200 -or -not $response.RawContentLength) {
            throw "Static asset check failed: $($uri.AbsolutePath)"
        }
    }
    $scenario = Invoke-RestMethod -Uri ([uri]::new($base, 'demo/scenario.json')) -TimeoutSec 10
    if ($scenario.metadata.synthetic -ne $true -or
        [string]::IsNullOrWhiteSpace($scenario.metadata.label) -or -not $scenario.events.Count) {
        throw 'Synthetic scenario check failed.'
    }
    foreach ($recorded in 'demo/fleet.json', 'demo/recovery.json') {
        $run = Invoke-RestMethod -Uri ([uri]::new($base, $recorded)) -TimeoutSec 10
        if ($run.metadata.synthetic -ne $false -or $run.metadata.label -notmatch '^Recorded Relay run @ [0-9a-f]{7} ' -or
            $run.events.Count -ne $run.metadata.source.eventCount) {
            throw "Recorded scenario check failed: $recorded"
        }
        Write-Host "PASS: recorded scenario '$($run.metadata.label)' ($($run.events.Count) events)."
    }
    Write-Host "PASS: static page, $($assets.Count) assets, scenario '$($scenario.metadata.label)' ($($scenario.events.Count) events)."
} finally {
    if ($server) {
        if (-not $server.HasExited) { $server.Kill(); $server.WaitForExit() }
        $server.Dispose()
    }
    Get-ChildItem -LiteralPath $scratch -File | Remove-Item
    Remove-Item -LiteralPath $scratch
}
