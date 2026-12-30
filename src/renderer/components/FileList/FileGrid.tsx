import { useEffect, useState } from 'react'
import { FileEntry } from './useDirectory'
import { isImageExt } from '../../lib/fileIcons'
import { novaFileUrl } from '../../lib/formatters'
import { modKey } from '../../../shared/platform'
import { useClipboardStore } from '../../store/clipboardStore'
import { FileIcon } from '../FileIcon'
import { TagDots } from '../TagDots'
import { useTagStore, EMPTY_TAGS } from '../../store/tagStore'
import { readDropPaths } from '../../lib/dragdrop'
import { GitTag, RENAME_FIELD } from './FileRow'
import type { EntryGroup } from '../../lib/dateGroups'

type PendingNew = { type: 'folder' | 'file' }

type Props = {
  entries: FileEntry[]
  /** A date sort's groups (Today, Yesterday, …): a header and a grid each.
   *  The same entries as `entries`, in the same order. */
  groups?: EntryGroup[] | null
  selection: string[]
  onSelect: (path: string, mods: { meta: boolean; shift: boolean }) => void
  onOpen: (entry: FileEntry, inNewTab?: boolean) => void
  onRename: (entry: FileEntry, newName: string) => void
  onContextMenu: (e: React.MouseEvent, path: string) => void
  renamingPath: string | null
  onEditDone: () => void
  pendingNew: PendingNew | null
  onPendingCommit: (name: string) => void
  onPendingCancel: () => void
  gitStatusMap?: Record<string, string>
  onDragStartItem?: (entry: FileEntry, e: React.DragEvent) => void
  onDropOnFolder?: (folderPath: string, sources: string[]) => void
}

export function FileGrid({ entries, groups, selection, onSelect, onOpen, onRename, onContextMenu, renamingPath, onEditDone, pendingNew, onPendingCommit, onPendingCancel, gitStatusMap, onDragStartItem, onDropOnFolder }: Props) {
  const tile = (entry: FileEntry) => (
    <GridTile
      key={entry.path}
      entry={entry}
      selected={selection.includes(entry.path)}
      onSelect={onSelect}
      onOpen={onOpen}
      onRename={onRename}
      onContextMenu={onContextMenu}
      startInEdit={renamingPath === entry.path}
      onEditDone={onEditDone}
      gitStatus={gitStatusMap?.[entry.name]}
      onDragStartItem={onDragStartItem}
      onDropOnFolder={onDropOnFolder}
    />
  )
  const pending = pendingNew && (
    <PendingTile type={pendingNew.type} onCommit={onPendingCommit} onCancel={onPendingCancel} />
  )

  if (groups) {
    // Grouped: each group's name, its line, then its cards in their own
    // grid; 20px between groups. A new item goes on top, before them all.
    return (
      <div className="p-2.5 flex flex-col gap-5">
        {pending && <div className={GRID_CLASS} style={GRID_STYLE}>{pending}</div>}
        {groups.map((g) => (
          <section key={g.label} aria-label={g.label} className="flex flex-col gap-2.5">
            <h3 className="edge-b pb-1.5 text-xs font-semibold text-fg select-none">{g.label}</h3>
            <div className={GRID_CLASS} style={GRID_STYLE}>{g.entries.map(tile)}</div>
          </section>
        ))}
      </div>
    )
  }

  return (
    // Nova cards in a primary grid (gap-3), 10px from the area's edges.
    <div className={`${GRID_CLASS} p-2.5`} style={GRID_STYLE}>
      {pendingNew && (
        <PendingTile
          type={pendingNew.type}
          onCommit={onPendingCommit}
          onCancel={onPendingCancel}
        />
      )}
      {entries.map(tile)}
    </div>
  )
}

const GRID_CLASS = 'grid gap-3'
const GRID_STYLE = { gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))' }

/* ── Cards (Nova › Cards, lists and empty states) ──
   elevated (a step above the file area, Jasper 2026-12-02), the icon or
   thumbnail on a well in the file area's fill (toolbar), an inset line
   edge drawn over the picture that steps to line-strong under the pointer,
   the selection ring when picked. Under the picture a line top edge, the
   name centered at the Item rank. No motion. The label's top line is edge-t, which
   stops 1px short of each side so it never stacks on the card's edge. */

const CARD = 'group relative flex flex-col rounded-lg bg-elevated overflow-hidden text-center'
const WELL = 'h-24 flex items-center justify-center bg-toolbar p-2'
const LABEL = 'edge-t px-2.5 py-2 flex flex-col items-center gap-1 min-w-0'

/** The card's edge, over its picture so a white picture still shows it. */
function CardEdge({ selected }: { selected: boolean }) {
  return (
    <span
      aria-hidden
      className={`absolute inset-0 z-10 rounded-lg pointer-events-none ring-inset ${
        selected ? 'ring-(length:--selection-ring) ring-accent' : 'ring-1 ring-line group-hover:ring-line-strong'
      }`}
    />
  )
}

