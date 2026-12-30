import { modKey } from '../../../shared/platform'
import { useEffect, useState } from 'react'
import { FileEntry } from './useDirectory'
import { formatSize, formatDate } from '../../lib/formatters'
import { useClipboardStore } from '../../store/clipboardStore'
import { FileIcon } from '../FileIcon'
import { TagDots } from '../TagDots'
import { useTagStore, EMPTY_TAGS } from '../../store/tagStore'
import { readDropPaths } from '../../lib/dragdrop'

type Props = {
  entry: FileEntry
  selected: boolean
  onSelect: (path: string, modifiers: { meta: boolean; shift: boolean }) => void
  onOpen: (entry: FileEntry, inNewTab?: boolean) => void
  onRename: (entry: FileEntry, newName: string) => void
  onContextMenu: (e: React.MouseEvent, path: string) => void
  startInEdit?: boolean
  onEditDone?: () => void
  gitStatus?: string
  onDragStartItem?: (entry: FileEntry, e: React.DragEvent) => void
  onDropOnFolder?: (folderPath: string, sources: string[]) => void
  gridTemplate: string
}

const KIND: Record<string, string> = {
  txt: 'Plain Text', md: 'Markdown', pdf: 'PDF',
  jpg: 'JPEG image', jpeg: 'JPEG image', png: 'PNG image', gif: 'GIF image',
  webp: 'WebP image', svg: 'SVG image', heic: 'HEIC image',
  mp4: 'MPEG-4 movie', mov: 'QuickTime movie', webm: 'WebM movie', mkv: 'Matroska movie',
  mp3: 'MP3 audio', wav: 'WAV audio', flac: 'FLAC audio', m4a: 'M4A audio',
  zip: 'ZIP archive', tar: 'TAR archive', gz: 'Gzip archive',
  doc: 'Word', docx: 'Word', xls: 'Excel', xlsx: 'Excel', ppt: 'Keynote', pptx: 'Keynote',
  ts: 'TypeScript', tsx: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript',
  json: 'JSON', html: 'HTML', css: 'CSS', py: 'Python', rs: 'Rust', go: 'Go',
  app: 'Application', dmg: 'Disk Image',
}

function kindLabel(ext: string, isDirectory: boolean): string {
  if (isDirectory) return 'Folder'
  return KIND[ext.toLowerCase()] || (ext ? `${ext.toUpperCase()} document` : 'Document')
}

