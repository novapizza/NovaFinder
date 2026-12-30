import { app, shell, BrowserWindow } from 'electron'
import { execFile, spawn } from 'child_process'
import fs from 'fs/promises'
import fsSync from 'fs'
import path from 'path'
import os from 'os'
import { promisify } from 'util'
import { THIS_PC } from '../../shared/paths'
import type { FileEntry, Volume } from './fs'
import { assertRestoreTarget, safeInQuotes } from './guards'

// Everything only Windows needs: drives, Explorer's Quick access, hidden
// files, the Recycle Bin, zip, and the clipboard. Windows ships no command
// line tools for most of it, so it goes through Windows PowerShell, which
// is part of every Windows install.

/** The native one expands short names; fs/promises' doesn't promise to. */
const realpath = promisify(fsSync.realpath.native)

const SYSTEM32 = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32')
const SYSTEM_DRIVE = `${process.env.SystemDrive ?? 'C:'}\\`
const POWERSHELL = path.join(SYSTEM32, 'WindowsPowerShell', 'v1.0', 'powershell.exe')

/** Run a script; `input` arrives as $in. Paths always travel that way, never
 *  inside the script text, so no name can be read as code. */
function powershell(script: string, input: unknown = null, timeout = 0): Promise<string> {
  const full = `
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
try { $in = [Console]::In.ReadToEnd() | ConvertFrom-Json
${script}
} catch { [Console]::Error.Write($_.Exception.Message); exit 1 }`
  return new Promise((resolve, reject) => {
    const child = execFile(
      POWERSHELL,
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(full, 'utf16le').toString('base64')],
      { windowsHide: true, maxBuffer: 16 * 1024 * 1024, timeout },
      (err, stdout, stderr) => (err ? reject(new Error(stderr.trim() || err.message)) : resolve(stdout.trim())),
    )
    // ASCII only, so the console's input code page can't change a name.
    const json = JSON.stringify(input).replace(/[^\x20-\x7e]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
    child.stdin?.on('error', () => {})
    child.stdin?.end(json)
  })
}

/* ── Drives and Quick access ── */

type RawDrive = { path: string; type: string; label: string | null }

const NO_LABEL: Record<string, string> = { Removable: 'USB Drive', CDRom: 'CD Drive', Network: 'Network Drive' }

async function readDrives(): Promise<Volume[]> {
  let raw: RawDrive[]
  try {
    // Card readers and disc drives with nothing in them are left out, as in
    // Explorer. A network drive that is offline stays.
    raw = JSON.parse(await powershell(`
$d = @([IO.DriveInfo]::GetDrives() | ForEach-Object {
  $label = $null; $ready = $false
  try { $ready = $_.IsReady; if ($ready) { $label = $_.VolumeLabel } } catch {}
  if ($ready -or $_.DriveType -eq 'Network') { [pscustomobject]@{ path = $_.Name; type = [string]$_.DriveType; label = $label } }
})
ConvertTo-Json -Compress -InputObject $d`, null, 20_000))
  } catch (err) {
    console.warn('drive list failed, showing the system drive only', err)
    raw = [{ path: SYSTEM_DRIVE, type: 'Fixed', label: null }]
  }
  return raw.map((d) => ({
    path: d.path,
    name: `${d.label || NO_LABEL[d.type] || 'Local Disk'} (${d.path.slice(0, 2)})`,
    ejectable: d.type === 'Removable' || d.type === 'CDRom',
    external: d.type !== 'Fixed',
  }))
}

// Every window and the This PC folder ask for the same list, often at once,
// so one read is shared for a while. A drive coming or going clears it.
const DRIVES_TTL = 10_000
let drives: { at: number; list: Promise<Volume[]> } | null = null

export function listDrives(): Promise<Volume[]> {
  if (!drives || Date.now() - drives.at > DRIVES_TTL) drives = { at: Date.now(), list: readDrives() }
  return drives.list
}

