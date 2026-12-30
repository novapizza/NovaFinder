import * as path from '../../shared/paths'
import { TRASH_NAME } from '../../shared/platform'
import { usePaneStore } from '../store/paneStore'
import { useClipboardStore } from '../store/clipboardStore'
import { useHistoryStore } from '../store/historyStore'
import { askConflict, type ConflictAction } from '../store/conflictStore'
import { useProgressStore } from '../store/progressStore'
import { toast, toastError } from '../lib/toast'

/** Whether an action may touch these items; says why when it may not. A
 *  drive isn't an item to move or delete, and an item in the Recycle Bin
 *  goes by a code name there, so it has to be restored first. The main
 *  process refuses drives too; this is the friendly half. */
function allowed(paths: string[], what: string, binToo = true): boolean {
  if (paths.some(path.isRoot)) { toastError(`Couldn't ${what}`, 'This is a whole drive'); return false }
  if (binToo && paths.some(path.isInRecycleBin)) { toastError(`Couldn't ${what}`, 'Restore it from the Recycle Bin first'); return false }
  return true
}

export function useFileOps(onReload?: (removedPaths?: string[]) => void) {
  const { panes, activePaneId, setSelection } = usePaneStore()
  const { files: clipFiles, operation, setCut, setCopy, clear } = useClipboardStore()
  const pushHistory = useHistoryStore((s) => s.push)

  const activePane = panes[activePaneId]

  async function cut(paths: string[]) {
    if (!allowed(paths, 'cut')) return
    setCut(paths)
    setSelection(activePaneId, paths)
  }

  async function copy(paths: string[]) {
    if (!allowed(paths, 'copy')) return
    setCopy(paths)
    setSelection(activePaneId, paths)
    // Also place real file refs on the system clipboard so they can be pasted
    // into Finder and other apps, not just within NovaDirectory.
    window.fs.writeClipboardFiles(paths).catch(() => {})
  }

  // Build a name that doesn't collide: "file.txt" → "file 2.txt", "file 3.txt", etc.
  async function uniqueName(dir: string, name: string): Promise<string> {
    if (!(await window.fs.exists(path.join(dir, name)))) return name
    const ext = path.extname(name)
    const base = path.basename(name, ext)
    for (let n = 2; n < 1000; n++) {
      const candidate = `${base} ${n}${ext}`
      if (!(await window.fs.exists(path.join(dir, candidate)))) return candidate
    }
    return `${base}-${Date.now()}${ext}`
  }

  async function paste(destDir?: string) {
    const dest = destDir ?? activePane.path
    if (!clipFiles.length || !operation) return
    const movePairs: { src: string; dst: string }[] = []
    const copied: string[] = []
    // Remembered "apply to all" choice; once set, later conflicts skip the prompt.
    let bulkAction: ConflictAction | null = null

    const progress = useProgressStore.getState()
    const showProgress = clipFiles.length >= 2
    if (showProgress) progress.start(operation === 'cut' ? 'move' : 'copy', clipFiles.length)

    let processed = 0
    for (const src of clipFiles) {
      if (showProgress && useProgressStore.getState().isCancelled()) break
      const srcDir = path.dirname(src)
      const srcName = path.basename(src)
      if (showProgress) progress.update(processed, srcName)

      // Copy into the same folder = numbered duplicate, never a conflict.
      const sameDirCopy = operation === 'copy' && srcDir === dest
      let targetName = sameDirCopy ? await uniqueName(dest, srcName) : srcName
      let destPath = path.join(dest, targetName)
      // Pasting onto itself (e.g. cut+paste into the same folder) is a no-op.
      if (src === destPath) { processed++; continue }

      if (!sameDirCopy && await window.fs.exists(destPath)) {
        let action: ConflictAction | null = bulkAction
        if (!action) {
          const st = await window.fs.stat(destPath).catch(() => null)
          const res = await askConflict({
            name: srcName,
            destDir: dest,
            isDirectory: !!st?.isDirectory,
            remaining: clipFiles.length - processed - 1,
          })
          if (res.action === 'cancel') break
          action = res.action
          if (res.applyToAll) bulkAction = action
        }
        if (action === 'skip') { processed++; continue }
        if (action === 'keepboth') {
          targetName = await uniqueName(dest, srcName)
          destPath = path.join(dest, targetName)
        } else if (action === 'replace') {
          // Move the existing target to Trash so the new item replaces it
          // cleanly (rename onto a non-empty dir fails) and stays recoverable.
          try { await window.fs.delete(destPath) } catch { /* proceed anyway */ }
        }
      }

      try {
        if (operation === 'cut') {
          await window.fs.move(src, destPath)
          movePairs.push({ src, dst: destPath })
        } else {
          await window.fs.copy(src, destPath)
          copied.push(destPath)
        }
      } catch (e) {
        toastError(`Couldn't paste ${srcName}`, e)
      }
      processed++
    }

    if (showProgress) { progress.update(processed, ''); progress.finish() }

    if (operation === 'cut') {
      clear()
      if (movePairs.length) pushHistory({ kind: 'move', pairs: movePairs })
    } else if (copied.length) {
      pushHistory({ kind: 'copy', created: copied })
    }
    onReload?.()
  }

  async function duplicate(paths: string[]) {
    if (!allowed(paths, 'duplicate')) return
    const created: string[] = []
    const progress = useProgressStore.getState()
    const showProgress = paths.length >= 2
    if (showProgress) progress.start('copy', paths.length)

    let processed = 0
    for (const src of paths) {
      if (showProgress && useProgressStore.getState().isCancelled()) break
      const dir = path.dirname(src)
      const ext = path.extname(src)
      const base = path.basename(src, ext)
      if (showProgress) progress.update(processed, path.basename(src))
      const newName = await uniqueName(dir, `${base} copy${ext}`)
      try {
        const dest = path.join(dir, newName)
        await window.fs.copy(src, dest)
        created.push(dest)
      } catch (e) {
        toastError("Couldn't duplicate", e)
      }
      processed++
    }
    if (showProgress) { progress.update(processed, ''); progress.finish() }
    if (created.length) pushHistory({ kind: 'copy', created })
    onReload?.()
  }

  async function copyPath(paths: string[]) {
    await window.fs.writeClipboardText(paths.join('\n'))
    toast(paths.length === 1 ? 'Path copied' : 'Paths copied', { kind: 'success' })
  }

async function deleteFiles(paths: string[]) {
    // In the Recycle Bin, Delete means for good, as in Explorer.
    if (paths.length && paths.every(path.isInRecycleBin)) return deletePermanent(paths)
    if (!allowed(paths, 'delete')) return
    let pairs: { src: string; dst: string }[] = []
    try {
      pairs = await window.fs.trashWithUndo(paths)
    } catch (e) {
      toastError(`Couldn't move to ${TRASH_NAME}`, e)
    }
    if (pairs.length) pushHistory({ kind: 'trash', pairs })
    setSelection(activePaneId, [])
    onReload?.(pairs.map((p) => p.src))
  }

  // Permanent, irreversible delete (bypasses Trash, no undo). Confirms via a
  // native dialog first.
  async function deletePermanent(paths: string[]) {
    if (!paths.length || !allowed(paths, 'delete', false)) return
    const ok = await window.fs.confirmDelete(paths.length)
    if (!ok) return
    let failed: string[] = []
    try {
      failed = await window.fs.deletePermanent(paths)
    } catch (e) {
      toastError("Couldn't delete", e)
    }
    if (failed.length) toastError(failed.length === 1 ? "Couldn't delete 1 item" : `Couldn't delete ${failed.length} items`)
    setSelection(activePaneId, [])
    onReload?.(paths.filter((p) => !failed.includes(p)))
  }

  /** Put items from the Recycle Bin back where they came from (Windows). */
  async function restore(paths: string[]) {
    try {
      const failed = await window.fs.restore(paths)
      if (failed.length) toastError("Couldn't restore", failed.join('\n'))
      else toast(paths.length === 1 ? 'Item restored' : 'Items restored', { kind: 'success' })
    } catch (e) {
      toastError("Couldn't restore", e)
    }
    setSelection(activePaneId, [])
    onReload?.()
  }

  async function newFolder(parentDir: string, name: string) {
    const finalName = await uniqueName(parentDir, name)
    const full = path.join(parentDir, finalName)
    await window.fs.mkdir(full)
    pushHistory({ kind: 'create', path: full })
    onReload?.()
  }

  async function newFile(parentDir: string, name: string) {
    const finalName = await uniqueName(parentDir, name)
    const full = path.join(parentDir, finalName)
    await window.fs.writeFile(full, '')
    pushHistory({ kind: 'create', path: full })
    onReload?.()
  }

  async function rename(filePath: string, newName: string) {
    const dir = path.dirname(filePath)
    const dest = path.join(dir, newName)
    await window.fs.rename(filePath, dest)
    pushHistory({ kind: 'rename', from: filePath, to: dest })
    onReload?.()
  }

  return { cut, copy, paste, duplicate, copyPath, deleteFiles, deletePermanent, restore, newFolder, newFile, rename }
}
