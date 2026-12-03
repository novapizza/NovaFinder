import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useSettingsStore, useAllTagDefs, SIDEBAR_ITEMS, isSidebarItemHidden, isSidebarTagHidden, type SidebarItemId } from '../store/settingsStore'
import { TAG_COLORS } from '../store/tagStore'
import { COMMANDS, resolveAccel, formatAccel, type CommandId } from '../../shared/commands'
import { accelFromEvent } from '../lib/accelerator'
import { Icon, type IconName } from './Icon'
import { Group, Row, Select, Toggle } from './SettingsRows'
import { OnStrip } from './OnStrip'
import { ACCENT_BUTTON, BUTTON, DANGER_ICON_BUTTON, ICON_BUTTON_FRAME, TEXT_FIELD } from './button-classes'

/* Settings (Nova › Settings; STYLEGUIDE.md › Settings): a page in place of
   the file area. A nav column at the left (the list of pages), the section
   on the right under a heading at the Section rank. Every setting keeps the
   store wiring it had in the old dialog. */

type Page = 'general' | 'sidebar' | 'tags' | 'shortcuts' | 'advanced'

const PAGES: { key: Page; label: string; icon: IconName }[] = [
  { key: 'general', label: 'General', icon: 'general' },
  { key: 'sidebar', label: 'Sidebar', icon: 'sidebar' },
  { key: 'tags', label: 'Tags', icon: 'tag' },
  { key: 'shortcuts', label: 'Shortcuts', icon: 'keyboard' },
  { key: 'advanced', label: 'Advanced', icon: 'advanced' },
]

export function SettingsPage({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState<Page>('general')
  // Set by the Shortcuts page while a row records, so Esc cancels the
  // recording instead of closing Settings.
  const recordingRef = useRef(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || recordingRef.current) return
      const el = document.activeElement
      if (el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const current = PAGES.find((p) => p.key === page)!

  return (
    <div className="flex h-full min-h-0">
      <nav className="w-48 flex-shrink-0 bg-toolbar border-r border-line p-2.5 flex flex-col gap-1">
        {PAGES.map((p) => {
          const on = p.key === page
          return (
            <button
              key={p.key}
              onClick={() => setPage(p.key)}
              aria-current={on ? 'page' : undefined}
              className={`h-8 px-2.5 rounded-lg flex items-center gap-2 text-xs font-medium text-left ${
                on ? 'bg-accent text-on-accent' : 'text-fg-secondary hover:bg-toolbar-hover hover:text-fg'
              }`}
            >
              <Icon name={p.icon} className="text-[16px]" />
              {p.label}
            </button>
          )
        })}
      </nav>
      <main className="flex-1 min-w-0 overflow-y-auto bg-content">
        <div className="max-w-[640px] p-5 flex flex-col gap-4">
          <h1 className="text-sm font-semibold text-fg">{current.label}</h1>
          {page === 'general' && <GeneralPage />}
          {page === 'sidebar' && <SidebarPage />}
          {page === 'tags' && <TagsPage />}
          {page === 'shortcuts' && <ShortcutsPage recordingRef={recordingRef} />}
          {page === 'advanced' && <AdvancedPage />}
        </div>
      </main>
    </div>
  )
}

/** The framed Reset button a row gets once it differs from its default. */
function ResetButton({ onClick, label = 'Reset' }: { onClick: () => void; label?: string }) {
  return <button onClick={onClick} className={BUTTON}>{label}</button>
}

/* ── General ── */

// Common macOS terminal apps. The value is the app name `open -a` expects.
// "" means the system default (Terminal).
const TERMINAL_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Terminal (default)' },
  { value: 'iTerm', label: 'iTerm' },
  { value: 'Warp', label: 'Warp' },
  { value: 'Ghostty', label: 'Ghostty' },
  { value: 'Hyper', label: 'Hyper' },
  { value: 'Alacritty', label: 'Alacritty' },
  { value: 'kitty', label: 'kitty' },
  { value: 'WezTerm', label: 'WezTerm' },
  // "Terminal" by name: kept so a value saved by the old dialog still matches.
  { value: 'Terminal', label: 'Terminal' },
]
const CUSTOM = '__custom'

function GeneralPage() {
  const terminalApp = useSettingsStore((s) => s.terminalApp)
  const setSetting = useSettingsStore((s) => s.set)
  const isPreset = TERMINAL_OPTIONS.some((o) => o.value === terminalApp)
  const [mode, setMode] = useState<'preset' | 'custom'>(isPreset ? 'preset' : 'custom')
  const [custom, setCustom] = useState(isPreset ? '' : terminalApp)

  return (
    <Group>
      <Row label="Open folders in" description="The app that Open in Terminal (⌥⌘T) uses.">
        <div className="flex items-center gap-3 flex-shrink-0">
          {terminalApp !== '' && (
            <ResetButton onClick={() => { setSetting('terminalApp', ''); setMode('preset'); setCustom('') }} />
          )}
          {mode === 'custom' && (
            <input
              autoFocus={!custom}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              onBlur={() => setSetting('terminalApp', custom.trim())}
              onKeyDown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur() }}
              placeholder="App name"
              aria-label="App name"
              className={`${TEXT_FIELD} w-36`}
            />
          )}
          <Select
            label="Terminal app"
            value={mode === 'custom' ? CUSTOM : terminalApp}
            options={[...TERMINAL_OPTIONS.filter((o) => o.value !== 'Terminal' || terminalApp === 'Terminal'), { value: CUSTOM, label: 'Other app' }]}
            onChange={(v) => {
              if (v === CUSTOM) { setMode('custom'); setCustom(isPreset ? '' : terminalApp); return }
              setMode('preset')
              setSetting('terminalApp', v)
            }}
          />
        </div>
      </Row>
    </Group>
  )
}

