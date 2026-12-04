# split_floors_v1.ps1 - splits the combined Illustrator file (both floors aligned on one
# artboard) into two sources with the same 1920x1080 frame and the same coordinates:
#   demo_source/illustrator/p10_11v8.svg  ->  demo_source/illustrator/p0_v8.svg (group p10_svg)  +  demo_source/illustrator/p1_v6.svg (group p11_svg)
# Styles/defs are copied to both files, the floor group is unwrapped to the top level.
# Usage: powershell -ExecutionPolicy Bypass -File tools\split_floors_v1.ps1

$ErrorActionPreference = 'Stop'
$ROOTDIR = Split-Path -Parent $PSScriptRoot
$IN      = Join-Path $ROOTDIR '../demo_source/illustrator/p10_11v8.svg'
$OUTDIR  = Join-Path $ROOTDIR '../demo_source/illustrator'
$PARTS   = [ordered]@{ 'p10_svg' = 'p0_v8.svg'; 'p11_svg' = 'p1_v6.svg' }
$SVGNS   = 'http://www.w3.org/2000/svg'

foreach ($keep in $PARTS.Keys) {
  $x = New-Object System.Xml.XmlDocument
  $x.PreserveWhitespace = $true
  $x.Load($IN)
  $ns = New-Object System.Xml.XmlNamespaceManager($x.NameTable); $ns.AddNamespace('s', $SVGNS)
  $top = $x.DocumentElement
  foreach ($other in $PARTS.Keys) {
    $g = $top.SelectSingleNode("s:g[@id='$other']", $ns)
    if (-not $g) { throw "group $other not found" }
    if ($other -ne $keep) {
      $top.RemoveChild($g) | Out-Null
      # defs of the other floor (e.g. p11_floor_grid) are not needed here
      $pre = $other -replace 'svg$', ''
      foreach ($d in @($top.SelectNodes("s:defs/*[starts-with(@id,'$pre')]", $ns))) { $d.ParentNode.RemoveChild($d) | Out-Null }
      continue
    }
    # unwrap: children go to the top level in the same place, wrapper removed
    foreach ($c in @($g.ChildNodes)) { $top.InsertBefore($c, $g) | Out-Null }
    $top.RemoveChild($g) | Out-Null
  }
  $out = Join-Path $OUTDIR $PARTS[$keep]
  $set = New-Object System.Xml.XmlWriterSettings; $set.Encoding = New-Object System.Text.UTF8Encoding($false)
  $w = [System.Xml.XmlWriter]::Create($out, $set); $x.Save($w); $w.Close()
  "{0} -> {1} ({2:N0} KB)" -f $keep, $PARTS[$keep], ((Get-Item $out).Length / 1KB)
}
