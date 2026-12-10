import { describe, it, expect, vi, afterEach } from 'vitest'

afterEach(() => { vi.unstubAllGlobals() })

describe('settingsStore load', () => {
  it('fills list column widths an older version did not save', async () => {
    const saved = JSON.stringify({ listColumnWidths: { modified: 170, size: 100, kind: 100 } })
    vi.stubGlobal('localStorage', { getItem: () => saved, setItem: () => {}, removeItem: () => {} })
    vi.resetModules()
    const { useSettingsStore, listGridTemplate } = await import('../../renderer/store/settingsStore')
    const w = useSettingsStore.getState().listColumnWidths
    expect(w).toEqual({ name: 360, modified: 170, size: 100, kind: 100 })
    expect(listGridTemplate(w)).not.toContain('undefined')
  })
})
