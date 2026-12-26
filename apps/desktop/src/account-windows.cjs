'use strict';

// The renderer never supplies programs, command-line options, environment variables or URLs.
const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const run = promisify(execFile);

const local = process.env.LOCALAPPDATA;
const system = process.env.SystemRoot;
const install = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], local].filter(Boolean);
const binDirs = (process.env.PATH || '').split(';').map(p => p.replace(/^"|"$/g, ''))
  .filter(p => /^[a-z]:\\/i.test(p) && !/\\\.codex\\tmp\\|\\WindowsApps\\/i.test(p));
const file = p => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const first = list => list.find(file) || '';

function discover() {
  const releases = path.join(local, 'OpenAI', 'Codex', 'bin');
  let standalone = [];
  try {
    standalone = fs.readdirSync(releases).filter(x => /^[0-9a-f]{16}$/i.test(x))
      .map(x => path.join(releases, x, 'codex.exe')).filter(file)
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  } catch {}
  const codex = first([...standalone, ...binDirs.map(p => path.join(p, 'codex.exe'))]);
  const vscode = first([
    path.join(local, 'Programs', 'Microsoft VS Code', 'Code.exe'),
    ...install.map(p => path.join(p, 'Microsoft VS Code', 'Code.exe')),
    ...binDirs.filter(p => /\\bin\\?$/i.test(p)).map(p => path.resolve(p, '..', 'Code.exe'))
  ]);
  const chrome = first(install.map(p => path.join(p, 'Google', 'Chrome', 'Application', 'chrome.exe')));
  const edge = first(install.map(p => path.join(p, 'Microsoft', 'Edge', 'Application', 'msedge.exe')));
  return { codex, vscode, chrome, edge };
}

// Forward only ordinary OS settings. In particular no parent API credentials, proxy
// parameters, Electron flags, Node startup hooks or shared IDE IPC handles are inherited.
function environment(home) {
  const env = {};
  const allowed = /^(SystemRoot|windir|SystemDrive|ComSpec|TEMP|TMP|LOCALAPPDATA|APPDATA|PROGRAMDATA|USERPROFILE|USERDOMAIN|USERNAME|HOMEDRIVE|HOMEPATH|PUBLIC|ALLUSERSPROFILE|ProgramFiles(\(x86\))?|ProgramW6432|CommonProgramFiles(\(x86\))?|CommonProgramW6432|PROCESSOR_ARCHITECTURE|NUMBER_OF_PROCESSORS|COMPUTERNAME|OS|PATHEXT|PSModulePath|LANG|TZ)$/i;
  for (const [k,v] of Object.entries(process.env)) if (allowed.test(k)) env[k] = v;
  env.PATH = (process.env.PATH || '').split(';').filter(p => !/\\\.codex\\tmp\\/i.test(p)).join(';');
  if (home) env.CODEX_HOME = home;
  return env;
}

