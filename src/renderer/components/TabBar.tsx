import { usePaneStore, type PaneId } from '../store/paneStore'
import { RECENTS_PATH } from '../store/recentsStore'
import { Icon } from './Icon'
import { OnStrip } from './OnStrip'
import { ICON_BUTTON } from './button-classes'

type Props = { paneId: PaneId }

/** Tabs as framed buttons, like Lumia's (Jasper, 2026-12-03): BUTTON's
 *  look (32px, elevated, line edge, grey label that turns fg under the
 *  pointer), the current tab marked with the on strip (OnStrip) and an fg
 *  label. The bar is a bar like the top bar: toolbar fill, p-2.5, a line
 *  edge under it, controls gap-3 apart (Nova › Spacing, related). A tab is
 *  a div, not a button, since it holds its own close button. */
const TAB =
  'group/on relative h-8 max-w-[220px] pl-2.5 pr-1 inline-flex items-center gap-1.5 rounded-lg bg-elevated border border-line text-xs font-medium flex-shrink-0 whitespace-nowrap cursor-default hover:bg-elevated-hover hover:text-fg'

export function TabBar({ paneId }: Props) {
  const tabs = usePaneStore((s) => s.tabs[paneId])
  const activeId = usePaneStore((s) => s.activeTabId[paneId])
  const switchTab = usePaneStore((s) => s.switchTab)
  const closeTab = usePaneStore((s) => s.closeTab)
  const newTab = usePaneStore((s) => s.newTab)

  function tabLabel(path: string): string {
    if (path === RECENTS_PATH) return 'Recents'
    if (path === '/' || !path) return '/'
    if (path.endsWith('/.Trash')) return 'Trash'
    const seg = path.split('/').filter(Boolean).pop()
    return seg ?? path
  }

  return (
    <div role="tablist" className="flex items-center gap-3 p-2.5 bg-toolbar edge-b flex-shrink-0 overflow-x-auto overflow-y-hidden">
      {tabs.map((t) => {
        const active = t.id === activeId
        const label = tabLabel(t.path)
        return (
          <div
            key={t.id}
            role="tab"
            tabIndex={0}
            aria-selected={active}
            onClick={() => switchTab(paneId, t.id)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); switchTab(paneId, t.id) } }}
            className={`${TAB} ${active ? 'text-fg' : 'text-fg-secondary'}`}
          >
            <span className="truncate">{label}</span>
            <button
              onClick={(e) => { e.stopPropagation(); closeTab(paneId, t.id) }}
              data-tip="Close tab (⌘W)"
              aria-label={`Close ${label}`}
              className={`w-5 h-5 inline-flex items-center justify-center rounded-md text-fg-secondary hover:text-fg flex-shrink-0 ${active ? '' : 'invisible group-hover/on:visible'}`}
            >
              <Icon name="close" className="text-[14px]" />
            </button>
            {active && <OnStrip />}
          </div>
        )
      })}
      <button
        onClick={() => newTab(paneId)}
        data-tip="New tab (⌘T)"
        aria-label="New tab"
        className={ICON_BUTTON}
      >
        <Icon name="plus" className="text-[16px]" />
      </button>
    </div>
  )
}
