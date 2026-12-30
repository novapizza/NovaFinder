import { describe, it, expect } from 'vitest'
import { formatAccel, resolveAccel } from '../../shared/commands'
import { modKey } from '../../shared/platform'
import { matchesAccel } from '../../renderer/lib/accelerator'
import { novaFileUrl } from '../../renderer/lib/formatters'

const key = (init: KeyboardEventInit) => new KeyboardEvent('keydown', init)

describe('shortcuts on both platforms', () => {
  it('shows each platform\'s own keys', () => {
    expect(formatAccel('Shift+Cmd+N', true)).toBe('⇧⌘N')
    expect(formatAccel('Shift+Cmd+N', false)).toBe('Ctrl+Shift+N')
    expect(formatAccel('Delete', false)).toBe('Del')
    expect(formatAccel('', false)).toBe('')
  })

  it('has Explorer\'s defaults on Windows and leaves the Mac\'s alone', () => {
    expect(resolveAccel('moveToTrash', {}, true)).toBe('Cmd+Backspace')
    expect(resolveAccel('moveToTrash', {}, false)).toBe('Delete')
    expect(resolveAccel('rename', {}, true)).toBe('')
    expect(resolveAccel('rename', {}, false)).toBe('F2')
    expect(resolveAccel('newFolder', {}, false)).toBe('Shift+Ctrl+N')
    expect(resolveAccel('rename', { rename: '' }, false)).toBe('')
  })

  it('reads Cmd as Ctrl on Windows only', () => {
    const ctrlN = key({ code: 'KeyN', key: 'N', ctrlKey: true, shiftKey: true })
    expect(matchesAccel(ctrlN, 'Shift+Cmd+N', false)).toBe(true)
    expect(matchesAccel(ctrlN, 'Shift+Cmd+N', true)).toBe(false)
    expect(matchesAccel(key({ code: 'KeyN', key: 'N', metaKey: true, shiftKey: true }), 'Shift+Cmd+N', true)).toBe(true)
    expect(modKey({ metaKey: false, ctrlKey: true }, true)).toBe(false)
  })
})

describe('novaFileUrl on Windows paths', () => {
  it('makes URLs Chromium can load', () => {
    expect(novaFileUrl('C:\\Users\\my pics\\a#1.png')).toBe('file:///C:/Users/my%20pics/a%231.png')
    expect(novaFileUrl('\\\\nas\\media\\a.png')).toBe('file://nas/media/a.png')
  })
})
