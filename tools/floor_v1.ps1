# floor_v1.ps1 - adds a FLOOR layer (dark floor + fine grid, as in the BG Solutions GUI)
# under everything in the Illustrator sources:  p0_v3.svg -> p0_v4.svg, p1_v3.svg -> p1_v4.svg
# Floor outline follows the glass line / middle of the outer walls.
# Usage: powershell -ExecutionPolicy Bypass -File tools\floor_v1.ps1

$ErrorActionPreference = 'Stop'
$SRC = Join-Path (Split-Path -Parent $PSScriptRoot) '../demo_source/illustrator'
$SVGNS = 'http://www.w3.org/2000/svg'

$FLOOR_FILL = '#0b0f16'
$GRID_COL   = '#7896d2'
$GRID_OP    = '.13'
$GRID       = 24        # grid step, px

$JOBS = @(
  @{ src = 'p0_v3.svg'; out = 'p0_v4.svg'
     outline = '196 228.66 1670.89 228.66 1670.89 908.41 936 908.41 936 901.8 283.5 901.8 283.5 584.63 196 584.63' }
  @{ src = 'p1_v3.svg'; out = 'p1_v4.svg'
     outline = '244.9 187.57 1668.35 187.57 1668.35 867.95 244.9 867.95' }
)

foreach ($j in $JOBS) {
  $x = New-Object System.Xml.XmlDocument
  $x.PreserveWhitespace = $true
  $x.Load((Join-Path $SRC $j.src))
  $ns = New-Object System.Xml.XmlNamespaceManager($x.NameTable); $ns.AddNamespace('s', $SVGNS)
  $svgRoot = $x.DocumentElement
  if ($svgRoot.SelectSingleNode("//*[@id='FLOOR' or substring(@id, string-length(@id) - 5) = '_FLOOR']", $ns)) { "$($j.src): FLOOR already there, skipped"; continue }

  # grid pattern
  $defs = $svgRoot.SelectSingleNode('s:defs', $ns)
  $pat = $x.CreateElement('pattern', $SVGNS)
  foreach ($a in @(@('id', 'floor_grid'), @('width', $GRID), @('height', $GRID), @('patternUnits', 'userSpaceOnUse'))) { $pat.SetAttribute($a[0], $a[1]) }
  $p = $x.CreateElement('path', $SVGNS)
  foreach ($a in @(@('d', "M$GRID 0H0V$GRID"), @('fill', 'none'), @('stroke', $GRID_COL), @('stroke-opacity', $GRID_OP), @('stroke-width', '1'))) { $p.SetAttribute($a[0], $a[1]) }
  $pat.AppendChild($p) | Out-Null
  $defs.AppendChild($pat) | Out-Null

  # FLOOR layer: fill + grid, same outline
  $g = $x.CreateElement('g', $SVGNS); $g.SetAttribute('id', 'FLOOR')
  foreach ($fill in $FLOOR_FILL, 'url(#floor_grid)') {
    $poly = $x.CreateElement('polygon', $SVGNS)
    $poly.SetAttribute('points', $j.outline)
    $poly.SetAttribute('fill', $fill)
    $g.AppendChild($poly) | Out-Null
  }
  # first drawn layer (after defs and the Illustrator background rect, if any)
  $after = $defs
  $bg = $svgRoot.SelectSingleNode("s:g[@id='Layer_2']", $ns)
  if ($bg) { $after = $bg }
  $svgRoot.InsertAfter($g, $after) | Out-Null

  $out = Join-Path $SRC $j.out
  $set = New-Object System.Xml.XmlWriterSettings; $set.Encoding = New-Object System.Text.UTF8Encoding($false)
  $w = [System.Xml.XmlWriter]::Create($out, $set); $x.Save($w); $w.Close()
  "{0} -> {1}" -f $j.src, $j.out
}
