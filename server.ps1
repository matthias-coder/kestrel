# Kleiner Webserver nur fuer diesen Rechner. Beenden mit Strg+C.
param([int]$Port = 8123)

$root = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\') + '\'
$types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8' }

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "Kestrel laeuft auf http://localhost:$Port/"

try {
  while ($listener.IsListening) {
    # Kurz warten statt blockieren, damit Strg+C greift
    $pending = $listener.GetContextAsync()
    while (-not $pending.AsyncWaitHandle.WaitOne(200)) { }
    $context = $pending.GetAwaiter().GetResult()
    $response = $context.Response
    try {
      $name = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart('/')
      if (-not $name) { $name = 'index.html' }
      $file = [IO.Path]::GetFullPath((Join-Path $root $name))
      $type = $types[[IO.Path]::GetExtension($file)]
      # Nur Web-Dateien aus diesem Ordner ausliefern
      if ($type -and $file.StartsWith($root, 'OrdinalIgnoreCase') -and [IO.File]::Exists($file)) {
        $bytes = [IO.File]::ReadAllBytes($file)
        $response.ContentType = $type
        $response.Headers.Add('Cache-Control', 'no-store')
        $response.ContentLength64 = $bytes.Length
        $response.OutputStream.Write($bytes, 0, $bytes.Length)
      } else {
        $response.StatusCode = 404
      }
    } catch {
      Write-Host "Fehler: $_"
    } finally {
      try { $response.Close() } catch { }
    }
  }
} finally {
  $listener.Stop()
}
