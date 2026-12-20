param(
  [string]$ExePath = $env:EMBED_EXE_PATH,
  [string]$IcoPath = $env:EMBED_ICO_PATH
)

$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($ExePath) -or -not (Test-Path -LiteralPath $ExePath)) {
  throw "Target executable not found: $ExePath"
}
if ([string]::IsNullOrWhiteSpace($IcoPath) -or -not (Test-Path -LiteralPath $IcoPath)) {
  throw "Source ICO file not found: $IcoPath"
}

$csCode = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;

public static class PeIconEmbedder {
    private const uint LOAD_LIBRARY_AS_DATAFILE = 0x00000002;
    private const int RT_ICON = 3;
    private const int RT_GROUP_ICON = 14;
    private const ushort LANG_EN_US = 1033;

    private delegate bool EnumResNameProc(IntPtr hModule, IntPtr lpszType, IntPtr lpszName, IntPtr lParam);
    private delegate bool EnumResLangProc(IntPtr hModule, IntPtr lpszType, IntPtr lpszName, ushort wIDLanguage, IntPtr lParam);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern IntPtr LoadLibraryEx(string lpFileName, IntPtr hFile, uint dwFlags);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool FreeLibrary(IntPtr hModule);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool EnumResourceNames(IntPtr hModule, IntPtr lpszType, EnumResNameProc lpEnumFunc, IntPtr lParam);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool EnumResourceLanguages(IntPtr hModule, IntPtr lpszType, IntPtr lpszName, EnumResLangProc lpEnumFunc, IntPtr lParam);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern IntPtr BeginUpdateResource(string pFileName, bool bDeleteExistingResources);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool UpdateResource(IntPtr hUpdate, IntPtr lpType, IntPtr lpName, ushort wLanguage, byte[] lpData, uint cbData);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool UpdateResourceStr(IntPtr hUpdate, IntPtr lpType, string lpName, ushort wLanguage, byte[] lpData, uint cbData);

    [DllImport("kernel32.dll", SetLastError = true, EntryPoint = "UpdateResourceW", CharSet = CharSet.Unicode)]
    private static extern bool DeleteResourceByInt(IntPtr hUpdate, IntPtr lpType, IntPtr lpName, ushort wLanguage, IntPtr lpData, uint cbData);

    [DllImport("kernel32.dll", SetLastError = true, EntryPoint = "UpdateResourceW", CharSet = CharSet.Unicode)]
    private static extern bool DeleteResourceByStr(IntPtr hUpdate, IntPtr lpType, string lpName, ushort wLanguage, IntPtr lpData, uint cbData);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool EndUpdateResource(IntPtr hUpdate, bool fDiscard);

    private class ResEntry {
        public int Type;
        public bool IsIntId;
        public int IntId;
        public string StrName;
        public ushort Lang;
    }

    private static List<ResEntry> ListExistingIconResources(string exePath) {
        var list = new List<ResEntry>();
        IntPtr hMod = LoadLibraryEx(exePath, IntPtr.Zero, LOAD_LIBRARY_AS_DATAFILE);
        if (hMod == IntPtr.Zero) {
            throw new InvalidOperationException("LoadLibraryEx failed with Win32 error " + Marshal.GetLastWin32Error());
        }
        try {
            foreach (int rtype in new int[] { RT_ICON, RT_GROUP_ICON }) {
                EnumResourceNames(hMod, (IntPtr)rtype, (hm, t, name, lp) => {
                    bool isInt = ((ulong)name) < 0x10000UL;
                    int intId = isInt ? (int)name : 0;
                    string strName = isInt ? null : Marshal.PtrToStringUni(name);
                    EnumResourceLanguages(hm, t, name, (hm2, t2, n2, lang, lp2) => {
                        list.Add(new ResEntry {
                            Type = rtype,
                            IsIntId = isInt,
                            IntId = intId,
                            StrName = strName,
                            Lang = lang
                        });
                        return true;
                    }, IntPtr.Zero);
                    return true;
                }, IntPtr.Zero);
            }
        } finally {
            FreeLibrary(hMod);
        }
        return list;
    }

