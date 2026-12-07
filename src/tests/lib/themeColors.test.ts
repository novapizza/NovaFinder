import { readFileSync } from 'fs'
import { resolve } from 'path'
import {
  WINDOW_BACKGROUND, BANDS, DEFAULTS, NO_PICKS, ACCENT_PRESETS, LIGHT_BASE_PRESETS, DARK_BASE_PRESETS, PICKER_RANGES,
  parseColor, formatColor, clampBase, clampAccent, contrast, deriveRoles, themeCss, windowBackground, fieldToPick,
  pickToField, validPick,
} from '../../shared/theme-colors'

// Custom themes: ported from Lumia's tests/theme-colors.test.ts (2026-12-05)
// for NovaFinder's role set.

const css = readFileSync(resolve(__dirname, '../../renderer/index.css'), 'utf8')

/** --color-* values from index.css: dark = @theme, light = html.light over dark. */
function cssRoles(): Record<'dark' | 'light', Record<string, string>> {
  const block = (start: string) => {
    const i = css.indexOf(start)
    const body = css.slice(css.indexOf('{', i) + 1, css.indexOf('\n}', i))
    const out: Record<string, string> = {}
    for (const m of body.matchAll(/--color-([\w-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim()
    return out
  }
  const dark = block('@theme {')
  return { dark, light: { ...dark, ...block('html.light {') } }
}
const same = (a: string, b: string) => formatColor(parseColor(a)) === formatColor(parseColor(b))
const MODES = ['dark', 'light'] as const
const STATUS = ['danger-text', 'warning-text', 'success-text']

/** A base at each edge of its band, tinted blue at the chroma cap. */
function edgeBases(mode: 'dark' | 'light') {
  const b = BANDS[mode]
  return [b.minL, b.maxL].map(l => clampBase(formatColor({ l, c: BANDS.baseMaxC, h: 250, alpha: 1 }), mode))
}
const baseKey = (mode: 'dark' | 'light') => (mode === 'dark' ? 'darkBase' : 'lightBase')

describe('theme-colors', () => {
  it('keeps DEFAULTS and the window background equal to index.css', () => {
    const roles = cssRoles()
    for (const mode of MODES) {
      for (const [role, value] of Object.entries(DEFAULTS[mode])) expect(`${mode} ${role}: ${value}`).toBe(`${mode} ${role}: ${roles[mode][role]}`)
      expect(WINDOW_BACKGROUND[mode]).toBe(roles[mode].background)
    }
  })

  it('round-trips hex and rgba through OKLCH', () => {
    for (const hex of ['#7440d5', '#131313', '#f5f5f5', '#ffffff', '#000000']) expect(formatColor(parseColor(hex))).toBe(hex)
    expect(formatColor(parseColor('rgba(231, 231, 231, 0.12)'))).toBe('rgba(231, 231, 231, 0.12)')
  })

  it('clamps bases into their band and leaves in-band ones alone', () => {
    const l = parseColor(clampBase('#ffffff', 'dark')).l
    expect(l).toBeLessThanOrEqual(BANDS.dark.maxL + 1e-3)
    const c = parseColor(clampBase('#ff0000', 'light'))
    expect(c.l).toBeGreaterThanOrEqual(BANDS.light.minL - 1e-3)
    expect(c.c).toBeLessThanOrEqual(BANDS.baseMaxC + 1e-3)
    expect(clampBase('#131313', 'dark')).toBe('#131313')
    expect(clampBase('#f5f5f5', 'light')).toBe('#f5f5f5')
    expect(clampAccent('#7440d5')).toBe('#7440d5')
  })

  it('makes no CSS with nothing picked, or with malformed picks', () => {
    expect(themeCss(NO_PICKS)).toBe('')
    for (const bad of ['#fff', '', 'red']) expect(themeCss({ accent: bad, lightBase: bad, darkBase: bad })).toBe('')
    expect(validPick('#ABCDEF')).toBe('#abcdef')
    expect(validPick(42)).toBeNull()
  })

  it('reproduces the defaults when the defaults are picked', () => {
    for (const mode of MODES) {
      const base = mode === 'dark' ? '#131313' : '#f5f5f5'
      const r = deriveRoles({ ...NO_PICKS, accent: '#7440d5', [baseKey(mode)]: base }, mode)
      expect(Object.keys(r).length).toBe(Object.keys(DEFAULTS[mode]).length)
      for (const [k, v] of Object.entries(r)) expect(same(v, DEFAULTS[mode][k]), `${mode} ${k}: ${v}`).toBe(true)
    }
  })

  it('keeps the light base out of dark mode', () => {
    expect(deriveRoles({ ...NO_PICKS, lightBase: '#e8eefa' }, 'dark')).toEqual({})
    expect(windowBackground('dark', { ...NO_PICKS, lightBase: '#e8eefa' })).toBe(WINDOW_BACKGROUND.dark)
    expect(windowBackground('dark', { ...NO_PICKS, darkBase: '#131926' })).not.toBe(WINDOW_BACKGROUND.dark)
  })

  it('gives every accent white text', () => {
    for (const pick of ['#7440d5', ...ACCENT_PRESETS, '#ffff00', '#00ff00', '#ffffff', '#808080']) {
      const r = deriveRoles({ ...NO_PICKS, accent: pick }, 'dark')
      expect(r['on-accent'], `${pick} -> ${r.accent}`).toBe('#ffffff')
    }
  })

  it('keeps text and status colours readable at the band edges', () => {
    const roles = cssRoles()
    for (const mode of MODES) {
      for (const base of edgeBases(mode)) {
        const r = deriveRoles({ ...NO_PICKS, [baseKey(mode)]: base }, mode)
        expect(contrast(r.fg, r.background)).toBeGreaterThanOrEqual(7)
        expect(contrast(r['fg-secondary'], r.toolbar)).toBeGreaterThanOrEqual(4.5)
        for (const status of STATUS) for (const ground of ['toolbar', 'elevated', 'content']) {
          expect(contrast(roles[mode][status], r[ground]), `${mode} ${base} ${status} on ${ground}`).toBeGreaterThanOrEqual(3)
        }
        expect(r.elevated).not.toBe(r.toolbar)
        expect(r['elevated-hover']).not.toBe(r.elevated)
      }
    }
  })

  it('keeps every preset inside its band', () => {
    for (const p of ACCENT_PRESETS) expect(clampAccent(p)).toBe(p)
    for (const p of LIGHT_BASE_PRESETS) expect(clampBase(p, 'light')).toBe(p)
    for (const p of DARK_BASE_PRESETS) expect(clampBase(p, 'dark')).toBe(p)
  })

  it('offers only valid picks in the Custom picker', () => {
    const clampOf = { accent: clampAccent, light: (h: string) => clampBase(h, 'light'), dark: (h: string) => clampBase(h, 'dark') }
    for (const kind of ['accent', 'light', 'dark'] as const) {
      for (const h of [0, 155, 250]) for (const x of [0, 0.5, 1]) for (const y of [0, 0.5, 1]) {
        const hex = fieldToPick(kind, x, y, h)
        expect(clampOf[kind](hex)).toBe(hex)
      }
    }
    for (const kind of ['light', 'dark'] as const) {
      const p = pickToField(kind, fieldToPick(kind, 0.6, 0.3, 155))
      expect(Math.abs(p.x - 0.6) < 0.08 && Math.abs(p.y - 0.3) < 0.08 && Math.abs(p.h - 155) < 6).toBe(true)
    }
    expect(PICKER_RANGES.dark.maxC).toBeLessThanOrEqual(BANDS.baseMaxC)
  })
})
