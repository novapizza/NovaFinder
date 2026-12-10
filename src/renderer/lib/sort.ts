import type { FileEntry } from '../components/FileList/useDirectory'
import type { SortKey, SortDir } from '../store/paneStore'

// macOS Finder name-sort defaults: case-insensitive, diacritic-insensitive,
// natural numeric ordering (`file2` before `file10`), localized collation.
// Windows Explorer matches all of these except that it also keeps folders
// grouped at the top — that part is controlled separately by `foldersFirst`.
const NAME_COMPARE_OPTS: Intl.CollatorOptions = { sensitivity: 'base', numeric: true }

export function sortEntries(
  entries: FileEntry[],
  key: SortKey,
  dir: SortDir,
  options: { foldersFirst?: boolean; mixed?: boolean } = {},
): FileEntry[] {
  // `mixed`: folders and files in one order, no split (a date sort that
  // groups by date: each folder belongs in its own date's group).
  const { foldersFirst = true, mixed = false } = options
  const mult = dir === 'asc' ? 1 : -1
  // When sorting by Modified or Created, the user almost always wants
  // the file they just touched / just made at the top — directories
  // grouped above would defeat that. So invert: files first, folders
  // below. This overrides foldersFirst for these two columns only.
  const filesFirst = !mixed && (key === 'modified' || key === 'created')
  const sorted = [...entries].sort((a, b) => {
    if (filesFirst && a.isDirectory !== b.isDirectory) return a.isDirectory ? 1 : -1
    if (!mixed && !filesFirst && foldersFirst && a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1

    switch (key) {
      case 'name':
        return a.name.localeCompare(b.name, undefined, NAME_COMPARE_OPTS) * mult
      case 'size':
        return (a.size - b.size) * mult
      case 'modified':
        return (a.modified - b.modified) * mult
      case 'created':
        return (a.created - b.created) * mult
      case 'kind':
        // Primary by extension, then by name (using the same locale-aware,
        // natural-numeric comparison Finder uses).
        return a.ext.localeCompare(b.ext, undefined, NAME_COMPARE_OPTS) * mult
          || a.name.localeCompare(b.name, undefined, NAME_COMPARE_OPTS) * mult
      default:
        return 0
    }
  })
  return sorted
}
