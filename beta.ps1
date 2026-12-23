# beta.ps1 - legt den letzten Commit von "entwicklung" als Beta-Seite in github/beta ab und committet dort.
# Laedt nichts hoch. Online geht die Beta erst mit: git push origin main
$ErrorActionPreference = 'Stop'
$utf8 = New-Object Text.UTF8Encoding $false
$site = Join-Path $PSScriptRoot 'github'
if (git -C $PSScriptRoot status --porcelain) { throw 'Es gibt Aenderungen ohne Commit. Erst committen.' }
if ((git -C $site branch --show-current) -ne 'main') { throw 'Im Ordner github/ ist nicht main aktiv.' }
if (git -C $site status --porcelain) { throw 'Im Ordner github/ gibt es Aenderungen ohne Commit.' }
$beta = Join-Path $site 'beta'
if (Test-Path $beta) { Remove-Item $beta -Recurse -Force }
New-Item -ItemType Directory $beta | Out-Null
$changed = 0
foreach ($file in Get-ChildItem $PSScriptRoot -File | Where-Object { $_.Extension -eq '.js' -or $_.Name -eq 'index.html' }) {
  $text = [IO.File]::ReadAllText($file.FullName, $utf8)
  # Eigene Speicherstaende und eigene Raeume, damit Beta und normale Seite sich nicht stoeren
  $new = $text.Replace("'kestrel-", "'kestrel-beta-")
  if ($file.Name -eq 'index.html') { $new = $new.Replace('<title>Kestrel', '<title>Kestrel BETA').Replace('<h1>Kestrel</h1>', '<h1>Kestrel BETA</h1>') }
  if ($new -cne $text) { $changed++ }
  [IO.File]::WriteAllText((Join-Path $beta $file.Name), $new, $utf8)
}
if ($changed -ne 5) { throw "Erwartet waren 5 angepasste Dateien, es sind $changed. Speichernamen pruefen." }
$source = git -C $PSScriptRoot rev-parse --short HEAD
git -C $site add beta
git -C $site diff --cached --quiet
if ($LASTEXITCODE -eq 0) { 'Beta ist schon aktuell.' } else { git -C $site commit -q -m "Beta aus $source"; "Beta aus $source liegt bereit, noch nicht hochgeladen." }
