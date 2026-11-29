# depth_v1.ps1 - TEST: makes a "2.5D" version of a cleaned plan (plans/p11_v4.svg):
#   floor slab with a fine grid, soft wall shadows, walls extruded upwards
#   (stacked copies = wall height), glass walls for windows, furniture lifted a bit.
# Output: plans/p11_depth_v1.svg (separate file, the demo is not changed).
# Usage: powershell -ExecutionPolicy Bypass -File tools\depth_v1.ps1

$ErrorActionPreference = 'Stop'
$ROOT = Split-Path -Parent $PSScriptRoot
$IN   = Join-Path $ROOT 'plans\p11_v4.svg'
$OUT  = Join-Path $ROOT 'plans\p11_depth_v1.svg'
$P    = 'p11_'

$WALL_H  = 24          # wall height in px (copies stacked 1 px apart)
$DIR     = @(0, -1)    # extrusion direction per px (0,-1 = straight "up" on screen)
$SLAB   = @(230.88, 173.72, 1451.82, 706.95)   # outer walls box (x y w h)
$COL = @{
  floor = '#0d1117'; grid = 'rgba(120,150,210,0.07)'
  side = '#171a20'; top = '#2b3038'; topEdge = '#8d939e'
  glass = '#3fa9ff'; shadow = '#000'
}

$SVGNS = 'http://www.w3.org/2000/svg'
$x = New-Object System.Xml.XmlDocument
$x.Load($IN)
$ns = New-Object System.Xml.XmlNamespaceManager($x.NameTable); $ns.AddNamespace('s', $SVGNS)
$svg = $x.DocumentElement
function El($name, $attrs) { $e = $x.CreateElement($name, $SVGNS); foreach ($k in $attrs.Keys) { $e.SetAttribute($k, [string]$attrs[$k]) }; $e }
function Strip-Ids($n) { foreach ($e in @($n.SelectNodes('descendant-or-self::*[@id]', $ns))) { $e.RemoveAttribute('id') } }
function Paint($n, $fill, $stroke) {
  foreach ($e in @($n.SelectNodes('descendant-or-self::*', $ns))) {
    if ($e.LocalName -eq 'g') { continue }
    if ($fill -ne $null) { $e.SetAttribute('fill', $fill) }
    if ($stroke -ne $null) { $e.SetAttribute('stroke', $stroke) }
  }
}

$walls    = $svg.SelectSingleNode("//*[@id='${P}WALLS']", $ns)
$windows  = $svg.SelectSingleNode("//*[@id='${P}WINDOWS']", $ns)
$interior = $svg.SelectSingleNode("//*[@id='${P}INTERIOR']", $ns)
$lamps    = $svg.SelectSingleNode("//*[@id='${P}LAMPS']", $ns)
$layer    = $walls.ParentNode

# defs: grid pattern + blur for shadows
$defs = $svg.SelectSingleNode('s:defs', $ns)
if (-not $defs) { $defs = El 'defs' @{}; $svg.InsertBefore($defs, $svg.FirstChild) | Out-Null }
$pat = El 'pattern' ([ordered]@{ id = "${P}grid"; width = 24; height = 24; patternUnits = 'userSpaceOnUse' })
$pat.AppendChild((El 'path' ([ordered]@{ d = 'M24 0H0V24'; fill = 'none'; stroke = $COL.grid; 'stroke-width' = 1 }))) | Out-Null
$defs.AppendChild($pat) | Out-Null
$flt = El 'filter' ([ordered]@{ id = "${P}soft"; x = '-10%'; y = '-10%'; width = '120%'; height = '120%' })
$flt.AppendChild((El 'feGaussianBlur' @{ stdDeviation = 7 })) | Out-Null
$defs.AppendChild($flt) | Out-Null

# 1. floor slab (under everything) + grid
$floor = El 'g' @{ id = "${P}floor" }
$floor.AppendChild((El 'rect' ([ordered]@{ x = $SLAB[0] + 10; y = $SLAB[1] + 14; width = $SLAB[2]; height = $SLAB[3]; fill = '#000'; opacity = .55; filter = "url(#${P}soft)" }))) | Out-Null
$floor.AppendChild((El 'rect' ([ordered]@{ x = $SLAB[0]; y = $SLAB[1]; width = $SLAB[2]; height = $SLAB[3]; fill = $COL.floor }))) | Out-Null
$floor.AppendChild((El 'rect' ([ordered]@{ x = $SLAB[0]; y = $SLAB[1]; width = $SLAB[2]; height = $SLAB[3]; fill = "url(#${P}grid)" }))) | Out-Null
$layer.InsertBefore($floor, $layer.FirstChild) | Out-Null

# 2. furniture: thin dark copy under it = small lift
$lift = $interior.CloneNode($true); Strip-Ids $lift; Paint $lift $null '#000'
$lift.SetAttribute('transform', 'translate(1.5 2)'); $lift.SetAttribute('opacity', '.8')
$layer.InsertBefore($lift, $interior) | Out-Null

# 3. wall shadow on the floor (blurred, offset away from the light)
$sh = $walls.CloneNode($true); Strip-Ids $sh; Paint $sh $COL.shadow $COL.shadow
$sh.SetAttribute('transform', 'translate(8 6)'); $sh.SetAttribute('filter', "url(#${P}soft)"); $sh.SetAttribute('opacity', '.9')
$wallsAll = El 'g' @{ id = "${P}WALLS_3D" }
$wallsAll.AppendChild($sh) | Out-Null

# 4. glass walls: windows stacked with low opacity
$glass = El 'g' @{ id = "${P}GLASS_3D"; opacity = '.10' }
for ($i = 1; $i -le $WALL_H; $i++) {
  $cp = $windows.CloneNode($true); Strip-Ids $cp
  $cp.SetAttribute('transform', "translate($($DIR[0]*$i) $($DIR[1]*$i))"); $glass.AppendChild($cp) | Out-Null
}

# 5. walls: dark sides (stack) + lit top face at full height
for ($i = 0; $i -lt $WALL_H; $i++) {
  $cp = $walls.CloneNode($true); Strip-Ids $cp; Paint $cp $COL.side $COL.side
  $cp.SetAttribute('transform', "translate($($DIR[0]*$i) $($DIR[1]*$i))"); $wallsAll.AppendChild($cp) | Out-Null
}
$walls.SetAttribute('transform', "translate($($DIR[0]*$WALL_H) $($DIR[1]*$WALL_H))")
Paint $walls $COL.top $COL.topEdge
$winTop = $windows.CloneNode($true); Strip-Ids $winTop
$winTop.SetAttribute('transform', "translate($($DIR[0]*$WALL_H) $($DIR[1]*$WALL_H))")

$layer.RemoveChild($walls) | Out-Null
$layer.InsertBefore($glass, $windows.NextSibling) | Out-Null
$layer.AppendChild($wallsAll) | Out-Null
$layer.AppendChild($winTop) | Out-Null
$layer.AppendChild($walls) | Out-Null

# lamps above everything (they hang from the ceiling)
$lamps.ParentNode.RemoveChild($lamps) | Out-Null
$svg.AppendChild($lamps) | Out-Null

$set = New-Object System.Xml.XmlWriterSettings; $set.OmitXmlDeclaration = $true
$set.Encoding = New-Object System.Text.UTF8Encoding($false)
$w = [System.Xml.XmlWriter]::Create($OUT, $set); $x.Save($w); $w.Close()
"-> {0} ({1:N0} KB)" -f $OUT, ((Get-Item $OUT).Length / 1KB)
