# wood_v1.ps1 - writes p0_v2.svg / p1_v2.svg (Illustrator sources) with the garden
# deck style on: ground floor terraces, both staircases, first floor corridor.
# Original files are not changed. Colours = terrace deck in p0garage-garden_roof_v8.
#
# Usage: powershell -ExecutionPolicy Bypass -File tools\wood_v1.ps1

$ErrorActionPreference = 'Stop'
$SRC = Join-Path (Split-Path -Parent $PSScriptRoot) '../demo_source/illustrator'
$SVGNS = 'http://www.w3.org/2000/svg'

$CSS = @"

      .wood-bg {
        fill: #17130e;
        stroke: #5a4a33;
        stroke-width: .75px;
      }

      .wood-line {
        fill: none;
        stroke: #3a3022;
        stroke-width: .5px;
      }

      .stair-wood {
        fill: #17130e;
        stroke: #5a4a33;
        stroke-width: .75px;
      }

      .stair-line {
        fill: none;
        stroke: #5a4a33;
        stroke-width: .6px;
      }

"@

$JOBS = @(
  @{ src = 'p0.svg'; out = 'p0_v2.svg'
     stairPath = 'M973.89,397.36'                    # outline of the spiral stair
     flight = @(877.8, 412.47, 96.09, 72.49)         # straight part of the stair (x y w h)
     decks = @( @(1679.4, 256.8, 201.19, 799.73), @(943.09, 918.65, 730.6, 142.98) )  # terrace clip areas
     corridor = $null }
  @{ src = 'p1.svg'; out = 'p1_v2.svg'
     stairPath = 'M966.36,354.74'
     flight = @(870.27, 369.85, 96.09, 95.97)        # incl. the landing step
     decks = @()
     corridor = @(528.29, 465.82, 691.1, 112.39)     # hall after the stairs
     board = 16 }                                    # board width, px
)

function New-El($doc, $name, $attrs) {
  $e = $doc.CreateElement($name, $SVGNS)
  foreach ($k in $attrs.Keys) { $e.SetAttribute($k, [string]$attrs[$k]) }
  return $e
}

foreach ($j in $JOBS) {
  $x = New-Object System.Xml.XmlDocument
  $x.PreserveWhitespace = $true
  $x.Load((Join-Path $SRC $j.src))
  $ns = New-Object System.Xml.XmlNamespaceManager($x.NameTable)
  $ns.AddNamespace('s', $SVGNS)

  # 1. styles
  $style = $x.SelectSingleNode('//s:style', $ns)
  $style.InnerText = $style.InnerText.TrimEnd() + $CSS

  # 2. staircase: outline filled with wood, treads in deck colour
  $outline = $x.SelectSingleNode("//s:path[starts-with(@d,'$($j.stairPath)')]", $ns)
  $stair = $outline.ParentNode
  $stair.SetAttribute('id', 'stairs')
  foreach ($n in @($stair.ChildNodes)) { if ($n.NodeType -eq 'Element') { $n.SetAttribute('class', 'stair-line') } }
  $outline.SetAttribute('class', 'stair-wood')
  $f = $j.flight
  $flight = New-El $x 'rect' ([ordered]@{ id = 'stairs_flight'; class = 'stair-wood'; x = $f[0]; y = $f[1]; width = $f[2]; height = $f[3] })
  $stair.InsertBefore($flight, $stair.FirstChild) | Out-Null

  # 3. terraces: deck background under the boards, boards in deck colour
  $clipGroups = @($x.SelectNodes("//s:g[@class='st8' or @class='st10'][ancestor::s:g[@id='INTERIOR1']]", $ns))
  $i = 0
  foreach ($cg in $clipGroups) {
    foreach ($n in @($cg.SelectNodes('.//*[@class]', $ns))) { $n.SetAttribute('class', 'wood-line') }
  }
  foreach ($d in $j.decks) {
    $i++
    $bg = New-El $x 'rect' ([ordered]@{ id = "terrace_deck_$i"; class = 'wood-bg'; x = $d[0]; y = $d[1]; width = $d[2]; height = $d[3] })
    $clipGroups[0].ParentNode.InsertBefore($bg, $clipGroups[0]) | Out-Null
  }

  # 4. corridor: wooden floor with boards along the hall
  if ($j.corridor) {
    $c = $j.corridor
    $interior = $x.SelectSingleNode("//s:g[@id='INTERIOR']", $ns)
    $g = New-El $x 'g' @{ id = 'corridor_floor' }
    $g.AppendChild((New-El $x 'rect' ([ordered]@{ class = 'wood-bg'; x = $c[0]; y = $c[1]; width = $c[2]; height = $c[3] }))) | Out-Null
    for ($y = $c[1] + $j.board; $y -lt $c[1] + $c[3] - 1; $y += $j.board) {
      $g.AppendChild((New-El $x 'line' ([ordered]@{ class = 'wood-line'; x1 = $c[0]; y1 = [math]::Round($y, 2); x2 = $c[0] + $c[2]; y2 = [math]::Round($y, 2) }))) | Out-Null
    }
    $interior.InsertBefore($g, $interior.FirstChild) | Out-Null
  }

  $out = Join-Path $SRC $j.out
  $set = New-Object System.Xml.XmlWriterSettings
  $set.Encoding = New-Object System.Text.UTF8Encoding($false)
  $w = [System.Xml.XmlWriter]::Create($out, $set)
  $x.Save($w); $w.Close()
  "{0} -> {1}  (stair children: {2}, terrace groups: {3})" -f $j.src, $j.out, $stair.ChildNodes.Count, $clipGroups.Count
}
