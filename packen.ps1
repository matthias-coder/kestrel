# packen.ps1 - packt das Spiel in eine einzige Datei zum Doppelklicken und in ein ZIP
# Nach jeder Aenderung am Spiel erneut ausfuehren.
$ErrorActionPreference = 'Stop'
$utf8 = New-Object Text.UTF8Encoding $false
$out = Join-Path $PSScriptRoot 'weitergeben'
New-Item -ItemType Directory -Force $out | Out-Null

$page = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'index.html'), $utf8).Replace("`r`n", "`n")

# Jede Spieldatei wird als Text in die Seite eingebettet, die Namen loest die Importmap auf
$imports = [ordered]@{}
$imports['three'] = [regex]::Match($page, '"three":\s*"([^"]+)"').Groups[1].Value
if (-not $imports['three']) { throw 'Adresse von three fehlt in index.html' }
foreach ($file in Get-ChildItem $PSScriptRoot -Filter *.js -File) {
  $code = [IO.File]::ReadAllText($file.FullName, $utf8) -replace "from '\./([\w-]+\.js)'", "from 'kestrel/`$1'"
  $imports["kestrel/$($file.Name)"] = 'data:text/javascript;charset=utf-8;base64,' + [Convert]::ToBase64String($utf8.GetBytes($code))
}
$lines = foreach ($key in $imports.Keys) { '"' + $key + '": "' + $imports[$key] + '"' }
$map = "<script type=`"importmap`">`n{ `"imports`": {`n" + ($lines -join ",`n") + "`n} }`n</script>"

$start = @'
<script type="module">
    import('kestrel/main.js').catch(error => {
      console.error(error);
      const button = document.getElementById('startButton');
      button.disabled = true;
      button.textContent = 'Start fehlgeschlagen: Internet prüfen, dann neu laden';
    });
  </script>
'@
$from = $page.IndexOf('<script type="importmap">')
$to = $page.IndexOf('</script>', $from) + 9
$page = $page.Substring(0, $from) + $map + $page.Substring($to)
$tag = '<script type="module" src="./main.js"></script>'
if (-not $page.Contains($tag)) { throw 'Startzeile fehlt in index.html' }
$page = $page.Replace($tag, $start.Replace("`r`n", "`n"))

$game = Join-Path $out 'Kestrel.html'
[IO.File]::WriteAllText($game, $page, $utf8)
$zip = Join-Path $out 'Kestrel.zip'
Compress-Archive -Path $game -DestinationPath $zip -Force
Get-ChildItem $out | ForEach-Object { "$($_.Name)  $([math]::Round($_.Length / 1KB)) KB" }
