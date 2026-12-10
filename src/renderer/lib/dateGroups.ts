import type { FileEntry } from '../components/FileList/useDirectory'
import type { SortKey } from '../store/paneStore'

/** Sorting by a date groups the files as Finder does: Today, Yesterday,
 *  Previous 7 Days, Previous 30 Days, then each earlier month of this year
 *  by name, then each earlier year. A date in the future counts as Today. */
export function dateGroupLabel(ms: number, now: Date = new Date()): string {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  if (ms >= startOfToday) return 'Today'
  // Calendar days, not 24h steps, so a DST change doesn't shift the edges.
  const startOfDaysAgo = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n).getTime()
  if (ms >= startOfDaysAgo(1)) return 'Yesterday'
  if (ms >= startOfDaysAgo(7)) return 'Previous 7 Days'
  if (ms >= startOfDaysAgo(30)) return 'Previous 30 Days'
  const d = new Date(ms)
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleString('en-US', { month: 'long' })
  return String(d.getFullYear())
}

/** Whether a sort groups by date: Date Modified and Date Created. */
export function isDateSort(key: SortKey): key is 'modified' | 'created' {
  return key === 'modified' || key === 'created'
}

export type EntryGroup = { label: string; entries: FileEntry[] }

/** Split entries, already sorted by `key`, into runs of the same group.
 *  The order is kept, so the groups follow the sort's direction. */
export function groupByDate(sorted: FileEntry[], key: 'modified' | 'created', now: Date = new Date()): EntryGroup[] {
  const groups: EntryGroup[] = []
  for (const e of sorted) {
    const label = dateGroupLabel(e[key], now)
    const last = groups[groups.length - 1]
    if (last && last.label === label) last.entries.push(e)
    else groups.push({ label, entries: [e] })
  }
  return groups
}
