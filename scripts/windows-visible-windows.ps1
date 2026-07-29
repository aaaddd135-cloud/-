param([int]$ExcludePid)

# This helper deliberately emits only one JSON array on stdout.  Electron converts the
# physical screen coordinates to its DIP overlay coordinates after parsing it.
$source = @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public struct RECT { public int Left, Top, Right, Bottom; }
public static class VisibleWindows {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc callback, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hWnd, uint command);
  [DllImport("user32.dll")] public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int index);
  [DllImport("user32.dll")] public static extern IntPtr GetShellWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr dpiContext);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hwnd, int attribute, out int value, int size);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hwnd, int attribute, out RECT value, int size);
}
'@
if (-not ('VisibleWindows' -as [type])) { Add-Type -TypeDefinition $source }

# Per-monitor-aware coordinates prevent PowerShell's DPI virtualisation from moving or
# resizing obstacles on mixed-scale monitor setups. -4 is PER_MONITOR_AWARE_V2.
[void][VisibleWindows]::SetThreadDpiAwarenessContext([IntPtr](-4))

$items = [System.Collections.Generic.List[object]]::new()
$shell = [VisibleWindows]::GetShellWindow()
$callback = [VisibleWindows+EnumProc]{
  param([IntPtr]$hwnd, [IntPtr]$ignored)
  if ($hwnd -eq $shell -or -not [VisibleWindows]::IsWindowVisible($hwnd) -or [VisibleWindows]::IsIconic($hwnd)) { return $true }
  # Owned popup windows and tool windows are transient UI (menus, tooltips, palettes),
  # not surfaces a pet should collide with.
  if ([VisibleWindows]::GetWindow($hwnd, 4) -ne [IntPtr]::Zero) { return $true } # GW_OWNER
  $exStyle = [VisibleWindows]::GetWindowLongPtr($hwnd, -20).ToInt64() # GWL_EXSTYLE
  if (($exStyle -band 0x80) -ne 0) { return $true } # WS_EX_TOOLWINDOW
  [uint32]$ownerPid = 0
  [VisibleWindows]::GetWindowThreadProcessId($hwnd, [ref]$ownerPid) | Out-Null
  if ($ownerPid -eq $ExcludePid) { return $true }
  $cloaked = 0
  if ([VisibleWindows]::DwmGetWindowAttribute($hwnd, 14, [ref]$cloaked, 4) -eq 0 -and $cloaked -ne 0) { return $true }
  $rect = [RECT]::new()
  # Extended frame bounds track the actually visible edge instead of invisible resize borders.
  if ([VisibleWindows]::DwmGetWindowAttribute($hwnd, 9, [ref]$rect, [Runtime.InteropServices.Marshal]::SizeOf([type][RECT])) -ne 0) {
    if (-not [VisibleWindows]::GetWindowRect($hwnd, [ref]$rect)) { return $true }
  }
  $width = $rect.Right - $rect.Left; $height = $rect.Bottom - $rect.Top
  if ($width -lt 64 -or $height -lt 64) { return $true }
  $items.Add([pscustomobject]@{ x=$rect.Left; y=$rect.Top; width=$width; height=$height }) | Out-Null
  return $true
}
[VisibleWindows]::EnumWindows($callback, [IntPtr]::Zero) | Out-Null
ConvertTo-Json -InputObject ([object[]]$items.ToArray()) -Compress
