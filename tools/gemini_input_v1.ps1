# gemini_input_v1.ps1 - input images for Gemini 3D renders (prompts A and B).
# Takes the cleaned plans (plans/p10_v4.svg, p11_v4.svg) and keeps only what Gemini
# needs: walls (black), windows (blue), staircase (grey lines), wooden floors (tan).
# No furniture, no lamps, white background.
#   A = full 1920x1080 frame, same coordinates as the plan -> render can be laid
#       under the SVG lamps 1:1
#   B = cropped to the building (hero / perspective render)
# Output: gemini/<floor>_gemini_A_v1.svg / _B_v1.svg (+ PNG made by Chrome, see end)
# Usage: powershell -ExecutionPolicy Bypass -File tools\gemini_input_v1.ps1

$ErrorActionPreference = 'Stop'
$ROOT = Split-Path -Parent $PSScriptRoot
$OUTD = Join-Path $ROOT 'gemini'
New-Item -ItemType Directory -Force $OUTD | Out-Null
$SVGNS = 'http://www.w3.org/2000/svg'

$JOBS = @(
  @{ plan = 10; name = 'p0'; src = 'p10_v4.svg'
     walls = 'walls'; windows = 'windows'; stairs = 'stairs'; wood = @('terrace_deck')
     crop = @(170, 200, 1720, 880) }        # x y w h for B
  @{ plan = 11; name = 'p1'; src = 'p11_v4.svg'
     walls = 'WALLS'; windows = 'WINDOWS'; stairs = 'stairs'; wood = @('corridor_floor')
     crop = @(200, 145, 1515, 765) }
)
$COL = @{ bg = '#ffffff'; wall = '#111111'; win = '#1e88ff'; stair = '#8a8a8a'; wood = '#e6d6b8'; woodLine = '#c4ab80' }

function Paint($n, $fill, $stroke, $sw) {
  foreach ($e in @($n.SelectNodes('descendant-or-self::*', $ns))) {
    if ($e.LocalName -eq 'g') { continue }
    if ($fill -ne $null) { $e.SetAttribute('fill', $fill) }
    if ($stroke -ne $null) { $e.SetAttribute('stroke', $stroke) }
    if ($sw -ne $null) { $e.SetAttribute('stroke-width', $sw) }
    $e.RemoveAttribute('opacity')
  }
}

foreach ($j in $JOBS) {
  $src = New-Object System.Xml.XmlDocument
  $src.Load((Join-Path $ROOT "plans\$($j.src)"))
  $ns = New-Object System.Xml.XmlNamespaceManager($src.NameTable); $ns.AddNamespace('s', $SVGNS)
  $pre = "p$($j.plan)_"
  $get = { param($id) $src.SelectSingleNode("//*[@id='$pre$id']", $ns) }

  foreach ($v in 'A', 'B') {
    $x = New-Object System.Xml.XmlDocument
    $svgEl = $x.CreateElement('svg', $SVGNS)
    $x.AppendChild($svgEl) | Out-Null
    $vb = if ($v -eq 'A') { @(0, 0, 1920, 1080) } else { $j.crop }
    $svgEl.SetAttribute('viewBox', ($vb -join ' '))
    $svgEl.SetAttribute('width', $vb[2]); $svgEl.SetAttribute('height', $vb[3])
    # clip paths (terrace boards use them)
    $defs = $src.DocumentElement.SelectSingleNode('s:defs', $ns)
    if ($defs) { $svgEl.AppendChild($x.ImportNode($defs, $true)) | Out-Null }
    $bg = $x.CreateElement('rect', $SVGNS)
    foreach ($a in @(@('x', $vb[0]), @('y', $vb[1]), @('width', $vb[2]), @('height', $vb[3]), @('fill', $COL.bg))) { $bg.SetAttribute($a[0], $a[1]) }
    $svgEl.AppendChild($bg) | Out-Null

    foreach ($w in $j.wood) {
      $n = & $get $w; if (-not $n) { Write-Warning "no $w"; continue }
      $c = $x.ImportNode($n, $true); Paint $c $COL.wood $COL.woodLine '.6'; $svgEl.AppendChild($c) | Out-Null
    }
    $n = & $get $j.stairs
    $c = $x.ImportNode($n, $true); Paint $c '#f2f2f2' $COL.stair '1'; $svgEl.AppendChild($c) | Out-Null
    $n = & $get $j.windows
    $c = $x.ImportNode($n, $true); Paint $c 'none' $COL.win '5'; $svgEl.AppendChild($c) | Out-Null
    $n = & $get $j.walls
    $c = $x.ImportNode($n, $true); Paint $c $COL.wall $COL.wall '1'; $svgEl.AppendChild($c) | Out-Null

    $out = Join-Path $OUTD "$($j.name)_gemini_$($v)_v1.svg"
    $set = New-Object System.Xml.XmlWriterSettings; $set.OmitXmlDeclaration = $true
    $set.Encoding = New-Object System.Text.UTF8Encoding($false)
    $wr = [System.Xml.XmlWriter]::Create($out, $set); $x.Save($wr); $wr.Close()
    "{0}  ({1} x {2})" -f (Split-Path -Leaf $out), $vb[2], $vb[3]
  }
}
