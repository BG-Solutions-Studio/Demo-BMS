# export_clean_svg_v1.ps1 - clean plan SVGs (only chosen layers) from plans/*_v13.svg
# Keeps the listed groups (with their parents and children) + <defs>, removes everything else.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File tools/export_clean_svg_v1.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root "../demo_source/clean_plans"  # outside the repo
New-Item -ItemType Directory -Force $out | Out-Null

# source, output, groups to keep, groups to drop inside the kept ones
$jobs = @(
  @{ src = "plans\p10_v13.svg"; dst = "ground_floor_walls_windows_v1.svg"; keep = @("p10_walls", "p10_windows"); drop = @() },
  @{ src = "plans\p11_v13.svg"; dst = "first_floor_walls_windows_v1.svg"; keep = @("p11_WALLS", "p11_WINDOWS"); drop = @() },
  @{ src = "plans\p12_v13.svg"; dst = "garden_ground_floor_walls_v1.svg"; keep = @("p12_LANDSCAPE", "p12_garage", "p12_walls"); drop = @("p12_CAR1", "p12_CAR2") }
)

foreach ($j in $jobs) {
  $xml = New-Object System.Xml.XmlDocument
  $xml.PreserveWhitespace = $false
  $xml.Load((Join-Path $root $j.src))
  $all = @($xml.SelectNodes("//*"))
  $byId = @{}
  foreach ($n in $all) { $id = $n.GetAttribute("id"); if ($id) { $byId[$id] = $n } }

  # nodes to keep: the kept groups, their ancestors, everything inside them, and <defs>
  $keep = New-Object System.Collections.Generic.HashSet[System.Xml.XmlNode]
  foreach ($id in $j.keep) {
    $g = $byId[$id]
    if (-not $g) { throw "no group $id in $($j.src)" }
    foreach ($d in @($g.SelectNodes("descendant-or-self::*"))) { [void]$keep.Add($d) }
    $p = $g.ParentNode
    while ($p -and $p.NodeType -eq "Element") { [void]$keep.Add($p); $p = $p.ParentNode }
  }
  foreach ($d in @($xml.SelectNodes("//*[local-name()='defs']/descendant-or-self::*"))) { [void]$keep.Add($d) }

  foreach ($n in $all) { if (-not $keep.Contains($n) -and $n.ParentNode) { [void]$n.ParentNode.RemoveChild($n) } }
  foreach ($id in $j.drop) { $g = $byId[$id]; if ($g -and $g.ParentNode) { [void]$g.ParentNode.RemoveChild($g) } }

  # standalone file: dark background, no stand class
  $svg = $xml.DocumentElement
  $svg.RemoveAttribute("class")
  $svg.SetAttribute("style", "background:#0b0e14")
  $dst = Join-Path $out $j.dst
  $xml.Save($dst)
  "{0,-40} {1,8:N0} bytes" -f $j.dst, (Get-Item $dst).Length
}
