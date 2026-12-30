import { useEffect, useState } from 'react'
import * as path from '../../../shared/paths'
import { formatSize, formatDate } from '../../lib/formatters'
import { useTagStore, EMPTY_TAGS, fallbackTagHex, type TagColor } from '../../store/tagStore'
import { useAllTagDefs } from '../../store/settingsStore'

type Props = { filePath: string }

type Stat = {
  size: number
  modified: number
  created: number
  isDirectory: boolean
}

const KIND_LABEL: Record<string, string> = {
  jpg: 'Image', jpeg: 'Image', png: 'Image', gif: 'Image', webp: 'Image', heic: 'Image', svg: 'Image',
  mp4: 'Video', mov: 'Video', m4v: 'Video', webm: 'Video', mkv: 'Video', avi: 'Video',
  mp3: 'Audio', wav: 'Audio', flac: 'Audio', m4a: 'Audio', aac: 'Audio', ogg: 'Audio',
  pdf: 'PDF document',
  zip: 'Archive', tar: 'Archive', gz: 'Archive', rar: 'Archive', '7z': 'Archive',
  ts: 'Source code', tsx: 'Source code', js: 'Source code', jsx: 'Source code',
  py: 'Source code', go: 'Source code', rs: 'Source code', c: 'Source code',
  cpp: 'Source code', h: 'Source code', json: 'Source code', html: 'Source code',
  css: 'Source code', scss: 'Source code',
  md: 'Markdown', txt: 'Plain text', log: 'Plain text',
  app: 'Application',
}

function kindFor(filePath: string, isDir: boolean): string {
  if (isDir) return 'Folder'
  const ext = filePath.split('.').pop()?.toLowerCase() ?? ''
  return KIND_LABEL[ext] ?? (ext ? `${ext.toUpperCase()} file` : 'File')
}

export function MetaInfo({ filePath }: Props) {
  const [meta, setMeta] = useState<Stat | null>(null)
  const tags = useTagStore((s) => s.map[filePath] ?? EMPTY_TAGS)

  useEffect(() => {
    let cancelled = false
    window.fs.stat(filePath)
      .then((s) => { if (!cancelled) setMeta(s) })
      .catch(() => { if (!cancelled) setMeta(null) })
    return () => { cancelled = true }
  }, [filePath])

  if (!meta) return null

  const name = path.basename(filePath)
  const dir = path.dirname(filePath)
  const kind = kindFor(filePath, meta.isDirectory)

  return (
    <div className="border-t border-line mt-2.5 pt-2.5 pb-3">
      {/* The name at the Section rank, its kind at the Meta rank. */}
      <div className="text-center mb-3">
        <div className="line-clamp-2 break-all text-sm font-semibold text-fg leading-tight">{name}</div>
        <div className="mt-1 text-[10px] font-medium text-fg-secondary">{kind}</div>
      </div>

      {/* Rows: the label at the Meta rank, the value at the List rank. */}
      <div className="space-y-1.5">
        {!meta.isDirectory && meta.size > 0 && <Meta label="Size" value={formatSize(meta.size)} />}
        <Meta label="Created" value={formatDate(meta.created)} />
        <Meta label="Modified" value={formatDate(meta.modified)} />
        {/* The whole path, wrapped, so nothing hides behind a tooltip. */}
        <Meta label="Where" value={dir} wrap />
        <Meta label="Kind" value={kind} />
      </div>

      <div className="mt-3">
        <div className="mb-1.5 text-xs font-medium text-fg-secondary">Tags</div>
        <div className="flex flex-wrap gap-1.5">
          {tags.length === 0 && (
            <span className="text-[11px] font-medium text-fg-tertiary">No tags</span>
          )}
          {tags.map((t) => (
            <TagPill key={t} color={t} />
          ))}
        </div>
      </div>
    </div>
  )
}

function Meta({ label, value, wrap }: { label: string; value: string; wrap?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[10px] font-medium text-fg-secondary shrink-0">{label}</span>
      <span className={`text-right text-[11px] font-medium text-fg tabular-nums min-w-0 ${wrap ? 'break-all' : 'truncate'}`}>
        {value}
      </span>
    </div>
  )
}

/** A tag: its colour as a dot (content colour), its name at the List rank,
 *  on a pill like a status tag's. */
function TagPill({ color }: { color: TagColor }) {
  const allTagDefs = useAllTagDefs()
  const def = allTagDefs.find((d) => d.name === color)
  return (
    <span className="flex items-center gap-1.5 h-5 rounded-full bg-elevated ring-1 ring-inset ring-line px-2 text-[11px] font-medium text-fg">
      <span
        className="h-2 w-2 rounded-full ring-1 ring-inset ring-line"
        style={{ backgroundColor: def?.hex ?? fallbackTagHex(color) }}
      />
      {def?.label ?? color}
    </span>
  )
}