/* ── Sidebar ── */

function SidebarPage() {
  const sidebarItems = useSettingsStore((s) => s.sidebarItems)
  const setSetting = useSettingsStore((s) => s.set)

  function setVisible(id: SidebarItemId, visible: boolean) {
    setSetting('sidebarItems', { ...sidebarItems, [id]: visible })
  }

  return (
    <div className="space-y-4">
      {(['Favorites', 'Locations'] as const).map((group) => (
        <Group key={group} title={group}>
          {SIDEBAR_ITEMS.filter((i) => i.group === group).map((item) => (
            <Row key={item.id} label={`Show ${item.label}`}>
              <Toggle
                label={`Show ${item.label}`}
                checked={!isSidebarItemHidden(sidebarItems, item.id)}
                onChange={(v) => setVisible(item.id, v)}
              />
            </Row>
          ))}
        </Group>
      ))}
    </div>
  )
}

/* ── Tags ── */

// Colours offered for a new tag (content colours: the user's labels).
const NEW_TAG_PALETTE = [
  '#FF5E58', '#FF8C42', '#FFD04A', '#59D067', '#4DA8FF', '#C974E2', '#B0B0B0',
  '#FF2D55', '#FF6B35', '#FFE066', '#00C896', '#34AADC', '#9B59B6', '#636366',
  '#FF9500', '#FFCC00', '#30D158', '#5AC8FA', '#0A84FF', '#BF5AF2', '#8E8E93',
]

/** A tag's colour as a dot: a content colour inside a line edge. */
function TagDot({ hex }: { hex: string }) {
  return <span className="w-4 h-4 rounded-full flex-shrink-0 border border-line bg-clip-padding" style={{ backgroundColor: hex }} />
}

/** Nova's colour swatch: a 24px circle on elevated with a line edge, the
 *  colour inside the border, the pick a 1.5px accent ring 1px out. */
function Swatch({ hex, picked, onPick }: { hex: string; picked: boolean; onPick: () => void }) {
  return (
    <button
      onClick={onPick}
      aria-label={hex}
      aria-pressed={picked}
      className={`w-6 h-6 rounded-full bg-elevated border border-line bg-clip-padding flex-shrink-0 ${
        picked ? 'outline-[1.5px] outline-solid outline-accent outline-offset-1' : ''
      }`}
      style={{ backgroundColor: hex }}
    />
  )
}

