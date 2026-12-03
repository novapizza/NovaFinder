import { useEffect, useState } from 'react'
import type { SpecialPaths } from '../../../preload'
import { usePaneStore } from '../../store/paneStore'
import { useTagStore, tagPath, parseTagColor } from '../../store/tagStore'
import { useRecentsStore, RECENTS_PATH } from '../../store/recentsStore'
import { usePinnedStore } from '../../store/pinnedStore'
import { useRecentFoldersStore } from '../../store/recentFoldersStore'
import { smartFolderPath, useSmartFoldersStore } from '../../store/smartFoldersStore'
import { useSettingsStore, useAllTagDefs, isSidebarItemHidden, isSidebarTagHidden, type SidebarItemId } from '../../store/settingsStore'
import { Icon, type IconName } from '../Icon'
import { toastError } from '../../lib/toast'
import { Dialog } from '../Dialog'
import { BUTTON, DANGER_FILL_BUTTON } from '../button-classes'
import { DiskUsage } from './DiskUsage'
import { ICloudOffModal } from '../ICloudOffModal'

type Item = { label: string; path: string; icon: IconName; id: SidebarItemId }

/* The sidebar copies the Settings nav column (STYLEGUIDE.md › Sidebar): a
   list of pages, 32px rows gap-1, a 16px icon and the name at the Control
   rank; the current place bg-accent text-on-accent. */
const ROW = 'group/row relative flex w-full h-8 items-center gap-2 px-2.5 rounded-lg text-xs font-medium text-left'
const ROW_ACTIVE = 'bg-accent text-on-accent'
const ROW_IDLE = 'text-fg-secondary hover:bg-toolbar-hover hover:text-fg'
/** A row's own action (Eject, Remove): a bare 24px button, hidden until the
 *  row is under the pointer (shown at once, no fade). */
const ROW_ACTION = 'invisible group-hover/row:visible w-6 h-6 -mr-1.5 inline-flex items-center justify-center rounded-md flex-shrink-0'
/** Empty Trash on the Trash row: shown at all times, the icon one step
 *  lighter than the row's text until the pointer is on it; no fill
 *  (Jasper, 2026-12-03). */
const ROW_ACTION_SHOWN = 'w-6 h-6 -mr-1.5 inline-flex items-center justify-center flex-shrink-0'

