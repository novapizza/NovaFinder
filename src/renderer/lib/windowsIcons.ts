import { useSyncExternalStore } from 'react'
import type { IconRequest } from '../../main/ipc/windows'

// The icons Windows itself shows, for components/FileIcon.tsx. A file has its
// type's icon; programs, shortcuts and some folders also have one of their
// own, which takes over once it's read. Each is read once per window.

export type WindowsIcon = { small: string; large: string }
/** undefined: still being read. null: there is none. */
type Loaded = WindowsIcon | null | undefined

const OWN_ICON_EXTS = new Set(['exe', 'lnk', 'url', 'ico', 'cur', 'scr'])
/** Small enough that a folder full of programs fills in as it's read. */
const BATCH = 40

function createLoader() {
  const icons = new Map<string, Loaded>()
  const waiting = new Map<string, IconRequest>()
  const listeners = new Set<() => void>()
  let running = false

  async function run() {
    while (waiting.size) {
      const batch = [...waiting].slice(0, BATCH)
      batch.forEach(([key]) => waiting.delete(key))
      try {
        const { icons: pngs, of } = await window.fs.fileIcons(batch.map(([, request]) => request))
        const url = (png: Uint8Array) => URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' }))
        const urls = pngs.map((p) => ({ small: url(p.small), large: url(p.large) }))
        batch.forEach(([key], i) => icons.set(key, urls[of[i]] ?? null))
      } catch (err) {
        console.warn('Windows icons failed, showing the drawn ones', err)
        batch.forEach(([key]) => icons.set(key, null))
      }
      listeners.forEach((l) => l())
    }
    running = false
  }

  return {
    get: (key: string) => icons.get(key),
    request(key: string, request: IconRequest) {
      if (icons.has(key)) return
      icons.set(key, undefined)
      waiting.set(key, request)
      if (running) return
      running = true
      setTimeout(run, 0) // after every icon in this render has asked
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

// Apart, so a slow program never holds up the icons most files need.
const types = createLoader()
const own = createLoader()

export function useWindowsIcon(ext: string, isDirectory: boolean, path?: string): Loaded {
  const type = isDirectory ? '/' : ext.toLowerCase()
  const ownKey = path && (isDirectory || OWN_ICON_EXTS.has(type)) ? path : null

  const typeIcon = useSyncExternalStore(
    (l) => { types.request(type, { ext: type, isDirectory }); return types.subscribe(l) },
    () => types.get(type),
  )
  const ownIcon = useSyncExternalStore(
    (l) => { if (ownKey) own.request(ownKey, { ext: type, isDirectory, path: ownKey }); return own.subscribe(l) },
    () => (ownKey ? own.get(ownKey) : null),
  )
  return ownIcon ?? typeIcon
}