function TagsPage() {
  const sidebarTags = useSettingsStore((s) => s.sidebarTags)
  const tagLabels = useSettingsStore((s) => s.tagLabels)
  const customTags = useSettingsStore((s) => s.customTags)
  const setSetting = useSettingsStore((s) => s.set)
  const allDefs = useAllTagDefs()

  const [adding, setAdding] = useState(false)
  const [newLabel, setNewLabel] = useState('')
  const [newHex, setNewHex] = useState(NEW_TAG_PALETTE[0])

  function toggleVisibility(id: string) {
    setSetting('sidebarTags', { ...sidebarTags, [id]: !isSidebarTagHidden(sidebarTags, id) ? false : undefined })
  }
  function setLabel(id: string, value: string) {
    setSetting('tagLabels', { ...tagLabels, [id]: value })
  }
  function resetLabel(id: string) {
    const next = { ...tagLabels }
    delete next[id]
    setSetting('tagLabels', next)
  }
  function deleteCustomTag(id: string) {
    setSetting('customTags', customTags.filter((t) => t.id !== id))
    const nextLabels = { ...tagLabels }; delete nextLabels[id]
    setSetting('tagLabels', nextLabels)
    const nextVis = { ...sidebarTags }; delete nextVis[id]
    setSetting('sidebarTags', nextVis)
  }
  function cancelNew() { setAdding(false); setNewLabel(''); setNewHex(NEW_TAG_PALETTE[0]) }
  function commitNew() {
    const label = newLabel.trim()
    if (!label) { setAdding(false); return }
    const id = `custom_${Date.now()}`
    setSetting('customTags', [...customTags, { id, label, hex: newHex }])
    cancelNew()
  }

  return (
    <div className="space-y-4">
      <Group title="Rename a tag, or switch it off to hide it in the sidebar">
        {allDefs.map((def) => {
          const defaultLabel = def.builtin
            ? (TAG_COLORS.find((t) => t.name === def.name)?.label ?? def.name)
            : (customTags.find((t) => t.id === def.name)?.label ?? def.name)
          return (
            <TagRow
              key={def.name}
              hex={def.hex}
              defaultLabel={defaultLabel}
              storedLabel={tagLabels[def.name] ?? ''}
              inSidebar={!isSidebarTagHidden(sidebarTags, def.name)}
              builtin={def.builtin}
              onToggleSidebar={() => toggleVisibility(def.name)}
              onLabelChange={(v) => setLabel(def.name, v)}
              onLabelReset={() => resetLabel(def.name)}
              onDelete={() => deleteCustomTag(def.name)}
            />
          )
        })}
      </Group>

      {adding ? (
        <Group title="New tag">
          <div className="px-3 py-2.5 flex flex-col gap-3">
            <div className="flex flex-wrap gap-1.5 p-px">
              {NEW_TAG_PALETTE.map((hex) => (
                <Swatch key={hex} hex={hex} picked={newHex === hex} onPick={() => setNewHex(hex)} />
              ))}
            </div>
            <div className="flex items-center gap-3">
              <TagDot hex={newHex} />
              <input
                autoFocus
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitNew()
                  if (e.key === 'Escape') cancelNew()
                }}
                placeholder="Tag name"
                aria-label="Tag name"
                className={`${TEXT_FIELD} flex-1 min-w-0`}
              />
              <button onClick={cancelNew} className={BUTTON}>Cancel</button>
              <button onClick={commitNew} disabled={!newLabel.trim()} className={ACCENT_BUTTON}>Add tag</button>
            </div>
          </div>
        </Group>
      ) : (
        <div>
          <button onClick={() => setAdding(true)} className={BUTTON}>
            <Icon name="plus" className="text-[16px]" />
            Add tag
          </button>
        </div>
      )}
    </div>
  )
}

