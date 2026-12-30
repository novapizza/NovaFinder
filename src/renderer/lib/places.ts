import { THIS_PC, basename, isRecycleBin } from '../../shared/paths'
import { RECENTS_PATH } from '../store/recentsStore'
import { TRASH_NAME } from '../../shared/platform'

/** What a folder is called in tabs, the sidebar and messages. */
export function placeName(path: string): string {
  if (path === RECENTS_PATH) return 'Recents'
  if (path === THIS_PC) return 'This PC'
  if (path === '/' || !path) return '/'
  if (path.endsWith('/.Trash') || isRecycleBin(path)) return TRASH_NAME
  return basename(path) || path
}