/** The folders in Explorer's Quick access: pinned first, then frequent. */
export async function quickAccessFolders(): Promise<{ name: string; path: string }[]> {
  const out = await powershell(`
$items = (New-Object -ComObject Shell.Application).Namespace('shell:::{679f85cb-0220-4080-b29b-5540cc05aab6}').Items()
$f = @($items | Where-Object { $_.IsFolder } | ForEach-Object {
  [pscustomobject]@{ name = $_.Name; path = $_.Path; pinned = [bool]$_.ExtendedProperty('System.Home.IsPinned') }
})
ConvertTo-Json -Compress -InputObject $f`, null, 20_000)
  const items = JSON.parse(out) as { name: string; path: string; pinned: boolean }[]
  return items
    // Drops shell-only places ("::{…}") and zip files, which count as folders.
    .filter((i) => /^([A-Za-z]:\\|\\\\)/.test(i.path) && !/\.(zip|cab|7z|rar|tar|gz)$/i.test(i.path))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned))
    .map(({ name, path: p }) => ({ name, path: p }))
}

export async function ejectDrive(drive: string): Promise<void> {
  if (!(await listDrives()).some((d) => d.path === drive && d.ejectable)) {
    throw new Error("This isn't a disk you can eject")
  }
  // The Eject verb returns at once; wait until the drive has really gone.
  await powershell(`
$item = (New-Object -ComObject Shell.Application).Namespace(17).ParseName($in)
if (-not $item) { throw 'The drive is already gone' }
$item.InvokeVerb('Eject')
for ($i = 0; $i -lt 32; $i++) {
  Start-Sleep -Milliseconds 250
  if (-not (New-Object IO.DriveInfo $in).IsReady) { exit 0 }
}
throw 'The drive is in use. Close the files open on it and try again.'`, drive)
  drives = null
}

const WM_DEVICECHANGE = 0x0219
const DRIVE_ARRIVED = 0x8000
const DRIVE_REMOVED = 0x8004
let driveTimer: ReturnType<typeof setTimeout> | null = null

/** Windows tells every window when a drive comes or goes. Sent on as a watch
 *  event for This PC, which the sidebar and an open This PC listen to. */
export function watchDrives(win: BrowserWindow) {
  win.hookWindowMessage(WM_DEVICECHANGE, (wParam) => {
    const event = wParam.readUInt32LE(0)
    if (event !== DRIVE_ARRIVED && event !== DRIVE_REMOVED) return
    drives = null
    if (driveTimer) clearTimeout(driveTimer)
    driveTimer = setTimeout(() => {
      for (const w of BrowserWindow.getAllWindows()) {
        w.webContents.send('fs:watch:event', { dirPath: THIS_PC, eventType: 'rename', filename: null })
      }
    }, 500)
  })
}

/* ── Hidden files ── */

const hiddenReads = new Map<string, Promise<Set<string>>>()

/** Names Explorer wouldn't show in `dir`. Node can't read the attributes, so
 *  cmd's `dir` does. With `showHidden`, only the protected system files
 *  (hidden + system: desktop.ini, old junctions) stay out, as in Explorer.
 *  Reads of the same folder at the same moment share one run. */
export function hiddenNames(dir: string, showHidden: boolean): Promise<Set<string>> {
  if (!safeInQuotes(dir)) return Promise.resolve(new Set())
  const key = `${showHidden}|${dir}`
  const running = hiddenReads.get(key)
  if (running) return running
  const read = new Promise<Set<string>>((resolve) => {
    // /u: UTF-16 output. cmd fills in the variable before it reads the line,
    // so the path is only literal while it can't close the quotes (above).
    execFile(
      path.join(SYSTEM32, 'cmd.exe'),
      ['/d', '/u', '/c', `dir /a:${showHidden ? 'hs' : 'h'} /b "%NOVA_DIR%"`],
      {
        cwd: SYSTEM32, env: { ...process.env, NOVA_DIR: dir }, encoding: 'buffer',
        windowsHide: true, windowsVerbatimArguments: true, maxBuffer: 32 * 1024 * 1024,
      },
      // An error only means there are none ("File Not Found").
      (_err, stdout) => resolve(new Set(stdout.toString('utf16le').split('\r\n').filter(Boolean))),
    )
  }).finally(() => hiddenReads.delete(key))
  hiddenReads.set(key, read)
  return read
}

/* ── Known folders ── */

