$root = $PSScriptRoot
$port = 8080
$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
try {
  $listener.Start()
} catch {
  Write-Error "Port $port ist belegt. Ein anderes Programm beenden oder die Seite direkt öffnen, falls sie schon läuft."
  exit 1
}

$types = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "text/javascript; charset=utf-8"
  ".mjs"  = "text/javascript; charset=utf-8"
}

function Get-ComPortsJson {
  $items = @()
  try {
    $items = @(Get-CimInstance Win32_PnPEntity -ErrorAction Stop | Where-Object { $_.Name -match '\(COM\d+\)' })
  } catch {
    return "[]"
  }
  $parts = foreach ($item in $items) {
    if ($item.Name -match '\((COM\d+)\)') {
      $name = [string]$item.Name
      $name = $name -replace '\\', '\\' -replace '"', '\"' -replace "`r", '\r' -replace "`n", '\n'
      '{"com":"' + $Matches[1] + '","name":"' + $name + '"}'
    }
  }
  return "[" + ($parts -join ",") + "]"
}

function Test-NtpSync {
  $now = Get-Date
  if (($now - $script:NtpChecked).TotalSeconds -lt 15) { return $script:NtpSynced }
  $script:NtpChecked = $now
  $script:NtpSynced = $false
  try {
    $out = (& w32tm.exe /query /status 2>&1 | Out-String)
    $leap = $out -match '(?m)(?:Sprungindikator|Leap Indicator):\s*0\b'
    $source = ""
    if ($out -match '(?m)^(?:Quelle|Source):\s*(.+)$') { $source = $Matches[1].Trim() }
    $local = $source -match 'CMOS|Free-running|frei laufend'
    $never = $out -match '(?m)(?:Letzte erfolgr\. Synchronisierungszeit|Last Successful Sync Time):\s*(nicht angegeben|unspecified)\s*$'
    $script:NtpSynced = [bool]($leap -and -not $local -and -not $never)
  } catch {
    $script:NtpSynced = $false
  }
  return $script:NtpSynced
}
$script:NtpChecked = [datetime]::MinValue
$script:NtpSynced = $false

Write-Output "FT-991 Steuerung: http://127.0.0.1:$port/"
Write-Output "Beenden mit Strg+C."
Start-Process "http://127.0.0.1:$port/"

while ($true) {
  $client = $listener.AcceptTcpClient()
  try {
    $stream = $client.GetStream()
    $stream.ReadTimeout = 3000
    $buffer = New-Object byte[] 4096
    $read = 0
    $request = ""
    while ($read -lt 4096) {
      $n = $stream.Read($buffer, $read, 4096 - $read)
      if ($n -le 0) { break }
      $read += $n
      $request = [System.Text.Encoding]::ASCII.GetString($buffer, 0, $read)
      if ($request.Contains("`r`n`r`n")) { break }
    }
    $line = ($request -split "`r`n")[0]
    $parts = $line -split " "
    $urlPath = "/"
    if ($parts.Length -ge 2) { $urlPath = [System.Uri]::UnescapeDataString(($parts[1] -split "\?")[0]) }
    if ($urlPath -eq "/") { $urlPath = "/index.html" }
    if ($urlPath -eq "/ports") {
      $body = [Text.Encoding]::UTF8.GetBytes((Get-ComPortsJson))
      $header = "HTTP/1.1 200 OK`r`nContent-Type: application/json; charset=utf-8`r`nContent-Length: $($body.Length)`r`nConnection: close`r`nCache-Control: no-store`r`n`r`n"
      $headBytes = [Text.Encoding]::ASCII.GetBytes($header)
      $stream.Write($headBytes, 0, $headBytes.Length)
      $stream.Write($body, 0, $body.Length)
      continue
    }
    if ($urlPath -eq "/ntp") {
      $flag = if (Test-NtpSync) { "true" } else { "false" }
      $body = [Text.Encoding]::UTF8.GetBytes("{`"synced`":$flag}")
      $header = "HTTP/1.1 200 OK`r`nContent-Type: application/json; charset=utf-8`r`nContent-Length: $($body.Length)`r`nConnection: close`r`nCache-Control: no-store`r`n`r`n"
      $headBytes = [Text.Encoding]::ASCII.GetBytes($header)
      $stream.Write($headBytes, 0, $headBytes.Length)
      $stream.Write($body, 0, $body.Length)
      continue
    }
    $relative = $urlPath.TrimStart("/").Replace("/", "\")
    $file = [System.IO.Path]::GetFullPath((Join-Path $root $relative))
    $status = 404
    $body = [Text.Encoding]::UTF8.GetBytes("nicht gefunden")
    $contentType = "text/plain; charset=utf-8"
    if ($file.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $file -PathType Leaf)) {
      $body = [System.IO.File]::ReadAllBytes($file)
      $status = 200
      $ext = [System.IO.Path]::GetExtension($file).ToLowerInvariant()
      if ($types.ContainsKey($ext)) { $contentType = $types[$ext] }
    }
    $reason = if ($status -eq 200) { "OK" } else { "Not Found" }
    $header = "HTTP/1.1 $status $reason`r`nContent-Type: $contentType`r`nContent-Length: $($body.Length)`r`nConnection: close`r`nCache-Control: no-store`r`n`r`n"
    $headBytes = [Text.Encoding]::ASCII.GetBytes($header)
    $stream.Write($headBytes, 0, $headBytes.Length)
    $stream.Write($body, 0, $body.Length)
  } catch {
  } finally {
    $client.Close()
  }
}
