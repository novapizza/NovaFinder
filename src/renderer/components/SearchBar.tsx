import { formatAccel } from '../../shared/commands'
import { useEffect, useRef, useState } from 'react'
import { useSearchStore, type SearchMode } from '../store/searchStore'
import { usePaneStore } from '../store/paneStore'
import { smartFolderPath, useSmartFoldersStore } from '../store/smartFoldersStore'
import { prompt } from '../store/promptStore'
import { useSearchHistoryStore } from '../store/searchHistoryStore'
import { Icon, type IconName } from './Icon'
import { Callout } from './Callout'
import { MENU_CAPTION, MENU_DIVIDER, MENU_ROW, MENU_ROW_ACTIVE } from './menu-classes'

/** The search's width closed (a 32px button). The top bar's fold counts
 *  on it; open (w-48), the extra room comes out of the path field. */
export const SEARCH_CLOSED_W = 32

const SIZE_KEYWORDS = [
  { key: 'tiny',   label: 'Tiny',   desc: 'Up to 16 KB' },
  { key: 'small',  label: 'Small',  desc: '16 KB to 1 MB' },
  { key: 'medium', label: 'Medium', desc: '1 MB to 128 MB' },
  { key: 'large',  label: 'Large',  desc: '128 MB to 1 GB' },
  { key: 'huge',   label: 'Huge',   desc: 'Over 1 GB' },
]

type Mode = Exclude<SearchMode, null>

/** The search types, each with a typed prefix (Jasper, 2026-12-03). */
const MODES: { key: Mode; label: string; icon: IconName }[] = [
  { key: 'name', label: 'Name', icon: 'file' },
  { key: 'content', label: 'Content', icon: 'text' },
  { key: 'kind', label: 'Kind', icon: 'tag' },
  { key: 'size', label: 'Size', icon: 'number' },
]

/** Splits what's typed into a search type and its term: "kind:png" is a
 *  kind search for "png". Without a prefix it's a name search. */
export function parseQuery(q: string): { mode: Mode; term: string; prefixed: boolean } {
  const m = q.match(/^(name|content|kind|size):\s*/i)
  if (!m) return { mode: 'name', term: q.trim(), prefixed: false }
  return { mode: m[1].toLowerCase() as Mode, term: q.slice(m[0].length).trim(), prefixed: true }
}

/** The text to put in the field for a type and term (names need no prefix). */
function withPrefix(mode: Mode, term: string): string {
  return mode === 'name' ? term : `${mode}:${term}`
}

