param([string]$In, [string]$Out, [int]$Max = 1600, [int]$Seed = 1)
# Resize to max width and apply a CCTV look: muted colours, cool tint, contrast, softness, vignette, grain.
Add-Type -AssemblyName System.Drawing
if (-not ("Cctv" -as [type])) {
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class Cctv {
  public static void Apply(Bitmap b, int seed) {
    var r = new Rectangle(0, 0, b.Width, b.Height);
    var d = b.LockBits(r, ImageLockMode.ReadWrite, PixelFormat.Format24bppRgb);
    int n = d.Stride * b.Height; var px = new byte[n]; Marshal.Copy(d.Scan0, px, 0, n);
    var rnd = new Random(seed); double cx = b.Width / 2.0, cy = b.Height / 2.0, rmax = Math.Sqrt(cx * cx + cy * cy);
    for (int y = 0; y < b.Height; y++) for (int x = 0; x < b.Width; x++) {
      int i = y * d.Stride + x * 3;
      double B = px[i], G = px[i + 1], R = px[i + 2];
      double L = 0.299 * R + 0.587 * G + 0.114 * B;
      const double sat = 0.62;                       // keep 62 % of the colour
      R = L + (R - L) * sat; G = L + (G - L) * sat; B = L + (B - L) * sat;
      R *= 0.95; G *= 1.00; B *= 1.04;               // cool, slightly green-blue sensor tint
      R = 128 + (R - 128) * 1.10 + 4; G = 128 + (G - 128) * 1.10 + 4; B = 128 + (B - 128) * 1.10 + 6; // contrast, lifted blacks
      double dd = Math.Sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) / rmax;
      double v = 1 - 0.38 * Math.Pow(dd, 2.2);       // vignette
      double g = (rnd.NextDouble() - 0.5) * 14;      // grain
      px[i + 2] = Cl(R * v + g); px[i + 1] = Cl(G * v + g); px[i] = Cl(B * v + g);
    }
    Marshal.Copy(px, 0, d.Scan0, n); b.UnlockBits(d);
  }
  static byte Cl(double v) { return (byte)(v < 0 ? 0 : v > 255 ? 255 : v); }
}
"@
}
$img = [System.Drawing.Image]::FromFile((Resolve-Path $In))
$s = [Math]::Min(1.0, [double]$Max / $img.Width); $w = [int]($img.Width * $s); $h = [int]($img.Height * $s)
# softness: render at 75 % then scale back up (CCTV lenses are never razor sharp)
$sw = [int]($w * 0.75); $sh = [int]($h * 0.75)
$small = New-Object System.Drawing.Bitmap $sw, $sh
$g = [System.Drawing.Graphics]::FromImage($small); $g.InterpolationMode = "HighQualityBicubic"; $g.DrawImage($img, 0, 0, $sw, $sh); $g.Dispose()
$bmp = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$g = [System.Drawing.Graphics]::FromImage($bmp); $g.InterpolationMode = "HighQualityBilinear"; $g.DrawImage($small, 0, 0, $w, $h); $g.Dispose()
[Cctv]::Apply($bmp, $Seed)
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$ep = New-Object System.Drawing.Imaging.EncoderParameters 1
$ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 82L
$outFull = [System.IO.Path]::GetFullPath((Join-Path (Get-Location) $Out))
$bmp.Save($outFull, $codec, $ep)
$bmp.Dispose(); $small.Dispose(); $img.Dispose()
"{0} -> {1} {2}x{3} {4} KB" -f (Split-Path $In -Leaf), (Split-Path $Out -Leaf), $w, $h, [int]((Get-Item $outFull).Length / 1KB)
