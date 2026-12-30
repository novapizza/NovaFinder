import { app, BrowserWindow, Menu, ipcMain, nativeTheme, screen } from 'electron'
import path from 'path'
import { registerFsHandlers } from './ipc/fs'
import { listDrives, watchDrives } from './ipc/windows'
import { registerWatcherHandlers, stopAllWatchers } from './ipc/watcher'
import { registerTagsHandlers } from './ipc/tags'
import { setupUpdater } from './update'
import {
  attachInterfaceSize, titleBarOverlay, getInterfaceSize, interfaceSizeWindowOptions, registerInterfaceSize, setInterfaceSize, stepInterface,
} from './interface-size'
import { DEFAULT_INTERFACE_SIZE, INTERFACE_SIZES } from '../shared/interface-size'
import { COMMANDS, resolveAccel, type CommandId, type ShortcutOverrides } from '../shared/commands'
import { WINDOW_BACKGROUND, validPick, type Theme } from '../shared/theme-colors'

app.setName('NovaFinder')

// Latest shortcut overrides pushed from the renderer; used to label the File
// menu's accelerators so they match the user's remapped in-app shortcuts.
let shortcutOverrides: ShortcutOverrides = {}

ipcMain.on('menu:setShortcuts', (_e, overrides: ShortcutOverrides) => {
  shortcutOverrides = overrides || {}
  buildMenu()
})

// A window drag the renderer starts itself: the top bar while the search
// is open isn't a drag region (it has to see the press to exit the search),
// so a press that turns into a drag moves the window from here, following
// the cursor until the renderer says the button is up.
let dragTimer: ReturnType<typeof setInterval> | null = null
const stopDrag = () => { if (dragTimer) clearInterval(dragTimer); dragTimer = null }
ipcMain.on('window:drag-start', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender)
  if (!win || win.isFullScreen()) return
  stopDrag()
  const cursor = screen.getCursorScreenPoint()
  const [x, y] = win.getPosition()
  const off = { x: cursor.x - x, y: cursor.y - y }
  dragTimer = setInterval(() => {
    if (win.isDestroyed()) { stopDrag(); return }
    const p = screen.getCursorScreenPoint()
    win.setPosition(p.x - off.x, p.y - off.y)
  }, 8)
})
ipcMain.on('window:drag-end', stopDrag)

// The front window's View toggles, for the View menu's checkmarks. Each
// window sends its state when it changes and when the window gains focus.
let viewState = { showHidden: false, showPreview: true }
ipcMain.on('menu:viewState', (e, state: { showHidden: boolean; showPreview: boolean }) => {
  const front = BrowserWindow.getFocusedWindow()
  if (front && front.webContents !== e.sender) return
  viewState = state
  buildMenu()
})

// The renderer's theme (hooks/useTheme.ts). Unknown until the first window
// reports it; until then new windows take the Mac's appearance, which is what
// a first launch picks anyway.
let currentTheme: Theme | null = null
// The window background with the user's custom base (Settings ›
// Appearance), as the renderer worked it out.
let currentBackground: string | null = null

ipcMain.on('theme:set', (_e, theme: Theme, background: unknown) => {
  if (theme !== 'light' && theme !== 'dark') return
  currentTheme = theme
  currentBackground = validPick(background) ?? WINDOW_BACKGROUND[theme]
  nativeTheme.themeSource = theme
  for (const w of BrowserWindow.getAllWindows()) {
    w.setBackgroundColor(currentBackground)
    if (process.platform === 'win32') w.setTitleBarOverlay(titleBarOverlay(theme))
  }
})

// Route a command/message to whichever window is focused. The application
// menu is process-global (shared by every window), so its click handlers must
// target the active window rather than a captured one.
function sendToFocused(channel: string, ...args: unknown[]) {
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  win?.webContents.send(channel, ...args)
}

