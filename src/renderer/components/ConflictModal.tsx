import { useEffect, useState } from 'react'
import { useConflictStore, type ConflictAction } from '../store/conflictStore'
import { Dialog, Name } from './Dialog'
import { Toggle } from './SettingsRows'
import { ACCENT_BUTTON, BUTTON } from './button-classes'

// Finder-style "an item named X already exists" prompt shown during paste/move
// when the destination already has a file/folder of the same name.
export function ConflictModal() {
  const current = useConflictStore((s) => s.current)
  const close = useConflictStore((s) => s.close)
  const [applyToAll, setApplyToAll] = useState(false)

  // Reset the switch for each fresh conflict.
  useEffect(() => { setApplyToAll(false) }, [current?.name, current?.destDir])

  // Enter replaces; Esc cancels (Dialog).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!current) return
      if (e.key === 'Enter') { e.preventDefault(); close({ action: 'replace', applyToAll }) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [current, applyToAll, close])

  if (!current) return null
  const kind = current.isDirectory ? 'folder' : 'file'
  const resolve = (action: ConflictAction) => close({ action, applyToAll })
  const cancel = () => close({ action: 'cancel', applyToAll: false })

  return (
    <Dialog
      scrimCancels={false}
      title="An item with this name already exists"
      body={<><Name>{current.name}</Name> is already in this folder. Replace the existing {kind}, keep both, or skip it?</>}
      onCancel={cancel}
      width={420}
      buttons={<>
        <button onClick={cancel} className={BUTTON}>Cancel</button>
        <button onClick={() => resolve('skip')} className={BUTTON}>Skip</button>
        <button onClick={() => resolve('keepboth')} className={BUTTON}>Keep both</button>
        <button onClick={() => resolve('replace')} className={ACCENT_BUTTON}>Replace</button>
      </>}
    >
      {current.remaining > 0 && (
        <label className="flex items-center justify-between gap-6">
          <span className="text-xs font-medium text-fg-secondary">Apply to all {current.remaining + 1} remaining items</span>
          <Toggle checked={applyToAll} onChange={setApplyToAll} label="Apply to all remaining items" />
        </label>
      )}
    </Dialog>
  )
}
