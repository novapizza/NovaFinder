import { useLayoutEffect, useRef, useState } from 'react'
import { usePaneStore, type ViewMode } from '../store/paneStore'
import { RECENTS_PATH } from '../store/recentsStore'
import { parseSmartFolderId, useSmartFoldersStore } from '../store/smartFoldersStore'
import { parseTagColor } from '../store/tagStore'
import { useAllTagDefs, useSettingsStore } from '../store/settingsStore'
import { SearchBar, SEARCH_CLOSED_W } from './SearchBar'
import { useSearchStore } from '../store/searchStore'
import { SortMenu, SORT_OPTIONS } from './SortMenu'
import { Segmented } from './Segmented'
import { Icon, type IconName } from './Icon'
import { OnStrip } from './OnStrip'
import { Callout } from './Callout'
import { ICON_BUTTON } from './button-classes'
import { MENU_CAPTION, MENU_DIVIDER, MENU_ROW } from './menu-classes'

type Props = {
  onRefresh: () => void
  onNewFolder: () => void
  onNewFile: () => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  settingsOpen: boolean
  onToggleSettings: () => void
}

/* Fixed widths for the measured fold (Nova › Layers › Floating bars: a bar
   short of room folds its controls into a callout, step by step, measured).
   32px buttons, gap-3 inside a group, gap-10 between groups. */
const BTN = 32
const GAP = 12
const GROUP_GAP = 40
// pl-30: the green light ends at x 80 (Nova › Window chrome), then the
// gap between unrelated groups (gap-10, 40px) before Back (Jasper,
// 2026-12-02); + pr-5.
const PAD = 120 + 20
const group = (n: number) => n * BTN + (n - 1) * GAP
const NAV_W = group(3)
const CREATE_W = group(3)
const SEGMENTED_W = 118 // 4 × 28 + 4 + 2
/** The app's own buttons: theme (unless Settings › Appearance hides it) and Settings. */
const APP_W = (themeButton: boolean) => group(themeButton ? 2 : 1)
/** The path field never gets narrower than this before a group folds. */
const PATH_MIN = 200

