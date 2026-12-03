import { useMemo, useState } from 'react'
import path from 'path-browserify'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import { MessageBox } from './MessageBox'
import { Segmented } from './Segmented'
import { Toggle } from './SettingsRows'
import { ACCENT_BUTTON, BUTTON, TEXT_FIELD } from './button-classes'
import { toastError } from '../lib/toast'

type Mode = 'replace' | 'sequence' | 'format'

type Props = {
  paths: string[]
  onClose: () => void
  onDone: () => void
}

function pad(n: number, width: number): string {
  const s = String(n)
  return s.length >= width ? s : '0'.repeat(width - s.length) + s
}

function applyRule(
  name: string,
  index: number,
  rule: { mode: Mode; find: string; replace: string; useRegex: boolean; prefix: string; suffix: string; start: number; width: number; format: string },
): string {
  const ext = path.extname(name)
  const base = path.basename(name, ext)
  if (rule.mode === 'replace') {
    if (!rule.find) return name
    let newBase = base
    try {
      const pattern = rule.useRegex ? new RegExp(rule.find, 'g') : new RegExp(rule.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')
      newBase = base.replace(pattern, rule.replace)
    } catch {
      return name
    }
    return newBase + ext
  }
  if (rule.mode === 'sequence') {
    return `${rule.prefix}${pad(rule.start + index, rule.width)}${rule.suffix}${ext}`
  }
  // format: tokens {name} {n} {ext}
  return rule.format
    .replace(/\{name\}/g, base)
    .replace(/\{n\}/g, pad(rule.start + index, rule.width))
    .replace(/\{ext\}/g, ext.replace(/^\./, ''))
    + (rule.format.includes('{ext}') ? '' : ext)
}

export function BatchRenameModal({ paths, onClose, onDone }: Props) {
  const [mode, setMode] = useState<Mode>('replace')
  const [find, setFind] = useState('')
  const [replace, setReplace] = useState('')
  const [useRegex, setUseRegex] = useState(false)
  const [prefix, setPrefix] = useState('photo-')
  const [suffix, setSuffix] = useState('')
  const [start, setStart] = useState(1)
  const [width, setWidth] = useState(2)
  const [format, setFormat] = useState('{name}-{n}')
  const [busy, setBusy] = useState(false)

  const rule = { mode, find, replace, useRegex, prefix, suffix, start, width, format }

  const previews = useMemo(() => {
    return paths.map((p, i) => {
      const name = p.split('/').pop() ?? p
      const next = applyRule(name, i, rule)
      return { path: p, before: name, after: next, changed: next !== name }
    })
  }, [paths, mode, find, replace, useRegex, prefix, suffix, start, width, format])

  const collisions = useMemo(() => {
    const seen = new Map<string, number>()
    const dups = new Set<string>()
    for (const p of previews) {
      const key = (p.path.split('/').slice(0, -1).join('/')) + '/' + p.after
      if (seen.has(key)) dups.add(p.after)
      seen.set(key, (seen.get(key) ?? 0) + 1)
    }
    return dups
  }, [previews])

  async function apply() {
    setBusy(true)
    const changes = previews.filter((p) => p.changed)
    // Two-phase rename to dodge collisions: rename to a temp name, then to final.
    const stamp = Date.now()
    const temps: { path: string; tempPath: string; finalPath: string; finalName: string }[] = []
    for (let i = 0; i < changes.length; i++) {
      const p = changes[i]
      const dir = p.path.split('/').slice(0, -1).join('/')
      const tempName = `.__novarename_${stamp}_${i}__`
      const tempPath = `${dir}/${tempName}`
      const finalPath = `${dir}/${p.after}`
      try {
        await window.fs.rename(p.path, tempPath)
        temps.push({ path: p.path, tempPath, finalPath, finalName: p.after })
      } catch (e) {
        toastError(`Couldn't rename ${p.before}`, e)
      }
    }
    for (const t of temps) {
      try { await window.fs.rename(t.tempPath, t.finalPath) }
      catch (e) {
        toastError(`Couldn't rename to ${t.finalName}`, e)
        try { await window.fs.rename(t.tempPath, t.path) } catch {}
      }
    }
    setBusy(false)
    onDone()
    onClose()
  }

  const changedCount = previews.filter((p) => p.changed).length
  const hasCollisions = collisions.size > 0

  const cancel = () => { if (!busy) onClose() }
  const numberFields = (
    <div className="flex gap-3">
      <Field label="Start at">
        <input type="number" value={start} onChange={(e) => setStart(Number(e.target.value) || 0)} className={`${TEXT_FIELD} w-full`} />
      </Field>
      <Field label="Digits">
        <input type="number" min={1} max={6} value={width} onChange={(e) => setWidth(Math.max(1, Math.min(6, Number(e.target.value) || 1)))} className={`${TEXT_FIELD} w-full`} />
      </Field>
    </div>
  )

  return (
    <Dialog
      title={`Rename ${paths.length} ${paths.length === 1 ? 'item' : 'items'}`}
      onCancel={cancel}
      width={560}
      buttons={<>
        <span className="mr-auto self-center text-[10px] font-medium text-fg-secondary tabular-nums">
          {changedCount} of {paths.length} will be renamed
        </span>
        <button onClick={cancel} disabled={busy} className={BUTTON}>Cancel</button>
        <button onClick={apply} disabled={busy || changedCount === 0 || hasCollisions} className={ACCENT_BUTTON}>
          {busy ? 'Renaming…' : 'Rename'}
        </button>
      </>}
    >
      <Segmented<Mode>
        value={mode}
        onChange={setMode}
        stretch
        options={[
          { key: 'replace', label: 'Find and replace' },
          { key: 'sequence', label: 'Sequence' },
          { key: 'format', label: 'Format' },
        ]}
      />

      <div className="flex flex-col gap-2">
        {mode === 'replace' && (
          <>
            <Field label="Find">
              <input value={find} onChange={(e) => setFind(e.target.value)} className={`${TEXT_FIELD} w-full`} />
            </Field>
            <Field label="Replace with">
              <input value={replace} onChange={(e) => setReplace(e.target.value)} className={`${TEXT_FIELD} w-full`} />
            </Field>
            <label className="flex items-center gap-2 pl-[100px]">
              <Toggle checked={useRegex} onChange={setUseRegex} label="Use regular expression" />
              <span className="text-xs font-medium text-fg-secondary">Use regular expression</span>
            </label>
          </>
        )}
        {mode === 'sequence' && (
          <>
            <Field label="Prefix">
              <input value={prefix} onChange={(e) => setPrefix(e.target.value)} className={`${TEXT_FIELD} w-full`} />
            </Field>
            <Field label="Suffix">
              <input value={suffix} onChange={(e) => setSuffix(e.target.value)} className={`${TEXT_FIELD} w-full`} />
            </Field>
            {numberFields}
          </>
        )}
        {mode === 'format' && (
          <>
            <Field label="Format">
              <input value={format} onChange={(e) => setFormat(e.target.value)} className={`${TEXT_FIELD} w-full`} />
            </Field>
            <p className="pl-[100px] text-[10px] font-medium text-fg-secondary">
              <span className="text-fg">{'{name}'}</span> the old name, <span className="text-fg">{'{n}'}</span> the number, <span className="text-fg">{'{ext}'}</span> the extension
            </p>
            {numberFields}
          </>
        )}
      </div>

      {/* The preview: a group box like Settings' (toolbar, line edge), rows at the List rank. */}
      <div className="flex flex-col gap-1.5 min-h-0">
        <p className="px-1 text-xs font-medium text-fg-secondary">Preview</p>
        <div className="max-h-[240px] overflow-y-auto rounded-lg bg-toolbar border border-line py-1">
          {previews.map((p) => (
            <div key={p.path} className="h-7 px-2.5 grid grid-cols-[1fr_auto_1fr] gap-2 items-center text-[11px] font-medium">
              <span className="truncate text-fg-secondary">{p.before}</span>
              <Icon name="arrow_right" className="text-[14px] text-fg-tertiary" />
              <span className={`truncate ${
                !p.changed ? 'text-fg-tertiary' : collisions.has(p.after) ? 'text-danger-text' : 'text-fg'
              }`}>{p.after}</span>
            </div>
          ))}
        </div>
      </div>

      {hasCollisions && (
        <MessageBox kind="warning" message="Some new names are the same" detail="Change the rule so every file gets its own name." />
      )}
    </Dialog>
  )
}

/** A form field: the label at the Item rank, left of its text field. */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-1 items-center gap-2">
      <span className="text-[11px] font-semibold text-fg w-[92px] flex-shrink-0">{label}</span>
      <span className="flex-1 min-w-0">{children}</span>
    </label>
  )
}
