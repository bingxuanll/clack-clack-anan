'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const brotli = require('node:zlib');
const patch = require('./anan-patch.json');

const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const read = file => fs.existsSync(file) ? fs.readFileSync(file) : null;
const isHash = (bytes, expected) => bytes !== null && hash(bytes) === expected;
const temporary = (directory, suffix) => path.join(directory, `.anan-${crypto.randomUUID()}.${suffix}`);

function applyEdits(bytes, asset) {
  if (!isHash(bytes, asset.before)) throw new Error('原版资源校验失败。');
  const chunks = [];
  let cursor = 0;
  for (const [start, length, hex] of asset.edits) {
    if (start < cursor || start + length > bytes.length) throw new Error('补丁范围无效。');
    chunks.push(bytes.subarray(cursor, start), Buffer.from(hex, 'hex'));
    cursor = start + length;
  }
  chunks.push(bytes.subarray(cursor));
  const result = Buffer.concat(chunks);
  if (!isHash(result, asset.after)) throw new Error('补丁资源校验失败。');
  return result;
}

function build(original) {
  if (!isHash(original, patch.baseHash)) throw new Error('原版程序校验失败。');
  const pe = original.readUInt32LE(0x3c);
  const optional = pe + 24;
  const count = original.readUInt16LE(pe + 6);
  const table = optional + original.readUInt16LE(pe + 20);
  const imageBase = original.readBigUInt64LE(optional + 24);
  const sectionAlign = original.readUInt32LE(optional + 32);
  const fileAlign = original.readUInt32LE(optional + 36);
  const align = (value, boundary) => Math.ceil(value / boundary) * boundary;
  const sections = Array.from({ length: count }, (_, index) => {
    const start = table + index * 40;
    const [size, rva, rawSize, raw] = [8, 12, 16, 20].map(offset => original.readUInt32LE(start + offset));
    return { size, rva, rawSize, raw };
  });
  function fromVa(va) {
    const rva = Number(va - imageBase);
    const section = sections.find(s => rva >= s.rva && rva < s.rva + s.rawSize);
    if (!section) throw new Error('原版资源地址无效。');
    return section.raw + rva - section.rva;
  }

  const assets = [];
  let total = 0;
  for (let index = 0; index < patch.tableEntries; index++) {
    const entry = patch.tableStart + index * 32;
    const nameStart = fromVa(original.readBigUInt64LE(entry));
    const name = original.toString('utf8', nameStart, nameStart + Number(original.readBigUInt64LE(entry + 8)));
    if (!Object.hasOwn(patch.assets, name)) continue;
    const start = fromVa(original.readBigUInt64LE(entry + 16));
    const end = start + Number(original.readBigUInt64LE(entry + 24));
    const decoded = brotli.brotliDecompressSync(original.subarray(start, end));
    const data = brotli.brotliCompressSync(applyEdits(decoded, patch.assets[name]), {
      params: { [brotli.constants.BROTLI_PARAM_QUALITY]: 11 },
    });
    assets.push({ entry, data, offset: total });
    total += data.length;
  }
  if (assets.length !== Object.keys(patch.assets).length) throw new Error('找不到需要修改的资源。');

  const header = table + count * 40;
  if (header + 40 > original.readUInt32LE(optional + 60) || original.readUInt32LE(optional + 148)) {
    throw new Error('原版程序布局不匹配。');
  }
  const rva = align(Math.max(...sections.map(s => s.rva + Math.max(s.size, s.rawSize))), sectionAlign);
  const raw = align(original.length, fileAlign);
  const rawSize = align(total, fileAlign);
  const output = Buffer.alloc(raw + rawSize);
  original.copy(output);
  output.write('.anan', header, 'ascii');
  output.writeUInt32LE(total, header + 8);
  output.writeUInt32LE(rva, header + 12);
  output.writeUInt32LE(rawSize, header + 16);
  output.writeUInt32LE(raw, header + 20);
  output.writeUInt32LE(0x40000040, header + 36);
  output.writeUInt16LE(count + 1, pe + 6);
  output.writeUInt32LE(original.readUInt32LE(optional + 8) + rawSize, optional + 8);
  output.writeUInt32LE(align(rva + total, sectionAlign), optional + 56);
  output.writeUInt32LE(0, optional + 64);
  for (const { entry, data, offset } of assets) {
    data.copy(output, raw + offset);
    output.writeBigUInt64LE(imageBase + BigInt(rva + offset), entry + 16);
    output.writeBigUInt64LE(BigInt(data.length), entry + 24);
  }
  if (!isHash(output, patch.targetHash)) throw new Error('生成的安安版校验失败。');
  return output;
}

