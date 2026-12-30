'use strict';

const path = require('node:path');
const { execFile } = require('node:child_process');
const execAsync = require('node:util').promisify(execFile);

// Query only the default Internet connection profile. Windows' per-app totals
// can lag behind its aggregate counter, so do not distribute the difference.
const query = String.raw` 
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$network = [Windows.Networking.Connectivity.NetworkInformation,Windows.Networking.Connectivity,ContentType=WindowsRuntime]
$profile = $network::GetInternetConnectionProfile()
if ($null -eq $profile) { Write-Output '{"status":"offline"}'; exit }
$method = $profile.GetType().GetMethod('GetAttributedNetworkUsageAsync')
if ($null -eq $method) { Write-Output '{"status":"unsupported"}'; exit }
$states = [Windows.Networking.Connectivity.NetworkUsageStates,Windows.Networking.Connectivity,ContentType=WindowsRuntime]::new()
$tri = [Windows.Networking.Connectivity.TriStates,Windows.Networking.Connectivity,ContentType=WindowsRuntime]
$states.Roaming = $tri::DoNotCare
$states.Shared = $tri::DoNotCare
$end = [DateTimeOffset]::UtcNow
$start = $end.AddHours(-24)
$resultType = $method.ReturnType.GetGenericArguments()[0]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Length -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq ('IAsyncOperation' + [char]96 + '1')
} | Select-Object -First 1
try {
  $op = $profile.GetAttributedNetworkUsageAsync($start,$end,$states)
  $task = $asTask.MakeGenericMethod($resultType).Invoke($null,@($op))
  if (-not $task.Wait(6500)) { Write-Output '{"status":"timeout"}'; exit }
  $usage = $task.GetAwaiter().GetResult()
} catch {
  $cause = $_.Exception.GetBaseException()
  if ($cause.HResult -eq -2147024891) { Write-Output '{"status":"denied"}'; exit }
  Write-Output '{"status":"unavailable"}'; exit
}
$rows = @(
  foreach ($item in $usage) {
    $id = ([string]$item.AttributionId).Trim()
    $name = ([string]$item.AttributionName).Trim()
    if ($id -match '(?:^|[\\/])([^\\/]+\.exe)$') { $name = $Matches[1] }
    elseif ($id -eq 'System') { $name = 'System' }
    elseif (-not $name -and $id -match '^[\w.-]+_[a-z0-9]{13}(?:![\w.-]+)?$') { $name = $id }
    if (-not $name -or $name -match '[\\/:]' -or $name.Length -gt 255) { continue }
    if ($null -eq $item.BytesReceived -or $null -eq $item.BytesSent) { continue }
    if ($item.BytesReceived -eq 0 -and $item.BytesSent -eq 0) { continue }
    [pscustomobject]@{name=$name;received=$item.BytesReceived;sent=$item.BytesSent}
  }
)
[pscustomobject]@{status='ok';end=$end.ToUnixTimeMilliseconds();rows=$rows} | ConvertTo-Json -Depth 4 -Compress
`;

const baseScope = '当前默认网络配置 · 近 24 小时';
const errors = {
  unsupported:'当前 Windows 版本不支持按应用统计流量。',
  offline:'未找到默认网络连接，无法读取应用流量。',
  denied:'Windows 未授权读取按应用统计的网络流量。',
  timeout:'读取应用流量超时，请稍后重试。',
  unavailable:'Windows 暂时无法提供按应用统计的网络流量。',
  empty:'Windows 在此时段内没有可归属到具体应用的流量记录。'
};
const unavailable = reason => ({rows:[], scope:baseScope, error:errors[reason] || errors.unavailable});

function normalize(data) {
  if (data?.status !== 'ok' || !Array.isArray(data.rows)) return unavailable(data?.status);
  const end = new Date(data.end);
  if (!Number.isSafeInteger(data.end) || !Number.isFinite(end.getTime())) return unavailable('unavailable');
  const byName = new Map();
  for (const raw of data.rows) {
    const name = typeof raw?.name === 'string' ? raw.name.trim() : '';
    if (!name || name.length>255 || /[\x00-\x1f\\/:]/.test(name)) continue;
    const {received,sent} = raw;
    if (![received,sent].every(n => Number.isSafeInteger(n) && n>=0) || !(received || sent)) continue;
    const key = name.toLowerCase();
    const row = byName.get(key) || {name,received:0,sent:0};
    row.received += received;
    row.sent += sent;
    if (!Number.isSafeInteger(row.received+row.sent)) return unavailable('unavailable');
    byName.set(key,row);
  }
  if (!byName.size) return unavailable('empty');
  const rows = [...byName.values()].sort((a,b) => (b.received+b.sent)-(a.received+a.sent));
  const time = end.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
  return {rows, scope:baseScope+'（截至 '+time+'）· 同名程序合并，仅含 Windows 已归属的流量'};
}

let pending;
function readAppNetwork() {
  if (process.platform !== 'win32') return Promise.resolve(unavailable('unsupported'));
  if (!pending) {
    const ps = path.win32.join(process.env.SystemRoot || 'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
    pending = Promise.resolve().then(()=>execAsync(ps,['-NoLogo','-NoProfile','-NonInteractive','-Command',query],{
      windowsHide:true, timeout:11000, maxBuffer:2*1024*1024, encoding:'utf8'
    })).then(({stdout})=>normalize(JSON.parse(stdout.trim())))
      .catch(e=>unavailable(e.killed?'timeout':'unavailable'))
      .finally(()=>{pending=undefined});
  }
  return pending;
}

module.exports = {readAppNetwork};
