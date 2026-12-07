# ahu_layout_svg_v1.ps1 - layout SVG of the VENTILATION (AHU) page for Illustrator (1920 x 1080 stage):
#   the AHU pictures embedded (base64, so nothing gets lost), ducts, chevron groups, labels, ports,
#   and plain placeholder rectangles for the header / menus / right panel. Every element is its own
#   named group (id = layer name in Illustrator) so it can be moved; the layout is read back from it.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File tools/ahu_layout_svg_v1.ps1
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$img = Join-Path $root "technical\img\ahu"
$out = Join-Path $root "..\demo_source\illustrator\ahu"
New-Item -ItemType Directory -Force $out | Out-Null
$inv = [Globalization.CultureInfo]::InvariantCulture
function N($v) { ([double]$v).ToString("0.##", $inv) }

# scheme box on the stage (= TECHNICAL layout.svg) - the coordinates below are inside it (as ahu_v2.js)
$OX = 170; $OY = 150
$H = 92; $TOP = 300; $BOT = 560; $RX = 615; $RY = 430

# picture: id, file, centre x / y (scheme box), display width; frame strips: frames (first frame only)
$parts = @(
  @{ id = "exchanger_rotor"; f = "exchanger_rotor_run.png"; x = $RX; y = $RY; w = 204 },
  @{ id = "exhaust_damper"; f = "damper_02.png"; x = 335; y = $TOP; w = 80 },
  @{ id = "extract_filter"; f = "filter_clean.png"; x = 860; y = $TOP; w = 80 },
  @{ id = "extract_fan"; f = "fan_a_stop.png"; x = 1010; y = $TOP; w = 104 },
  @{ id = "intake_damper"; f = "damper_04.png"; x = 268; y = $BOT; w = 80 },
  @{ id = "intake_filter"; f = "filter_clean.png"; x = 412; y = $BOT; w = 80 },
  @{ id = "heater"; f = "heater_water_on.png"; x = 860; y = $BOT; w = 80 },
  @{ id = "pump"; f = "pump_off.png"; x = 826; y = 646; w = 64 },
  @{ id = "supply_fan"; f = "fan_b_stop.png"; x = 1015; y = $BOT; w = 104 }
)
# labels: id, x, y (top left), name, value
$labels = @(
  @("label_exhaust_damper", 295, 196, "EXHAUST DAMPER", "OPEN 90%"),
  @("label_extract_filter", 820, 196, "FILTER", "CLEAR"),
  @("label_extract_fan", 960, 196, "EXTRACT FAN", "100%"),
  @("label_intake_damper", 228, 456, "INTAKE DAMPER", "OPEN 65%"),
  @("label_intake_filter", 372, 456, "FILTER", "CLEAR"),
  @("label_heater", 820, 456, "HEATER", "100%"),
  @("label_supply_fan", 965, 456, "SUPPLY FAN", "100%"),
  @("label_pump", 730, 640, "PUMP", "90%"),
  @("label_exchanger", ($RX + 118), ($RY - 22), "EXCHANGER", "97%")
)
# status lamps (green dots)
$lamps = @(@("lamp_extract_fan", 1062, 230), @("lamp_heater", 918, 490), @("lamp_supply_fan", 1068, 490))
# ports: id, x, y, anchor, temperature, humidity
$ports = @(
  @("port_outdoor", 0, ($RY - 44), "start", ("17.2" + [char]176 + "C"), "42%"),
  @("port_extract", 1230, ($TOP - 44), "end", ("22.1" + [char]176 + "C"), "33%"),
  @("port_supply", 1230, ($BOT - 44), "end", ("24.6" + [char]176 + "C"), "29%")
)
# ducts: id, x0, x1, y, dir (-1 air to the left, 1 to the right)
$ducts = @(@("duct_exhaust", 150, 505, $TOP, -1), @("duct_extract", 725, 1090, $TOP, -1), @("duct_outdoor", 150, 505, $BOT, 1), @("duct_supply", 725, 1090, $BOT, 1))

$sb = New-Object System.Text.StringBuilder
function A($s) { [void]$sb.AppendLine($s) }
A '<?xml version="1.0" encoding="UTF-8"?>'
A '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1920" height="1080" viewBox="0 0 1920 1080">'
A '<!-- AHU / VENTILATION page layout. Move the groups, keep their ids. Scheme box = 170,150 .. 1400,1030. -->'

# background + placeholders (not part of the scheme)
A '<g id="PAGE_placeholders">'
A '  <rect id="background" width="1920" height="1080" fill="#050a16"/>'
A '  <rect id="title_VENTILATION" x="48" y="30" width="420" height="80" rx="8" fill="none" stroke="#3a4560" stroke-dasharray="6 6"/>'
A '  <text x="60" y="88" font-family="Montserrat" font-size="52" font-weight="800" font-style="italic" fill="#eef0f4">VENTILATION</text>'
A '  <rect id="main_menu" x="560" y="30" width="800" height="54" rx="27" fill="#16203a" stroke="#3a4560"/>'
A '  <rect id="sub_tabs" x="740" y="100" width="440" height="40" rx="20" fill="#16203a" stroke="#3a4560"/>'
A '  <rect id="clock" x="1700" y="36" width="172" height="50" rx="6" fill="none" stroke="#3a4560" stroke-dasharray="6 6"/>'
A '  <rect id="right_panel" x="1432" y="150" width="440" height="890" rx="18" fill="#101a30" stroke="#3a4560"/>'
A '  <text x="1852" y="184" text-anchor="end" font-family="Montserrat" font-size="17" font-weight="700" fill="#eef0f4">VENTILATION</text>'
A '  <rect id="scheme_area" x="170" y="150" width="1230" height="880" fill="none" stroke="#2a3550" stroke-dasharray="4 8"/>'
A '</g>'