export function SearchBar() {
  const { query, setQuery, setMode, clear, setResults, setSearching, focusTrigger, fieldOpen, setFieldOpen, exitSearch } = useSearchStore()
  const { activePaneId, panes, navigateTo } = usePaneStore()
  const addSmart = useSmartFoldersStore((s) => s.add)
  const history = useSearchHistoryStore((s) => s.items)
  const addHistory = useSearchHistoryStore((s) => s.add)
  const clearHistory = useSearchHistoryStore((s) => s.clear)
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // The field rests as a search button and only opens when it's pressed
  // (or ⌘F) (Jasper, 2026-12-02). With a search running it stays open; left
  // empty and unfocused it folds back.
  const shown = fieldOpen || query.length > 0
  useEffect(() => {
    if (!query && document.activeElement !== inputRef.current) setFieldOpen(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  useEffect(() => {
    if (focusTrigger === 0) return
    inputRef.current?.focus()
    inputRef.current?.select()
    setOpen(true)
  }, [focusTrigger])

  // Run the search whenever the query or the folder changes. The type comes
  // from the query's prefix (parseQuery).
  useEffect(() => {
    const scope = panes[activePaneId].path
    let cancelled = false
    const { mode: m, term } = parseQuery(query)
    const sizeKey = m === 'size' ? SIZE_KEYWORDS.find((k) => k.key === term.toLowerCase())?.key : undefined
    // Nothing to search yet (an empty term, or a size that isn't one of
    // the five words).
    if (!term || (m === 'size' && !sizeKey)) {
      setResults('', [])
      setSearching(false)
      return
    }
    setSearching(true)
    const t = setTimeout(() => {
      window.fs.searchRecursive(scope, sizeKey ?? term, m)
        .then((r) => { if (!cancelled) setResults(scope, r) })
        .catch(() => { if (!cancelled) setResults(scope, []) })
        .finally(() => { if (!cancelled) setSearching(false) })
    }, 200)
    return () => { cancelled = true; clearTimeout(t) }
  }, [query, panes[activePaneId].path])

  // The store's mode follows the prefix, for the file list's "searching"
  // state; parseQuery stays the source of truth.
  function handleChange(val: string) {
    setQuery(val)
    setMode(val ? parseQuery(val).mode : null)
    setOpen(true)
  }

  // Pick a type from the menu: its prefix goes in front of what's typed and
  // the field keeps focus, so the term can follow (Jasper, 2026-12-03).
  function pickType(m: Mode) {
    const { term } = parseQuery(query)
    handleChange(m === 'name' && !term ? 'name:' : withPrefix(m, term))
    inputRef.current?.focus()
  }

  function apply(kw: string) {
    handleChange(`size:${kw}`)
    addHistory({ query: kw, mode: 'size' })
    setOpen(false)
    inputRef.current?.blur()
  }

  // Run the term as this type and close the menu.
  function applyMode(m: Mode) {
    const { term } = parseQuery(query)
    handleChange(withPrefix(m, term))
    if (term) addHistory({ query: term, mode: m })
    setOpen(false)
    inputRef.current?.blur()
  }

  // Re-run a saved search from the history. Older entries may hold the
  // prefix in the query already ("size:large").
  function applyHistory(item: { query: string; mode: Mode }) {
    handleChange(parseQuery(item.query).prefixed ? item.query : withPrefix(item.mode, item.query))
    setOpen(false)
    inputRef.current?.blur()
  }

  // × or Esc: clears the search and folds the field back.
  function onClear() {
    exitSearch()
    setOpen(false)
    inputRef.current?.blur()
  }

  async function saveSmartFolder() {
    const scope = panes[activePaneId].path
    const { mode: effectiveMode, term } = parseQuery(query)
    const queryValue = effectiveMode === 'size' ? term.toLowerCase() : term
    if (!queryValue) return
    const defaultName = `${effectiveMode}: ${queryValue}`
    setOpen(false)
    // window.prompt is unreliable in Electron — silently returns null in many
    // versions — so we use the app's PromptModal.
    const name = await prompt({
      title: 'Save as smart folder',
      message: 'Name this search. It shows up in the sidebar.',
      defaultValue: defaultName,
      confirmLabel: 'Save',
    })
    if (!name) return
    const folder = addSmart({ name, scope, mode: effectiveMode, query: queryValue })
    clear()
    navigateTo(activePaneId, smartFolderPath(folder.id))
  }

  const q = query.trim()
  const [unfolded, setUnfolded] = useState(false)
  useEffect(() => {
    if (!shown) setUnfolded(false)
    else if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setUnfolded(true)
  }, [shown])
  const parsed = parseQuery(query)
  const isSizeMode = parsed.mode === 'size'
  const sizeTyped = isSizeMode ? parsed.term.toLowerCase() : ''
  const visibleSizes = SIZE_KEYWORDS.filter((s) => s.key.startsWith(sizeTyped))
  const sizeComplete = !!SIZE_KEYWORDS.find((s) => s.key === sizeTyped)
  // Nothing typed, or only a prefix: the menu offers the search types
  // (Jasper, 2026-12-03), with recent searches under them when empty.
  const showTypes = !parsed.term && !isSizeMode
  // Callouts wait until the field has finished sliding open, so they centre
  // on the whole field instead of where the 32px button was (Jasper,
  // 2026-12-03). With reduced motion there's no slide to wait for.
  const showDropdown = open && unfolded
  const modeLabel: Record<string, string> = { name: 'Name', content: 'Content', kind: 'Kind', size: 'Size' }

  return (
    // Closed: a 32px framed search button. Open: Nova's search field, which
    // slides to 192px (200ms on its width, off under reduced motion; Nova ›
    // Motion), its 16px icon 7px in and a bare × that clears it. Lumia's
    // wallpaper search, same build. Suggestions and recent searches open in
    // a menu callout under it.
    <div
      ref={wrapRef}
      data-search
      onTransitionEnd={(e) => { if (e.target === e.currentTarget && e.propertyName === 'width') setUnfolded(shown) }}
      className={`relative h-8 flex-shrink-0 overflow-hidden rounded-lg border bg-elevated transition-[width] duration-200 ease-out motion-reduce:transition-none ${
        shown ? 'w-48 border-line focus-within:border-accent' : 'w-8 border-line'
      }`}
    >
      {shown ? (
        <>
          <Icon name="search" className="absolute left-[7px] top-1/2 -translate-y-1/2 text-[16px] text-fg-tertiary pointer-events-none" />
          <input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(e) => handleChange(e.target.value)}
            onFocus={() => setOpen(true)}
            onBlur={(e) => {
              // A click in the callout keeps it; anywhere else, an empty
              // field folds back.
              if ((e.relatedTarget as Element | null)?.closest?.('[data-search-callout]')) return
              if (!query) setFieldOpen(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { e.stopPropagation(); onClear() }
              if (e.key === 'Enter') {
                if (isSizeMode && visibleSizes.length === 1) {
                  apply(visibleSizes[0].key)
                } else if (!isSizeMode && parsed.term) {
                  applyMode(parsed.mode)
                }
              }
            }}
            placeholder="Search"
            aria-label="Search"
            className={`h-full w-full pl-[30px] ${query ? 'pr-7' : 'pr-2'} bg-transparent text-xs font-medium text-fg placeholder:text-fg-tertiary outline-none focus-visible:outline-none`}
          />
          {query && (
            <button
              onClick={onClear}
              data-tip="Clear"
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 inline-flex items-center justify-center rounded-md text-fg-secondary hover:text-fg"
            >
              <Icon name="close" className="text-[14px]" />
            </button>
          )}
        </>
      ) : (
        <button
          type="button"
          onClick={() => setFieldOpen(true)}
          data-tip={`Search (${formatAccel('Cmd+F')})`}
          aria-label="Search"
          className="absolute inset-0 inline-flex items-center justify-center text-fg-secondary hover:bg-elevated-hover hover:text-fg"
        >
          <Icon name="search" className="text-[16px]" />
        </button>
      )}

      {shown && showDropdown && (
        <Callout anchor={wrapRef.current} onClose={() => setOpen(false)} width={isSizeMode ? 280 : 260}>
          <div data-search-callout>
            {showTypes ? (
              <>
                <div className={MENU_CAPTION}>Search by</div>
                {MODES.map((m) => (
                  <Row key={m.key} icon={m.icon} onClick={() => pickType(m.key)} current={parsed.prefixed && parsed.mode === m.key} meta={`${m.key}:`}>
                    {m.label}
                  </Row>
                ))}
                {!q && history.length > 0 && (
                  <>
                    <div className={MENU_DIVIDER} />
                    <div className={`${MENU_CAPTION} justify-between`}>
                      <span>Recent searches</span>
                      <button onClick={clearHistory} className="text-fg-secondary hover:text-fg">Clear</button>
                    </div>
                    {history.map((item, i) => (
                      // The term as the row's label, the type in the meta
                      // slot on the right, like the size rows (Jasper,
                      // 2026-12-03).
                      <Row key={`${item.mode}:${item.query}:${i}`} onClick={() => applyHistory(item)} meta={modeLabel[item.mode] ?? item.mode}>
                        {parseQuery(item.query).prefixed ? parseQuery(item.query).term : item.query}
                      </Row>
                    ))}
                  </>
                )}
              </>
            ) : isSizeMode ? (
              <>
                <div className={MENU_CAPTION}>Filter by size</div>
                {visibleSizes.length > 0 ? visibleSizes.map((s) => (
                  <Row key={s.key} onClick={() => apply(s.key)} current={sizeComplete && sizeTyped === s.key} meta={s.desc}>
                    size:<span className="text-fg">{s.key}</span>
                  </Row>
                )) : (
                  <div className="px-2.5 py-1.5 text-[10px] font-medium text-fg-secondary">Try tiny, small, medium, large or huge</div>
                )}
                {sizeComplete && (
                  <>
                    <div className={MENU_DIVIDER} />
                    <Row icon="smart_folder" onClick={saveSmartFolder}>Save as smart folder…</Row>
                  </>
                )}
              </>
            ) : (
              <>
                <div className={MENU_CAPTION}>Search for</div>
                <Row icon="file" onClick={() => applyMode('name')} current={parsed.mode === 'name'} meta="name:">
                  Name contains <Quoted>{parsed.term}</Quoted>
                </Row>
                <Row icon="text" onClick={() => applyMode('content')} current={parsed.mode === 'content'} meta="content:">
                  Content contains <Quoted>{parsed.term}</Quoted>
                </Row>
                <Row icon="tag" onClick={() => applyMode('kind')} current={parsed.mode === 'kind'} meta="kind:">
                  Kind is <Quoted>{parsed.term}</Quoted>
                </Row>
                <div className="px-2.5 pt-1 pb-1.5 text-[10px] font-medium text-fg-secondary whitespace-normal">
                  Both words: <Code>foo bar</Code>. Either: <Code>foo OR bar</Code>. Leave out: <Code>-foo</Code>. Regex: <Code>/regex/i</Code>.
                </div>
                <div className={MENU_DIVIDER} />
                <Row icon="number" onClick={() => pickType('size')} meta="size:">
                  Filter by size…
                </Row>
                <Row icon="smart_folder" onClick={saveSmartFolder}>Save as smart folder…</Row>
              </>
            )}
          </div>
        </Callout>
      )}
    </div>
  )
}

/** A menu row; `current` marks the mode in use with a check. */
function Row({ children, onClick, current, icon, meta }: {
  children: React.ReactNode; onClick: () => void; current?: boolean; icon?: IconName; meta?: string
}) {
  return (
    <button onClick={onClick} className={`${MENU_ROW} ${current ? MENU_ROW_ACTIVE : ''}`}>
      {icon && <Icon name={icon} className="text-[16px]" />}
      <span className="flex-1 min-w-0 truncate">{children}</span>
      {meta && <span className="text-[10px] text-fg-tertiary">{meta}</span>}
      {current && <Icon name="check" className="text-[16px]" />}
    </button>
  )
}

function Quoted({ children }: { children: React.ReactNode }) {
  return <span className="text-fg">"{children}"</span>
}

function Code({ children }: { children: React.ReactNode }) {
  return <span className="text-fg">{children}</span>
}
