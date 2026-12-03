import { useProgressStore } from '../store/progressStore'
import { ToastBox, ToastSlot } from './Toast'

const VERB: Record<string, string> = { copy: 'Copying', move: 'Moving', delete: 'Deleting' }

/** Bulk file operations as a progress toast (Nova › Toasts: a wait is
 *  elevated with a grey spinner): "Copying (3 of 8)…", the current file on
 *  line two, and Cancel, which the running loop honours between items. */
export function ProgressOverlay() {
  const { active, kind, total, done, currentName, cancelled, cancel } = useProgressStore()
  if (!active) return null

  const verb = VERB[kind] ?? 'Working'
  return (
    <ToastSlot>
      <ToastBox
        kind="progress"
        icon="spinner"
        message={cancelled ? 'Stopping…' : `${verb} (${done} of ${total})…`}
        detail={cancelled ? undefined : currentName || undefined}
        onClose={cancelled ? undefined : cancel}
        closeLabel="Cancel"
        closeAria={`Cancel ${verb.toLowerCase()}`}
      />
    </ToastSlot>
  )
}