async function installOfficial(directory) {
  if (fs.existsSync(path.join(directory, 'clack-clack.exe'))) return;
  const folder = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'anan-clack-'));
  const installer = path.join(folder, 'Clack-Clack-Windows-x64-setup.exe');
  try {
    console.log(`正在从 Clack Clack 官方发布页下载 Windows ${patch.upstream}…`);
    const response = await fetch(patch.officialInstaller.url, { signal: AbortSignal.timeout(180000) });
    if (!response.ok || !response.body) throw new Error(`下载安装器失败（HTTP ${response.status}）。`);
    await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(installer));
    if (!isHash(read(installer), patch.officialInstaller.sha256)) throw new Error('官方安装器校验失败。');
    console.log('请完成安装向导，使用默认安装位置。');
    const result = spawnSync(installer, [], { stdio: 'inherit' });
    if (result.error || result.status !== 0) throw new Error('官方安装向导未完成。');
  } finally {
    if (fs.existsSync(installer)) fs.unlinkSync(installer);
    fs.rmdirSync(folder);
  }
}

function syncFile(file, data) {
  const staged = temporary(path.dirname(file), 'tmp');
  try {
    fs.writeFileSync(staged, data, { flag: 'wx' });
    fs.renameSync(staged, file);
  } finally {
    if (fs.existsSync(staged)) fs.unlinkSync(staged);
  }
}

function applyToDirectory(directory, adoptOriginal) {
  const executable = path.join(directory, 'clack-clack.exe');
  const backup = path.join(directory, `clack-clack.${patch.upstream}.anan-original.bak`);
  const state = path.join(directory, 'anan-patch.state.json');
  const current = read(executable);
  if (!current) throw new Error('找不到 Clack Clack。请将官方 Windows 版安装到默认位置。');

  if (isHash(current, patch.targetHash)) {
    if (!isHash(read(backup), patch.baseHash) && adoptOriginal) {
      const original = read(adoptOriginal);
      if (!isHash(original, patch.baseHash)) throw new Error('原版备份校验失败。');
      syncFile(backup, original);
    }
    if (isHash(read(backup), patch.baseHash)) recordState(state);
    return;
  }

  let original = current;
  if (!isHash(current, patch.baseHash)) {
    let previous = {};
    try { previous = JSON.parse(read(state) ?? '{}'); } catch { /* Ignore an invalid update marker. */ }
    if (!isHash(current, previous.targetHash) || previous.baseHash !== patch.baseHash) {
      throw new Error(`现有程序与本补丁不匹配。请使用 Clack Clack Windows x64 ${patch.upstream}。`);
    }
    original = read(backup);
  }
  const customized = build(original);
  if (!isHash(read(backup), patch.baseHash)) syncFile(backup, original);
  try {
    syncFile(executable, customized);
  } catch (error) {
    if (['EBUSY', 'EPERM', 'EACCES'].includes(error.code)) {
      throw new Error('请从小猫右键菜单或系统托盘退出 Clack Clack，然后再次运行本补丁。');
    }
    throw error;
  }
  recordState(state);
}

function recordState(file) {
  const { version, baseHash, targetHash } = patch;
  syncFile(file, JSON.stringify({ version, baseHash, targetHash }) + '\n');
}

function createDesktopShortcut(executable) {
  const command = `
    $ErrorActionPreference = 'Stop'
    $desktop = [Environment]::GetFolderPath('Desktop')
    $link = Join-Path $desktop 'Clack Clack.lnk'
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($link)
    if ((Test-Path -LiteralPath $link) -and $shortcut.TargetPath -ne $env:ANAN_APP_EXE) {
      $link = Join-Path $desktop 'Clack Clack - Anan.lnk'
      $shortcut = $shell.CreateShortcut($link)
      if ((Test-Path -LiteralPath $link) -and $shortcut.TargetPath -ne $env:ANAN_APP_EXE) { exit 1 }
    }
    $shortcut.TargetPath = $env:ANAN_APP_EXE
    $shortcut.WorkingDirectory = Split-Path -Parent $env:ANAN_APP_EXE
    $shortcut.IconLocation = $env:ANAN_APP_EXE + ',0'
    $shortcut.Save()
  `;
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
    env: { ...process.env, ANAN_APP_EXE: executable }, stdio: 'inherit', windowsHide: true,
  });
  if (result.error || result.status !== 0) {
    console.log('桌面快捷方式未创建。你可以从 Windows 开始菜单打开 Clack Clack。');
  }
}

async function main() {
  const [option, first, second] = process.argv.slice(2);
  if (option === '--build') {
    fs.writeFileSync(second, build(read(first)), { flag: 'wx' });
    console.log(`SHA-256 ${patch.targetHash}`);
    return;
  }
  if (option === '--test-directory') {
    applyToDirectory(first, second);
    return;
  }
  if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('此补丁适用于 Windows x64。');
  const directory = path.join(process.env.LOCALAPPDATA, 'Clack Clack');
  if (!option) await installOfficial(directory);
  applyToDirectory(directory, option === '--adopt' ? first : null);
  if (!option) createDesktopShortcut(path.join(directory, 'clack-clack.exe'));
  console.log(`安安补丁 v${patch.version} 已安装。`);
  console.log('打开 Clack Clack，在「设置 → 通用 → 外观与动效 → 猫咪品种」选择「安安」。');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
