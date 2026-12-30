// Path helpers for the renderer, which has no Node `path`. They go by the
// shape of the path, not the platform: "C:\…" and "\\server\share\…" are
// Windows paths, everything else is POSIX (where "\" is a legal character
// in a name).

/** The virtual folder that lists the drives, like Explorer's This PC. */
export const THIS_PC = '__nova:this-pc'
export const VIRTUAL_PREFIX = '__nova:'

export function isWindowsPath(p: string): boolean {
  return /^[A-Za-z]:([\\/]|$)/.test(p) || p.startsWith('\\\\')
}

/** "C:\" or "\\server\share". */
function windowsRoot(p: string): string {
  if (p.startsWith('\\\\')) return '\\\\' + p.slice(2).split('\\').filter(Boolean).slice(0, 2).join('\\')
  return p.slice(0, 2) + '\\'
}

/** Backslashes only, no trailing one except on a drive ("C:\"). */
function tidyWindows(p: string): string {
  const s = p.replace(/\//g, '\\')
  const root = windowsRoot(s)
  const rest = s.slice(root.length).split('\\').filter(Boolean).join('\\')
  if (!rest) return root
  return root.endsWith('\\') ? root + rest : `${root}\\${rest}`
}

/** A drive ("C:\"), a network share, or "/". */
export function isRoot(p: string): boolean {
  if (p === '/') return true
  return isWindowsPath(p) && tidyWindows(p) === windowsRoot(p.replace(/\//g, '\\'))
}

export function basename(p: string, ext = ''): string {
  let name: string
  if (isWindowsPath(p)) {
    const s = tidyWindows(p)
    name = /^[A-Za-z]:\\$/.test(s) ? s.slice(0, 2) : s.slice(s.lastIndexOf('\\') + 1)
  } else {
    name = p.replace(/\/+$/, '').split('/').pop() ?? ''
  }
  return ext && name !== ext && name.endsWith(ext) ? name.slice(0, -ext.length) : name
}

export function extname(p: string): string {
  const name = basename(p)
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot) : ''
}

export function dirname(p: string): string {
  if (isWindowsPath(p)) {
    const s = tidyWindows(p)
    const root = windowsRoot(s)
    if (s === root) return root
    const dir = s.slice(0, s.lastIndexOf('\\'))
    return dir.length < root.length ? root : dir
  }
  const s = p.replace(/\/+$/, '')
  const cut = s.lastIndexOf('/')
  if (cut < 0) return '.'
  return s.slice(0, cut) || '/'
}

export function join(dir: string, name: string): string {
  const sep = isWindowsPath(dir) ? '\\' : '/'
  return dir.endsWith(sep) ? dir + name : dir + sep + name
}

/** Whether `p` is `folder` or somewhere inside it. */
export function isInside(p: string, folder: string): boolean {
  if (isWindowsPath(folder)) {
    const a = tidyWindows(p).toLowerCase()
    const b = tidyWindows(folder).toLowerCase()
    return a === b || a.startsWith(b.endsWith('\\') ? b : b + '\\')
  }
  return p === folder || p.startsWith(folder.endsWith('/') ? folder : folder + '/')
}

const BIN = /^[A-Za-z]:\\\$Recycle\.Bin\\S-[\d-]+$/i
const IN_BIN = /^[A-Za-z]:\\\$Recycle\.Bin\\S-[\d-]+\\/i

/** The user's Recycle Bin folder on Windows (shown as one list for all drives). */
export function isRecycleBin(p: string): boolean { return BIN.test(p) }
export function isInRecycleBin(p: string): boolean { return IN_BIN.test(p) }

/** The folder Up goes to; the path itself when there is nothing above it. */
export function parentOf(p: string): string {
  if (p === THIS_PC) return p
  if (isWindowsPath(p)) return isRoot(p) || isRecycleBin(p) ? THIS_PC : dirname(p)
  return p.split('/').slice(0, -1).join('/') || '/'
}

/** The path bar's steps, outermost first. "/" alone is one step. */
export function crumbs(p: string): { label: string; path: string }[] {
  if (p === THIS_PC) return [{ label: 'This PC', path: THIS_PC }]
  if (isWindowsPath(p)) {
    const s = tidyWindows(p)
    const root = windowsRoot(s)
    const out = [{ label: 'This PC', path: THIS_PC }, { label: root.replace(/^([A-Za-z]:)\\$/, '$1'), path: root }]
    let cur = root
    for (const seg of s.slice(root.length).split('\\').filter(Boolean)) {
      cur = join(cur, seg)
      out.push({ label: seg, path: cur })
    }
    return out
  }
  const segs = p.split('/').filter(Boolean)
  if (!segs.length) return [{ label: '/', path: '/' }]
  return segs.map((label, i) => ({ label, path: '/' + segs.slice(0, i + 1).join('/') }))
}

/** A path as typed or pasted into the path bar, cleaned up: quotes from
 *  Explorer's Copy as path, forward slashes, "c:" for "C:\". POSIX paths
 *  come back unchanged. */
export function cleanTypedPath(input: string): string {
  const s = input.trim().replace(/^"(.*)"$/, '$1')
  if (!isWindowsPath(s) && !/^\/\/[^/]/.test(s)) return input
  const tidy = tidyWindows(s.replace(/\//g, '\\'))
  return /^[a-z]:/.test(tidy) ? tidy[0].toUpperCase() + tidy.slice(1) : tidy
}
