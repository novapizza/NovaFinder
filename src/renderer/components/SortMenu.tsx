import { useRef, useState } from 'react'
import { usePaneStore, type SortKey } from '../store/paneStore'
import { Icon } from './Icon'
import { OnStrip } from './OnStrip'
import { Callout } from './Callout'
import { ICON_BUTTON } from './button-classes'
import { MENU_CAPTION, MENU_DIVIDER, MENU_ROW } from './menu-classes'

export const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'kind', label: 'Kind' },
  { key: 'modified', label: 'Date modified' },
  { key: 'created', label: 'Date created' },
  { key: 'size', label: 'Size' },
]

/** The sort button: a framed icon button with the on strip while its menu
 *  callout is open. Picking the current key again flips the direction, as
 *  before. */
export function SortMenu() {
  const [open, setOpen] = useState(false)
  const { activePaneId, panes, setSort } = usePaneStore()
  const pane = panes[activePaneId]
  const btnRef = useRef<HTMLButtonElement>(null)

  function choose(key: SortKey) {
    setSort(activePaneId, key)
    setOpen(false)
  }

  return (
    <>
      <button
        ref={btnRef}
        onClick={() => setOpen((v) => !v)}
        data-tip={open ? undefined : 'Sort'}
        aria-label="Sort"
        aria-expanded={open}
        className={`${ICON_BUTTON} ${open ? 'relative group/on' : ''}`}
      >
        <Icon name="sort" className="text-[16px]" />
        {open && <OnStrip />}
      </button>
      {open && (
        <Callout anchor={btnRef.current} onClose={() => setOpen(false)} width={200}>
          <div className={MENU_CAPTION}>Sort by</div>
          {SORT_OPTIONS.map((opt) => {
            const current = pane.sortKey === opt.key
            return (
              <button key={opt.key} onClick={() => choose(opt.key)} className={MENU_ROW} aria-checked={current} role="menuitemradio">
                <span className="w-4 flex-shrink-0">{current && <Icon name="check" className="text-[16px]" />}</span>
                <span className="flex-1">{opt.label}</span>
                {current && <Icon name={pane.sortDir === 'asc' ? 'up' : 'chevron_down'} className="text-[14px] text-fg-tertiary" />}
              </button>
            )
          })}
          <div className={MENU_DIVIDER} />
          <button onClick={() => choose(pane.sortKey)} className={MENU_ROW}>
            <span className="w-4 flex-shrink-0" />
            {pane.sortDir === 'asc' ? 'Sort descending' : 'Sort ascending'}
          </button>
        </Callout>
      )}
    </>
  )
}
