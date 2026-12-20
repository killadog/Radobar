param(
    [string]$CmdFile
)

$ErrorActionPreference = 'SilentlyContinue'

$code = @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public class FbEqWin32 {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumChildWindows(IntPtr hWndParent, EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll")]
    public static extern IntPtr GetParent(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern int GetDlgCtrlID(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern IntPtr SendMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("user32.dll")]
    public static extern int GetWindowLong(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll")]
    public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

    public const uint TBM_SETPOS = 0x0405;
    public const uint TBM_SETPOSNOTIFY = 0x0422;
    public const uint TBM_GETRANGEMIN = 0x0401;
    public const uint TBM_GETRANGEMAX = 0x0402;
    public const uint WM_VSCROLL = 0x0115;
    public const uint WM_COMMAND = 0x0111;
    public const uint BM_GETCHECK = 0x00F0;
    public const uint BM_SETCHECK = 0x00F1;
    public const uint BM_CLICK = 0x00F5;
    public const int GWL_EXSTYLE = -20;
    public const int WS_EX_TOOLWINDOW = 0x00000080;
    public const int WS_EX_APPWINDOW = 0x00040000;
    public const uint SWP_NOSIZE = 0x0001;
    public const uint SWP_NOZORDER = 0x0004;
    public const uint SWP_NOACTIVATE = 0x0010;

    public static IntPtr FindEqWindow(uint targetPid) {
        IntPtr found = IntPtr.Zero;
        EnumWindows((hWnd, lParam) => {
            uint pid;
            GetWindowThreadProcessId(hWnd, out pid);
            if (pid == targetPid) {
                StringBuilder sb = new StringBuilder(128);
                GetWindowText(hWnd, sb, sb.Capacity);
                string title = sb.ToString();
                if (title == "Equalizer" || title == "Эквалайзер") {
                    found = hWnd;
                    return false;
                }
            }
            return true;
        }, IntPtr.Zero);
        return found;
    }

    public static void HideOffscreen(IntPtr hWnd) {
        int ex = GetWindowLong(hWnd, GWL_EXSTYLE);
        ex = (ex | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW;
        SetWindowLong(hWnd, GWL_EXSTYLE, ex);
        SetWindowPos(hWnd, IntPtr.Zero, -32000, -32000, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
    }

    public static List<IntPtr> GetSliders(IntPtr hEq) {
        List<KeyValuePair<int, IntPtr>> items = new List<KeyValuePair<int, IntPtr>>();
        EnumChildWindows(hEq, (hChild, lParam) => {
            StringBuilder cls = new StringBuilder(64);
            GetClassName(hChild, cls, cls.Capacity);
            if (cls.ToString() == "msctls_trackbar32") {
                RECT rc;
                GetWindowRect(hChild, out rc);
                items.Add(new KeyValuePair<int, IntPtr>(rc.Left, hChild));
            }
            return true;
        }, IntPtr.Zero);
        items.Sort((a, b) => a.Key.CompareTo(b.Key));
        List<IntPtr> sorted = new List<IntPtr>();
        foreach (var kv in items) sorted.Add(kv.Value);
        return sorted;
    }

    public static IntPtr GetEnableButton(IntPtr hEq) {
        IntPtr btn = IntPtr.Zero;
        EnumChildWindows(hEq, (hChild, lParam) => {
            StringBuilder cls = new StringBuilder(64);
            GetClassName(hChild, cls, cls.Capacity);
            if (cls.ToString() == "Button") {
                StringBuilder txt = new StringBuilder(64);
                GetWindowText(hChild, txt, txt.Capacity);
                string t = txt.ToString();
                if (t.IndexOf("Enable", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    t.IndexOf("Включ", StringComparison.OrdinalIgnoreCase) >= 0) {
                    btn = hChild;
                    return false;
                }
            }
            return true;
        }, IntPtr.Zero);
        return btn;
    }

    public static void SyncEnableState(IntPtr hEq, bool enabled) {
        IntPtr hBtn = GetEnableButton(hEq);
        if (hBtn != IntPtr.Zero) {
            int state = (int)SendMessage(hBtn, BM_GETCHECK, IntPtr.Zero, IntPtr.Zero);
            bool isChecked = (state == 1);
            if (isChecked != enabled) {
                SendMessage(hBtn, BM_SETCHECK, (IntPtr)(enabled ? 1 : 0), IntPtr.Zero);
                IntPtr hParent = GetParent(hBtn);
                if (hParent == IntPtr.Zero) hParent = hEq;
                int ctrlId = GetDlgCtrlID(hBtn);
                SendMessage(hParent, WM_COMMAND, (IntPtr)(ctrlId & 0xFFFF), hBtn);
            }
        }
    }

    public static void ApplyBands(IntPtr hEq, bool enabled, double[] dbVals) {
        SyncEnableState(hEq, enabled);
        List<IntPtr> sliders = GetSliders(hEq);
        int count = Math.Min(sliders.Count, dbVals.Length);
        for (int i = 0; i < count; i++) {
            IntPtr hs = sliders[i];
            IntPtr hParent = GetParent(hs);
            if (hParent == IntPtr.Zero) hParent = hEq;

            int minV = (int)SendMessage(hs, TBM_GETRANGEMIN, IntPtr.Zero, IntPtr.Zero);
            int maxV = (int)SendMessage(hs, TBM_GETRANGEMAX, IntPtr.Zero, IntPtr.Zero);
            if (maxV <= minV) { minV = 0; maxV = 40; }

            double db = Math.Max(-20.0, Math.Min(20.0, dbVals[i]));
            double norm = (20.0 - db) / 40.0;
            int pos = (int)Math.Round(minV + norm * (maxV - minV));

            SendMessage(hs, TBM_SETPOSNOTIFY, (IntPtr)1, (IntPtr)pos);
            SendMessage(hs, TBM_SETPOS, (IntPtr)1, (IntPtr)pos);
            IntPtr wp = (IntPtr)(((pos & 0xFFFF) << 16) | 4);
            SendMessage(hParent, WM_VSCROLL, wp, hs);
            SendMessage(hParent, WM_VSCROLL, (IntPtr)8, hs);
        }
    }
}
"@

Add-Type -TypeDefinition $code -Language CSharp

$lastSig = ""
$lastEnabled = $true
$hEq = [IntPtr]::Zero

while ($true) {
    $procs = @(Get-Process -Name 'foobar2000' -ErrorAction SilentlyContinue)
    if ($procs.Count -eq 0) { break }

    $foundEq = [IntPtr]::Zero
    foreach ($p in $procs) {
        $cand = [FbEqWin32]::FindEqWindow([uint32]$p.Id)
        if ($cand -ne [IntPtr]::Zero) {
            $foundEq = $cand
            break
        }
    }

    if ($foundEq -ne [IntPtr]::Zero) {
        if ($hEq -ne $foundEq) {
            $hEq = $foundEq
            $lastSig = ""
        }
        [FbEqWin32]::HideOffscreen($hEq)
    } else {
        $hEq = [IntPtr]::Zero
    }

    if ($hEq -ne [IntPtr]::Zero -and (Test-Path $CmdFile)) {
        try {
            $raw = [System.IO.File]::ReadAllText($CmdFile).Trim()
            if ($raw) {
                $parts = $raw.Split('|')
                if ($parts.Length -ge 2) {
                    $lastEnabled = ($parts[0] -eq '1')
                    if ($raw -ne $lastSig) {
                        $valsStr = $parts[1].Split(',')
                        $vals = New-Object double[] $valsStr.Length
                        for ($i = 0; $i -lt $valsStr.Length; $i++) {
                            $v = 0.0
                            [double]::TryParse($valsStr[$i], [System.Globalization.NumberStyles]::Float, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$v) | Out-Null
                            $vals[$i] = $v
                        }
                        [FbEqWin32]::ApplyBands($hEq, $lastEnabled, $vals)
                        $lastSig = $raw
                    } else {
                        [FbEqWin32]::SyncEnableState($hEq, $lastEnabled)
                    }
                }
            }
        } catch {}
    }

    Start-Sleep -Milliseconds 80
}