// Run a constant, non-interactive Windows check. No untrusted text is interpolated.
// A managed UserDataDir overrides Chromium's flag, so decline that browser in this case.
const validation = [
  "$ErrorActionPreference = 'Stop'",
  "$sig = Get-AuthenticodeSignature -LiteralPath $env:BS_EXECUTABLE",
  "if ($sig.Status -ne 'Valid') {exit 10}",
  "$name = $sig.SignerCertificate.GetNameInfo([System.Security.Cryptography.X509Certificates.X509NameType]::SimpleName, $false)",
  "if ($env:BS_CLIENT -eq 'codex') { if ($name -notmatch '^OpenAI (OpCo, LLC|OpCo LLC|LLC|Global, LLC|Inc\\.)$') {exit 10} }",
  "elseif ($env:BS_CLIENT -eq 'chrome') { if ($name -ne 'Google LLC') {exit 10} }",
  "elseif ($env:BS_CLIENT -in 'vscode','edge') { if ($name -ne 'Microsoft Corporation') {exit 10} }",
  "elseif ($env:BS_CLIENT -in 'ag','agIde','agy') { if ($name -ne 'Google LLC') {exit 10} }",
  "elseif ($env:BS_CLIENT -in 'cb','cbCn','cbCli','cbCliCn','wb','wbAi') { if ($name -notmatch 'Tencent|腾讯') {exit 10} }",
  "elseif ($env:BS_CLIENT -in 'claude','claudeApp') { if ($name -notmatch 'Anthropic') {exit 10} }",
  "elseif ($env:BS_CLIENT -eq 'cursor') { if ($name -notmatch 'Anysphere|Cursor') {exit 10} }",
  "elseif ($env:BS_CLIENT -eq 'kiro') { if ($name -notmatch 'Amazon') {exit 10} }",
  "elseif ($env:BS_CLIENT -eq 'grok') { if ($name -notmatch 'xAI|X.AI|SpaceX|Space Exploration') {exit 10} }",
  "else {",
  "  $v = (Get-Item -LiteralPath $env:BS_EXECUTABLE).VersionInfo",
  "  $id = $env:BS_CLIENT -replace '(Cn|Work)+$',''",
  "  if ($id -eq 't3app') {$id = 'T3 ?Code'}",
  "  if ($id -eq 'windsurf') {$id = 'Windsurf|Devin'}",
  "  if (($v.ProductName + ' ' + $v.OriginalFilename + ' ' + $v.FileDescription) -notmatch $id) {exit 10}",
  "}",
  "if ($env:BS_CLIENT -in 'edge','chrome') {",
  "  $sub = if ($env:BS_CLIENT -eq 'edge') {'Microsoft\\Edge'} else {'Google\\Chrome'}",
  "  $privatePolicy = if ($env:BS_CLIENT -eq 'edge') {'InPrivateModeAvailability'} else {'IncognitoModeAvailability'}",
  "  foreach ($reg in 'HKLM:','HKCU:') {",
  "    $key = $reg + '\\Software\\Policies\\' + $sub",
  "    if ((Test-Path -LiteralPath $key) -and (Get-Item -LiteralPath $key).GetValue('UserDataDir',$null)) { exit 11 }",
  "    if ((Test-Path -LiteralPath $key) -and $env:BS_PRIVATE -eq 'yes' -and (Get-Item -LiteralPath $key).GetValue($privatePolicy,0) -eq 1) {exit 12}",
  "  }",
  "}",
  "exit 0"
].join('\n');
const trusted = new Map();
async function verify(kind, exe, privateWindow=false) {
  if (!exe || !file(exe)) throw new Error('MISSING');
  if (kind === 'vscode' && fs.existsSync(path.join(path.dirname(exe), 'data'))) throw new Error('PORTABLE');
  const stat = fs.statSync(exe);
  const key = [exe,stat.mtimeMs,stat.size,stat.ino].join('/');
  if ((kind === 'codex' || kind === 'vscode') && trusted.get(kind) === key) return;
  try {
    await run(path.join(system, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', validation], {
        windowsHide: true, cwd: system, timeout: 15000, maxBuffer: 16384,
        env: { ...environment(), PSModulePath: path.join(system,'System32','WindowsPowerShell','v1.0','Modules'),
          BS_CLIENT: kind, BS_EXECUTABLE: exe, BS_PRIVATE: privateWindow?'yes':'no' }
      });
  } catch (e) { throw new Error(e.code === 11 ? 'POLICY' : e.code === 12 ? 'PRIVATE' : 'TRUST'); }
  trusted.set(kind, key);
}

function browserArgs(profile, url, privateBrowser='') {
  const extra=[];
  if (privateBrowser) {
    if (!['chrome','edge'].includes(privateBrowser))throw new Error('BROWSER');
    extra.push(privateBrowser==='edge'?'--inprivate':'--incognito','--disable-extensions');
  }
  return ['--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
    '--disable-sync', '--disable-background-mode', ...extra, '--new-window', url];
}
function editorArgs(profile, extensions, folder) {
  return ['--user-data-dir', profile, '--extensions-dir', extensions,
    '--disable-telemetry', '--new-window', ...(folder ? [folder] : [])];
}

function openGui(exe, args, env = environment()) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { env, cwd: path.dirname(exe),
      stdio: 'ignore', shell: false, detached: true });
    const okay = () => { clearTimeout(timer); child.unref(); resolve(); };
    const fail = () => { clearTimeout(timer); reject(new Error('OPEN')); };
    const timer = setTimeout(okay, 850);
    child.once('error', fail);
    child.once('exit', code => code === 0 ? okay() : fail());
  });
}

// A detached node child with stdio:'ignore' has no usable console. Start only
// the signed interactive CLI in its own Windows console, with fresh std handles.
function openConsole(exe, args, env, cwd) {
  const ffi = require('koffi');
  const kernel = ffi.load('kernel32.dll');
  const create = kernel.func('int __stdcall CreateProcessW(str16, void *, void *, void *, int, uint32_t, void *, str16, void *, void *)');
  const close = kernel.func('int __stdcall CloseHandle(uintptr_t)');
  const quote = value => '"' + value.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1') + '"';
  const cmd = Buffer.from([exe, ...args].map(quote).join(' ') + '\0', 'utf16le');
  const vars = Object.keys(env).sort((a,b) => a.toUpperCase().localeCompare(b.toUpperCase()))
    .map(k => k + '=' + env[k]).join('\0');
  const block = Buffer.from(vars + '\0\0', 'utf16le');
  const start = Buffer.alloc(104), info = Buffer.alloc(24); // STARTUPINFOW / PROCESS_INFORMATION (Win64)
  start.writeUInt32LE(start.length);
  if (!create(exe, cmd, null, null, 0, 0x410, block, cwd, start, info)) throw new Error('OPEN');
  close(info.readBigUInt64LE(8));
  close(info.readBigUInt64LE(0));
}

module.exports = { discover, environment, verify, browserArgs, editorArgs, openGui, openConsole };
