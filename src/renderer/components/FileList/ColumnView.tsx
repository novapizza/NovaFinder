import { useEffect, useMemo, useRef, useState } from 'react'
import { usePaneStore, type SortKey } from '../../store/paneStore'
import { useDirectory, type FileEntry } from './useDirectory'
import { FileIcon } from '../FileIcon'
import { modKey } from '../../../shared/platform'
import { Icon } from '../Icon'
import { useRecentsStore } from '../../store/recentsStore'
import { sortEntries } from '../../lib/sort'
import { useSettingsStore } from '../../store/settingsStore'
import { useFileMenu } from '../../hooks/useFileMenu'

const COLUMN_DEFAULT_WIDTH = 240

type Props = {
  paneId: 'left' | 'right'
  onPreview: (path: string, ext: string) => void
  onClearPreview?: () => void
}

export function ColumnView({ paneId, onPreview, onClearPreview }: Props) {
  const { panes, showHidden, navigateTo, setSelection, setActivePaneId, newTab } = usePaneStore()
  const pane = panes[paneId]
  const addRecent = useRecentsStore((s) => s.add)

  const [columns, setColumns] = useState<string[]>([pane.path])
  const [selectedPaths, setSelectedPaths] = useState<Record<number, string>>({})
  // The column holding a ⌘ / Shift multi-selection, if any. Its rows show
  // the pane's selection; the columns before it show the folder path.
  const [multiCol, setMultiCol] = useState<number | null>(null)
  // Per-column widths. Stored by stack index, not by path, because the
  // same folder can show up at different positions in the breadcrumb.
  // Any column without a stored width falls back to COLUMN_DEFAULT_WIDTH.
  const [colWidths, setColWidths] = useState<Record<number, number>>({})

  const selfNavigating = useRef(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const paneRef = useRef<HTMLDivElement>(null)

  const [reloadKey, setReloadKey] = useState(0)
  const reload = () => setReloadKey((n) => n + 1)
  const fileMenu = useFileMenu({ paneId, paneRef, reload })

  useEffect(() => {
    if (selfNavigating.current) {
      selfNavigating.current = false
      return
    }
    setColumns([pane.path])
    setSelectedPaths({})
    setMultiCol(null)
  }, [pane.path])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [columns.length])

  // ⌘-click adds or removes a row and Shift-click picks a run, within one
  // column, as in Finder and the other views (Jasper, 2026-12-03). Either
  // closes the columns to the right; a plain click works as before.
  function handleSelect(colIndex: number, entry: FileEntry, mods: { meta: boolean; shift: boolean }, colEntries: FileEntry[]) {
    setActivePaneId(paneId)

    if (mods.meta || mods.shift) {
      const anchor = selectedPaths[colIndex]
      const inColumn = (p: string) => colEntries.some((e) => e.path === p)
      const current = (multiCol === colIndex ? pane.selection : anchor ? [anchor] : []).filter(inColumn)
      let next: string[]
      if (mods.shift && anchor) {
        const a = colEntries.findIndex((e) => e.path === anchor)
        const b = colEntries.findIndex((e) => e.path === entry.path)
        const [lo, hi] = a < b ? [a, b] : [b, a]
        next = a >= 0 && b >= 0 ? colEntries.slice(lo, hi + 1).map((e) => e.path) : [entry.path]
      } else {
        next = current.includes(entry.path) ? current.filter((p) => p !== entry.path) : [...current, entry.path]
      }
      const newSelected = { ...selectedPaths }
      for (let i = colIndex + 1; i < columns.length; i++) delete newSelected[i]
      // Shift keeps its anchor; ⌘ moves it to the row clicked.
      if (!mods.shift) newSelected[colIndex] = entry.path
      setColumns(columns.slice(0, colIndex + 1))
      setSelectedPaths(newSelected)
      setMultiCol(colIndex)
      setSelection(paneId, next, mods.shift ? anchor ?? entry.path : entry.path)
      onClearPreview?.()
      return
    }
    setMultiCol(null)

    const newSelected = { ...selectedPaths }
    for (let i = colIndex + 1; i < columns.length; i++) delete newSelected[i]
    newSelected[colIndex] = entry.path

    if (entry.isDirectory) {
      setColumns([...columns.slice(0, colIndex + 1), entry.path])
      setSelectedPaths(newSelected)
      selfNavigating.current = true
      navigateTo(paneId, entry.path)
      setSelection(paneId, [entry.path])
      onClearPreview?.()
    } else {
      setColumns(columns.slice(0, colIndex + 1))
      setSelectedPaths(newSelected)
      addRecent({ path: entry.path, name: entry.name, ext: entry.ext })
      setSelection(paneId, [entry.path])
      onPreview(entry.path, entry.ext)
    }
  }

  function handleOpen(entry: FileEntry, inNewTab?: boolean) {
    if (entry.isDirectory && inNewTab) {
      newTab(paneId, entry.path)
    } else if (entry.isDirectory) {
      navigateTo(paneId, entry.path)
    } else {
      window.fs.open(entry.path)
    }
  }

  return (
    <div
      ref={paneRef}
      className="flex h-full bg-toolbar relative"
      onClick={() => setActivePaneId(paneId)}
      onContextMenu={(e) => {
        if (e.target === e.currentTarget) fileMenu.openBgMenu(e, pane.path)
      }}
    >
      <div ref={scrollRef} className="flex flex-1 overflow-x-auto overflow-y-hidden">
        {columns.map((colPath, i) => (
          <ColumnPanel
            key={`${i}-${colPath}-${reloadKey}`}
            path={colPath}
            showHidden={showHidden}
            selectedPath={selectedPaths[i] ?? null}
            multiSelection={multiCol === i ? pane.selection : null}
            sortKey={pane.sortKey}
            sortDir={pane.sortDir}
            isLast={i === columns.length - 1}
            width={colWidths[i] ?? COLUMN_DEFAULT_WIDTH}
            onResize={(w) => setColWidths((prev) => ({ ...prev, [i]: w }))}
            onSelect={(entry, mods, colEntries) => handleSelect(i, entry, mods, colEntries)}
            onOpen={handleOpen}
            onContextMenu={(e, entry) => fileMenu.openMenu(e, entry)}
            onBgContextMenu={(e) => fileMenu.openBgMenu(e, colPath)}
          />
        ))}
        <div className="w-4 flex-shrink-0" />
      </div>
      {fileMenu.element}
    </div>
  )
}

