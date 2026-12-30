import { IS_MAC, TRASH_NAME } from '../../shared/platform'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useSettingsStore, useAllTagDefs, SIDEBAR_ITEMS, isSidebarItemHidden, isSidebarTagHidden, type SidebarItemId } from '../store/settingsStore'
import { TAG_COLORS } from '../store/tagStore'
import { COMMANDS, resolveAccel, formatAccel, type CommandId } from '../../shared/commands'
import { accelFromEvent } from '../lib/accelerator'
import { Icon, type IconName } from './Icon'
import { Group, Row, Select, Toggle } from './SettingsRows'
import { Segmented } from './Segmented'
import { ColorSwatches } from './ColorSwatches'
import { previewPicks, savePicks, useThemePicks } from '../hooks/useThemePicks'
import { useInterfaceSize } from '../hooks/useInterfaceSize'
import { DEFAULT_INTERFACE_SIZE, INTERFACE_SIZES } from '../../shared/interface-size'
import {
  ACCENT_PRESETS, DARK_BASE_PRESETS, DEFAULTS, LIGHT_BASE_PRESETS, PRESET_NAMES, clampAccent, clampBase,
  type Theme, type ThemePicks,
} from '../../shared/theme-colors'
import { OnStrip } from './OnStrip'
import { ACCENT_BUTTON, BUTTON, DANGER_ICON_BUTTON, ICON_BUTTON, ICON_BUTTON_FRAME, TEXT_FIELD } from './button-classes'

/* Settings (Nova › Settings; STYLEGUIDE.md › Settings): a page in place of
   the file area. A nav column at the left (the list of pages), and every
   section on one scrolling page, centred, each under a heading at the
   Section rank, as in Lumia. Every setting keeps the
   store wiring it had in the old dialog. */

type Page = 'general' | 'appearance' | 'sidebar' | 'tags' | 'shortcuts' | 'advanced'

const PAGES: { key: Page; label: string; icon: IconName }[] = [
  { key: 'general', label: 'General', icon: 'general' },
  { key: 'appearance', label: 'Appearance', icon: 'appearance' },
  { key: 'sidebar', label: 'Sidebar', icon: 'sidebar' },
  { key: 'tags', label: 'Tags', icon: 'tag' },
  { key: 'shortcuts', label: 'Shortcuts', icon: 'keyboard' },
  { key: 'advanced', label: 'Advanced', icon: 'advanced' },
]

export function SettingsPage({ onClose, theme, onToggleTheme }: {
  onClose: () => void
  /** Light or dark, and the top bar's switch (Appearance's Choose theme row
   *  uses it while the theme button is hidden). */
  theme: Theme
  onToggleTheme: () => void
}) {
  // One page with every section, as in Lumia: the nav jumps to a section
  // and marks the one in view (scroll spy).
  const [active, setActive] = useState<Page>('general')
  const scrollRef = useRef<HTMLDivElement>(null)
  // Set by a jump so the scroll it causes doesn't move the mark; any wheel,
  // key or press in the page lets the spy take over again.
  const jumpLockRef = useRef(false)
  // Set by the Shortcuts section while a row records, so Esc cancels the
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

  // Jump to a section. Instant, no smooth scroll (no motion in the UI).
  const jumpTo = (key: Page) => {
    setActive(key)
    jumpLockRef.current = true
    document.getElementById(`settings-${key}`)?.scrollIntoView({ block: 'start' })
  }

  // The last section whose heading has reached the top of the area, or the
  // last one once the area is scrolled to the bottom.
  const onScroll = () => {
    if (jumpLockRef.current) return
    const area = scrollRef.current
    if (!area) return
    const top = area.getBoundingClientRect().top
    let current: Page = PAGES[0].key
    if (area.scrollTop + area.clientHeight >= area.scrollHeight - 2) {
      current = PAGES[PAGES.length - 1].key
    } else {
      for (const { key } of PAGES) {
        const el = document.getElementById(`settings-${key}`)
        if (el && el.getBoundingClientRect().top - top <= 48) current = key
      }
    }
    setActive(current)
  }
  const releaseJumpLock = () => { jumpLockRef.current = false }

  return (
    <div className="flex h-full min-h-0">
      <nav className="w-48 flex-shrink-0 bg-toolbar border-r border-line px-3 pt-3 flex flex-col gap-1" aria-label="Settings sections">
        {PAGES.map((p) => {
          const on = p.key === active
          return (
            <button
              key={p.key}
              onClick={() => jumpTo(p.key)}
              aria-current={on ? 'true' : undefined}
              // Lumia's nav exactly (Jasper, 2026-12-05): no hover fill, the
              // label turns fg under the pointer.
              className={`h-8 px-2.5 flex items-center gap-2 rounded-lg text-xs font-medium text-left ${
                on ? 'bg-accent text-on-accent' : 'text-fg-secondary hover:text-fg'
              }`}
            >
              <Icon name={p.icon} className="text-[16px]" />
              {p.label}
            </button>
          )
        })}
      </nav>
      <main
        ref={scrollRef}
        className="flex-1 min-w-0 overflow-y-auto bg-content"
        onScroll={onScroll}
        onWheel={releaseJumpLock}
        onKeyDown={releaseJumpLock}
        onPointerDown={releaseJumpLock}
      >
        <div className="max-w-xl mx-auto px-5 pt-5 pb-8 space-y-6">
          <Section page="general"><GeneralPage /></Section>
          <Section page="appearance"><AppearancePage theme={theme} onToggleTheme={onToggleTheme} /></Section>
          <Section page="sidebar"><SidebarPage /></Section>
          <Section page="tags"><TagsPage /></Section>
          <Section page="shortcuts"><ShortcutsPage recordingRef={recordingRef} /></Section>
          <Section page="advanced"><AdvancedPage /></Section>
        </div>
      </main>
    </div>
  )
}