/** The user's folders where Windows has them, which may be in OneDrive or on
 *  another drive. */
export function windowsSpecialPaths() {
  const home = os.homedir()
  const known = (name: 'desktop' | 'documents' | 'downloads' | 'pictures' | 'videos' | 'music', fallback: string) => {
    try { return app.getPath(name) } catch { return path.join(home, fallback) }
  }
  const { OneDrive, OneDriveConsumer, OneDriveCommercial } = process.env
  const cloud = [...new Set([OneDrive, OneDriveConsumer, OneDriveCommercial])]
    .filter((p): p is string => !!p && fsSync.existsSync(p))
    .map((p) => ({ label: path.basename(p), path: p }))
  return {
    home,
    desktop: known('desktop', 'Desktop'),
    documents: known('documents', 'Documents'),
    downloads: known('downloads', 'Downloads'),
    pictures: known('pictures', 'Pictures'),
    movies: known('videos', 'Videos'),
    music: known('music', 'Music'),
    applications: process.env.ProgramFiles ?? 'C:\\Program Files',
    volumes: THIS_PC,
    root: SYSTEM_DRIVE,
    cloud,
  }
}

/* ── Recycle Bin ── */

// Each drive keeps deleted items in $Recycle.Bin\<user SID>: the item itself
// as $Rxxxxxx.ext, and $Ixxxxxx.ext with its old path and size.

const BIN_ITEM = /\\\$Recycle\.Bin\\S-[\d-]+\\\$R[^\\]*$/i

let sid: Promise<string> | null = null
function userSid(): Promise<string> {
  sid ??= new Promise<string>((resolve, reject) => {
    execFile(path.join(SYSTEM32, 'whoami.exe'), ['/user', '/fo', 'csv', '/nh'], { windowsHide: true }, (err, stdout) => {
      const m = /"(S-1-[\d-]+)"/.exec(stdout ?? '')
      if (err || !m) { sid = null; reject(err ?? new Error('No user SID')) } else resolve(m[1])
    })
  })
  return sid
}

const binOn = async (root: string) => path.join(root, '$Recycle.Bin', await userSid())

export const recycleBinPath = () => binOn(SYSTEM_DRIVE)
export const isRecycled = (p: string) => BIN_ITEM.test(p)
const infoFileOf = (item: string) => path.join(path.dirname(item), '$I' + path.basename(item).slice(2))

type BinItem = { item: string; original: string; size: number; deleted: number }

async function readInfo(infoFile: string): Promise<BinItem | null> {
  try {
    const b = await fs.readFile(infoFile)
    // Version 2 (Windows 10 on) stores the path's length before it.
    const raw = b.readBigInt64LE(0) === 2n ? b.subarray(28, 28 + b.readInt32LE(24) * 2) : b.subarray(24)
    return {
      item: path.join(path.dirname(infoFile), '$R' + path.basename(infoFile).slice(2)),
      original: raw.toString('utf16le').replace(/\0.*$/s, ''),
      size: Number(b.readBigInt64LE(8)),
      deleted: Number(b.readBigInt64LE(16)),
    }
  } catch {
    return null
  }
}

async function binItems(root: string): Promise<BinItem[]> {
  const dir = await binOn(root)
  let names: string[]
  try { names = await fs.readdir(dir) } catch { return [] }
  const present = new Set(names)
  const infos = names.filter((n) => n.startsWith('$I') && present.has('$R' + n.slice(2)))
  return (await Promise.all(infos.map((n) => readInfo(path.join(dir, n))))).filter((i): i is BinItem => i !== null)
}

async function allBinItems(): Promise<BinItem[]> {
  return (await Promise.all((await listDrives()).map((d) => binItems(d.path)))).flat()
}

export async function recycleBinHasItems(): Promise<boolean> {
  return (await allBinItems()).length > 0
}

