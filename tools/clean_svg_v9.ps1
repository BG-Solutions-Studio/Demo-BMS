# clean_svg_v9.ps1 - prepares Illustrator SVG exports for the BMS demo.
#
# What it does (geometry is NOT touched):
#   - removes <style>, comments, the full-frame background rect (Layer_2), embedded <image>s
#     and every layer hidden in Illustrator (class with display:none)
#   - turns Illustrator classes .stN into plain SVG attributes (fill, stroke ...),
#     so plans can live on one page without class collisions;
#     non-stN classes (gt-*, sc-*, ws-*) are kept AND inlined
#   - removes data-name, prefixes every id with p<plan>_ (and fixes url(#...) refs)
#   - writes plans/p<plan>_v<ver>.svg and one JS file with all plans as strings
#   - v2: optional recolour ($RESTYLE), v3: sources p0_v2/p1_v2 (wooden stairs, decks, corridor), no recolour, drops stray labels in lamp layers
#
# Usage (PowerShell):  .\tools\clean_svg_v9.ps1
# Edit the $PLANS list below when plan numbers or source files change.

$ErrorActionPreference = 'Stop'
$ROOT = Split-Path -Parent $PSScriptRoot           # demo/
$SRC  = Join-Path $ROOT 'demo house'
$OUT  = Join-Path $ROOT 'plans'
$VER  = 'v9'

# plan number -> source file (number = LM plan id, used for the id prefix)
$PLANS = [ordered]@{
  '10' = 'p0_v8.svg'                       # ground floor, interior
  '11' = 'p1_v6.svg'                       # first floor
  '12' = 'p0garage-garden_roof_v9.svg'   # roof, garage, garden
}

# Garden palette for the interior plans (colours taken from p0garage-garden_roof_v8).
# Rules run in order; scope = XPath of elements to look at, where = attributes that
# must match, set = attributes to write. Lamp layers are not touched (JS styles them).
$GARDEN = @(
  # terrace decks (hatched areas clipped in Illustrator) -> wooden deck
  @{ scope = '//s:g[@clip-path]//*'; where = @{ stroke = '#ffd645' }; set = @{ fill = '#17130e'; stroke = '#3a3022'; 'stroke-width' = '.5' } },
  # furniture, doors, sanitary -> muted sand (garden loungers)
  @{ scope = '//*'; where = @{ stroke = '#ffd645' }; set = @{ stroke = '#b5a879'; 'stroke-width' = '.6' } },
  # walls -> dark fill, grey edge (garden roof / posts)
  @{ scope = '//*'; where = @{ fill = '#1a1a1a'; stroke = '#e5e5e5' }; set = @{ fill = '#161616'; stroke = '#6a6a6a'; 'stroke-width' = '.75' } },
  # windows -> thinner glass line
  @{ scope = '//*'; where = @{ stroke = '#3fa9ff'; 'stroke-width' = '3' }; set = @{ 'stroke-width' = '2'; 'stroke-opacity' = '.85' } }
)
$RESTYLE = @{}   # v3: interior keeps its own colours (yellow furniture); was: @{ '10' = $GARDEN; '11' = $GARDEN }

$SVGNS = 'http://www.w3.org/2000/svg'
$XLINK = 'http://www.w3.org/1999/xlink'
$INLINE = 'fill','stroke','stroke-width','stroke-miterlimit','stroke-dasharray','stroke-linejoin',
          'stroke-linecap','stroke-opacity','fill-opacity','fill-rule','opacity','clip-path',
          'font-family','font-size','letter-spacing'

function Read-Css([string]$css) {
  # returns list of @{ classes = [..]; props = ordered map } in source order
  $rules = @()
  foreach ($m in [regex]::Matches($css, '([^{}]+)\{([^}]*)\}')) {
    $classes = @($m.Groups[1].Value.Split(',') | % { $_.Trim().TrimStart('.') } | ? { $_ })
    $props = [ordered]@{}
    foreach ($decl in $m.Groups[2].Value.Split(';')) {
      $kv = $decl.Split(':', 2)
      if ($kv.Count -eq 2) { $props[$kv[0].Trim()] = $kv[1].Trim() }
    }
    $rules += ,@{ classes = $classes; props = $props }
  }
  return ,$rules
}

