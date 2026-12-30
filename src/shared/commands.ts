// Single source of truth for remappable file-action commands.
//
// Imported by BOTH the main process (to build the native menu bar) and the
// renderer (in-app keyboard handling, context-menu hints, the Settings UI),
// so a shortcut the user remaps updates everywhere at once.
//
// Accelerators are stored in Electron's canonical accelerator syntax
// (e.g. "Shift+Cmd+N") because the native menu consumes that format directly;
// the renderer parses the same string to match KeyboardEvents.

import { IS_MAC, TRASH_NAME } from './platform'

export type CommandId =
  | 'newFolder'
  | 'newFile'
  | 'getInfo'
  | 'rename'
  | 'duplicate'
  | 'moveToTrash'
  | 'deletePermanent'
  | 'copyPath'
  | 'openInTerminal'
  | 'quickLook'
  | 'refresh'

export type CommandDef = {
  id: CommandId
  label: string
  /** Electron accelerator; '' means unbound by default. */
  defaultAccel: string
  /** The default on Windows, where it isn't the Mac's with Ctrl for Cmd. */
  windowsAccel?: string
  /** Acts on the current selection (no-ops when nothing is selected). */
  needsSelection?: boolean
}

// Order here is also the order shown in the File menu and the Settings tab.
export const COMMANDS: CommandDef[] = [
  { id: 'newFolder',      label: 'New Folder',       defaultAccel: 'Shift+Cmd+N' },
  { id: 'newFile',        label: 'New File',         defaultAccel: '' },
  { id: 'getInfo',        label: 'Get Info',         defaultAccel: 'Cmd+I', windowsAccel: 'Alt+Enter', needsSelection: true },
  { id: 'rename',         label: 'Rename',           defaultAccel: '',      windowsAccel: 'F2', needsSelection: true },
  { id: 'duplicate',      label: 'Duplicate',        defaultAccel: 'Cmd+D', needsSelection: true },
  { id: 'moveToTrash',    label: `Move to ${TRASH_NAME}`, defaultAccel: 'Cmd+Backspace', windowsAccel: 'Delete', needsSelection: true },
  { id: 'deletePermanent', label: 'Delete Immediately', defaultAccel: 'Alt+Cmd+Backspace', windowsAccel: 'Shift+Delete', needsSelection: true },
  { id: 'copyPath',       label: 'Copy Path',        defaultAccel: 'Alt+Cmd+C', windowsAccel: 'Ctrl+Shift+C', needsSelection: true },
  { id: 'openInTerminal', label: 'Open in Terminal', defaultAccel: 'Alt+Cmd+T' },
  { id: 'quickLook',      label: 'Quick Look',       defaultAccel: 'Space', needsSelection: true },
  { id: 'refresh',        label: 'Refresh',          defaultAccel: 'Cmd+R', windowsAccel: 'F5' },
]

export const COMMAND_MAP: Record<CommandId, CommandDef> =
  COMMANDS.reduce((m, c) => { m[c.id] = c; return m }, {} as Record<CommandId, CommandDef>)

export type ShortcutOverrides = Partial<Record<CommandId, string>>

/** Effective accelerator for a command: the user override if set, else the
 *  platform's default. On Windows "Cmd" is written "Ctrl", since the native
 *  menu there doesn't know Cmd. */
export function resolveAccel(id: CommandId, overrides: ShortcutOverrides, mac = IS_MAC): string {
  const override = overrides[id]
  if (override !== undefined) return override
  const def = COMMAND_MAP[id]
  if (mac) return def?.defaultAccel ?? ''
  return def?.windowsAccel ?? def?.defaultAccel.replace('Cmd', 'Ctrl') ?? ''
}

// ─── Display formatting (⇧⌘N style) ───

// Which canonical token each modifier maps to, and the Apple display order.
const MOD_CANON: Record<string, 'Ctrl' | 'Alt' | 'Shift' | 'Cmd'> = {
  Ctrl: 'Ctrl', Control: 'Ctrl',
  Alt: 'Alt', Option: 'Alt',
  Shift: 'Shift',
  Cmd: 'Cmd', Command: 'Cmd', Meta: 'Cmd', CmdOrCtrl: 'Cmd',
}
const MOD_DISPLAY: Record<'Ctrl' | 'Alt' | 'Shift' | 'Cmd', string> = {
  Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Cmd: '⌘',
}
const MOD_ORDER = ['Ctrl', 'Alt', 'Shift', 'Cmd'] as const
const KEY_SYMBOL: Record<string, string> = {
  Backspace: '⌫', Delete: '⌦', Enter: '↵', Return: '↵',
  Escape: '⎋', Space: 'Space', Tab: '⇥',
  Up: '↑', Down: '↓', Left: '←', Right: '→',
}

const WINDOWS_KEY: Record<string, string> = {
  Delete: 'Del', Escape: 'Esc', Return: 'Enter', Up: '↑', Down: '↓', Left: '←', Right: '→',
}

/** Turn "Shift+Cmd+N" into "⇧⌘N" for display, "Ctrl+Shift+N" on Windows.
 *  Empty string for unbound. */
export function formatAccel(accel: string, mac = IS_MAC): string {
  if (!accel) return ''
  const present = new Set<'Ctrl' | 'Alt' | 'Shift' | 'Cmd'>()
  let key = ''
  for (const p of accel.split('+')) {
    const mod = MOD_CANON[p]
    if (mod) present.add(mod)
    else key = p
  }
  if (!mac) {
    const names = [
      ...(present.has('Ctrl') || present.has('Cmd') ? ['Ctrl'] : []),
      ...(present.has('Alt') ? ['Alt'] : []),
      ...(present.has('Shift') ? ['Shift'] : []),
    ]
    return [...names, WINDOWS_KEY[key] ?? (key.length === 1 ? key.toUpperCase() : key)].join('+')
  }
  const mods = MOD_ORDER.filter((m) => present.has(m)).map((m) => MOD_DISPLAY[m]).join('')
  return mods + (KEY_SYMBOL[key] ?? key.toUpperCase())
}
