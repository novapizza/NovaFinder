import { test, expect, row } from './fixtures'
import { copyFileSync, existsSync, readFileSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import type { Page } from '@playwright/test'

// What only exists on Windows: drives, This PC, hidden attributes, the
// Recycle Bin. The bin is the developer's real one, so these tests only
// touch the files they made and never empty it.
test.skip(process.platform !== 'win32', 'Windows only')

const go = (win: Page, p: string) => win.evaluate((to) => (window as any).__novaTest.navigateTo('left', to), p)
const pathNow = (win: Page) => win.evaluate(() => (window as any).__novaTest.getPane('left').path as string)
const systemDrive = `${process.env.SystemDrive}\\`

test('sidebar lists the drives, and Up from a drive reaches This PC', async ({ firstWindow }) => {
  await expect(firstWindow.getByRole('button', { name: `(${process.env.SystemDrive})` }).first()).toBeVisible({ timeout: 20_000 })
  await go(firstWindow, systemDrive)
  await firstWindow.keyboard.press('Alt+ArrowUp')
  expect(await pathNow(firstWindow)).toBe('__nova:this-pc')
  await expect(firstWindow.locator(`[data-path=${JSON.stringify(systemDrive)}]`)).toBeVisible()
})

test('hides what Explorer hides, and shows dot names', async ({ firstWindow, workspace }) => {
  const odd = join(workspace, 'R&D 100% (ủa)')
  mkdirSync(odd)
  for (const n of ['.dot', 'hidden.txt', 'system.ini', 'seen.txt']) writeFileSync(join(odd, n), 'x')
  execFileSync('attrib', ['+h', join(odd, 'hidden.txt')])
  execFileSync('attrib', ['+h', '+s', join(odd, 'system.ini')])
  const names = (all: boolean) => firstWindow.evaluate(async ([p, a]) =>
    (await window.fs.readdir(p as string, a as boolean)).map((e) => e.name).sort(), [odd, all] as const)
  expect(await names(false)).toEqual(['.dot', 'seen.txt'])
  expect(await names(true)).toEqual(['.dot', 'hidden.txt', 'seen.txt'])
})

test('Delete goes to the Recycle Bin and Ctrl+Z brings it back', async ({ firstWindow, workspace }) => {
  await go(firstWindow, workspace)
  await firstWindow.locator(row('alpha.txt')).click()
  await firstWindow.keyboard.press('Delete')
  await expect(firstWindow.locator(row('alpha.txt'))).toHaveCount(0)
  expect(existsSync(join(workspace, 'alpha.txt'))).toBe(false)

  const listed = await firstWindow.evaluate(async () =>
    (await window.fs.readdir(await window.fs.trashPath())).map((e) => e.name))
  expect(listed).toContain('alpha.txt')

  await firstWindow.keyboard.press('Control+z')
  await expect(firstWindow.locator(row('alpha.txt'))).toBeVisible()
  expect(readFileSync(join(workspace, 'alpha.txt'), 'utf8')).toBe('alpha contents')
})

test('Restore puts a deleted folder back', async ({ firstWindow, workspace }) => {
  const dir = join(workspace, 'subdir')
  const failed = await firstWindow.evaluate(async (p) => {
    const [{ dst }] = await window.fs.trashWithUndo([p])
    return window.fs.restore([dst])
  }, dir)
  expect(failed).toEqual([])
  expect(readFileSync(join(dir, 'nested.txt'), 'utf8')).toBe('nested')
})

test('zips, lists and extracts names in any script', async ({ firstWindow, workspace }) => {
  const dir = join(workspace, 'Thư mục')
  mkdirSync(join(dir, 'trống'), { recursive: true })
  writeFileSync(join(dir, 'Tệp số 1.txt'), 'xin chào')
  writeFileSync(join(dir, '日本.txt'), 'x')
  const out = join(workspace, 'out')
  mkdirSync(out)
  const listed = await firstWindow.evaluate(async ([src, to]) => {
    const zip = await window.fs.zip([src])
    const names = (await window.fs.listZip(zip)).map((e) => e.path).sort()
    await window.fs.move(zip, to)
    await window.fs.unzip(to)
    return names
  }, [dir, join(out, 'a.zip')])
  expect(listed).toEqual(['Thư mục/', 'Thư mục/Tệp số 1.txt', 'Thư mục/trống/', 'Thư mục/日本.txt'].sort())
  expect(readFileSync(join(out, 'Thư mục', 'Tệp số 1.txt'), 'utf8')).toBe('xin chào')
  expect(existsSync(join(out, 'Thư mục', 'trống'))).toBe(true)
})

test('Open in Terminal never runs a program from the folder itself', async ({ firstWindow, workspace }) => {
  const script = (name: string, mark: string) => {
    const p = join(workspace, name)
    writeFileSync(p, `@echo off\r\necho %CD%> "${join(workspace, mark)}"\r\nexit\r\n`)
    return p
  }
  script('nova-planted.cmd', 'planted.txt')
  const picked = script('picked tool.cmd', 'picked.txt')
  const open = (app: string) => firstWindow.evaluate(([dir, a]) =>
    window.fs.openInTerminal(dir, a).then(() => 'opened', (e) => String(e)), [workspace, app])

  for (const name of ['nova-planted', 'nova-planted.cmd', '.\\nova-planted.cmd']) {
    expect(await open(name)).toContain("can't find an app")
  }
  // A program picked by its full path still opens, in the right folder.
  expect(await open(picked)).toBe('opened')
  await expect.poll(() => existsSync(join(workspace, 'picked.txt'))).toBe(true)
  expect(existsSync(join(workspace, 'planted.txt'))).toBe(false)
})

test('a pasted path with quotes in it runs nothing', async ({ firstWindow, workspace }) => {
  const mark = join(workspace, 'injected.txt')
  const errors = await firstWindow.evaluate(async ([dir, file]) => {
    const err = (p: Promise<unknown>) => p.then(() => 'done', (e) => String(e))
    const evil = `${dir}" & echo x> "${file}`
    return [await err(window.fs.readdir(evil)), await err(window.fs.openInTerminal(dir, evil))]
  }, [workspace, mark])
  expect(errors[0]).toContain('ENOENT')
  expect(errors[1]).toContain("isn't a valid app path")
  expect(existsSync(mark)).toBe(false)
})

test('files from a downloaded zip keep the internet mark', async ({ firstWindow, workspace }) => {
  const zip = await firstWindow.evaluate((p) => window.fs.zip([p]), join(workspace, 'beta.txt'))
  const extract = () => firstWindow.evaluate((z) => window.fs.unzip(z), zip)
  await extract()
  expect(existsSync(join(workspace, 'beta.txt:Zone.Identifier'))).toBe(false)
  writeFileSync(`${zip}:Zone.Identifier`, '[ZoneTransfer]\r\nZoneId=3\r\n')
  await extract()
  expect(readFileSync(join(workspace, 'beta.txt'), 'utf8')).toBe('beta contents')
  expect(readFileSync(join(workspace, 'beta.txt:Zone.Identifier'), 'utf8')).toContain('ZoneId=3')
})

test('files and folders show the icons Windows gives them', async ({ firstWindow, workspace }) => {
  copyFileSync(process.execPath, join(workspace, 'tool.exe'))
  await go(firstWindow, workspace)
  for (const name of ['alpha.txt', 'subdir', 'tool.exe']) {
    await expect(firstWindow.locator(`${row(name)} img[src^="blob:"]`)).toBeVisible({ timeout: 20_000 })
  }
  const { of, icons } = await firstWindow.evaluate((exe) => window.fs.fileIcons([
    { ext: 'txt', isDirectory: false },
    { ext: '', isDirectory: true },
    { ext: 'exe', isDirectory: false },
    { ext: 'exe', isDirectory: false, path: exe },
    { ext: 'exe', isDirectory: false, path: `${exe}.missing.exe` },
    { ext: 'exe', isDirectory: false, path: '\\\\localhost\\share\\a.exe' },
  ]), join(workspace, 'tool.exe'))
  expect(new Set(of.slice(0, 4)).size).toBe(4)
  expect(of.slice(4)).toEqual([-1, -1])
  expect(icons).toHaveLength(4)
})

test('shortcuts and folders only take an icon from a local file', async ({ app, firstWindow, workspace }) => {
  const at = (n: string) => join(workspace, n)
  const exe = at('tool.exe')
  copyFileSync(process.execPath, exe)
  const remote = '\\\\localhost\\nova-none\\a.ico'
  writeFileSync(at('local.url'), `[InternetShortcut]\r\nURL=https://example.com\r\nIconIndex=0\r\nIconFile=${exe}\r\n`)
  writeFileSync(at('remote.url'), `[InternetShortcut]\r\nURL=https://example.com\r\nIconIndex=0\r\nIconFile=${remote}\r\n`)
  for (const [dir, icon] of [['localdir', '..\\tool.exe'], ['remotedir', remote]]) {
    mkdirSync(at(dir))
    writeFileSync(join(at(dir), 'desktop.ini'), `[.ShellClassInfo]\r\nIconResource=${icon},0\r\n`)
    execFileSync('attrib', ['+r', at(dir)])
  }
  await app.evaluate(({ shell }, [local, far, target, icon]) => {
    shell.writeShortcutLink(local, { target })
    shell.writeShortcutLink(far, { target: 'C:\\Windows\\win.ini', icon, iconIndex: 0 })
  }, [at('local.lnk'), at('remote.lnk'), exe, remote])
  expect(existsSync(at('remote.lnk'))).toBe(true)

  const { of } = await firstWindow.evaluate((items) => window.fs.fileIcons(items), [
    { ext: 'exe', isDirectory: false, path: exe },
    { ext: 'url', isDirectory: false, path: at('local.url') },
    { ext: 'lnk', isDirectory: false, path: at('local.lnk') },
    { ext: '', isDirectory: true, path: at('localdir') },
    { ext: 'url', isDirectory: false, path: at('remote.url') },
    { ext: 'lnk', isDirectory: false, path: at('remote.lnk') },
    { ext: '', isDirectory: true, path: at('remotedir') },
  ])
  expect(of).toEqual([0, 0, 0, 0, -1, -1, -1])
})

test('a planted desktop.ini or autorun.inf in a main folder is not followed', async ({ app, firstWindow, workspace }) => {
  const dir = join(workspace, 'subdir')
  await app.evaluate(({ app: a }, p) => a.setPath('downloads', p), dir)
  const ask = () => firstWindow.evaluate(async (p) => (await window.fs.fileIcons([{ ext: '', isDirectory: true, path: p }])).of[0], dir)
  const ini = (name: string, icon: string) => writeFileSync(join(dir, name), `[.ShellClassInfo]\r\nIconResource=${icon}\r\n`)
  expect(await ask()).toBe(0)
  // What Windows writes for Documents.
  ini('desktop.ini', ['%SystemRoot%\\system32\\imageres.dll,-112', 'LocalizedResourceName=@%SystemRoot%\\system32\\shell32.dll,-21770',
    'IconFile=%SystemRoot%\\system32\\shell32.dll', 'IconIndex=-235'].join('\r\n'))
  expect(await ask()).toBe(0)
  ini('autorun.inf', '\\\\localhost\\nova-none\\a.ico')
  expect(await ask()).toBe(-1)
  rmSync(join(dir, 'autorun.inf'))
  for (const icon of ['//localhost/nova-none/a.ico,0', '\\%HOMEPATH%\\a.ico,0', 'a.ico', 'a', '1', '1,0', '%SystemRoot%\\system32\\imageres.dll1']) {
    ini('desktop.ini', icon)
    expect(await ask()).toBe(-1)
  }
  rmSync(join(dir, 'desktop.ini'))
  for (const line of ['DefaultIcon=a', 'icon=1']) {
    writeFileSync(join(dir, 'autorun.inf'), `[autorun]\r\n${line}\r\n`)
    expect(await ask()).toBe(-1)
  }
  // A link to nothing is still there, unlike a missing file.
  rmSync(join(dir, 'autorun.inf'))
  symlinkSync(join(dir, 'gone'), join(dir, 'desktop.ini'), 'junction')
  expect(await ask()).toBe(-1)
})

test('a hostile shortcut file cannot hang the app', async ({ firstWindow, workspace }) => {
  const url = join(workspace, 'slow.url')
  for (const text of [`IconFile=a${' '.repeat(60_000)}b"c`, '\n'.repeat(60_000), `IconFile=a${' \t'.repeat(500)}b`]) {
    writeFileSync(url, text)
    const started = Date.now()
    const of = await firstWindow.evaluate(async (p) => (await window.fs.fileIcons([{ ext: 'url', isDirectory: false, path: p }])).of, url)
    expect(of).toEqual([-1])
    // Takes milliseconds; a backtracking pattern took 10 s. The rest is for a busy machine.
    expect(Date.now() - started).toBeLessThan(6000)
  }
})

test('icons are read through local links, never ones to a server', async ({ firstWindow, workspace }) => {
  copyFileSync(process.execPath, join(workspace, 'subdir', 'tool.exe'))
  symlinkSync(join(workspace, 'subdir'), join(workspace, 'junction'), 'junction')
  const ask = (p: string) => firstWindow.evaluate(async (file) =>
    (await window.fs.fileIcons([{ ext: 'exe', isDirectory: false, path: file }])).of[0], p)
  expect(await ask(join(workspace, 'junction', 'tool.exe'))).toBe(0)
  try {
    symlinkSync('\\\\localhost\\nova-none\\a.exe', join(workspace, 'remote.exe'), 'file')
  } catch {
    test.skip(true, 'Making links needs Developer Mode')
  }
  expect(await ask(join(workspace, 'remote.exe'))).toBe(-1)
})