A '<g id="SCHEME">'
# ducts + chevron groups
A '<g id="DUCTS">'
foreach ($d in $ducts) {
  $id, $x0, $x1, $y, $dir = $d; $x0 += $OX; $x1 += $OX; $y += $OY; $h = $H / 2; $n = $h * 0.85
  if ($dir -lt 0) { $p = "M$(N $x0) $(N $y) L$(N ($x0+$n)) $(N ($y-$h)) L$(N $x1) $(N ($y-$h)) L$(N ($x1-$n)) $(N $y) L$(N $x1) $(N ($y+$h)) L$(N ($x0+$n)) $(N ($y+$h)) Z" }
  else { $p = "M$(N $x1) $(N $y) L$(N ($x1-$n)) $(N ($y-$h)) L$(N $x0) $(N ($y-$h)) L$(N ($x0+$n)) $(N $y) L$(N $x0) $(N ($y+$h)) L$(N ($x1-$n)) $(N ($y+$h)) Z" }
  A "  <path id=""$id"" d=""$p"" fill=""#1c2333"" stroke=""#2c3650""/>"
}
A '</g>'
A '<g id="ARROWS">'
$CH = "19.86,56.71 44.83,28.39 19.86,0.07 0.07,0 24.96,28.39 0,56.71"; $CK = 0.8
foreach ($d in $ducts) {
  $id, $x0, $x1, $y, $dir = $d
  $len = $x1 - $x0; $gx = $x0 + $OX + ($len - 4 * 44.83 * $CK) / 2; $gy = $y + $OY - 56.71 * $CK / 2
  A "  <g id=""arrows_$($id.Substring(5))"">"
  for ($i = 0; $i -lt 4; $i++) {
    $o = N (0.3 + $i * 0.23)
    if ($dir -gt 0) { $t = "translate($(N ($gx + $i*44.83*$CK)) $(N $gy)) scale($CK)" }
    else { $t = "translate($(N ($gx + 4*44.83*$CK - $i*44.83*$CK)) $(N $gy)) scale(-$CK $CK)" }
    A "    <polygon points=""$CH"" transform=""$t"" fill=""#e5e8ee"" stroke=""#C9FF27"" stroke-width=""1.2"" opacity=""$o""/>"
  }
  A '  </g>'
}
A '</g>'

# pictures (embedded)
A '<g id="PARTS">'
foreach ($p in $parts) {
  $file = Join-Path $img $p.f
  $bm = [System.Drawing.Image]::FromFile($file); $iw = $bm.Width; $ih = $bm.Height; $bm.Dispose()
  if ($p.f -like "*_run.png" -and $p.f -like "fan*") { $iw = $iw / 10 }
  $w = $p.w; $hh = $w * $ih / $iw
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($file))
  $x = $p.x + $OX - $w / 2; $y = $p.y + $OY - $hh / 2
  A "  <image id=""$($p.id)"" x=""$(N $x)"" y=""$(N $y)"" width=""$(N $w)"" height=""$(N $hh)"" xlink:href=""data:image/png;base64,$b64""/>"
}
A '</g>'

A '<g id="LAMPS">'
foreach ($l in $lamps) { A "  <circle id=""$($l[0])"" cx=""$(N ($l[1]+$OX))"" cy=""$(N ($l[2]+$OY))"" r=""7"" fill=""#34c759""/>" }
A '</g>'

A '<g id="LABELS" font-family="Montserrat">'
foreach ($l in $labels) {
  $x = N ($l[1] + $OX); $y = $l[2] + $OY
  A "  <g id=""$($l[0])""><text x=""$x"" y=""$(N ($y+12))"" font-size=""12"" font-weight=""700"" letter-spacing=""1"" fill=""#eef0f4"">$($l[3])</text><text x=""$x"" y=""$(N ($y+34))"" font-size=""19"" font-weight=""300"" fill=""#c9cfdb"">$($l[4])</text></g>"
}
A '</g>'

A '<g id="PORTS" font-family="Montserrat">'
foreach ($p in $ports) {
  $x = N ($p[1] + $OX); $y = $p[2] + $OY
  A "  <g id=""$($p[0])""><text x=""$x"" y=""$(N ($y+30))"" text-anchor=""$($p[3])"" font-size=""30"" fill=""#eef0f4"">$($p[4])</text><text x=""$x"" y=""$(N ($y+66))"" text-anchor=""$($p[3])"" font-size=""26"" fill=""#c9cfdb"">$($p[5])</text></g>"
}
A '</g>'
A '</g>'
A '</svg>'

$dst = Join-Path $out "ahu_layout_v1.svg"
[IO.File]::WriteAllText($dst, $sb.ToString(), (New-Object System.Text.UTF8Encoding($false)))
"{0}  {1:N0} bytes" -f (Resolve-Path $dst), (Get-Item $dst).Length
