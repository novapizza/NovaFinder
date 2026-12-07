import { useEffect, useState } from 'react'
import { usePaneStore } from '../store/paneStore'
import { formatSize } from '../lib/formatters'
import { RECENTS_PATH } from '../store/recentsStore'
import { SMART_PATH_PREFIX } from '../store/smartFoldersStore'
import { TAG_PATH_PREFIX } from '../store/tagStore'

function isVirtualPath(p: string) {
  return p === RECENTS_PATH || p.startsWith(SMART_PATH_PREFIX) || p.startsWith(TAG_PATH_PREFIX)
}

/** The status bar (app guide › Status bar and bottom bar): the bottom of
 *  the content column, toolbar fill, Meta rank, "15 items, 2 selected
 *  (13 bytes)". */
export function StatusBar() {
  const { activePaneId, panes, showHidden } = usePaneStore()
  const pane = panes[activePaneId]
  const [totalCount, setTotalCount] = useState(0)
  const [selectedSize, setSelectedSize] = useState(0)

  useEffect(() => {
    if (isVirtualPath(pane.path)) { setTotalCount(0); return }
    window.fs.readdir(pane.path, showHidden).then((entries) => {
      setTotalCount(entries.length)
    }).catch(() => setTotalCount(0))
  }, [pane.path, showHidden])

  useEffect(() => {
    if (pane.selection.length === 0) { setSelectedSize(0); return }
    Promise.all(
      pane.selection.map((p) => window.fs.stat(p).catch(() => null)),
    ).then((stats) => {
      const total = stats.reduce((acc, s) => acc + (s && !s.isDirectory ? s.size : 0), 0)
      setSelectedSize(total)
    })
  }, [pane.selection])

  const n = pane.selection.length
  return (
    <div className="flex h-7 shrink-0 items-center px-2.5 bg-toolbar edge-t text-[10px] font-medium text-fg-secondary tabular-nums">
      {totalCount} item{totalCount === 1 ? '' : 's'}
      {n > 0 && `, ${n} selected${selectedSize > 0 ? ` (${formatSize(selectedSize)})` : ''}`}
    </div>
  )
}
