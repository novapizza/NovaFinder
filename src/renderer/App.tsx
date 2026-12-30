import { useCallback, useEffect, useRef, useState } from 'react'
import { useTagStore } from './store/tagStore'
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels'
import { Toolbar } from './components/Toolbar'
import { TabBar } from './components/TabBar'
import { Sidebar } from './components/Sidebar/Sidebar'
import { FileList } from './components/FileList/FileList'
import { PreviewPanel } from './components/PreviewPanel/PreviewPanel'
import { StatusBar } from './components/StatusBar'
import { GetInfoModal } from './components/GetInfoModal'
import { useKeyboard } from './hooks/useKeyboard'
import { useTheme } from './hooks/useTheme'
import { useNativeFocus } from './hooks/useNativeFocus'
import { TooltipLayer } from './components/TooltipLayer'
import { usePaneStore, setHomePath } from './store/paneStore'
import { Icon } from './components/Icon'
import { ACCENT_BUTTON } from './components/button-classes'
import { useFileOps } from './hooks/useFileOps'
import { PromptModal } from './components/PromptModal'
import { ConflictModal } from './components/ConflictModal'
import { ProgressOverlay } from './components/ProgressOverlay'
import { UpdateNotification } from './components/UpdateNotification'
import { SettingsPage } from './components/SettingsPage'
import { BottomBar } from './components/BottomBar'
import { ToastHost } from './components/Toast'
import { toastError } from './lib/toast'
import { useSearchStore } from './store/searchStore'
import { useSettingsStore } from './store/settingsStore'
import type { CommandId } from '../shared/commands'
import { RECENTS_PATH } from './store/recentsStore'
import { SMART_PATH_PREFIX } from './store/smartFoldersStore'
import { TAG_PATH_PREFIX } from './store/tagStore'

