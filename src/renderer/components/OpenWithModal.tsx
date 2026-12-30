import { useEffect, useMemo, useState } from 'react'
import { Dialog, Name } from './Dialog'
import { Icon } from './Icon'
import { BUTTON, TEXT_FIELD } from './button-classes'
import { toastError } from '../lib/toast'
import { basename } from '../../shared/paths'

type App = { name: string; path: string }

type Props = {
  filePaths: string[]
  onClose: () => void
}

export function OpenWithModal({ filePaths, onClose }: Props) {
  const [apps, setApps] = useState<App[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancel = false
    window.fs.listApps().then((list) => {
      if (!cancel) { setApps(list); setLoading(false) }
    }).catch(() => { if (!cancel) setLoading(false) })
    return () => { cancel = true }
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return apps
    return apps.filter((a) => a.name.toLowerCase().includes(q))
  }, [apps, query])

  const fileLabel = filePaths.length === 1
    ? basename(filePaths[0])
    : `${filePaths.length} items`

  async function open(appPath: string) {
    try { await window.fs.openWith(appPath, filePaths) } catch (e) { toastError("Couldn't open", e) }
    onClose()
  }

  async function chooseAndOpen() {
    try { await window.fs.chooseAppAndOpen(filePaths) } catch (e) { toastError("Couldn't open", e) }
    onClose()
  }

  return (
    <Dialog
      title="Open with"
      body={<>Pick an app for <Name>{fileLabel}</Name>.</>}
      onCancel={onClose}
      width={440}
      buttons={<>
        <button onClick={onClose} className={BUTTON}>Cancel</button>
        <button onClick={chooseAndOpen} className={BUTTON}>Choose another app…</button>
      </>}
    >
      {/* Search field: its 16px icon 7px in, a bare × that clears it. */}
      <div className="relative">
        <Icon name="search" className="absolute left-[7px] top-1/2 -translate-y-1/2 text-[16px] text-fg-tertiary pointer-events-none" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search apps"
          className={`${TEXT_FIELD} w-full pl-[30px] ${query ? 'pr-8' : ''}`}
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            data-tip="Clear"
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 inline-flex items-center justify-center rounded-md text-fg-secondary hover:text-fg"
          >
            <Icon name="close" className="text-[14px]" />
          </button>
        )}
      </div>

      {/* The app list: a group box (toolbar, line edge), 28px rows. */}
      <div className="h-[300px] overflow-y-auto rounded-lg bg-toolbar border border-line p-1">
        {loading && (
          <div className="h-full flex items-center justify-center gap-2 text-xs font-medium text-fg-secondary">
            <Icon name="spinner" className="text-[16px] text-fg-secondary animate-spin" />
            Loading apps…
          </div>
        )}
        {!loading && filtered.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center gap-2">
            <Icon name="app" className="text-[24px] text-fg-tertiary" />
            <span className="text-xs font-medium text-fg-secondary">No apps found</span>
          </div>
        )}
        {filtered.map((a) => (
          <button
            key={a.path}
            onClick={() => open(a.path)}
            className="w-full h-7 px-2.5 rounded-md flex items-center gap-2 text-left text-[11px] font-medium text-fg hover:bg-toolbar-hover"
          >
            <span className="truncate">{a.name}</span>
            <span className="ml-auto truncate text-[10px] font-medium text-fg-secondary">{a.path}</span>
          </button>
        ))}
      </div>
    </Dialog>
  )
}
