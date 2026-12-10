import { describe, it, expect } from 'vitest'
import { dateGroupLabel, groupByDate } from '../../renderer/lib/dateGroups'
import type { FileEntry } from '../../renderer/components/FileList/useDirectory'

// Wednesday 10 December 2026, 15:00 local time.
const now = new Date(2026, 11, 10, 15, 0, 0)
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime()

describe('dateGroupLabel', () => {
  it('puts today and future dates in Today', () => {
    expect(dateGroupLabel(at(2026, 11, 10, 0), now)).toBe('Today')
    expect(dateGroupLabel(at(2026, 11, 12), now)).toBe('Today')
  })
  it('splits recent days like Finder', () => {
    expect(dateGroupLabel(at(2026, 11, 9, 23), now)).toBe('Yesterday')
    expect(dateGroupLabel(at(2026, 11, 8), now)).toBe('Previous 7 Days')
    expect(dateGroupLabel(at(2026, 11, 3), now)).toBe('Previous 7 Days')
    expect(dateGroupLabel(at(2026, 11, 2), now)).toBe('Previous 30 Days')
    expect(dateGroupLabel(at(2026, 10, 10), now)).toBe('Previous 30 Days')
  })
  it('names earlier months of this year, then years', () => {
    expect(dateGroupLabel(at(2026, 10, 9), now)).toBe('November')
    expect(dateGroupLabel(at(2026, 0, 1), now)).toBe('January')
    expect(dateGroupLabel(at(2025, 11, 31), now)).toBe('2025')
  })
})

describe('groupByDate', () => {
  const entry = (name: string, modified: number): FileEntry =>
    ({ name, path: `/x/${name}`, modified, created: modified, isDirectory: false, size: 0, ext: '' }) as FileEntry
  it('keeps the sorted order and makes runs', () => {
    const groups = groupByDate([
      entry('a', at(2026, 11, 10)),
      entry('b', at(2026, 11, 10, 9)),
      entry('c', at(2026, 11, 9)),
      entry('d', at(2024, 4, 1)),
    ], 'modified', now)
    expect(groups.map((g) => [g.label, g.entries.map((e) => e.name)])).toEqual([
      ['Today', ['a', 'b']],
      ['Yesterday', ['c']],
      ['2024', ['d']],
    ])
  })
})