export function Sidebar() {
  const { activePaneId, panes, navigateTo, setTagFilter } = usePaneStore()
  const currentPath = panes[activePaneId].path
  const tagFilter = panes[activePaneId].tagFilter
  const [paths, setPaths] = useState<SpecialPaths | null>(null)
  const [volumes, setVolumes] = useState<string[]>([])
  const tagMap = useTagStore((s) => s.map)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({ RecentFolders: true })
  const hasRecents = useRecentsStore((s) => s.recents.length > 0)
  const { pinned, remove: removePin } = usePinnedStore()
  const recentFolders = useRecentFoldersStore((s) => s.folders)
  const smartFolders = useSmartFoldersStore((s) => s.folders)
  const removeSmart = useSmartFoldersStore((s) => s.remove)
  const [trashPath, setTrashPath] = useState<string>('')
  const [showICloudOff, setShowICloudOff] = useState(false)
  const [confirmEmpty, setConfirmEmpty] = useState(false)
  // Empty Trash is off while the Trash is empty (Jasper, 2026-12-03). Kept
  // current by a watch on the Trash folder, plus a re-check on focus.
  const [trashFull, setTrashFull] = useState(true)
  useEffect(() => {
    if (!trashPath) return
    const check = () => { window.fs.trashHasItems().then((v) => setTrashFull(v ?? true)) }
    check()
    window.fs.watchStart(trashPath)
    const off = window.fs.onWatchEvent((evt) => { if (evt.dirPath === trashPath) check() })
    window.addEventListener('focus', check)
    return () => {
      window.fs.watchStop(trashPath)
      off()
      window.removeEventListener('focus', check)
    }
  }, [trashPath])
  const sidebarItems = useSettingsStore((s) => s.sidebarItems)
  const sidebarTags = useSettingsStore((s) => s.sidebarTags)
  const allTagDefs = useAllTagDefs()
  const showItem = (id: SidebarItemId) => !isSidebarItemHidden(sidebarItems, id)
  useEffect(() => { window.fs.trashPath().then(setTrashPath) }, [])

  useEffect(() => { window.fs.specialPaths().then(setPaths) }, [])
  useEffect(() => {
    if (!paths) return
    const refresh = () => {
      // Only the disks Finder shows; hidden system volumes (Recovery) and
      // the Macintosh HD link stay out (Jasper, 2026-12-03).
      window.fs.listVolumes()
        .then(setVolumes)
        .catch(() => setVolumes([]))
    }
    refresh()
    // Live-update the Locations list as drives/disk images are mounted or
    // unmounted, so users don't have to restart to see (or eject) them.
    window.fs.watchStart(paths.volumes)
    const off = window.fs.onWatchEvent((evt) => {
      if (evt.dirPath === paths.volumes) refresh()
    })
    // Safety net: re-sync when the window regains focus, in case the native
    // watch missed an event (or was stopped by another view).
    window.addEventListener('focus', refresh)
    return () => {
      window.fs.watchStop(paths.volumes)
      off()
      window.removeEventListener('focus', refresh)
    }
  }, [paths])

  // Blank while the paths load (a few milliseconds), no "Loading…".
  if (!paths) return null

  const homeName = paths.home.split('/').pop() || 'Home'

  const favorites: Item[] = [
    { label: 'Desktop',      path: paths.desktop,      icon: 'desktop',   id: 'desktop' },
    { label: 'Documents',    path: paths.documents,    icon: 'documents', id: 'documents' },
    { label: 'Downloads',    path: paths.downloads,    icon: 'downloads', id: 'downloads' },
    { label: 'Movies',       path: paths.movies,       icon: 'movies',    id: 'movies' },
    { label: 'Music',        path: paths.music,        icon: 'music',     id: 'music' },
    { label: 'Pictures',     path: paths.pictures,     icon: 'pictures',  id: 'pictures' },
    { label: homeName,       path: paths.home,         icon: 'home',      id: 'home' },
  ]

  type Location = { label: string; path: string; icon: IconName; ejectable?: boolean; emptiable?: boolean }
  const locations: Location[] = [
    ...(showItem('harddisks') ? [{ label: 'Macintosh HD', path: paths.root, icon: 'drive' as IconName }] : []),
    ...(showItem('externalDisks') ? volumes.map((v) => ({ label: v.split('/').pop() || v, path: v, icon: 'drive' as IconName, ejectable: true })) : []),
    ...(showItem('icloud') ? [{ label: 'iCloud Drive', path: paths.icloud, icon: 'icloud' as IconName }] : []),
    ...(showItem('trash') && trashPath ? [{ label: 'Trash', path: trashPath, icon: 'trash' as IconName, emptiable: true }] : []),
  ]

  // Empty Trash lives on the Trash row, not the top bar (Jasper, 2026-12-03).
  // The open Trash listing refreshes through its folder watch.
  async function emptyTrash() {
    setConfirmEmpty(false)
    try { await window.fs.emptyTrash(); setTrashFull(false) } catch (e) { toastError("Couldn't empty Trash", e) }
  }

  async function handleEject(volumePath: string) {
    try {
      await window.fs.eject(volumePath)
      // If the active pane is on this volume, retreat to home.
      if (currentPath === volumePath || currentPath.startsWith(volumePath + '/')) {
        navigate(paths!.home)
      }
      setVolumes((vs) => vs.filter((v) => v !== volumePath))
    } catch (err) {
      toastError(`Couldn't eject ${volumePath.split('/').pop() || volumePath}`, err)
    }
  }

  const tagCounts: Record<string, number> = {}
  for (const colors of Object.values(tagMap)) {
    for (const c of colors) tagCounts[c] = (tagCounts[c] ?? 0) + 1
  }
  const hasAnyTags = Object.keys(tagMap).length > 0
  // Tags that have at least one tagged file AND aren't hidden in Settings.
  const visibleTags = allTagDefs.filter(({ name }) => !!tagCounts[name] && !isSidebarTagHidden(sidebarTags, name))

  function toggle(key: string) {
    setCollapsed((c) => ({ ...c, [key]: !c[key] }))
  }

  // ⌘-click opens the place in a new tab, like Finder (Jasper, 2026-12-03).
  const navigate = (p: string, e?: { metaKey: boolean }) => {
    if (e?.metaKey) { usePaneStore.getState().newTab(activePaneId, p); return }
    setTagFilter(activePaneId, null)
    navigateTo(activePaneId, p)
  }
  const navigateLocation = async (item: { path: string; icon: IconName }, e?: { metaKey: boolean }) => {
    // iCloud Drive may not exist if the user hasn't enabled it. Match Finder
    // and surface the sign-in prompt rather than letting readdir ENOENT through.
    if (item.icon === 'icloud') {
      const exists = await window.fs.exists(item.path).catch(() => false)
      if (!exists) { setShowICloudOff(true); return }
    }
    navigate(item.path, e)
  }
  const activeNav = tagFilter ? '' : currentPath


  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-4">

        <Group title="Favorites" collapsed={!!collapsed.Favorites} onToggle={() => toggle('Favorites')}>
          {hasRecents && showItem('recents') && (
            <NavRow path={RECENTS_PATH} icon="recents" label="Recents" active={activeNav === RECENTS_PATH} onClick={(e) => navigate(RECENTS_PATH, e)} />
          )}
          {favorites.filter((item) => showItem(item.id)).map((item) => (
            <NavRow key={item.path} path={item.path} icon={item.icon} label={item.label} active={activeNav === item.path} onClick={(e) => navigate(item.path, e)} />
          ))}
        </Group>

        {pinned.length > 0 && (
          <Group title="Pinned" collapsed={!!collapsed.Pinned} onToggle={() => toggle('Pinned')}>
            {pinned.map((item) => {
              const active = activeNav === item.path
              return (
                <div key={item.path} className={`${ROW} ${active ? ROW_ACTIVE : ROW_IDLE}`}>
                  <button onClick={(e) => navigate(item.path, e)} className="flex flex-1 min-w-0 h-full items-center gap-2 text-left">
                    <Icon name="pin" className="text-[16px]" />
                    <span className="flex-1 truncate">{item.label}</span>
                  </button>
                  <button onClick={() => removePin(item.path)} className={`${ROW_ACTION} ${active ? '' : 'hover:text-fg'}`} data-tip="Unpin" aria-label={`Unpin ${item.label}`}>
                    <Icon name="close" className="text-[14px]" />
                  </button>
                </div>
              )
            })}
          </Group>
        )}

        {smartFolders.length > 0 && (
          <Group title="Smart folders" collapsed={!!collapsed.SmartFolders} onToggle={() => toggle('SmartFolders')}>
            {smartFolders.map((sf) => {
              const sfPath = smartFolderPath(sf.id)
              const active = activeNav === sfPath
              return (
                <div key={sf.id} className={`${ROW} ${active ? ROW_ACTIVE : ROW_IDLE}`}>
                  <button
                    onClick={(e) => navigate(sfPath, e)}
                    className="flex flex-1 min-w-0 h-full items-center gap-2 text-left"
                    aria-label={`${sf.name}, ${sf.mode} "${sf.query}" in ${sf.scope}`}
                  >
                    <Icon name="smart_folder" className="text-[16px]" />
                    <span className="flex-1 truncate">{sf.name}</span>
                  </button>
                  <button onClick={() => { removeSmart(sf.id); usePaneStore.getState().closeTabsAt(smartFolderPath(sf.id), paths.home) }} className={`${ROW_ACTION} ${active ? '' : 'hover:text-fg'}`} data-tip="Remove" aria-label={`Remove smart folder ${sf.name}`}>
                    <Icon name="close" className="text-[14px]" />
                  </button>
                </div>
              )
            })}
          </Group>
        )}

        {recentFolders.length > 0 && (
          <Group title="Recent folders" collapsed={!!collapsed.RecentFolders} onToggle={() => toggle('RecentFolders')}>
            {recentFolders.map((item) => (
              <NavRow key={item.path} path={item.path} icon="recent_folder" label={item.name} active={activeNav === item.path} onClick={(e) => navigate(item.path, e)} />
            ))}
          </Group>
        )}

        {locations.length > 0 && (
          <Group title="Locations" collapsed={!!collapsed.Locations} onToggle={() => toggle('Locations')}>
            {locations.map((item) => {
              const active = activeNav === item.path
              return (
                <div key={item.path} className={`${ROW} ${active ? ROW_ACTIVE : ROW_IDLE}`}>
                  <button onClick={(e) => navigateLocation(item, e)} className="flex flex-1 min-w-0 h-full items-center gap-2 text-left">
                    <Icon name={item.icon} className="text-[16px]" />
                    <span className="flex-1 truncate">{item.label}</span>
                  </button>
                  {item.ejectable && (
                    <button
                      onClick={(e) => { e.stopPropagation(); handleEject(item.path) }}
                      className={`${ROW_ACTION} ${active ? '' : 'hover:text-fg'}`}
                      data-tip="Eject"
                      aria-label={`Eject ${item.label}`}
                    >
                      <Icon name="eject" className="text-[14px]" />
                    </button>
                  )}
                  {item.emptiable && (
                    <button
                      onClick={(e) => { e.stopPropagation(); setConfirmEmpty(true) }}
                      disabled={!trashFull}
                      className={`${ROW_ACTION_SHOWN} ${active ? 'text-on-accent/70 enabled:hover:text-on-accent disabled:text-on-accent/40' : 'text-fg-secondary enabled:hover:text-fg disabled:text-fg-disabled'}`}
                      data-tip={trashFull ? 'Empty Trash' : 'Trash is empty'}
                      aria-label="Empty Trash"
                    >
                      <Icon name="empty_trash" className="text-[14px]" />
                    </button>
                  )}
                </div>
              )
            })}
          </Group>
        )}

        {hasAnyTags && visibleTags.length > 0 && (
          <Group title="Tags" collapsed={!!collapsed.Tags} onToggle={() => toggle('Tags')}>
            {visibleTags.map(({ name, label, hex }) => {
              const active = parseTagColor(currentPath) === name
              return (
                <div key={name} className={`${ROW} ${active ? ROW_ACTIVE : ROW_IDLE}`}>
                  <button
                    onClick={(e) => navigate(tagPath(name), e)}
                    className="flex flex-1 min-w-0 h-full items-center gap-2 text-left"
                  >
                    {/* The tag's own colour: content, the user's label. A
                        14px dot in the 16px icon slot. */}
                    <span className="w-4 h-4 flex items-center justify-center flex-shrink-0">
                      <span className="w-3.5 h-3.5 rounded-full ring-1 ring-inset ring-line" style={{ backgroundColor: hex }} />
                    </span>
                    <span className="flex-1 truncate">{label}</span>
                    <span className={`tabular-nums ${active ? '' : 'text-fg-tertiary'}`}>{tagCounts[name]}</span>
                  </button>
                </div>
              )
            })}
          </Group>
        )}
      </div>

      <div className="flex-shrink-0 px-2.5 pb-2.5">
        <DiskUsage label="Macintosh HD" path={paths.root} />
      </div>
      {showICloudOff && <ICloudOffModal onClose={() => setShowICloudOff(false)} />}
      {confirmEmpty && (
        <Dialog
          title="Empty the Trash?"
          body="This deletes everything in the Trash for good. You can't undo it."
          onCancel={() => setConfirmEmpty(false)}
          buttons={<>
            <button onClick={() => setConfirmEmpty(false)} className={BUTTON}>Cancel</button>
            <button onClick={emptyTrash} className={DANGER_FILL_BUTTON}>Empty Trash</button>
          </>}
        />
      )}
    </div>
  )
}