function Get-Props($rules, [string[]]$classes) {
  $res = [ordered]@{}
  foreach ($r in $rules) {
    foreach ($c in $classes) { if ($r.classes -contains $c) { foreach ($k in $r.props.Keys) { $res[$k] = $r.props[$k] }; break } }
  }
  return $res
}

New-Item -ItemType Directory -Force $OUT | Out-Null
$jsParts = @()

foreach ($plan in $PLANS.Keys) {
  $file = Join-Path $SRC $PLANS[$plan]
  $pre  = "p${plan}_"
  $x = New-Object System.Xml.XmlDocument
  $x.PreserveWhitespace = $false
  $x.Load($file)
  $ns = New-Object System.Xml.XmlNamespaceManager($x.NameTable)
  $ns.AddNamespace('s', $SVGNS)
  $svg = $x.DocumentElement

  $styleNode = $svg.SelectSingleNode('//s:style', $ns)
  $rules = Read-Css $styleNode.InnerText

  # 1. remove style, comments, background, images, hidden layers
  $styleNode.ParentNode.RemoveChild($styleNode) | Out-Null
  foreach ($n in @($x.SelectNodes('//comment()'))) { $n.ParentNode.RemoveChild($n) | Out-Null }
  foreach ($n in @($svg.SelectNodes('//s:image', $ns))) { $n.ParentNode.RemoveChild($n) | Out-Null }
  # stray Illustrator labels inside lamp layers (e.g. "living area spots")
  foreach ($n in @($svg.SelectNodes('//s:g[starts-with(@id,"LAMPS")]//s:text', $ns))) { $n.ParentNode.RemoveChild($n) | Out-Null }
  # background: only full-frame rects (1920x1080) of Layer_2 go; anything else drawn
  # in that layer (e.g. the garage floor) stays
  $bg = $svg.SelectSingleNode("s:g[@id='Layer_2']", $ns)
  if ($bg) {
    foreach ($r in @($bg.SelectNodes('s:rect', $ns))) {
      if ([double]$r.GetAttribute('width') -ge 1920 -and [double]$r.GetAttribute('height') -ge 1080) { $bg.RemoveChild($r) | Out-Null }
    }
    if (-not $bg.SelectSingleNode('*')) { $svg.RemoveChild($bg) | Out-Null }
  }
  foreach ($n in @($svg.SelectNodes('//*[@class]', $ns))) {
    $p = Get-Props $rules ($n.GetAttribute('class').Split(' '))
    if ($p['display'] -eq 'none' -and $n.ParentNode) { $n.ParentNode.RemoveChild($n) | Out-Null }
  }
  # empty groups left after removing images
  do {
    $empty = @($svg.SelectNodes('//s:g[not(*)]', $ns))
    foreach ($n in $empty) { $n.ParentNode.RemoveChild($n) | Out-Null }
  } while ($empty.Count -gt 0)
  $defs = $svg.SelectSingleNode('s:defs', $ns)
  if ($defs -and -not $defs.HasChildNodes) { $svg.RemoveChild($defs) | Out-Null }

  # 2. classes -> attributes
  foreach ($n in @($svg.SelectNodes('//*[@class]', $ns))) {
    $classes = $n.GetAttribute('class').Split(' ') | ? { $_ }
    $p = Get-Props $rules $classes
    foreach ($k in $p.Keys) {
      if ($INLINE -contains $k) {
        $v = $p[$k] -replace 'px$', ''
        if ($k -eq 'font-family') { $v = 'Montserrat, sans-serif' }
        $n.SetAttribute($k, $v)
      }
    }
    $keep = @($classes | ? { $_ -notmatch '^st\d+$' })
    if ($keep.Count) { $n.SetAttribute('class', ($keep -join ' ')) } else { $n.RemoveAttribute('class') }
  }

  # 2b. palette (only colours; lamp layers skipped)
  $changed = 0
  foreach ($rule in @($RESTYLE[$plan])) {
    if (-not $rule) { continue }
    foreach ($n in @($svg.SelectNodes($rule.scope, $ns))) {
      if ($n.SelectSingleNode('ancestor-or-self::s:g[starts-with(@id,"LAMPS")]', $ns)) { continue }
      $ok = $true
      foreach ($k in $rule.where.Keys) { if ($n.GetAttribute($k) -ne $rule.where[$k]) { $ok = $false; break } }
      if (-not $ok) { continue }
      foreach ($k in $rule.set.Keys) { $n.SetAttribute($k, $rule.set[$k]) }
      $changed++
    }
  }

  # 3. ids: drop data-name, prefix ids, fix references
  foreach ($n in @($svg.SelectNodes('//*[@data-name]', $ns))) { $n.RemoveAttribute('data-name') }
  $svg.RemoveAttribute('id')
  $seen = @{}
  $dups = @()
  foreach ($n in @($svg.SelectNodes('//*[@id]', $ns))) {
    # v4: a file already cleaned once (then edited in Illustrator) has p<plan>_ ids - strip, then prefix again
    $id = $n.GetAttribute('id') -replace '^p\d+_', ''
    if ($seen[$id]) { $dups += $id }
    $seen[$id] = $true
    $n.SetAttribute('id', $pre + $id)
  }
  foreach ($n in @($svg.SelectNodes('//*', $ns))) {
    foreach ($a in @($n.Attributes)) {
      if ($a.Value -match 'url\(#') { $a.Value = $a.Value -replace 'url\(#(p\d+_)?', "url(#$pre" }
      if ($a.LocalName -eq 'href' -and $a.Value.StartsWith('#')) { $a.Value = '#' + $pre + ($a.Value.Substring(1) -replace '^p\d+_', '') }
    }
  }
  $svg.SetAttribute('id', "${pre}svg")
  $svg.SetAttribute('class', 'bms-plan-svg')
  $svg.RemoveAttribute('version')

  # 4. write
  $sw = New-Object System.IO.StringWriter
  $set = New-Object System.Xml.XmlWriterSettings
  $set.OmitXmlDeclaration = $true
  $set.Indent = $false
  $w = [System.Xml.XmlWriter]::Create($sw, $set)
  $svg.WriteTo($w); $w.Flush()
  $text = $sw.ToString()
  $outFile = Join-Path $OUT "p${plan}_$VER.svg"
  [System.IO.File]::WriteAllText($outFile, $text, (New-Object System.Text.UTF8Encoding($false)))
  $jsParts += "  " + $plan + ": " + ($text | ConvertTo-Json -Compress)
  "{0,-4} {1,-32} -> {2} ({3:N0} KB, recoloured {5}){4}" -f $plan, $PLANS[$plan], (Split-Path -Leaf $outFile), ($text.Length / 1KB),
    $(if ($dups.Count) { "  DUPLICATE IDS: " + (($dups | Select-Object -Unique) -join ', ') } else { '' }), $changed
}

$js = "// plans_svg_$VER.js - generated by tools/clean_svg_v9.ps1, do not edit by hand.`n" +
      "// Cleaned plan SVGs as strings, keyed by LM plan number.`n" +
      "window.BMS_SVG = {`n" + ($jsParts -join ",`n") + "`n};`n"
[System.IO.File]::WriteAllText((Join-Path $OUT "plans_svg_$VER.js"), $js, (New-Object System.Text.UTF8Encoding($false)))
"JS  -> plans_svg_$VER.js ({0:N0} KB)" -f ($js.Length / 1KB)