export function FileRow({ entry, selected, onSelect, onOpen, onRename, onContextMenu, startInEdit, onEditDone, gitStatus, onDragStartItem, onDropOnFolder, gridTemplate }: Props) {
  const [editing, setEditing] = useState(!!startInEdit)
  const [editName, setEditName] = useState(entry.name)
  const [dropActive, setDropActive] = useState(false)

  // Enter rename mode when the parent flips startInEdit on (e.g. context-menu
  // "Rename" or Enter shortcut). useState only reads the initial value, so the
  // prop change must be propagated via an effect.
  useEffect(() => {
    if (startInEdit) {
      setEditName(entry.name)
      setEditing(true)
    }
  }, [startInEdit, entry.name])
  const cutFiles = useClipboardStore((s) => s.files)
  const operation = useClipboardStore((s) => s.operation)
  const isCut = operation === 'cut' && cutFiles.includes(entry.path)
  const tags = useTagStore((s) => s.map[entry.path] ?? EMPTY_TAGS)

  function handleClick(e: React.MouseEvent) {
    onSelect(entry.path, { meta: e.metaKey || e.ctrlKey, shift: e.shiftKey })
  }

  function commitRename() {
    setEditing(false)
    onEditDone?.()
    if (editName && editName !== entry.name) onRename(entry, editName)
  }

  const detail = selected ? '' : 'text-fg-secondary'

  return (
    <div
      data-path={entry.path}
      draggable={!editing}
      onDragStart={(e) => onDragStartItem?.(entry, e)}
      onDragOver={(e) => {
        if (!entry.isDirectory) return
        const types = Array.from(e.dataTransfer.types)
        // Accept either our legacy JSON payload OR a native file drag
        // (the latter is what arrives once startDrag promotes the gesture).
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
      className={[
        // 28px rows that touch, a selected row filled with the accent
        // (STYLEGUIDE.md › Differs), the hover layer otherwise.
        'grid items-center gap-2 h-7 px-2.5 text-[11px] font-medium',
        selected ? 'bg-accent text-on-accent' : 'bg-elevated hover:bg-elevated-hover',
        dropActive ? 'ring-(length:--selection-ring) ring-inset ring-accent' : '',
      ].join(' ')}
      style={{ gridTemplateColumns: gridTemplate }}
      onClick={handleClick}
      onDoubleClick={(e) => onOpen(entry, modKey(e))}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onContextMenu(e, entry.path) }}
    >
      <span className="flex items-center justify-center">
        <FileIcon ext={entry.ext} isDirectory={entry.isDirectory} path={entry.path} size={20} />
      </span>

      {editing ? (
        <input
          autoFocus
          className={RENAME_FIELD}
          value={editName}
          onChange={(e) => setEditName(e.target.value)}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitRename()
            if (e.key === 'Escape') { setEditing(false); onEditDone?.() }
          }}
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <span className="flex items-center min-w-0 gap-1.5">
          {/* A cut file waits in fg-disabled until it's pasted (never faded). */}
          <span className={`truncate ${isCut && !selected ? 'text-fg-disabled' : selected ? '' : 'text-fg'}`}>{entry.name}</span>
          <TagDots colors={tags} size={8} />
          {gitStatus && <GitTag status={gitStatus} />}
        </span>
      )}

      <span className={`pl-2 tabular-nums truncate ${detail}`}>{formatDate(entry.modified)}</span>
      <span className={`pl-2 truncate ${detail}`}>{kindLabel(entry.ext, entry.isDirectory)}</span>
      <span className={`pl-2 pr-2 text-right tabular-nums truncate ${detail}`}>
        {entry.isDirectory ? '' : formatSize(entry.size)}
      </span>
      <span />
    </div>
  )
}

/** The rename field inside a 28px row: Nova's text field (elevated, an
 *  accent edge while typing) at the row's height and the List rank. Shared
 *  with the list's new-item row. */
export const RENAME_FIELD =
  'h-6 min-w-0 px-1.5 rounded-md bg-elevated border border-accent text-[11px] font-medium text-fg outline-none'

/* Git status as status tags on a pill (Nova › Badges and tags): the pale
   fill mixed toward the text colour by --tag-mix. Renamed and untracked
   aren't a status colour, so they stay grey. */
const GIT_TAG: Record<string, { label: string; className: string }> = {
  M: { label: 'Modified', className: 'bg-[color-mix(in_oklab,var(--color-warning-subtle),var(--color-warning-text)_var(--tag-mix))] text-warning-text' },
  A: { label: 'Added', className: 'bg-[color-mix(in_oklab,var(--color-success-subtle),var(--color-success-text)_var(--tag-mix))] text-success-text' },
  D: { label: 'Deleted', className: 'bg-[color-mix(in_oklab,var(--color-danger-subtle),var(--color-danger-text)_var(--tag-mix))] text-danger-text' },
  R: { label: 'Renamed', className: 'bg-hover-overlay text-fg-secondary' },
  '?': { label: 'Untracked', className: 'bg-hover-overlay text-fg-secondary' },
}

export function GitTag({ status }: { status: string }) {
  const tag = GIT_TAG[status]
  if (!tag) return null
  return (
    <span
      data-tip={tag.label}
      aria-label={tag.label}
      className={`inline-flex items-center justify-center h-4 min-w-4 px-1 rounded-full text-[10px] font-semibold flex-shrink-0 ${tag.className}`}
    >
      {status}
    </span>
  )
}
