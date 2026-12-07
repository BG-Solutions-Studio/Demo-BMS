param(
  [string]$In = (Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) "demo_source\images\ahu"),
  [string]$Out = (Join-Path (Split-Path -Parent $PSScriptRoot) "technical\img\ahu")
)
# ahu_images_v1.ps1 - AHU pictures for the TECHNICAL / AHU page, made light for LM:
#   only the pictures the page uses. PNG renders -> resized PNG (alpha kept); animated GIF -> frame strip PNG (frames side by side,
#   played in CSS with steps()). Arrows are drawn in CSS (no SVG art).
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File tools/ahu_images_v1.ps1
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force $Out | Out-Null

function Resize([System.Drawing.Image]$img, [int]$w) {
  $h = [int][Math]::Round($img.Height * $w / $img.Width)
  $b = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($b)
  $g.InterpolationMode = "HighQualityBicubic"; $g.SmoothingMode = "HighQuality"; $g.PixelOffsetMode = "HighQuality"; $g.CompositingQuality = "HighQuality"
  $g.DrawImage($img, 0, 0, $w, $h); $g.Dispose()
  return $b
}
function Png([string]$src, [string]$dst, [int]$w) {
  $img = [System.Drawing.Image]::FromFile((Join-Path $In $src))
  $b = Resize $img $w; $img.Dispose()
  $p = Join-Path $Out $dst; $b.Save($p, [System.Drawing.Imaging.ImageFormat]::Png); $b.Dispose()
  "{0,-26} {1,5}px {2,8:N0} B" -f $dst, $w, (Get-Item $p).Length
}
# animated GIF -> sprite: frames left to right, every frame w px wide; prints frames + total ms
function Sprite([string]$src, [string]$dst, [int]$w) {
  $img = [System.Drawing.Image]::FromFile((Join-Path $In $src))
  $fd = New-Object System.Drawing.Imaging.FrameDimension($img.FrameDimensionsList[0])
  $n = $img.GetFrameCount($fd)
  $ms = 0
  try { $d = $img.GetPropertyItem(0x5100).Value; for ($i = 0; $i -lt $n; $i++) { $ms += [BitConverter]::ToInt32($d, $i * 4) * 10 } } catch {}
  $h = [int][Math]::Round($img.Height * $w / $img.Width)
  $s = New-Object System.Drawing.Bitmap(($w * $n), $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($s)
  $g.InterpolationMode = "HighQualityBicubic"; $g.SmoothingMode = "HighQuality"; $g.PixelOffsetMode = "HighQuality"
  for ($i = 0; $i -lt $n; $i++) { [void]$img.SelectActiveFrame($fd, $i); $g.DrawImage($img, $i * $w, 0, $w, $h) }
  $g.Dispose(); $img.Dispose()
  $p = Join-Path $Out $dst; $s.Save($p, [System.Drawing.Imaging.ImageFormat]::Png); $s.Dispose()
  "{0,-26} {1,5}px {2,8:N0} B  frames={3} ms={4} h={5}" -f $dst, $w, (Get-Item $p).Length, $n, $ms, $h
}

# dampers: 0001 = open ... 0010 = closed (10 positions)
1..10 | ForEach-Object { Png ("przepustnica{0:D4}.png" -f $_) ("damper_{0:D2}.png" -f $_) 140 }
Png "filtr_clear.png" "filter_clean.png" 140
Png "filtr_dirty.png" "filter_dirty.png" 140
Png "heat-nv-0.png" "heater_water_off.png" 140
Png "heat-nv-1.png" "heater_water_on.png" 140
Png "went-stop-0000.png" "fan_a_stop.png" 180
Png "went-stop-0002.png" "fan_b_stop.png" 180
Sprite "went-run-0000-0001.gif" "fan_a_run.png" 180
Sprite "went-run-0002-0000.gif" "fan_b_run.png" 180
Png "Wymiennik.png" "exchanger_plate.png" 220
Png "wymiennik-stop.png" "exchanger_rotor_stop.png" 200
Png "wymiennik-run.png" "exchanger_rotor_run.png" 200
Png "pump-set-off.png" "pump_off.png" 160
Sprite "pump-set-on-0000.gif" "pump_on.png" 160
Sprite "green-lamp.gif" "lamp_green.png" 28
Sprite "red-lamp.gif" "lamp_red.png" 28
