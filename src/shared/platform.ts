// Which platform the app runs on, for the main process and the renderer.
// macOS and Windows are both supported: anything that differs between them
// (keys, words, paths) branches on this, never on a hard-coded Mac default.

function detectMac(): boolean {
  if (typeof navigator !== 'undefined' && navigator.platform) return navigator.platform.startsWith('Mac')
  return typeof process !== 'undefined' && process.platform === 'darwin'
}

export const IS_MAC = detectMac()

/** The platform's name for the deleted-files folder. */
export const TRASH_NAME = IS_MAC ? 'Trash' : 'Recycle Bin'

/** Whether an event holds the platform's main modifier: ⌘ on a Mac, Ctrl
 *  elsewhere. (Ctrl-click on a Mac is a right click, so never accept both.) */
export function modKey(e: { metaKey: boolean; ctrlKey: boolean }, mac = IS_MAC): boolean {
  return mac ? e.metaKey : e.ctrlKey
}
