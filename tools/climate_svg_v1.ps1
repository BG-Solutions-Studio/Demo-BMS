# climate_svg_v1.ps1 - Illustrator source for the CLIMATE plan of the first floor:
#   demo_source/illustrator/p1_v6.svg (lighting source)  ->  demo_source/illustrator/p21_climate_v1.svg
# - lamp layer removed (not needed on the climate plan)
# - new layer ROOMS right above FLOOR with one shape per climate zone; the id of each
#   shape = room id in climate JS (master, mbath, laundry, bedroom, bath, office).
#   Edit the shapes in Illustrator (any shape: rect, polygon, path), keep the ids.
#   Colours here are only for drawing; the dashboard paints the zones itself.
# Usage: powershell -ExecutionPolicy Bypass -File tools\climate_svg_v1.ps1

$ErrorActionPreference = 'Stop'
$DIR = Join-Path (Split-Path -Parent $PSScriptRoot) '../demo_source/illustrator'
$IN  = Join-Path $DIR 'p1_v6.svg'
$OUT = Join-Path $DIR 'p21_climate_v1.svg'
$SVGNS = 'http://www.w3.org/2000/svg'

# id, x, y, w, h (same zones as climate_v1.js), drawing colour
$ROOMS = @(
  @('master',  1235, 230, 433, 620, '#2448eb'),
  @('mbath',    945, 603, 277, 247, '#e2103a'),
  @('laundry',  797, 603, 135, 247, '#8c9bd2'),
  @('bedroom',  250, 603, 536, 247, '#e2103a'),
  @('bath',     556, 230, 152, 240, '#8c9bd2'),
  @('office',   250, 200, 268, 388, '#2448eb')
)

$x = New-Object System.Xml.XmlDocument
$x.PreserveWhitespace = $true
$x.Load($IN)
$ns = New-Object System.Xml.XmlNamespaceManager($x.NameTable); $ns.AddNamespace('s', $SVGNS)
$top = $x.DocumentElement

# lamps out
foreach ($n in @($top.SelectNodes("//s:g[@id='p11_LAMPS' or @id='LAMPS']", $ns))) { $n.ParentNode.RemoveChild($n) | Out-Null }

# ROOMS layer after FLOOR
$floor = $top.SelectSingleNode("//s:g[@id='p11_FLOOR' or @id='FLOOR']", $ns)
$layer = $x.CreateElement('g', $SVGNS)
$layer.SetAttribute('id', 'ROOMS')
foreach ($r in $ROOMS) {
  $e = $x.CreateElement('rect', $SVGNS)
  $e.SetAttribute('id', $r[0])
  $e.SetAttribute('x', $r[1]); $e.SetAttribute('y', $r[2])
  $e.SetAttribute('width', $r[3]); $e.SetAttribute('height', $r[4])
  $e.SetAttribute('fill', $r[5]); $e.SetAttribute('fill-opacity', '.35')
  $e.SetAttribute('stroke', $r[5]); $e.SetAttribute('stroke-width', '1.5')
  $layer.AppendChild($e) | Out-Null
}
if ($floor) { $floor.ParentNode.InsertAfter($layer, $floor) | Out-Null } else { $top.AppendChild($layer) | Out-Null }

$set = New-Object System.Xml.XmlWriterSettings; $set.Encoding = New-Object System.Text.UTF8Encoding($false)
$w = [System.Xml.XmlWriter]::Create($OUT, $set); $x.Save($w); $w.Close()
"-> $OUT"
