import { useEffect, useState } from 'react'
import * as path from '../../shared/paths'
import { formatSize, formatDate } from '../lib/formatters'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import { ACCENT_BUTTON } from './button-classes'

type Props = {
  filePath: string
  onClose: () => void
}

type FolderSize = { size: number; files: number; folders: number }
type Permissions = { octal: string; symbolic: string; owner: string; group: string }

export function GetInfoModal({ filePath, onClose }: Props) {
  const [info, setInfo] = useState<{
    size: number
    modified: number
    created: number
    isDirectory: boolean
    childCount?: number
  } | null>(null)
  // Folder size is computed only on demand because the walk can be slow
  // on big trees. null = idle, 'loading' = in progress, FolderSize = done.
  const [folderSize, setFolderSize] = useState<FolderSize | 'loading' | null>(null)
  const [disk, setDisk] = useState<{ total: number; free: number; used: number } | null>(null)
  const [perms, setPerms] = useState<Permissions | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const stat = await window.fs.stat(filePath)
      let childCount: number | undefined
      if (stat.isDirectory) {
        try {
          const entries = await window.fs.readdir(filePath, true)
          childCount = entries.length
        } catch {}
      }
      if (cancelled) return
      setInfo({ ...stat, childCount })
      window.fs.permissions(filePath)
        .then((p) => { if (!cancelled) setPerms(p) })
        .catch(() => {})
      // A whole drive: Windows already knows how full it is.
      if (path.isRoot(filePath)) {
        const u = await window.fs.diskUsage(filePath).catch(() => null)
        if (!cancelled) setDisk(u)
        return
      }
      // Auto-calculate folder size in the background. Walk runs in the
      // main process so the UI stays responsive; if it returns fast the
      // user never sees the "Calculating…" placeholder.
      if (stat.isDirectory) {
        setFolderSize('loading')
        try {
          const r = await window.fs.folderSize(filePath)
          if (!cancelled) setFolderSize(r)
        } catch {
          if (!cancelled) setFolderSize(null)
        }
      }
    }
    load()
    return () => { cancelled = true }
  }, [filePath])

  const name = path.basename(filePath)
  const ext = path.extname(filePath).toLowerCase().slice(1)

  return (
    <Dialog
      title={<span className="break-all">{name}</span>}
      onCancel={onClose}
      width={360}
      buttons={<button onClick={onClose} className={ACCENT_BUTTON}>Close</button>}
    >
      {/* Key / value rows: the label at the Meta rank, the value at the List rank. */}
      <dl className="grid grid-cols-[80px_1fr] gap-x-3 gap-y-1.5 items-baseline">
        <Row label="Kind" value={path.isRoot(filePath) ? 'Drive' : info?.isDirectory ? 'Folder' : (ext ? `${ext.toUpperCase()} document` : 'Document')} />
        {info && !info.isDirectory && <Row label="Size" value={formatSize(info.size)} />}
        {disk && <Row label="Size" value={formatSize(disk.total)} />}
        {disk && <Row label="Free" value={formatSize(disk.free)} />}
        {info?.isDirectory && !path.isRoot(filePath) && (
          <Row label="Size">
            {folderSize && folderSize !== 'loading' ? (
              formatSize(folderSize.size)
            ) : (
              <span className="inline-flex items-center gap-1.5 text-fg-secondary">
                <Icon name="spinner" className="text-[14px] text-fg-secondary animate-spin" />
                Calculating…
              </span>
            )}
          </Row>
        )}
        {info?.isDirectory && folderSize && folderSize !== 'loading' && (
          <Row label="Contains" value={`${folderSize.files.toLocaleString('en-US')} files, ${folderSize.folders.toLocaleString('en-US')} folders`} />
        )}
        <Row label="Where" value={path.dirname(filePath)} />
        {info && <Row label="Created" value={formatDate(info.created)} />}
        {info && <Row label="Modified" value={formatDate(info.modified)} />}
        {perms && <Row label="Owner" value={`${perms.owner} (group ${perms.group})`} />}
        {/* Manrope's ligatures join "--" into a dash; off here. */}
        {perms && <Row label="Permissions" literal value={`${perms.symbolic} (${perms.octal})`} />}
      </dl>
    </Dialog>
  )
}

function Row({ label, value, literal, children }: { label: string; value?: string; literal?: boolean; children?: React.ReactNode }) {
  return (
    <>
      <dt className="text-[10px] font-medium text-fg-secondary">{label}</dt>
      <dd className="text-[11px] font-medium text-fg tabular-nums break-all" style={literal ? { fontVariantLigatures: 'none', fontFeatureSettings: '"calt" 0, "liga" 0' } : undefined}>{children ?? value}</dd>
    </>
  )
}