/* ── Pending new item card ── */

function PendingTile({ type, onCommit, onCancel }: { type: 'folder' | 'file'; onCommit: (name: string) => void; onCancel: () => void }) {
  const defaultName = type === 'folder' ? 'untitled folder' : 'untitled.txt'
  const [name, setName] = useState(defaultName)

  function commit() {
    const n = name.trim()
    if (n) onCommit(n)
    else onCancel()
  }

  return (
    <div className={CARD}>
      <CardEdge selected />
      <div className={WELL}>
        <FileIcon ext={type === 'file' ? 'txt' : ''} isDirectory={type === 'folder'} size={48} />
      </div>
      <div className={LABEL}>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); commit() }
            if (e.key === 'Escape') { e.preventDefault(); onCancel() }
          }}
          onClick={(e) => e.stopPropagation()}
          onFocus={(e) => e.target.select()}
          className={`${RENAME_FIELD} w-full text-center`}
        />
      </div>
    </div>
  )
}

/* ── Existing card ── */

type TileProps = {
  entry: FileEntry
  selected: boolean
  onSelect: (path: string, mods: { meta: boolean; shift: boolean }) => void
  onOpen: (entry: FileEntry, inNewTab?: boolean) => void
  onRename: (entry: FileEntry, newName: string) => void
  onContextMenu: (e: React.MouseEvent, path: string) => void
  startInEdit?: boolean
  onEditDone?: () => void
  gitStatus?: string
  onDragStartItem?: (entry: FileEntry, e: React.DragEvent) => void
  onDropOnFolder?: (folderPath: string, sources: string[]) => void
}

function GridTile({ entry, selected, onSelect, onOpen, onRename, onContextMenu, startInEdit, onEditDone, gitStatus, onDragStartItem, onDropOnFolder }: TileProps) {
  const [editing, setEditing] = useState(!!startInEdit)
  const [name, setName] = useState(entry.name)
  const [dropActive, setDropActive] = useState(false)

  useEffect(() => {
    if (startInEdit) {
      setName(entry.name)
      setEditing(true)
    }
  }, [startInEdit, entry.name])
  const cutFiles = useClipboardStore((s) => s.files)
  const operation = useClipboardStore((s) => s.operation)
  const isCut = operation === 'cut' && cutFiles.includes(entry.path)
  const tags = useTagStore((s) => s.map[entry.path] ?? EMPTY_TAGS)
  const thumb = isImageExt(entry.ext) ? novaFileUrl(entry.path) : null

  function commit() {
    setEditing(false)
    onEditDone?.()
    if (name && name !== entry.name) onRename(entry, name)
  }

  return (
    <button
      data-path={entry.path}
      draggable={!editing}
      onDragStart={(e) => onDragStartItem?.(entry, e)}
      onDragOver={(e) => {
        if (!entry.isDirectory) return
        const types = Array.from(e.dataTransfer.types)
        // Accept both our legacy JSON payload and native Files drags
        // (the latter is the new default once startDrag took over).
        if (!types.includes('application/x-novafinder-paths') && !types.includes('Files')) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        if (!dropActive) setDropActive(true)
      }}
      onDragLeave={() => setDropActive(false)}
      onDrop={(e) => {
        if (!entry.isDirectory) return
        setDropActive(false)
        e.preventDefault()
        const paths = readDropPaths(e)
        if (paths.length) onDropOnFolder?.(entry.path, paths)
      }}
      onClick={(e) => onSelect(entry.path, { meta: e.metaKey || e.ctrlKey, shift: e.shiftKey })}
      onDoubleClick={(e) => onOpen(entry, modKey(e))}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onContextMenu(e, entry.path) }}
      className={CARD}
    >
      {/* A folder under a drag gets the selection ring too. */}
      <CardEdge selected={selected || dropActive} />
      <div className={WELL}>
        {thumb ? (
          <img
            src={thumb}
            className="max-w-full max-h-full object-contain"
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
          />
        ) : (
          <FileIcon ext={entry.ext} isDirectory={entry.isDirectory} path={entry.path} size={48} />
        )}
      </div>

      <div className={LABEL}>
        {editing ? (
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit()
              if (e.key === 'Escape') { setEditing(false); onEditDone?.() }
            }}
            onClick={(e) => e.stopPropagation()}
            className={`${RENAME_FIELD} w-full text-center`}
          />
        ) : (
          <>
            {/* A cut file waits in fg-disabled until it's pasted (never faded). */}
            <span className={`line-clamp-2 wrap-anywhere text-[11px] font-semibold leading-4 ${isCut ? 'text-fg-disabled' : 'text-fg'}`}>
              {entry.name}
            </span>
            {(tags.length > 0 || gitStatus) && (
              <span className="flex items-center gap-1.5">
                {tags.length > 0 && <TagDots colors={tags} size={8} />}
                {gitStatus && <GitTag status={gitStatus} />}
              </span>
            )}
          </>
        )}
      </div>
    </button>
  )
}
