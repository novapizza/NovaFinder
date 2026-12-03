import { create } from 'zustand'
import type { FileEntry } from '../components/FileList/useDirectory'

export type SearchMode = 'name' | 'content' | 'kind' | 'size' | null

type State = {
  query: string
  mode: SearchMode
  scope: string | null
  results: FileEntry[]
  searching: boolean
  focusTrigger: number
  /** The top bar's search field is open (it rests as a search button). */
  fieldOpen: boolean
  setQuery: (q: string) => void
  setMode: (m: SearchMode) => void
  setResults: (scope: string, results: FileEntry[]) => void
  setSearching: (v: boolean) => void
  clear: () => void
  focusSearch: () => void
  setFieldOpen: (v: boolean) => void
  /** Clears the search and folds the field back (Esc, ×, a click on the
   *  top bar). */
  exitSearch: () => void
}

export const useSearchStore = create<State>((set) => ({
  query: '',
  mode: null,
  scope: null,
  results: [],
  searching: false,
  focusTrigger: 0,
  fieldOpen: false,
  setQuery: (q) => set({ query: q }),
  setMode: (m) => set({ mode: m }),
  setResults: (scope, results) => set({ scope, results }),
  setSearching: (v) => set({ searching: v }),
  clear: () => set({ query: '', mode: null, scope: null, results: [], searching: false }),
  // ⌘F counts as pressing the search button: it opens the field.
  focusSearch: () => set((s) => ({ focusTrigger: s.focusTrigger + 1, fieldOpen: true })),
  setFieldOpen: (v) => set({ fieldOpen: v }),
  exitSearch: () => set({ query: '', mode: null, scope: null, results: [], searching: false, fieldOpen: false }),
}))
