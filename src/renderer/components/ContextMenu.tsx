import { useEffect, useMemo, useRef, useState } from 'react'
import { useAllTagDefs } from '../store/settingsStore'
import { Icon, type IconName } from './Icon'
import { MENU_BOX, MENU_DIVIDER, MENU_ROW, MENU_ROW_ACTIVE, MENU_ROW_DANGER } from './menu-classes'

export type MenuIcon =
  | 'open' | 'open-default' | 'reveal' | 'info'
  | 'cut' | 'copy' | 'paste' | 'duplicate' | 'copy-path'
  | 'rename' | 'trash'
  | 'new-folder' | 'new-file' | 'refresh'

export type MenuItem =
  | { label: string; action: () => void; icon?: MenuIcon; shortcut?: string; disabled?: boolean; danger?: boolean; separator?: false }
  | { separator: true }
  | { tagsRow: true; selectedColors: string[]; onToggle: (color: string) => void; closeOnToggle?: boolean }

type Props = {
  x: number
  y: number
  items: MenuItem[]
  onClose: () => void
  boundsRef?: React.RefObject<HTMLElement | null>
}

export function ContextMenu({ x, y, items, onClose, boundsRef }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([])
  const typeRef = useRef<{ buf: string; at: number }>({ buf: '', at: 0 })

  // Indices of items that can be focused/activated by keyboard (real,
  // non-disabled menu entries — separators and the tag row are skipped).
  const focusable = useMemo(
    () =>
      items.reduce<number[]>((acc, item, i) => {
        if ('label' in item && !item.disabled) acc.push(i)
        return acc
      }, []),
    [items],
  )
  const [focused, setFocused] = useState(-1)

  // Focus the menu on open so it captures the keyboard immediately, and
  // highlight the first actionable item for arrow-key / Enter users.
  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
    setFocused(focusable[0] ?? -1)
  }, [focusable])

  useEffect(() => {
    if (focused >= 0) btnRefs.current[focused]?.scrollIntoView({ block: 'nearest' })
  }, [focused])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    window.addEventListener('mousedown', handler)
    return () => window.removeEventListener('mousedown', handler)
  }, [onClose])

  function moveFocus(dir: 1 | -1) {
    if (!focusable.length) return
    const pos = focusable.indexOf(focused)
    const next = pos < 0
      ? (dir === 1 ? 0 : focusable.length - 1)
      : (pos + dir + focusable.length) % focusable.length
    setFocused(focusable[next])
  }

  function onKeyDown(e: React.KeyboardEvent) {
    // Keep keystrokes inside the menu — don't let the file list's global
    // type-ahead / arrow handlers also react while the menu is open.
    e.stopPropagation()
    switch (e.key) {
      case 'Escape': e.preventDefault(); onClose(); return
      case 'ArrowDown': e.preventDefault(); moveFocus(1); return
      case 'ArrowUp': e.preventDefault(); moveFocus(-1); return
      case 'Home': e.preventDefault(); setFocused(focusable[0] ?? -1); return
      case 'End': e.preventDefault(); setFocused(focusable[focusable.length - 1] ?? -1); return
      case 'Enter':
      case ' ': {
        e.preventDefault()
        const item = items[focused]
        if (item && 'label' in item && !item.disabled) { item.action(); onClose() }
        return
      }
    }
    // Type-ahead: jump to the next item whose label starts with the typed key.
    if (e.key.length === 1 && /\S/.test(e.key)) {
      const now = Date.now()
      const fresh = now - typeRef.current.at > 600
      const buf = (fresh ? '' : typeRef.current.buf) + e.key.toLowerCase()
      typeRef.current = { buf, at: now }
      const match = focusable.find((i) => {
        const it = items[i] as Extract<MenuItem, { label: string }>
        return it.label.toLowerCase().startsWith(buf)
      })
      if (match !== undefined) setFocused(match)
    }
  }

  const MENU_W = 240
  const itemCount = items.filter((i) => 'label' in i).length
  const sepCount = items.filter((i) => 'separator' in i && i.separator).length
  const tagRows = items.filter((i) => 'tagsRow' in i).length
  const approxH = itemCount * 28 + sepCount * 9 + tagRows * 40 + 8

  const bounds = boundsRef?.current?.getBoundingClientRect()
  const minX = bounds ? bounds.left + 4 : 4
  const maxX = bounds ? bounds.right - 4 : window.innerWidth - 4
  const minY = bounds ? bounds.top + 4 : 4
  const maxY = bounds ? bounds.bottom - 4 : window.innerHeight - 4

  const left = Math.max(minX, Math.min(x, maxX - MENU_W))
  const top = Math.max(minY, Math.min(y, maxY - approxH))
  const maxHeight = maxY - top

  // Nova › Callouts and menus: the menu box at the pointer, no triangle.
  return (
    <div
      ref={ref}
      style={{ left, top, minWidth: MENU_W, maxHeight }}
      tabIndex={-1}
      role="menu"
      onKeyDown={onKeyDown}
      className={`fixed z-[100] overflow-y-auto outline-none ${MENU_BOX} [-webkit-app-region:no-drag]`}
    >
      {items.map((item, i) => {
        if ('separator' in item && item.separator) {
          return <div key={i} className={MENU_DIVIDER} />
        }
        if ('tagsRow' in item && item.tagsRow) {
          return <TagsRow key={i} selectedColors={item.selectedColors} onToggle={(c) => { item.onToggle(c); if (item.closeOnToggle) onClose() }} />
        }
        const it = item as Extract<MenuItem, { label: string }>
        const isFocused = i === focused
        const look = it.danger
          ? `${MENU_ROW_DANGER} ${isFocused ? 'bg-elevated-hover text-danger-text' : ''}`
          : `${MENU_ROW} ${isFocused ? MENU_ROW_ACTIVE : ''}`
        return (
          <button
            key={i}
            ref={(el) => { btnRefs.current[i] = el }}
            role="menuitem"
            disabled={it.disabled}
            onMouseEnter={() => !it.disabled && setFocused(i)}
            onClick={() => { it.action(); onClose() }}
            className={look}
          >
            {it.icon ? <Icon name={MENU_ICONS[it.icon]} className="text-[16px]" /> : <span className="w-4 flex-shrink-0" />}
            <span className="flex-1 truncate">{it.label}</span>
            {it.shortcut && <span className="ml-3 flex-shrink-0 text-[10px] text-fg-tertiary tabular-nums">{it.shortcut}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** Tag swatches (Nova › Colour swatches): 24px circles, the colour inside
 *  a line edge, the pick a 1.5px accent ring 1px out, gap-1.5. */
function TagsRow({ selectedColors, onToggle }: { selectedColors: string[]; onToggle: (color: string) => void }) {
  const allTagDefs = useAllTagDefs()
  return (
    <div className="flex items-center gap-1.5 flex-wrap px-2.5 py-2">
      {allTagDefs.map((t) => {
        const active = selectedColors.includes(t.name)
        return (
          <button
            key={t.name}
            data-tip={t.label}
            aria-label={t.label}
            aria-pressed={active}
            onClick={(e) => { e.stopPropagation(); onToggle(t.name) }}
            className={`w-6 h-6 rounded-full border border-line bg-clip-padding flex-shrink-0 ${active ? 'outline outline-[1.5px] outline-offset-1 outline-accent' : ''}`}
            style={{ backgroundColor: t.hex }}
          />
        )
      })}
    </div>
  )
}

const MENU_ICONS: Record<MenuIcon, IconName> = {
  'open': 'external',
  'open-default': 'app',
  'reveal': 'folder_open',
  'info': 'info',
  'cut': 'cut',
  'copy': 'copy',
  'paste': 'paste',
  'duplicate': 'duplicate',
  'copy-path': 'link',
  'rename': 'rename',
  'trash': 'trash',
  'new-folder': 'new_folder',
  'new-file': 'new_file',
  'refresh': 'refresh',
}
