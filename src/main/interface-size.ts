import { app, BrowserWindow, ipcMain, nativeTheme, screen } from 'electron'
import fs from 'fs'
import path from 'path'
import {
  DEFAULT_INTERFACE_SIZE, grownBounds, minimumSize, stepInterfaceSize, trafficLightPosition, validInterfaceSize,
} from '../shared/interface-size'

// Interface size (Settings › Appearance › Choose interface size). The main
// process owns the value: it is saved here, applied to each window before it
// shows, and sent to every window when it changes, so the Settings row, the
// View menu and the keys always show the same step.

/** The main window's minimum size at 100%. */
export const BASE_MIN_SIZE = { width: 800, height: 500 }

let current = DEFAULT_INTERFACE_SIZE
let onChange: () => void = () => {}

const file = () => path.join(app.getPath('userData'), 'interface-size.json')

function load() {
  try {
    current = validInterfaceSize(JSON.parse(fs.readFileSync(file(), 'utf8')).factor) ?? DEFAULT_INTERFACE_SIZE
  } catch {
    current = DEFAULT_INTERFACE_SIZE
  }
}

function save() {
  try { fs.writeFileSync(file(), JSON.stringify({ factor: current })) } catch { /* still applies this session */ }
}

export function getInterfaceSize() { return current }

/** Windows' own window buttons, drawn over the top bar's right end: see-through,
 *  as tall as the zoomed bar above its edge line, in the theme's text colour. */
export function titleBarOverlay(theme: 'light' | 'dark'): Electron.TitleBarOverlayOptions {
  return { color: '#00000000', symbolColor: theme === 'light' ? '#1f1f1f' : '#f0f0f0', height: Math.round(52 * current) }
}

/** BrowserWindow options that start a window at the current size, so
 *  nothing shows at 100% first. The zoom goes in `webPreferences`. */
export function interfaceSizeWindowOptions(): Pick<Electron.BrowserWindowConstructorOptions, 'minWidth' | 'minHeight' | 'trafficLightPosition'> {
  const min = minimumSize(BASE_MIN_SIZE, current, screen.getPrimaryDisplay().workArea)
  return { minWidth: min.width, minHeight: min.height, trafficLightPosition: trafficLightPosition(current) }
}

function applyTo(win: BrowserWindow) {
  if (win.isDestroyed()) return
  const wc = win.webContents
  wc.setZoomFactor(current)
  // No pinch zoom: the size stays on a step.
  wc.setVisualZoomLevelLimits(1, 1).catch(() => {})
  if (process.platform === 'darwin') win.setWindowButtonPosition(trafficLightPosition(current))
  if (process.platform === 'win32') win.setTitleBarOverlay(titleBarOverlay(nativeTheme.shouldUseDarkColors ? 'dark' : 'light'))
  const workArea = screen.getDisplayMatching(win.getBounds()).workArea
  const min = minimumSize(BASE_MIN_SIZE, current, workArea)
  win.setMinimumSize(min.width, min.height)
  if (!win.isFullScreen()) {
    const grown = grownBounds(win.getBounds(), min, workArea)
    if (grown) win.setBounds(grown)
  }
}

/** Keep a window at the current size: again once its page has loaded
 *  (and after a reload), and back on its step if Chromium zooms it itself
 *  (Ctrl + scroll wheel). */
export function attachInterfaceSize(win: BrowserWindow) {
  applyTo(win)
  win.webContents.on('did-finish-load', () => applyTo(win))
  win.webContents.on('zoom-changed', () => win.webContents.setZoomFactor(current))
}

export function setInterfaceSize(z: number) {
  const next = validInterfaceSize(z)
  if (next === null || next === current) return
  current = next
  save()
  for (const w of BrowserWindow.getAllWindows()) {
    applyTo(w)
    w.webContents.send('interfaceSize:changed', current)
  }
  onChange()
}

export function stepInterface(dir: 1 | -1) { setInterfaceSize(stepInterfaceSize(current, dir)) }

/** Load the saved size and answer the renderer. `changed` runs after every
 *  change (the View menu rebuilds so its items match). */
export function registerInterfaceSize(changed: () => void) {
  onChange = changed
  load()
  ipcMain.handle('interfaceSize:get', () => current)
  ipcMain.on('interfaceSize:set', (_e, z: unknown) => { if (typeof z === 'number') setInterfaceSize(z) })
}