/** A section of the page: its heading at the Section rank, then its groups. */
function Section({ page, children }: { page: Page; children: ReactNode }) {
  const label = PAGES.find((p) => p.key === page)!.label
  return (
    <section id={`settings-${page}`} className="scroll-mt-5">
      <h2 className="mb-2 px-1 text-sm font-semibold text-fg">{label}</h2>
      {children}
    </section>
  )
}

/** The framed Reset button a row gets once it differs from its default
 *  (Nova › Settings): a 32px icon button, tooltip "Reset". `what` names the
 *  setting for screen readers: "Reset accent to default". */
function ResetButton({ onClick, what }: { onClick: () => void; what: string }) {
  return (
    <button onClick={onClick} data-tip="Reset" aria-label={`Reset ${what} to default`} className={ICON_BUTTON}>
      <Icon name="reset" className="text-[16px]" />
    </button>
  )
}

/* ── General ── */

// Common terminal apps. The value is the app name `open -a` expects on a
// Mac, the program's name on Windows. "" means the system default (Terminal;
// Windows Terminal, or PowerShell where that isn't installed).
const TERMINAL_OPTIONS: { value: string; label: string }[] = !IS_MAC ? [
  { value: '', label: 'Windows Terminal (default)' },
  { value: 'powershell', label: 'Windows PowerShell' },
  { value: 'pwsh', label: 'PowerShell 7' },
  { value: 'cmd', label: 'Command Prompt' },
  { value: 'alacritty', label: 'Alacritty' },
  { value: 'wezterm-gui', label: 'WezTerm' },
] : [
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
      <Row label="Open folders in" description={`The app that Open in Terminal (${formatAccel(resolveAccel('openInTerminal', {}))}) uses.`}>
        <div className="flex items-center gap-3 flex-shrink-0">
          {terminalApp !== '' && (
            <ResetButton what="terminal app" onClick={() => { setSetting('terminalApp', ''); setMode('preset'); setCustom('') }} />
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

/* ── Appearance ── */

// Custom themes (Nova › Custom themes, as in Lumia): an accent for both
// modes, then the base of the mode on screen. Light or dark stays on the top
// bar's moon / sun unless that button is hidden.
const named = (values: string[]) => values.map((value, i) => ({ value, name: PRESET_NAMES[i] }))
const ACCENT_SWATCHES = named(ACCENT_PRESETS)
const LIGHT_BASE_SWATCHES = named(LIGHT_BASE_PRESETS)
const DARK_BASE_SWATCHES = named(DARK_BASE_PRESETS)
const clampLight = (hex: string) => clampBase(hex, 'light')
const clampDark = (hex: string) => clampBase(hex, 'dark')
// Interface size steps as Segmented keys: "1.25" ↔ 1.25, labelled "125%".
const SIZE_OPTIONS = INTERFACE_SIZES.map((z) => ({ key: String(z), label: `${Math.round(z * 100)}%` }))

function AppearancePage({ theme, onToggleTheme }: { theme: Theme; onToggleTheme: () => void }) {
  const showThemeButton = useSettingsStore((s) => s.showThemeButton)
  const setSetting = useSettingsStore((s) => s.set)
  const picks = useThemePicks()
  const [interfaceSize, setInterfaceSize] = useInterfaceSize()

  // Saved raw; every window restyles. A base for the mode that isn't
  // showing never switches the mode.
  const pick = (key: keyof ThemePicks, value: string | null) => savePicks({ ...picks, [key]: value })
  // The Custom picker's drag: every window restyles live, at most once a
  // frame, nothing saved; the release saves.
  const frame = useRef<number | null>(null)
  useEffect(() => () => { if (frame.current !== null) cancelAnimationFrame(frame.current) }, [])
  const preview = (key: keyof ThemePicks, hex: string) => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      frame.current = null
      previewPicks({ ...picks, [key]: hex })
    })
  }
  const save = (key: keyof ThemePicks) => (value: string | null) => {
    if (frame.current !== null) { cancelAnimationFrame(frame.current); frame.current = null }
    pick(key, value)
  }

  return (
    <Group>
      <Row label="Show theme button" description="Switches light and dark in the top bar.">
        <div className="flex items-center gap-3 flex-shrink-0">
          {!showThemeButton && <ResetButton what="theme button" onClick={() => setSetting('showThemeButton', true)} />}
          <Toggle label="Show theme button" checked={showThemeButton} onChange={(v) => setSetting('showThemeButton', v)} />
        </div>
      </Row>
      {!showThemeButton && (
        <Row label="Choose theme">
          <Segmented<Theme>
            value={theme}
            onChange={(m) => { if (m !== theme) onToggleTheme() }}
            options={[{ key: 'light', label: 'Light' }, { key: 'dark', label: 'Dark' }]}
          />
        </Row>
      )}
      <Row label="Choose accent" description="Selected files, on states and main buttons.">
        <div className="flex items-center gap-3 flex-shrink-0">
          {picks.accent !== null && <ResetButton what="accent" onClick={() => pick('accent', null)} />}
          <ColorSwatches
            kind="accent"
            label="accent"
            value={picks.accent}
            defaultColor={DEFAULTS.dark.accent}
            presets={ACCENT_SWATCHES}
            clamp={clampAccent}
            onChange={save('accent')}
            onPreview={(hex) => preview('accent', hex)}
          />
        </div>
      </Row>
      {theme === 'light' ? (
        <Row label="Choose light base" description="Tints the window in light mode.">
          <div className="flex items-center gap-3 flex-shrink-0">
            {picks.lightBase !== null && <ResetButton what="light base" onClick={() => pick('lightBase', null)} />}
            <ColorSwatches
              kind="light"
              label="light base"
              value={picks.lightBase}
              defaultColor={DEFAULTS.light.background}
              presets={LIGHT_BASE_SWATCHES}
              clamp={clampLight}
              onChange={save('lightBase')}
              onPreview={(hex) => preview('lightBase', hex)}
            />
          </div>
        </Row>
      ) : (
        <Row label="Choose dark base" description="Tints the window in dark mode.">
          <div className="flex items-center gap-3 flex-shrink-0">
            {picks.darkBase !== null && <ResetButton what="dark base" onClick={() => pick('darkBase', null)} />}
            <ColorSwatches
              kind="dark"
              label="dark base"
              value={picks.darkBase}
              defaultColor={DEFAULTS.dark.background}
              presets={DARK_BASE_SWATCHES}
              clamp={clampDark}
              onChange={save('darkBase')}
              onPreview={(hex) => preview('darkBase', hex)}
            />
          </div>
        </Row>
      )}
      <Row label="Choose interface size" description="Makes text, icons and controls larger.">
        <div className="flex items-center gap-3 flex-shrink-0">
          {interfaceSize !== DEFAULT_INTERFACE_SIZE && <ResetButton what="interface size" onClick={() => setInterfaceSize(DEFAULT_INTERFACE_SIZE)} />}
          <Segmented<string>
            value={String(interfaceSize)}
            onChange={(k) => setInterfaceSize(Number(k))}
            options={SIZE_OPTIONS}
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
          <ResetButton what={`name of ${defaultLabel}`} onClick={() => { setDraft(defaultLabel); onLabelReset() }} />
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
  moveToTrash: `Move to ${TRASH_NAME}`,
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
  if (!IS_MAC) return shown ? shown.split('+') : []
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
                  <ResetButton what={`shortcut for ${COMMAND_LABEL[c.id]}`} onClick={() => resetOne(c.id)} />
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
          {!windowsStyleSort && <ResetButton what="folder sorting" onClick={() => setSetting('windowsStyleSort', true)} />}
          <Toggle label="Sort folders first" checked={windowsStyleSort} onChange={(v) => setSetting('windowsStyleSort', v)} />
        </div>
      </Row>
    </Group>
  )
}