function TagRow({
  hex, defaultLabel, storedLabel, inSidebar, builtin,
  onToggleSidebar, onLabelChange, onLabelReset, onDelete,
}: {
  hex: string
  defaultLabel: string
  storedLabel: string
  inSidebar: boolean
  builtin: boolean
  onToggleSidebar: () => void
  onLabelChange: (v: string) => void
  onLabelReset: () => void
  onDelete: () => void
}) {
  const resolvedLabel = storedLabel && storedLabel !== defaultLabel ? storedLabel : defaultLabel
  const [draft, setDraft] = useState(resolvedLabel)
  const [editing, setEditing] = useState(false)

  // Follow a label changed elsewhere, unless the field is being typed in.
  const prevStored = useRef(storedLabel)
  if (storedLabel !== prevStored.current) {
    prevStored.current = storedLabel
    if (!editing) setDraft(resolvedLabel)
  }

  function commit() {
    setEditing(false)
    const trimmed = draft.trim()
    if (!trimmed || trimmed === defaultLabel) {
      setDraft(defaultLabel)
      onLabelReset()
    } else {
      onLabelChange(trimmed)
    }
  }

  const isRenamed = storedLabel !== '' && storedLabel !== defaultLabel

  return (
    <div className="min-h-[50px] px-3 py-2.5 flex items-center gap-6">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <TagDot hex={hex} />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => { setEditing(true); e.currentTarget.select() }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') { setDraft(resolvedLabel); e.currentTarget.blur() }
          }}
          aria-label={`Name of ${defaultLabel}`}
          className={`${TEXT_FIELD} w-48`}
        />
      </div>
      <div className="flex items-center gap-3 flex-shrink-0">
        {isRenamed && !editing && (
          <ResetButton onClick={() => { setDraft(defaultLabel); onLabelReset() }} />
        )}
        <span data-tip="Sidebar" className="inline-flex">
          <Toggle label={`Show ${resolvedLabel} in sidebar`} checked={inSidebar} onChange={onToggleSidebar} />
        </span>
        {/* Built-in tags can't go; their Delete shows disabled so every row
            keeps the same buttons in the same places. */}
        <button
          onClick={onDelete}
          disabled={builtin}
          data-tip="Delete"
          aria-label={`Delete ${resolvedLabel}`}
          className={DANGER_ICON_BUTTON}
        >
          <Icon name="trash" className="text-[16px]" />
        </button>
      </div>
    </div>
  )
}

/* ── Shortcuts ── */

// Sentence case for NovaFinder's own UI (the menu bar keeps COMMANDS' Title
// Case, STYLEGUIDE.md › Words).
const COMMAND_LABEL: Record<CommandId, string> = {
  newFolder: 'New folder',
  newFile: 'New file',
  getInfo: 'Get info',
  rename: 'Rename',
  duplicate: 'Duplicate',
  moveToTrash: 'Move to Trash',
  deletePermanent: 'Delete immediately',
  copyPath: 'Copy path',
  openInTerminal: 'Open in Terminal',
  quickLook: 'Quick Look',
  refresh: 'Refresh',
}

const MOD_SYMBOLS = new Set(['⌃', '⌥', '⇧', '⌘'])

/** "⇧⌘N" as caps: each modifier, then the key (Control before Shift, the
 *  order formatAccel already writes). */
function capsOf(accel: string): string[] {
  const shown = formatAccel(accel)
  const caps: string[] = []
  let i = 0
  while (i < shown.length && MOD_SYMBOLS.has(shown[i])) caps.push(shown[i++])
  if (i < shown.length) caps.push(shown.slice(i))
  return caps
}

/** Key caps (Nova › Keyboard and focus): min-w-8 h-8 px-2 rounded-lg,
 *  elevated with a line edge, 12px medium fg-secondary, tabular-nums, 4px
 *  apart. */
const KEY_CAP =
  'min-w-8 h-8 px-2 inline-flex items-center justify-center rounded-lg bg-elevated border border-line text-xs font-medium text-fg-secondary tabular-nums'