/* ── Column panel ── */

const COLUMN_MIN_WIDTH = 140
const COLUMN_MAX_WIDTH = 800

type ColumnPanelProps = {
  path: string
  showHidden: boolean
  selectedPath: string | null
  /** The pane's selection, when this column holds a multi-selection. */
  multiSelection: string[] | null
  sortKey: SortKey
  sortDir: 'asc' | 'desc'
  isLast: boolean
  width: number
  onResize: (w: number) => void
  onSelect: (entry: FileEntry, mods: { meta: boolean; shift: boolean }, colEntries: FileEntry[]) => void
  onOpen: (entry: FileEntry, inNewTab?: boolean) => void
  onContextMenu: (e: React.MouseEvent, entry: FileEntry) => void
  onBgContextMenu: (e: React.MouseEvent) => void
}

function ColumnPanel({ path, showHidden, selectedPath, multiSelection, sortKey, sortDir, width, onResize, onSelect, onOpen, onContextMenu, onBgContextMenu }: ColumnPanelProps) {
  const { entries, loading } = useDirectory(path, showHidden)
  const foldersFirst = useSettingsStore((s) => s.windowsStyleSort)

  const sorted = useMemo(
    () => sortEntries(entries, sortKey, sortDir, { foldersFirst }),
    [entries, sortKey, sortDir, foldersFirst],
  )

  function startResize(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    const startX = e.clientX
    const startW = width
    function onMove(ev: MouseEvent) {
      const next = Math.min(COLUMN_MAX_WIDTH, Math.max(COLUMN_MIN_WIDTH, startW + (ev.clientX - startX)))
      onResize(next)
    }
    function onUp() {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      document.body.style.cursor = ''
    }
    document.body.style.cursor = 'col-resize'
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  return (
    <div
      className="flex-shrink-0 flex flex-col h-full relative"
      style={{ width }}
    >
      <div
        className="flex-1 overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => { if (e.target === e.currentTarget) onBgContextMenu(e) }}
      >
        {/* A folder loads blank (a quick load shows nothing). Empty: Nova's
            empty state. */}
        {!loading && sorted.length === 0 && (
          <div
            className="flex flex-col items-center justify-center gap-2 py-6"
            onContextMenu={onBgContextMenu}
          >
            <Icon name="folder_open" className="text-[24px] text-fg-tertiary" />
            <span className="text-xs font-medium text-fg-secondary">Empty folder</span>
          </div>
        )}
        {sorted.map((entry) => (
          <ColumnRow
            key={entry.path}
            entry={entry}
            selected={multiSelection ? multiSelection.includes(entry.path) : selectedPath === entry.path}
            onClick={(e) => onSelect(entry, { meta: e.metaKey || e.ctrlKey, shift: e.shiftKey }, sorted)}
            onDoubleClick={(e) => onOpen(entry, modKey(e))}
            onContextMenu={(e) => onContextMenu(e, entry)}
          />
        ))}
      </div>
      {/* The column's right edge is its resize handle: a line,
          line-strong under the pointer, on the column's last pixel. */}
      <span
        aria-hidden
        onMouseDown={startResize}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className="group absolute top-0 bottom-0 -right-[3.5px] w-2 cursor-col-resize z-20 flex justify-center"
      >
        <span className="w-px h-full bg-line group-hover:bg-line-strong" />
      </span>
    </div>
  )
}

/* ── Column row ── */

function ColumnRow({
  entry, selected, onClick, onDoubleClick, onContextMenu,
}: {
  entry: FileEntry
  selected: boolean
  onClick: (e: React.MouseEvent) => void
  onDoubleClick: (e: React.MouseEvent) => void
  onContextMenu: (e: React.MouseEvent) => void
}) {
  return (
    <div
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
      // A List view row: 28px, the List rank, the accent fill when picked.
      className={[
        'flex items-center gap-2 h-7 px-2.5 text-[11px] font-medium',
        selected ? 'bg-accent text-on-accent' : 'bg-elevated text-fg hover:bg-elevated-hover',
      ].join(' ')}
    >
      <FileIcon ext={entry.ext} isDirectory={entry.isDirectory} path={entry.path} size={20} />
      <span className="flex-1 truncate">{entry.name}</span>
      {entry.isDirectory && (
        <Icon name="chevron_right" className={`text-[14px] ${selected ? '' : 'text-fg-tertiary'}`} />
      )}
    </div>
  )
}
