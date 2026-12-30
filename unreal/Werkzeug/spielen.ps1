# spielen.ps1 - richtet Kestrel auf dem Rechner ein und startet es. Wird von Spielen.bat aufgerufen
param([string]$Quelle)
$ErrorActionPreference = 'Stop'
$Ziel = 'C:\KestrelSpiel'
$Protokoll = Join-Path $Ziel 'Protokoll.txt'

function Sag($Text, $Farbe = 'Cyan') { Write-Host ''; Write-Host $Text -ForegroundColor $Farbe }
function Halt($Text) {
    Sag $Text 'Red'
    Write-Host 'Mach bitte ein Foto oder einen Screenshot von diesem Fenster und schick es Claude.'
    exit 1
}
function Starte($Programm, $Argumente) {
    # Ausgabe zeigen und mitschreiben. Meldungen auf dem Fehlerkanal sind bei Unreal normal
    $ErrorActionPreference = 'Continue'
    & $Programm @Argumente 2>&1 | ForEach-Object { "$_" } | Tee-Object -FilePath $Protokoll -Append | Out-Host
    return $LASTEXITCODE
}

try {
    # 1. Unreal Engine suchen: 5.9, sonst die neueste 5er-Version
    Sag '1/5  Unreal Engine suchen'
    $Engine = $null
    $Schluessel = 'HKLM:\SOFTWARE\EpicGames\Unreal Engine'
    if (Test-Path $Schluessel) {
        $Versionen = @(Get-ChildItem $Schluessel | Where-Object { $_.PSChildName -match '^5\.\d+$' } | ForEach-Object {
            [pscustomobject]@{ Name = $_.PSChildName; Zahl = [int]($_.PSChildName.Split('.')[1]); Ordner = $_.GetValue('InstalledDirectory') }
        } | Where-Object { $_.Ordner -and (Test-Path (Join-Path $_.Ordner 'Engine\Binaries\Win64\UnrealEditor.exe')) })
        $Engine = $Versionen | Where-Object { $_.Name -eq '5.9' } | Select-Object -First 1
        if (-not $Engine) { $Engine = $Versionen | Sort-Object Zahl -Descending | Select-Object -First 1 }
    }
    if (-not $Engine) { Halt 'Unreal Engine wurde nicht gefunden. Ist die Installation im Epic Games Launcher schon fertig?' }
    Write-Host "Gefunden: Unreal Engine $($Engine.Name) in $($Engine.Ordner)"

    # 2. Kurzer Ordner auf C:, sonst werden die Dateipfade beim Bauen zu lang
    Sag "2/5  Spiel nach $Ziel kopieren"
    New-Item -ItemType Directory -Force -Path $Ziel | Out-Null
    Set-Content -Path $Protokoll -Value "Kestrel $(Get-Date)"
    if (-not (Test-Path (Join-Path $Quelle 'Kestrel.uproject'))) { Halt 'Der Ordner Kestrel fehlt neben Spielen.bat. Bitte das ZIP erst ganz entpacken.' }
    foreach ($Teil in 'Source', 'Config', 'Content\Python', 'Content\Daten') {
        # Spiegelt nur diese vier Ordner in unserem eigenen Zielordner
        robocopy (Join-Path $Quelle $Teil) (Join-Path $Ziel $Teil) /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
        if ($LASTEXITCODE -ge 8) { Halt "Kopieren von $Teil ging nicht." }
    }
    $Projekt = Join-Path $Ziel 'Kestrel.uproject'
    $Beschreibung = Get-Content -Raw -Encoding UTF8 (Join-Path $Quelle 'Kestrel.uproject')
    $Beschreibung = $Beschreibung -replace '"EngineAssociation": "[^"]*"', "`"EngineAssociation`": `"$($Engine.Name)`""
    [IO.File]::WriteAllText($Projekt, $Beschreibung)

    # 3. Das kostenlose Bauwerkzeug von Microsoft
    Sag '3/5  Microsoft Build Tools pruefen'
    $VsWhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
    function Werkzeug {
        if (-not (Test-Path $VsWhere)) { return $null }
        & $VsWhere -products * -version '[17.14,19.0)' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath | Select-Object -First 1
    }
    if (-not (Werkzeug)) {
        Write-Host 'Fehlen noch, werden jetzt installiert (mehrere GB, 10 bis 30 Minuten).'
        Write-Host 'Windows fragt gleich, ob das Programm Aenderungen vornehmen darf: bitte JA.' -ForegroundColor Yellow
        if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { Halt 'winget fehlt. Bitte im Microsoft Store den App-Installer aktualisieren.' }
        $Teile = '--wait --passive --norestart --add Microsoft.VisualStudio.Workload.VCTools --add Microsoft.VisualStudio.Component.VC.Tools.x86.x64 --add Microsoft.VisualStudio.Component.Windows11SDK.22621 --add Microsoft.Net.Component.4.8.SDK --add Microsoft.Net.Component.4.8.TargetingPack'
        $null = Starte 'winget' @('install', '--id', 'Microsoft.VisualStudio.2022.BuildTools', '--exact', '--source', 'winget', '--force', '--accept-package-agreements', '--accept-source-agreements', '--override', $Teile)
        if (-not (Werkzeug)) { Halt 'Die Build Tools sind nicht fertig installiert. Rechner neu starten und Spielen.bat noch einmal oeffnen.' }
    }
    Write-Host 'Vorhanden.'

    # 4. Bauen
    Sag '4/5  Spiel bauen (beim ersten Mal einige Minuten)'
    $Code = Starte (Join-Path $Engine.Ordner 'Engine\Build\BatchFiles\Build.bat') @('KestrelEditor', 'Win64', 'Development', "-Project=$Projekt", '-WaitMutex', '-NoHotReload')
    if ($Code -ne 0) { Halt "Beim Bauen gab es einen Fehler. Das ganze Protokoll liegt in $Protokoll" }

    # Bilder, Stoffe und Netze nur neu bauen, wenn sich die Daten geaendert haben
    $Marke = Join-Path $Ziel 'Saved\eingerichtet.txt'
    $Stempel = Join-Path $Ziel 'Saved\stand.txt'
    $Stand = (@(Get-ChildItem (Join-Path $Ziel 'Content\Daten'), (Join-Path $Ziel 'Content\Python') -File) + @(Get-Item (Join-Path $Ziel 'Source\Kestrel\KestrelImport.cpp'), (Join-Path $Ziel 'Source\Kestrel\KestrelDaten.cpp')) | Sort-Object Name | ForEach-Object { (Get-FileHash $_.FullName -Algorithm MD5).Hash }) -join ''
    if (-not (Test-Path $Stempel) -or (Get-Content -Raw $Stempel).Trim() -ne $Stand) {
        Sag '      Stadt fuer Unreal vorbereiten (beim ersten Mal 5 bis 20 Minuten)'
        if (Test-Path $Marke) { Remove-Item $Marke }
        $Skript = (Join-Path $Ziel 'Content\Python\einrichten.py') -replace '\\', '/'
        $null = Starte (Join-Path $Engine.Ordner 'Engine\Binaries\Win64\UnrealEditor-Cmd.exe') @($Projekt, '-run=pythonscript', "-script=$Skript", '-unattended', '-nosplash', '-nopause', '-stdout')
        if (Test-Path $Marke) {
            $Ergebnis = (Get-Content -Raw -Encoding UTF8 $Marke).Trim()
            if ($Ergebnis -eq 'alles eingerichtet') { Set-Content -Path $Stempel -Value $Stand }
            else { Sag "Nicht alles hat geklappt. $Ergebnis. Das Spiel startet trotzdem, schick mir bitte diese Zeile." 'Yellow' }
        } else { Sag 'Die Vorbereitung brach ab. Das Spiel startet mit einfacher Grafik.' 'Yellow' }
    }

    # 5. Starten
    Sag '5/5  Kestrel startet. Beim ersten Mal rechnet Unreal noch Grafik aus, das kann einige Minuten dauern.' 'Green'
    Start-Process (Join-Path $Engine.Ordner 'Engine\Binaries\Win64\UnrealEditor.exe') -ArgumentList "`"$Projekt`" -game -fullscreen -log=Kestrel.log"
} catch {
    Halt "Unerwarteter Fehler: $($_.Exception.Message) (Zeile $($_.InvocationInfo.ScriptLineNumber))"
}