function ShortcutsPage({ recordingRef }: { recordingRef: React.MutableRefObject<boolean> }) {
  const shortcuts = useSettingsStore((s) => s.shortcuts)
  const setSetting = useSettingsStore((s) => s.set)
  const [recording, setRecording] = useState<CommandId | null>(null)
  const recordBtn = useRef<HTMLButtonElement | null>(null)

  useEffect(() => { recordingRef.current = recording !== null }, [recording, recordingRef])
  useEffect(() => () => { recordingRef.current = false }, [recordingRef])

  // While recording, the next key press becomes the shortcut. Esc, or a
  // press anywhere else, cancels. Captured first so the combo doesn't also
  // run the app's own shortcut.
  useEffect(() => {
    if (!recording) return
    const id = recording
    function onKey(e: KeyboardEvent) {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') { setRecording(null); return }
      const accel = accelFromEvent(e)
      if (!accel) return // a modifier alone: keep listening
      setSetting('shortcuts', { ...shortcuts, [id]: accel })
      setRecording(null)
    }
    function onDown(e: PointerEvent) {
      if (recordBtn.current?.contains(e.target as Node)) return
      setRecording(null)
    }
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onDown, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('pointerdown', onDown, true)
    }
  }, [recording, shortcuts, setSetting])

  function resetOne(id: CommandId) {
    const next = { ...shortcuts }
    delete next[id]
    setSetting('shortcuts', next)
  }
  function unbind(id: CommandId) {
    setSetting('shortcuts', { ...shortcuts, [id]: '' })
  }

  // Two commands on the same keys.
  const accelOwners = new Map<string, CommandId[]>()
  for (const c of COMMANDS) {
    const a = resolveAccel(c.id, shortcuts)
    if (!a) continue
    accelOwners.set(a, [...(accelOwners.get(a) ?? []), c.id])
  }
  const hasOverrides = Object.keys(shortcuts).length > 0

  return (
    <div className="space-y-4">
      <Group>
        {COMMANDS.map((c) => {
          const accel = resolveAccel(c.id, shortcuts)
          const isOverridden = shortcuts[c.id] !== undefined
          const others = accel ? (accelOwners.get(accel) ?? []).filter((o) => o !== c.id) : []
          const isRec = recording === c.id
          const description: ReactNode = others.length > 0
            ? <span className="text-warning-text">Also used by {others.map((o) => COMMAND_LABEL[o]).join(', ')}</span>
            : undefined
          return (
            <Row key={c.id} label={COMMAND_LABEL[c.id]} description={description}>
              <div className="flex items-center gap-3 flex-shrink-0">
                {isOverridden && !isRec && (
                  <ResetButton onClick={() => resetOne(c.id)} />
                )}
                {isRec ? (
                  <button
                    ref={recordBtn}
                    onClick={() => setRecording(null)}
                    data-tip="Esc cancels"
                    aria-label={`Recording a shortcut for ${COMMAND_LABEL[c.id]}`}
                    className={`${ICON_BUTTON_FRAME} w-auto px-2.5 group/on relative text-xs font-medium text-fg`}
                  >
                    Press keys
                    <OnStrip />
                  </button>
                ) : (
                  <button
                    onClick={() => setRecording(c.id)}
                    data-tip="Record"
                    aria-label={`Shortcut for ${COMMAND_LABEL[c.id]}: ${accel ? formatAccel(accel) : 'none'}. Record a new one`}
                    className="flex items-center gap-1 rounded-lg [&:hover>span]:bg-elevated-hover [&:hover>span]:text-fg"
                  >
                    {accel
                      ? capsOf(accel).map((cap, i) => <span key={i} className={KEY_CAP}>{cap}</span>)
                      : <span className={`${KEY_CAP} text-fg-tertiary`}>None</span>}
                  </button>
                )}
                <button
                  onClick={() => unbind(c.id)}
                  disabled={!accel || isRec}
                  data-tip="Remove"
                  aria-label={`Remove the shortcut for ${COMMAND_LABEL[c.id]}`}
                  className={DANGER_ICON_BUTTON}
                >
                  <Icon name="close" className="text-[16px]" />
                </button>
              </div>
            </Row>
          )
        })}
      </Group>
      {hasOverrides && (
        <div>
          <button onClick={() => setSetting('shortcuts', {})} className={BUTTON}>
            <Icon name="reset" className="text-[16px]" />
            Restore defaults
          </button>
        </div>
      )}
    </div>
  )
}

/* ── Advanced ── */

function AdvancedPage() {
  const windowsStyleSort = useSettingsStore((s) => s.windowsStyleSort)
  const setSetting = useSettingsStore((s) => s.set)

  return (
    <Group>
      <Row label="Sort folders first" description="Keeps folders above files in every list, like Windows Explorer.">
        <div className="flex items-center gap-3 flex-shrink-0">
          {/* The default is on (settingsStore DEFAULTS). */}
          {!windowsStyleSort && <ResetButton onClick={() => setSetting('windowsStyleSort', true)} />}
          <Toggle label="Sort folders first" checked={windowsStyleSort} onChange={(v) => setSetting('windowsStyleSort', v)} />
        </div>
      </Row>
    </Group>
  )
}