// Windows has no menu bar over a custom top bar, so the bar's Menu button
// opens the same menu. x and y are page px; the window's are unzoomed.
ipcMain.on('menu:popup', (e, x: number, y: number) => {
  const window = BrowserWindow.fromWebContents(e.sender)
  if (!window) return
  const zoom = getInterfaceSize()
  Menu.getApplicationMenu()?.popup({ window, x: Math.round(x * zoom), y: Math.round(y * zoom) })
})

function buildMenu() {
  const isMac = process.platform === 'darwin'
  const atMax = getInterfaceSize() === INTERFACE_SIZES[INTERFACE_SIZES.length - 1]
  const atMin = getInterfaceSize() === INTERFACE_SIZES[0]

  // A File-menu item for a remappable command. The accelerator is shown for
  // discoverability but NOT registered (registerAccelerator: false) — the
  // renderer's keyboard handler owns the actual key, so it can't double-fire.
  const cmd = (id: CommandId): Electron.MenuItemConstructorOptions => {
    const def = COMMANDS.find((c) => c.id === id)!
    const accel = resolveAccel(id, shortcutOverrides)
    return {
      label: def.label,
      ...(accel ? { accelerator: accel, registerAccelerator: false } : {}),
      click: () => { sendToFocused('app:command', id) },
    }
  }

  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac
      ? [{
          label: app.name,
          submenu: [
            { role: 'about' as const },
            { type: 'separator' as const },
            {
              label: 'Settings…',
              accelerator: 'Cmd+,',
              click: () => { sendToFocused('app:open-settings') },
            },
            {
              label: 'Check for Updates…',
              click: () => { sendToFocused('app:check-update') },
            },
            { type: 'separator' as const },
            { role: 'services' as const },
            { type: 'separator' as const },
            { role: 'hide' as const },
            { role: 'hideOthers' as const },
            { role: 'unhide' as const },
            { type: 'separator' as const },
            { role: 'quit' as const },
          ],
        }]
      : []),
    {
      label: 'File',
      submenu: [
        { label: 'New Window', accelerator: 'CommandOrControl+N', click: () => createWindow() },
        { type: 'separator' },
        cmd('newFolder'), cmd('newFile'),
        { type: 'separator' },
        cmd('getInfo'), cmd('rename'), cmd('duplicate'),
        { type: 'separator' },
        cmd('moveToTrash'), cmd('deletePermanent'),
        { type: 'separator' },
        cmd('openInTerminal'), cmd('quickLook'), cmd('copyPath'), cmd('refresh'),
        { type: 'separator' },
        // On a Mac, Settings sits in the app's own menu.
        ...(isMac ? [] : [
          { label: 'Settings', accelerator: 'Ctrl+,', click: () => { sendToFocused('app:open-settings') } },
          { type: 'separator' as const },
        ]),
        { role: isMac ? 'close' : 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        // Moved here from the top bar (Jasper, 2026-12-02). ⇧⌘. is the
        // renderer's own key (useKeyboard), so the menu shows it without
        // registering it; ⇧⌘P belongs to the menu.
        {
          label: 'Show Hidden Files',
          type: 'checkbox',
          checked: viewState.showHidden,
          accelerator: 'Shift+CommandOrControl+.',
          registerAccelerator: false,
          click: () => { sendToFocused('app:command', 'toggleHidden') },
        },
        {
          label: 'Show Preview',
          type: 'checkbox',
          checked: viewState.showPreview,
          accelerator: 'Shift+CommandOrControl+P',
          click: () => { sendToFocused('app:command', 'togglePreview') },
        },
        { type: 'separator' },
        ...(!app.isPackaged ? [{
          label: 'Toggle Developer Tools',
          accelerator: isMac ? 'Alt+Command+I' : 'Ctrl+Shift+I',
          click: () => { BrowserWindow.getFocusedWindow()?.webContents.toggleDevTools() },
        } as Electron.MenuItemConstructorOptions] : []),
        { type: 'separator' },
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        // Interface size (Settings › Appearance): the roles' keys, stepping
        // through the setting's sizes and stopping at the ends. Zoom In and
        // Zoom Out keep the roles' labels; Reset Zoom is the Nova apps' name
        // for Actual Size (Jasper, 2026-12-11).
        // ⌘= is ⌘+ without Shift, hidden like the roles' own second key.
        {
          label: 'Reset Zoom',
          accelerator: 'CommandOrControl+0',
          enabled: getInterfaceSize() !== DEFAULT_INTERFACE_SIZE,
          click: () => setInterfaceSize(DEFAULT_INTERFACE_SIZE),
        },
        { label: 'Zoom In', accelerator: 'CommandOrControl+Plus', enabled: !atMax, click: () => stepInterface(1) },
        {
          label: 'Zoom In',
          accelerator: 'CommandOrControl+=',
          enabled: !atMax,
          visible: false,
          acceleratorWorksWhenHidden: true,
          click: () => stepInterface(1),
        },
        { label: 'Zoom Out', accelerator: 'CommandOrControl+-', enabled: !atMin, click: () => stepInterface(-1) },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' }, { role: 'zoom' },
        ...(isMac ? [{ type: 'separator' as const }, { role: 'front' as const }] : [{ role: 'close' as const }]),
      ],
    },
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createWindow() {
  // In production the .app bundle icon is used; dock.setIcon is only useful in dev.
  // Wrapped in try/catch because the icon path doesn't resolve when the built
  // bundle is launched outside its packaged location (e.g. e2e tests).
  if (!app.isPackaged && process.platform === 'darwin') {
    try {
      app.dock.setIcon(path.join(app.getAppPath(), 'assets', 'icon.png'))
    } catch (e) {
      console.warn('dock.setIcon failed:', e)
    }
  }

  const theme = currentTheme ?? (nativeTheme.shouldUseDarkColors ? 'dark' : 'light')
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    // Minimum size (800 x 500 at 100%) and the traffic lights, centred on
    // the 53px top bar (Nova › Window chrome), both follow the interface size.
    ...interfaceSizeWindowOptions(),
    // The page draws the top bar; the system's window buttons sit on it, left
    // on a Mac, right on Windows.
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
    ...(process.platform === 'darwin' ? {} : { titleBarOverlay: titleBarOverlay(theme) }),
    ...(process.platform === 'win32' && !app.isPackaged ? { icon: path.join(app.getAppPath(), 'assets', 'icon.png') } : {}),
    backgroundColor: currentBackground ?? WINDOW_BACKGROUND[theme],
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      // Disable webSecurity only in dev (localhost renderer can't load file:// otherwise).
      // Production renderer loads from file:// so same-origin policy works natively.
      webSecurity: !process.env['ELECTRON_RENDERER_URL'],
      zoomFactor: getInterfaceSize(),
    },
  })

  attachInterfaceSize(win)
  if (process.platform === 'win32') watchDrives(win)

  win.once('ready-to-show', () => win.show())

  if (process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  // Per-window watcher cleanup is handled by registerWatcherHandlers via the
  // webContents 'destroyed' event, so we must NOT stopAllWatchers here — that
  // would kill live updates for every other open window.

  return win
}

app.whenReady().then(() => {
  // Reading the drives takes about a second: start before the page asks.
  if (process.platform === 'win32') void listDrives()
  registerFsHandlers()
  registerTagsHandlers()
  // Watcher IPC is registered once for the whole app (handlers are global);
  // each window subscribes via its own webContents.
  registerWatcherHandlers()
  registerInterfaceSize(buildMenu)
  buildMenu()
  createWindow()
  // Only Mac releases are published (release.yml), so on Windows a check
  // could only ever fail.
  if (process.platform === 'darwin') setupUpdater()
})

app.on('window-all-closed', () => {
  stopAllWatchers()
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})