export function Toolbar({ onRefresh, onNewFolder, onNewFile, theme, onToggleTheme, settingsOpen, onToggleSettings }: Props) {
  // With Settings open or no tab open there's no folder to act on: the bar
  // keeps only the theme and the gear (Jasper, 2026-12-02 / 2026-12-03).
  const noTabs = usePaneStore((s) => s.tabs[s.activePaneId].length === 0)
  const bare = settingsOpen || noTabs
  const { activePaneId, panes, navigateTo, navigateBack, navigateForward, navigateUp, viewMode, setViewMode, setSort } = usePaneStore()
  const pane = panes[activePaneId]
  const [editing, setEditing] = useState(false)
  const [pathInput, setPathInput] = useState('')

  const canBack = pane.historyIndex > 0
  const canForward = pane.historyIndex < pane.history.length - 1
  const isRecentsMode = pane.path === RECENTS_PATH
  const smartFolderId = parseSmartFolderId(pane.path)
  const smartFolder = useSmartFoldersStore((s) => smartFolderId ? s.folders.find((f) => f.id === smartFolderId) : undefined)
  const tagColor = parseTagColor(pane.path)
  const allTagDefs = useAllTagDefs()
  const tagMeta = tagColor ? allTagDefs.find((t) => t.name === tagColor) : null
  const isVirtualMode = isRecentsMode || !!smartFolder || !!tagColor
  const canUp = pane.path !== '/' && !isVirtualMode
  const segments = pane.path === '/' ? [''] : pane.path.split('/').filter(Boolean)

  // The fold: measure the bar, then fold the create group,
  // the view switch and the sort button, in that order, into the More
  // callout until the path field has PATH_MIN. At the window's minimum
  // width the path field can still end up narrower.
  const barRef = useRef<HTMLDivElement>(null)
  const [barW, setBarW] = useState(10000)
  useLayoutEffect(() => {
    const el = barRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setBarW(el.clientWidth))
    ro.observe(el)
    setBarW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  // The fold measures the search closed (32px). Opening it to 192px only
  // takes the room from the path field; nothing folds (Jasper, 2026-12-02).
  const searchW = SEARCH_CLOSED_W

  // A press on the bar's empty space exits the search, and the same press
  // still drags the window (Jasper, 2026-12-02). A drag region swallows the
  // press, so while the search is open the bar isn't one: the press exits
  // the search here, and once it moves 3px the main process moves the
  // window with the cursor until the button is up. The bar turns back into
  // a drag region after the press ends.
  const searchShown = useSearchStore((s) => s.fieldOpen || s.query.length > 0)
  const exitSearch = useSearchStore((s) => s.exitSearch)
  const [pressing, setPressing] = useState(false)
  const onBarMouseDown = (e: React.MouseEvent) => {
    if (!searchShown || bare || e.button !== 0) return
    const t = e.target as Element
    if (t.closest('button, input, a, [role="button"], [data-search]')) return
    exitSearch()
    setPressing(true)
    const start = { x: e.screenX, y: e.screenY }
    let dragging = false
    const onMove = (m: MouseEvent) => {
      if (dragging || Math.hypot(m.screenX - start.x, m.screenY - start.y) < 3) return
      dragging = true
      window.fs.windowDragStart()
    }
    const onUp = () => {
      if (dragging) window.fs.windowDragEnd()
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      setPressing(false)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }
  const showThemeButton = useSettingsStore((s) => s.showThemeButton)
  const fixed = (level: number) => {
    const viewW = (level < 2 ? SEGMENTED_W : 0) + (level < 3 ? BTN : 0) + (level < 2 ? GAP : 0)
    const groups = [
      NAV_W,
      // Folded, the create group's slot holds More (a 32px button).
      level < 1 ? CREATE_W : BTN,
      viewW,
      searchW,
      APP_W(showThemeButton),
    ].filter(Boolean)
    // One gap per group: the path field's group makes the count up.
    return PAD + groups.reduce((a, b) => a + b, 0) + groups.length * GROUP_GAP
  }
  let level = 0
  while (level < 3 && barW - fixed(level) < PATH_MIN) level++
  const foldCreate = level >= 1
  const foldView = level >= 2
  const foldSort = level >= 3

  function startEdit() { setPathInput(pane.path); setEditing(true) }
  function commitPath() {
    setEditing(false)
    if (pathInput && pathInput !== pane.path) navigateTo(activePaneId, pathInput)
  }

  const VIEWS: { key: ViewMode; icon: IconName; title: string }[] = [
    { key: 'icon', icon: 'view_icons', title: 'Icons (⌘1)' },
    { key: 'list', icon: 'view_list', title: 'List (⌘2)' },
    { key: 'column', icon: 'view_columns', title: 'Columns (⌘3)' },
    { key: 'gallery', icon: 'view_gallery', title: 'Gallery (⌘4)' },
  ]

  type Action = { icon: IconName; label: string; tip: string; onClick: () => void; on?: boolean }
  const createActions: Action[] = [
    { icon: 'refresh', label: 'Refresh', tip: 'Refresh (⌘R)', onClick: onRefresh },
    { icon: 'new_folder', label: 'New folder', tip: 'New folder (⇧⌘N)', onClick: onNewFolder },
    { icon: 'new_file', label: 'New file', tip: 'New file', onClick: onNewFile },
  ]
  const foldedSections: Section[] = [
    ...(foldCreate ? [{ actions: createActions }] : []),
    ...(foldView ? [{ caption: 'View', actions: VIEWS.map((v) => ({ icon: v.icon, label: v.title.replace(/ \(.*\)$/, ''), onClick: () => setViewMode(v.key), on: viewMode === v.key })) }] : []),
    ...(foldSort ? [{ caption: 'Sort by', actions: SORT_OPTIONS.map((o) => ({ label: o.label, onClick: () => setSort(activePaneId, o.key), on: pane.sortKey === o.key })) }] : []),
  ]

  return (
    // The top bar (Nova › Window chrome): 53px with its edge line inside,
    // toolbar fill, the drag region; controls on elevated.
    <div ref={barRef} onMouseDown={onBarMouseDown} className={`${(searchShown && !bare) || pressing ? '' : 'app-drag'} edge-b bg-toolbar flex items-center gap-10 h-[53px] pb-px pl-30 pr-5 flex-shrink-0`}>
      {/* Settings takes the whole window under the bar, as in Lumia; the bar
          then keeps only the theme and the gear (Jasper, 2026-12-02). */}
      {bare ? <div className="flex-1" /> : <>
      <div className="flex items-center gap-3">
        <IconBtn icon="back" tip="Back (⌘←)" onClick={() => navigateBack(activePaneId)} disabled={!canBack} />
        <IconBtn icon="forward" tip="Forward (⌘→)" onClick={() => navigateForward(activePaneId)} disabled={!canForward} />
        <IconBtn icon="up" tip="Up (⌘↑)" onClick={() => navigateUp(activePaneId)} disabled={!canUp} />
      </div>

      {/* Folded buttons go into More, which takes the slot they leave: the
          create group's, the first to fold (Jasper, 2026-12-03). */}
      {!foldCreate ? (
        <div className="flex items-center gap-3">
          {createActions.map((a) => <IconBtn key={a.icon} icon={a.icon} tip={a.tip} onClick={a.onClick} />)}
        </div>
      ) : (
        <MoreButton sections={foldedSections} />
      )}

      {!foldSort && (
        <div className="flex items-center gap-3">
          {/* no-drag on the whole control: Segmented lays an absolute
              overlay (the white copy over the pill) on top of its buttons,
              and inside the bar's drag region that overlay swallowed the
              clicks even with pointer-events: none. */}
          {!foldView && (
            <div className="flex [-webkit-app-region:no-drag]">
              <Segmented
                value={viewMode}
                onChange={setViewMode}
                options={VIEWS.map((v) => ({ key: v.key, icon: v.icon, title: v.title }))}
              />
            </div>
          )}
          <SortMenu />
        </div>
      )}

      <div className="flex-1 min-w-0">
        <PathField
          editing={editing}
          pathInput={pathInput}
          setPathInput={setPathInput}
          commitPath={commitPath}
          cancel={() => setEditing(false)}
          startEdit={startEdit}
          segments={segments}
          onSegment={(p, inNewTab) => (inNewTab ? usePaneStore.getState().newTab(activePaneId, p) : navigateTo(activePaneId, p))}
          virtual={
            isRecentsMode ? { name: 'Recents', icon: 'recents' as IconName }
            : tagMeta ? { name: tagMeta.label, dot: tagMeta.hex }
            : smartFolder ? { name: smartFolder.name, icon: 'smart_folder' as IconName, detail: `${smartFolder.mode}: "${smartFolder.query}"` }
            : null
          }
        />
      </div>

      <SearchBar />
      </>}

      <div className="flex items-center gap-3">
        {showThemeButton && <IconBtn icon={theme === 'dark' ? 'dark_mode' : 'light_mode'} tip="Theme" aria={`Theme: ${theme === 'dark' ? 'Dark' : 'Light'}`} onClick={onToggleTheme} />}
        <IconBtn icon="settings" tip={settingsOpen ? 'Close' : 'Settings (⌘,)'} aria={settingsOpen ? 'Close Settings' : 'Settings'} onClick={onToggleSettings} on={settingsOpen} />
      </div>

    </div>
  )
}

/** A framed 32px icon button; `on` draws the on-state strip (the icon
 *  keeps its colour). */
function IconBtn({ icon, tip, aria, onClick, disabled, on }: {
  icon: IconName; tip: string; aria?: string; onClick: () => void; disabled?: boolean; on?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      data-tip={tip}
      aria-label={aria ?? tip.replace(/ \(.*\)$/, '')}
      aria-pressed={on}
      className={`${ICON_BUTTON} ${on ? 'relative group/on' : ''}`}
    >
      <Icon name={icon} className="text-[16px]" />
      {on && <OnStrip />}
    </button>
  )
}

type Section = { caption?: string; actions: { icon?: IconName; label: string; onClick: () => void; on?: boolean }[] }

/** Controls the bar had no room for, in a menu callout: one group per
 *  folded control group, a check on what's on. */
function MoreButton({ sections }: { sections: Section[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  const hasIcons = sections.some((sec) => sec.actions.some((a) => a.icon))
  return (
    <>
      <button
        ref={ref}
        onClick={() => setOpen((v) => !v)}
        data-tip={open ? undefined : 'More'}
        aria-label="More"
        aria-expanded={open}
        className={`${ICON_BUTTON} ${open ? 'relative group/on' : ''}`}
      >
        <Icon name="more" className="text-[16px]" />
        {open && <OnStrip />}
      </button>
      {open && (
        <Callout anchor={ref.current} onClose={() => setOpen(false)} width={220}>
          {sections.map((sec, i) => (
            <div key={i}>
              {i > 0 && <div className={MENU_DIVIDER} />}
              {sec.caption && <div className={MENU_CAPTION}>{sec.caption}</div>}
              {sec.actions.map((a) => (
                <button key={a.label} onClick={() => { a.onClick(); setOpen(false) }} className={MENU_ROW}>
                  {a.icon ? <Icon name={a.icon} className="text-[16px]" /> : hasIcons && <span className="w-4 flex-shrink-0" />}
                  <span className="flex-1">{a.label}</span>
                  {a.on && <Icon name="check" className="text-[16px]" />}
                </button>
              ))}
            </div>
          ))}
        </Callout>
      )}
    </>
  )
}

/** The path: Nova's framed text-field box. At rest the folders as segments
 *  at the Control rank (the last in fg), each a step up; a click on the box
 *  turns it into a text field with the accent edge. Recents, a tag and a
 *  smart folder show their name in the same box. */
function PathField({ editing, pathInput, setPathInput, commitPath, cancel, startEdit, segments, onSegment, virtual }: {
  editing: boolean
  pathInput: string
  setPathInput: (v: string) => void
  commitPath: () => void
  cancel: () => void
  startEdit: () => void
  segments: string[]
  onSegment: (path: string, inNewTab?: boolean) => void
  virtual: { name: string; icon?: IconName; dot?: string; detail?: string } | null
}) {
  const BOX = 'w-full h-8 rounded-lg bg-elevated border px-2.5 flex items-center gap-1 text-xs font-medium overflow-hidden'

  if (virtual) {
    return (
      <div className={`${BOX} border-line text-fg`}>
        {virtual.icon && <Icon name={virtual.icon} className="text-[16px] text-fg-secondary" />}
        {virtual.dot && <span className="w-3.5 h-3.5 rounded-full ring-1 ring-inset ring-line flex-shrink-0" style={{ backgroundColor: virtual.dot }} />}
        <span className="truncate ml-1">{virtual.name}</span>
        {virtual.detail && <span className="truncate ml-1 text-fg-tertiary">({virtual.detail})</span>}
      </div>
    )
  }

  if (editing) {
    return (
      <input
        autoFocus
        value={pathInput}
        onChange={(e) => setPathInput(e.target.value)}
        onBlur={commitPath}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commitPath()
          if (e.key === 'Escape') cancel()
        }}
        aria-label="Path"
        className={`${BOX} border-accent text-fg outline-none`}
      />
    )
  }

  const MAX_SEGMENTS = 4
  const hidden = Math.max(0, segments.length - MAX_SEGMENTS)
  const visible = hidden > 0 ? segments.slice(hidden) : segments
  const pathOf = (i: number) => '/' + segments.slice(0, i + 1).join('/')

  return (
    <button onClick={startEdit} aria-label="Edit path" className={`${BOX} border-line text-fg-secondary text-left hover:bg-elevated-hover`}>
      {segments.length === 1 && segments[0] === '' ? (
        <span className="text-fg">/</span>
      ) : (
        <>
          {hidden > 0 && (
            <>
              <span
                className="hover:text-fg flex-shrink-0"
                data-tip={'/' + segments.slice(0, hidden).join('/')}
                onClick={(e) => { e.stopPropagation(); onSegment(pathOf(hidden - 1), e.metaKey) }}
              >…</span>
              <Icon name="chevron_right" className="text-[14px] text-fg-tertiary" />
            </>
          )}
          {visible.map((seg, i) => {
            const abs = hidden + i
            const last = abs === segments.length - 1
            return (
              // Earlier folders give up their width first; the current one
              // keeps its name as long as the box allows.
              <span key={abs} className={`flex items-center gap-1 min-w-0 ${last ? '' : 'overflow-hidden flex-shrink-[100]'}`}>
                <span
                  className={`truncate max-w-[160px] ${last ? 'text-fg' : 'hover:text-fg'}`}
                  onClick={(e) => { e.stopPropagation(); onSegment(pathOf(abs), e.metaKey) }}
                >{seg}</span>
                {!last && <Icon name="chevron_right" className="text-[14px] text-fg-tertiary" />}
              </span>
            )
          })}
        </>
      )}
    </button>
  )
}