export default function App() {
  const [showPreview, setShowPreview] = useState(true)
  const [previewFile, setPreviewFile] = useState<{ path: string; ext: string } | null>(null)
  const [globalInfoPath, setGlobalInfoPath] = useState<string | null>(null)
  const [showSettings, setShowSettings] = useState(false)

  useEffect(() => {
    const off = window.fs.onOpenSettings(() => setShowSettings(true))
    return () => { off() }
  }, [])
  const reloadFn = useRef<(() => void) | null>(null)
  const newFolderFn = useRef<(() => void) | null>(null)
  const newFileFn = useRef<(() => void) | null>(null)
  const startRenameFn = useRef<(() => void) | null>(null)

  const { activePaneId, panes, activeTabId, showHidden, setSelection } = usePaneStore()
  // The last tab can close, leaving the window with no tabs (Jasper,
  // 2026-12-03): an empty state in place of the files, and the commands
  // below do nothing until a tab opens.
  const noTabs = usePaneStore((s) => s.tabs[s.activePaneId].length === 0)
  const newTab = usePaneStore((s) => s.newTab)
  useEffect(() => { window.fs.specialPaths().then((p) => setHomePath(p.home)) }, [])
  useEffect(() => { if (noTabs) setPreviewFile(null) }, [noTabs])
  const { duplicate, copyPath, deleteFiles, deletePermanent } = useFileOps(handleRefresh)
  const shortcuts = useSettingsStore((s) => s.shortcuts)
  const loadTags = useTagStore((s) => s.load)
  const { theme, toggle: toggleTheme } = useTheme()
  useNativeFocus()
  const clearSearch = useSearchStore((s) => s.clear)
  useEffect(() => { loadTags() }, [loadTags])

  // Clear search whenever the active path/tab changes so it doesn't persist
  // across tab switches or folder navigations.
  const activePath = panes[activePaneId].path
  const activeTab = activeTabId[activePaneId]
  useEffect(() => { clearSearch() }, [activePath, activePaneId, activeTab, clearSearch])

  function handleRefresh() { reloadFn.current?.() }

  async function handleSelectAll() {
    const pane = panes[activePaneId]
    // Virtual views (Recents, Smart Folders, Tag) don't have a real directory
    // to readdir — skip rather than throw ENOENT. Select-all from the
    // visible list could be wired through FileList in a follow-up.
    if (pane.path === RECENTS_PATH || pane.path.startsWith(SMART_PATH_PREFIX) || pane.path.startsWith(TAG_PATH_PREFIX)) return
    const entries = await window.fs.readdir(pane.path, showHidden)
    setSelection(activePaneId, entries.map((e) => e.path))
  }

  function toggleQuickLook(p: string) {
    if (previewFile?.path === p) {
      setPreviewFile(null)
    } else {
      const ext = p.split('.').pop() ?? ''
      setPreviewFile({ path: p, ext })
      setShowPreview(true)
    }
  }

  // Single dispatcher for the remappable file-action commands, shared by the
  // in-app keyboard (useKeyboard) and the native menu bar (via app:command).
  function runCommand(id: CommandId) {
    const st = usePaneStore.getState()
    if (!st.tabs[st.activePaneId].length) return
    const pane = st.panes[st.activePaneId]
    const sel = pane.selection
    switch (id) {
      case 'newFolder': newFolderFn.current?.(); break
      case 'newFile': newFileFn.current?.(); break
      case 'getInfo': if (sel.length === 1) setGlobalInfoPath(sel[0]); break
      case 'rename': startRenameFn.current?.(); break
      case 'duplicate': if (sel.length) duplicate(sel); break
      case 'moveToTrash': if (sel.length) deleteFiles(sel); break
      case 'deletePermanent': if (sel.length) deletePermanent(sel); break
      case 'copyPath': if (sel.length) copyPath(sel); break
      case 'openInTerminal': window.fs.openInTerminal(pane.path, useSettingsStore.getState().terminalApp).catch((e) => toastError("Couldn't open the terminal", e)); break
      case 'quickLook': if (sel.length === 1) toggleQuickLook(sel[0]); break
      case 'refresh': handleRefresh(); break
    }
  }
  // Stable wrapper so keydown/menu listeners don't re-subscribe each render,
  // while still calling the latest runCommand (fresh state/closures).
  const runCommandRef = useRef(runCommand)
  runCommandRef.current = runCommand
  const dispatchCommand = useCallback((id: CommandId) => runCommandRef.current(id), [])

  // Native menu item clicks arrive here as command ids. The View menu's two
  // toggles (moved out of the top bar, Jasper 2026-12-02) come the same way.
  // File commands do nothing while Settings covers the files (Jasper,
  // 2026-12-03).
  const settingsOpenRef = useRef(showSettings)
  settingsOpenRef.current = showSettings
  useEffect(() => window.fs.onCommand((id) => {
    if (id === 'toggleHidden') usePaneStore.getState().toggleHidden()
    else if (id === 'togglePreview') setShowPreview((v) => !v)
    else if (!settingsOpenRef.current) dispatchCommand(id as CommandId)
  }), [dispatchCommand])

  // The View menu's checkmarks: this window's toggles, sent when they change
  // and when the window comes to the front.
  useEffect(() => {
    const send = () => window.fs.setViewState({ showHidden, showPreview })
    send()
    window.addEventListener('focus', send)
    return () => window.removeEventListener('focus', send)
  }, [showHidden, showPreview])

  // Keep the native menu-bar accelerators in sync with the user's overrides.
  useEffect(() => { window.fs.setMenuShortcuts(shortcuts) }, [shortcuts])

  useKeyboard({
    onRefresh: handleRefresh,
    onSelectAll: handleSelectAll,
    runCommand: dispatchCommand,
    disabled: showSettings,
  })

  // The tab strip's column, measured, so toasts appear centred in the tab
  // area (Jasper, 2026-12-02). Ignored while Settings covers it.
  const [tabArea, setTabArea] = useState<{ left: number; width: number } | null>(null)
  const tabAreaObs = useRef<ResizeObserver | null>(null)
  const tabAreaRef = useCallback((el: HTMLDivElement | null) => {
    tabAreaObs.current?.disconnect()
    tabAreaObs.current = null
    if (!el) { setTabArea(null); return }
    const measure = () => { const r = el.getBoundingClientRect(); setTabArea({ left: r.left, width: r.width }) }
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    ro.observe(document.body)
    tabAreaObs.current = ro
    measure()
  }, [])

  // Resize handles between panels: the 1px line edge the panel on each
  // side shares, line-strong under the pointer (Nova › Lines and depth).
  const HANDLE = 'w-px bg-line hover:bg-line-strong data-[resize-handle-state=drag]:bg-line-strong'

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-background text-fg">
      {/* The top bar runs across the whole window, the traffic lights at its
          left, as in Lumia (Jasper, 2026-12-02; Nova › Window chrome). */}
      <Toolbar
        onRefresh={handleRefresh}
        onNewFolder={() => newFolderFn.current?.()}
        onNewFile={() => newFileFn.current?.()}
        theme={theme}
        onToggleTheme={toggleTheme}
        settingsOpen={showSettings}
        onToggleSettings={() => setShowSettings((v) => !v)}
      />
      {/* Settings takes the whole window under the top bar, as in Lumia
          (Jasper, 2026-12-02). Everything under it stays mounted, hidden,
          so the sidebar folds, panel sizes and loaded files survive and
          nothing reloads on close (Jasper, 2026-12-03). */}
      {showSettings && (
        <div className="flex-1 min-h-0">
          <SettingsPage onClose={() => setShowSettings(false)} theme={theme} onToggleTheme={toggleTheme} />
        </div>
      )}
      <div className={showSettings ? 'hidden' : 'flex-1 min-h-0 flex flex-col'}>
      <PanelGroup direction="horizontal" className="flex-1 overflow-hidden min-h-0">
        <Panel defaultSize={18} minSize={12} maxSize={28} className="bg-toolbar flex flex-col">
          <div className="flex-1 overflow-hidden min-h-0">
            <Sidebar />
          </div>
        </Panel>
        <PanelResizeHandle className={HANDLE} />

        <Panel defaultSize={82} minSize={40} className="flex flex-col overflow-hidden">
          {noTabs ? (
            <>
              <div ref={tabAreaRef}>
                <TabBar paneId="left" />
              </div>
              {/* No tabs open (Jasper, 2026-12-03): the empty-state layout
                  (Nova › Cards, lists and empty states), like FileList's. */}
              <div className="flex-1 min-h-0 bg-toolbar flex flex-col items-center justify-center gap-2 px-4 text-center">
                <Icon name="folder" className="text-[24px] text-fg-tertiary" />
                <div className="text-xs font-medium text-fg-secondary">No tabs open</div>
                <div className="text-xs text-fg-secondary">Pick a folder in the sidebar or open a new tab.</div>
                <button onClick={() => newTab(activePaneId)} className={`${ACCENT_BUTTON} mt-1`}>New tab</button>
              </div>
            </>
          ) : (
            <>
              <PanelGroup direction="horizontal" className="flex-1 overflow-hidden min-h-0">
                <Panel defaultSize={60} minSize={25} className="flex flex-col">
                  <div ref={tabAreaRef}>
                    <TabBar paneId="left" />
                  </div>
                  <div className="flex-1 min-h-0">
                    <FileList
                      paneId="left"
                      onPreview={(path, ext) => setPreviewFile({ path, ext })}
                      onClearPreview={() => setPreviewFile(null)}
                      registerReload={(fn) => { reloadFn.current = fn }}
                      registerNewFolder={(fn) => { newFolderFn.current = fn }}
                      registerNewFile={(fn) => { newFileFn.current = fn }}
                      registerStartRename={(fn) => { startRenameFn.current = fn }}
                    />
                  </div>
                </Panel>

                {showPreview && (
                  <>
                    <PanelResizeHandle className={HANDLE} />
                    <Panel defaultSize={40} minSize={20} maxSize={60} className="bg-toolbar">
                      <PreviewPanel
                        filePath={previewFile?.path ?? null}
                        ext={previewFile?.ext ?? ''}
                      />
                    </Panel>
                  </>
                )}
              </PanelGroup>
              <StatusBar />
            </>
          )}
        </Panel>
      </PanelGroup>
      </div>

      <BottomBar />

      {globalInfoPath && <GetInfoModal filePath={globalInfoPath} onClose={() => setGlobalInfoPath(null)} />}
      <PromptModal />
      <ConflictModal />
      <ToastHost area={showSettings ? null : tabArea}>
        <ProgressOverlay />
        <UpdateNotification />
      </ToastHost>
      <TooltipLayer />
    </div>
  )
}
