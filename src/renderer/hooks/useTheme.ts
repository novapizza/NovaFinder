import { useEffect, useState } from 'react'
import { savedWindowBackground } from './useThemePicks'

export type Theme = 'light' | 'dark'

/** Where the theme is saved. index.html reads it before the first paint. */
export const THEME_KEY = 'nova-theme'

function applyTheme(theme: Theme) {
  const root = document.documentElement
  root.classList.toggle('light', theme === 'light')
  root.classList.remove('dark')
  // The native appearance (traffic lights, menus, scroll bars) and the
  // window background (with the custom base, if any) follow.
  window.fs?.setTheme?.(theme, savedWindowBackground(theme))
}

/** The theme, as `html.light`. There is no System mode (like Lumia): the
 *  first launch takes the Mac's appearance once and saves it (index.html),
 *  and from then on the user's last pick stays. `toggle` flips dark / light
 *  and saves it; every other window follows through the storage event. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.classList.contains('light') ? 'light' : 'dark')

  useEffect(() => { applyTheme(theme) }, [theme])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== THEME_KEY) return
      if (e.newValue === 'light' || e.newValue === 'dark') setTheme(e.newValue)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    try { localStorage.setItem(THEME_KEY, next) } catch { /* the pick still applies to this window */ }
    setTheme(next)
  }

  return { theme, toggle }
}