/** A place in the sidebar: one 32px row of the list of pages. */
function NavRow({ icon, label, onClick, active }: {
  path?: string; icon: IconName; label: string; onClick: (e: React.MouseEvent) => void; active: boolean
}) {
  return (
    <div className={`${ROW} ${active ? ROW_ACTIVE : ROW_IDLE}`}>
      <button
        onClick={onClick}
        className="flex flex-1 min-w-0 h-full items-center gap-2 text-left"
        aria-current={active ? 'page' : undefined}
      >
        <Icon name={icon} className="text-[16px]" />
        <span className="flex-1 truncate">{label}</span>
      </button>
    </div>
  )
}

/** A group of rows under a fold (Nova › Settings › Folds): the caption is
 *  a button at the Control rank with a 14px chevron, right closed, down
 *  open. */
function Group({ title, collapsed, onToggle, children }: {
  title: string
  collapsed: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <div>
      <button
        onClick={onToggle}
        aria-expanded={!collapsed}
        className="flex h-6 items-center gap-1 px-1 mb-1 text-xs font-medium text-fg-secondary hover:text-fg"
      >
        <Icon name={collapsed ? 'chevron_right' : 'chevron_down'} className="text-[14px]" />
        {title}
      </button>
      {!collapsed && <div className="flex flex-col gap-1">{children}</div>}
    </div>
  )
}