/** Move items to the Recycle Bin and say where each one went, for Undo. */
export async function recycleWithUndo(paths: string[]): Promise<{ src: string; dst: string }[]> {
  // The bin records the full path, while `p` may hold short names
  // (C:\Users\LINHNG~1) or go through a link; keep both spellings.
  const done: { src: string; spellings: string[] }[] = []
  for (const p of paths) {
    const full = await realpath(path.dirname(p)).then((d) => path.join(d, path.basename(p)), () => p)
    try { await shell.trashItem(p); done.push({ src: p, spellings: [p.toLowerCase(), full.toLowerCase()] }) } catch (e) { console.warn('trashItem failed', p, e) }
  }
  const items = (await Promise.all([...new Set(done.flatMap((d) => d.spellings.map((s) => path.parse(s).root)))].map(binItems))).flat()
  items.sort((a, b) => b.deleted - a.deleted) // the newest wins when a path was deleted before
  return done.map(({ src, spellings }) => ({
    src,
    dst: items.find((i) => spellings.includes(i.original.toLowerCase()))?.item ?? '',
  }))
}

/** After an item left the bin some other way, drop its $I file, or Explorer
 *  keeps showing an entry that no longer works. */
export async function forgetRecycled(item: string) {
  if (isRecycled(item)) await fs.rm(infoFileOf(item), { force: true })
}

/** Put items back where they were deleted from. Returns the ones that
 *  couldn't go back, each with the reason. */
export async function restoreRecycled(paths: string[]): Promise<string[]> {
  const failed: string[] = []
  for (const p of paths) {
    const info = isRecycled(p) ? await readInfo(infoFileOf(p)) : null
    if (!info) { failed.push(`${path.basename(p)}: not in the Recycle Bin`); continue }
    const name = path.basename(info.original)
    try { assertRestoreTarget(p, info.original) } catch (e) { failed.push(`${name}: ${(e as Error).message}`); continue }
    if (fsSync.existsSync(info.original)) { failed.push(`${name}: an item with that name is already there`); continue }
    try {
      await fs.mkdir(path.dirname(info.original), { recursive: true })
      await fs.rename(p, info.original)
      await forgetRecycled(p)
    } catch (e) {
      failed.push(`${name}: ${e instanceof Error ? e.message : e}`)
    }
  }
  return failed
}

export async function emptyRecycleBin() {
  if (await recycleBinHasItems()) await powershell('Clear-RecycleBin -Force')
}

/* ── Folders that aren't one folder on disk ── */

/** This PC (the drives) and the Recycle Bin (every drive's bin, under the
 *  items' old names). Null for a real folder. */
export async function virtualFolder(dir: string): Promise<FileEntry[] | null> {
  if (dir === THIS_PC) {
    return (await listDrives()).map((d) => ({
      name: d.name, path: d.path, isDirectory: true, size: 0, modified: 0, created: 0, ext: '',
    }))
  }
  if (!/^[A-Za-z]:\\\$Recycle\.Bin\\S-[\d-]+$/i.test(dir)) return null
  const entries = await Promise.all((await allBinItems()).map(async (i): Promise<FileEntry | null> => {
    try {
      const st = await fs.stat(i.item)
      const name = path.basename(i.original)
      const isDirectory = st.isDirectory()
      return {
        name, path: i.item, isDirectory, size: isDirectory ? 0 : i.size, modified: st.mtimeMs, created: st.birthtimeMs,
        ext: isDirectory ? '' : path.extname(name).toLowerCase().slice(1),
      }
    } catch {
      return null
    }
  }))
  return entries.filter((e): e is FileEntry => e !== null)
}

/* ── Zip ── */

// .NET's zip classes: Windows' own tar.exe fails on names outside the
// system code page (Vietnamese, Japanese, …).

export async function zipItems(dest: string, items: string[]) {
  await powershell(`
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::Open($in.dest, 'Create')
function Add-Item2($p, $name) {
  if ([IO.Directory]::Exists($p)) {
    [void]$zip.CreateEntry("$name/")
    foreach ($c in [IO.Directory]::GetFileSystemEntries($p)) {
      # A link or junction could lead back up the tree.
      if ([IO.Directory]::Exists($c) -and ([IO.File]::GetAttributes($c) -band [IO.FileAttributes]::ReparsePoint) -and (Get-Item -LiteralPath $c -Force).LinkType) { continue }
      Add-Item2 $c "$name/$([IO.Path]::GetFileName($c))"
    }
  } else { [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $p, $name) }
}
$ok = $false
try { foreach ($p in $in.items) { Add-Item2 $p ([IO.Path]::GetFileName($p)) }; $ok = $true }
finally { $zip.Dispose(); if (-not $ok) { [IO.File]::Delete($in.dest) } }`, { dest, items })
}