    public static int Embed(string exePath, string icoPath) {
        byte[] ico = File.ReadAllBytes(icoPath);
        if (ico.Length < 6) throw new InvalidDataException("ICO file too small");
        ushort reserved = BitConverter.ToUInt16(ico, 0);
        ushort type = BitConverter.ToUInt16(ico, 2);
        ushort count = BitConverter.ToUInt16(ico, 4);
        if (reserved != 0 || type != 1 || count == 0) {
            throw new InvalidDataException("Invalid ICO header");
        }
        if (ico.Length < 6 + count * 16) {
            throw new InvalidDataException("Truncated ICO directory");
        }

        var existing = ListExistingIconResources(exePath);

        IntPtr hUpdate = BeginUpdateResource(exePath, false);
        if (hUpdate == IntPtr.Zero) {
            throw new InvalidOperationException("BeginUpdateResource failed with Win32 error " + Marshal.GetLastWin32Error());
        }

        bool committed = false;
        try {
            // 1. Remove every pre-existing RT_ICON and RT_GROUP_ICON entry (e.g. default Electron icon)
            foreach (var item in existing) {
                bool ok = item.IsIntId
                    ? DeleteResourceByInt(hUpdate, (IntPtr)item.Type, (IntPtr)item.IntId, item.Lang, IntPtr.Zero, 0)
                    : DeleteResourceByStr(hUpdate, (IntPtr)item.Type, item.StrName, item.Lang, IntPtr.Zero, 0);
                if (!ok) {
                    throw new InvalidOperationException("Failed to clear old icon resource (err=" + Marshal.GetLastWin32Error() + ")");
                }
            }

            // 2. Write each ICO image frame as RT_ICON #1..#count and build GRPICONDIR
            byte[] grpDir = new byte[6 + count * 14];
            Array.Copy(ico, 0, grpDir, 0, 6);

            for (int i = 0; i < count; i++) {
                int srcOff = 6 + i * 16;
                int dstOff = 6 + i * 14;
                uint bytesInRes = BitConverter.ToUInt32(ico, srcOff + 8);
                uint imageOffset = BitConverter.ToUInt32(ico, srcOff + 12);
                if (imageOffset + bytesInRes > (uint)ico.Length) {
                    throw new InvalidDataException("ICO frame " + i + " points past end of file");
                }

                byte[] frameData = new byte[bytesInRes];
                Array.Copy(ico, (int)imageOffset, frameData, 0, (int)bytesInRes);

                ushort iconId = (ushort)(i + 1);
                if (!UpdateResource(hUpdate, (IntPtr)RT_ICON, (IntPtr)iconId, LANG_EN_US, frameData, bytesInRes)) {
                    throw new InvalidOperationException("UpdateResource(RT_ICON #" + iconId + ") failed with Win32 error " + Marshal.GetLastWin32Error());
                }

                // Copy first 12 bytes (width, height, colorCount, reserved, planes, bitCount, bytesInRes) + 2-byte nID
                Array.Copy(ico, srcOff, grpDir, dstOff, 12);
                byte[] idBytes = BitConverter.GetBytes(iconId);
                grpDir[dstOff + 12] = idBytes[0];
                grpDir[dstOff + 13] = idBytes[1];
            }

            // 3. Write RT_GROUP_ICON #1 (Electron's main icon group ID)
            if (!UpdateResource(hUpdate, (IntPtr)RT_GROUP_ICON, (IntPtr)1, LANG_EN_US, grpDir, (uint)grpDir.Length)) {
                throw new InvalidOperationException("UpdateResource(RT_GROUP_ICON #1) failed with Win32 error " + Marshal.GetLastWin32Error());
            }

            if (!EndUpdateResource(hUpdate, false)) {
                throw new InvalidOperationException("EndUpdateResource failed with Win32 error " + Marshal.GetLastWin32Error());
            }
            committed = true;
            return count;
        } finally {
            if (!committed) {
                EndUpdateResource(hUpdate, true);
            }
        }
    }
}
'@

Add-Type -TypeDefinition $csCode
$embedded = [PeIconEmbedder]::Embed($ExePath, $IcoPath)
Write-Output "[embed-win-icon] Embedded $embedded icon frames into $ExePath"
