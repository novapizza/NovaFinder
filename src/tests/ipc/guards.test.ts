// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { assertItem, assertName, assertRestoreTarget, safeInQuotes } from '../../main/ipc/guards'

// Pure checks: nothing here touches the disk.
describe('guards', () => {
  it('refuses a whole disk', () => {
    expect(() => assertItem('/')).toThrow('whole disk')
    expect(() => assertItem('/a/..')).toThrow('whole disk')
  })

  it.runIf(process.platform === 'win32')('refuses a drive or network share, however it is written', () => {
    for (const p of ['C:\\', 'c:/', 'C:\\Users\\..', '\\\\nas\\media', '\\\\nas\\media\\']) {
      expect(() => assertItem(p), p).toThrow('whole disk')
    }
    expect(() => assertItem('C:')).toThrow()
    expect(() => assertItem('C:\\Users\\a.txt')).not.toThrow()
  })

  it('refuses virtual and relative paths, anywhere in the list', () => {
    expect(() => assertItem('/tmp/a', '__nova:this-pc\\new')).toThrow("can't do that")
    expect(() => assertItem('')).toThrow("can't do that")
  })

  it('knows what could break out of quotes in cmd', () => {
    expect(safeInQuotes('C:\\R&D 100% (a)^b')).toBe(true)
    for (const s of ['C:\\x" & calc & "', 'C:\\a\nb', 'C:\\a\0']) expect(safeInQuotes(s)).toBe(false)
  })

  it('restores only to a proper path on the same drive', () => {
    const item = 'E:\\$Recycle.Bin\\S-1-5-21-1\\$RABC.txt'
    expect(() => assertRestoreTarget(item, 'E:\\Work\\Tệp.txt')).not.toThrow()
    expect(() => assertRestoreTarget(item, 'e:\\a.txt')).not.toThrow()
    for (const bad of [
      'C:\\Users\\l\\Start Menu\\Startup\\x.exe', '\\\\host\\share\\x', '\\\\?\\E:\\x', 'E:\\a\\..\\b', 'E:\\', 'E:x', 'x.txt', '', 'E:\\a.txt:s',
    ]) expect(() => assertRestoreTarget(item, bad), bad).toThrow()
  })

  it('refuses names Windows cannot store, on Windows only', () => {
    expect(() => assertName('C:\\a\\b:c', true)).toThrow("can't contain")
    expect(() => assertName('C:\\a\\what?.txt', true)).toThrow("can't contain")
    expect(() => assertName('C:\\a\\Tệp (1).txt', true)).not.toThrow()
    expect(() => assertName('/a/b:c', false)).not.toThrow()
  })
})
