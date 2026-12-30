import { useEffect, useRef } from 'react'
import type { FileEntry } from './useDirectory'
import { isImageExt } from '../../lib/fileIcons'
import { novaFileUrl, formatSize, formatDate } from '../../lib/formatters'
import { modKey } from '../../../shared/platform'
import { FileIcon } from '../FileIcon'

type Props = {
  entries: FileEntry[]
  selection: string[]
  onSelect: (path: string, mods: { meta: boolean; shift: boolean }) => void
  onOpen: (entry: FileEntry, inNewTab?: boolean) => void
  onContextMenu: (e: React.MouseEvent, path: string) => void
}

export function GalleryView({ entries, selection, onSelect, onOpen, onContextMenu }: Props) {
  const selectedPath = selection[selection.length - 1] ?? entries[0]?.path
  const current = entries.find((e) => e.path === selectedPath) ?? entries[0]
  const stripRef = useRef<HTMLDivElement>(null)
  const activeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    // Instant, like every move in the app (Nova › Motion).
    activeRef.current?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [current?.path])

  // FileList shows the empty state.
  if (!current) return null

  const isImage = !current.isDirectory && isImageExt(current.ext)

  return (
    <div className="flex flex-col h-full overflow-hidden bg-toolbar">
      {/* The picture on the content layer; anything else as its bare icon. */}
      <div className="flex-1 min-h-0 flex items-center justify-center px-8 py-6 overflow-hidden">
        {isImage ? (
          <img
            src={novaFileUrl(current.path)}
            className="max-w-full max-h-full object-contain rounded-lg"
          />
        ) : (
          <FileIcon ext={current.ext} isDirectory={current.isDirectory} path={current.path} size={96} />
        )}
      </div>

      {/* What's shown: name at the Section rank, details at the Meta rank,
          on a bar that rides on the content (toolbar). */}
      <div className="flex-shrink-0 px-2.5 py-2 border-t border-line bg-toolbar">
        <div className="text-sm font-semibold text-fg truncate">{current.name}</div>
        <div className="text-[10px] font-medium text-fg-secondary tabular-nums flex gap-3 mt-1">
          <span>{current.isDirectory ? 'Folder' : (current.ext ? current.ext.toUpperCase() : 'File')}</span>
          {!current.isDirectory && <span>{formatSize(current.size)}</span>}
          <span>{formatDate(current.modified)}</span>
        </div>
      </div>

      {/* The strip: small cards (Nova › Cards), a secondary grid (gap-2). */}
      <div
        ref={stripRef}
        className="flex-shrink-0 flex gap-2 overflow-x-auto p-2.5 border-t border-line"
      >
        {entries.map((entry) => {
          const selected = selection.includes(entry.path)
          const isActive = entry.path === current.path
          const thumb = !entry.isDirectory && isImageExt(entry.ext) ? novaFileUrl(entry.path) : null
          return (
            <button
              key={entry.path}
              // data-path marks it as an item, so the list's empty-space
              // click doesn't clear what this click just picked (that undid
              // ⌘- and Shift-click here; Jasper, 2026-12-03).
              data-path={entry.path}
              ref={isActive ? activeRef : null}
              onClick={(e) => onSelect(entry.path, { meta: e.metaKey || e.ctrlKey, shift: e.shiftKey })}
              onDoubleClick={(e) => onOpen(entry, modKey(e))}
              onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onContextMenu(e, entry.path) }}
              className="group relative flex-shrink-0 flex flex-col rounded-lg bg-elevated overflow-hidden"
              style={{ width: 84 }}
            >
              <span
                aria-hidden
                className={`absolute inset-0 z-10 rounded-lg pointer-events-none ring-inset ${
                  selected ? 'ring-(length:--selection-ring) ring-accent' : 'ring-1 ring-line group-hover:ring-line-strong'
                }`}
              />
              <div className="flex h-14 items-center justify-center bg-toolbar p-1.5 overflow-hidden">
                {thumb ? (
                  <img src={thumb} className="max-w-full max-h-full object-contain" />
                ) : (
                  <FileIcon ext={entry.ext} isDirectory={entry.isDirectory} path={entry.path} size={32} />
                )}
              </div>
              <span className="edge-t px-1.5 py-1 text-[11px] font-semibold text-fg truncate w-full text-center">
                {entry.name}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