/** Extract into `dir`, replacing files that are already there (like the
 *  Mac's `unzip -o`). An entry that points outside `dir` stops it. Files
 *  from a downloaded zip keep its "from the internet" mark, which is what
 *  makes SmartScreen and Office's Protected View check them. */
export async function unzipTo(zipPath: string, dir: string) {
  await powershell(`
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$root = [IO.Path]::GetFullPath($in.dir).TrimEnd('\\') + '\\'
$mark = $null
if (Get-Item -LiteralPath $in.zip -Stream Zone.Identifier -ErrorAction SilentlyContinue) {
  $mark = Get-Content -LiteralPath $in.zip -Stream Zone.Identifier -Raw
}
$zip = [IO.Compression.ZipFile]::OpenRead($in.zip)
try {
  foreach ($e in $zip.Entries) {
    $to = [IO.Path]::GetFullPath([IO.Path]::Combine($root, $e.FullName.Replace('/', '\\')))
    if (-not $to.StartsWith($root, 'OrdinalIgnoreCase')) { throw "The archive has an unsafe path: $($e.FullName)" }
    if ($e.FullName -match '[\\\\/]$') { [void][IO.Directory]::CreateDirectory($to); continue }
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($to))
    [IO.Compression.ZipFileExtensions]::ExtractToFile($e, $to, $true)
    if ($mark) {
      try { Set-Content -LiteralPath $to -Stream Zone.Identifier -Value $mark -NoNewline }
      catch { [IO.File]::Delete($to); throw }
    }
  }
} finally { $zip.Dispose() }`, { zip: zipPath, dir })
}

type ZipEntry = { name: string; path: string; isDirectory: boolean; size: number; modified: number; ext: string }

/** The entries of a zip, read from its central directory. */
export async function listZipEntries(zipPath: string): Promise<ZipEntry[]> {
  const file = await fs.open(zipPath, 'r')
  try {
    const { size: fileSize } = await file.stat()
    // The end record: 22 bytes plus a comment of up to 64 KB.
    const tail = Buffer.alloc(Math.min(fileSize, 22 + 0xffff))
    await file.read(tail, 0, tail.length, fileSize - tail.length)
    const end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]))
    if (end < 0) throw new Error("This isn't a zip file")
    const dirSize = tail.readUInt32LE(end + 12)
    const dirStart = tail.readUInt32LE(end + 16)
    if (dirStart + dirSize > fileSize) throw new Error('This zip file is too large to list')
    const b = Buffer.alloc(dirSize)
    await file.read(b, 0, dirSize, dirStart)
    const out: ZipEntry[] = []
    for (let i = 0; i + 46 <= b.length && b.readUInt32LE(i) === 0x02014b50;) {
      const nameLen = b.readUInt16LE(i + 28)
      const utf8 = (b.readUInt16LE(i + 8) & 0x800) !== 0
      const inside = b.toString(utf8 ? 'utf8' : 'latin1', i + 46, i + 46 + nameLen).replace(/\\/g, '/')
      const time = b.readUInt16LE(i + 12)
      const date = b.readUInt16LE(i + 14)
      const isDirectory = inside.endsWith('/')
      const name = inside.split('/').filter(Boolean).pop() ?? ''
      out.push({
        name,
        path: inside,
        isDirectory,
        size: b.readUInt32LE(i + 24),
        modified: new Date(1980 + (date >> 9), ((date >> 5) & 15) - 1, date & 31, time >> 11, (time >> 5) & 63, (time & 31) * 2).getTime(),
        ext: isDirectory ? '' : path.extname(name).slice(1).toLowerCase(),
      })
      i += 46 + nameLen + b.readUInt16LE(i + 30) + b.readUInt16LE(i + 32)
    }
    return out
  } finally {
    await file.close()
  }
}

/* ── Clipboard, terminal, apps ── */

/** Real file references on the clipboard, for pasting into Explorer. */
export async function writeClipboardFiles(paths: string[]) {
  await powershell('Set-Clipboard -LiteralPath @($in)', paths)
}

