import path from 'path'
import { VIRTUAL_PREFIX } from '../../shared/paths'

/** Refuse an operation that would act on a whole disk, or on a virtual
 *  folder (Recents, This PC), whose "path" would otherwise resolve against
 *  the app's own working folder. */
export function assertItem(...paths: string[]) {
  for (const p of paths) {
    if (p.startsWith(VIRTUAL_PREFIX) || !path.isAbsolute(p)) throw new Error("You can't do that in this place")
    const full = path.resolve(p)
    if (full === path.parse(full).root) throw new Error("You can't do that to a whole disk")
  }
}

/** Refuse names Windows can't store. A ":" is the dangerous one: it writes
 *  to a hidden stream of another file instead of failing. */
export function assertName(p: string, windows = process.platform === 'win32') {
  if (!windows) return
  if (/[<>:"|?*]/.test(p.slice(path.win32.parse(p).root.length))) throw new Error('A name can\'t contain < > : " | ? *')
}
