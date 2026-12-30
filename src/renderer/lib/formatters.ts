import { isWindowsPath } from '../../shared/paths'

export function formatSize(bytes: number): string {
  if (bytes === 0) return 'Zero bytes'
  if (bytes === 1) return '1 byte'
  if (bytes < 1024) return `${bytes} bytes`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024).toLocaleString('en-US')} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

/** A date with its time, `YYYY-MM-DD HH:MM`, 24-hour (Nova › Type). */
export function formatDate(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** Coarse, sidebar-friendly format: always GB or TB, rounded. */
export function formatBytesCoarse(bytes: number): string {
  const TB = 1024 ** 4
  const GB = 1024 ** 3
  if (bytes >= TB) return `${(bytes / TB).toFixed(bytes >= 10 * TB ? 0 : 1)} TB`
  if (bytes >= GB) return `${Math.round(bytes / GB).toLocaleString('en-US')} GB`
  const MB = 1024 ** 2
  return `${Math.round(bytes / MB)} MB`
}

export function novaFileUrl(filePath: string): string {
  if (isWindowsPath(filePath)) {
    // "C:\a b" is file:///C:/a%20b, "\\server\share" is file://server/share.
    const url = filePath.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/')
    return url.startsWith('//') ? `file:${url}` : `file:///${url.replace('%3A', ':')}`
  }
  // Use file:// directly; webSecurity: false in BrowserWindow allows this from localhost renderer
  return `file://${filePath}`
}