/** A program's full path from its name: PATH, then the registry's App Paths
 *  (what the Run box uses). Looked up from System32, never from the folder
 *  being browsed, where anyone could have left a file of that name. */
async function findProgram(name: string): Promise<string> {
  if (path.isAbsolute(name)) return name
  const run = (exe: string, args: string[]) => new Promise<string>((resolve) => {
    execFile(path.join(SYSTEM32, exe), args, { cwd: SYSTEM32, windowsHide: true }, (err, stdout) => resolve(err ? '' : stdout))
  })
  // A plain name only: a relative path would depend on the current folder.
  if (/^[\w.+ -]+$/.test(name)) {
    const onPath = (await run('where.exe', [name])).split(/\r?\n/).find((l) => path.isAbsolute(l) && /\.(exe|com|cmd|bat)$/i.test(l))
    if (onPath) return onPath
    const key = `Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${/\.exe$/i.test(name) ? name : `${name}.exe`}`
    for (const hive of ['HKCU', 'HKLM']) {
      const value = /REG_(?:EXPAND_)?SZ\s+(.+)/.exec(await run('reg.exe', ['query', `${hive}\\${key}`, '/ve']))?.[1].trim().replace(/^"|"$/g, '')
      if (value && path.isAbsolute(value)) return value
    }
  }
  throw new Error(`Windows can't find an app called "${name}"`)
}

/** Open a terminal in `dir`: the one picked in Settings, else Windows
 *  Terminal, else PowerShell. */
export async function openTerminal(dir: string, appName: string) {
  const cwd = fsSync.existsSync(dir) ? dir : os.homedir()
  const wt = path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WindowsApps', 'wt.exe')
  // lstat: wt.exe is an app alias, which existsSync can't follow.
  const hasWt = !appName && await fs.lstat(wt).then(() => true, () => false)
  const program = appName ? await findProgram(appName) : hasWt ? wt : POWERSHELL
  if (!safeInQuotes(program)) throw new Error("That isn't a valid app path")
  // `start` gives console programs their own window. Inside the quotes no
  // character of the path is read as a command.
  await new Promise<void>((resolve, reject) => {
    execFile(
      path.join(SYSTEM32, 'cmd.exe'),
      ['/d', '/c', `start "" "%NOVA_APP%"${hasWt ? ' -d .' : ''}`],
      {
        cwd, windowsHide: true, windowsVerbatimArguments: true,
        env: { ...process.env, NOVA_APP: program, NoDefaultCurrentDirectoryInExePath: '1' },
      },
      (err) => (err ? reject(err) : resolve()),
    )
  })
}

/** The apps in the Start menu that open files (their .exe). */
export async function startMenuApps(): Promise<{ name: string; path: string }[]> {
  const found = new Map<string, { name: string; path: string }>()
  for (const base of [process.env.ProgramData, process.env.APPDATA]) {
    if (!base) continue
    const dir = path.join(base, 'Microsoft', 'Windows', 'Start Menu', 'Programs')
    const files = await fs.readdir(dir, { recursive: true }).catch(() => [] as string[])
    for (const f of files) {
      if (!f.toLowerCase().endsWith('.lnk') || /uninstall/i.test(f)) continue
      try {
        const { target } = shell.readShortcutLink(path.join(dir, f))
        if (!/\.exe$/i.test(target) || found.has(target.toLowerCase())) continue
        found.set(target.toLowerCase(), { name: path.basename(f, path.extname(f)), path: target })
      } catch { /* a broken shortcut */ }
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

function launch(exe: string, args: string[], verbatim = false): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { detached: true, stdio: 'ignore', windowsVerbatimArguments: verbatim })
    child.once('error', reject)
    child.once('spawn', () => { child.unref(); resolve() })
  })
}

export const openWithApp = (exe: string, files: string[]) => launch(exe, files)

/** Windows' own "How do you want to open this file?" dialog. */
export const openWithDialog = (file: string) =>
  launch(path.join(SYSTEM32, 'rundll32.exe'), [`shell32.dll,OpenAs_RunDLL ${file}`], true)
