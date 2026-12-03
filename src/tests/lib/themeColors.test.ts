import { readFileSync } from 'fs'
import { resolve } from 'path'
import { WINDOW_BACKGROUND } from '../../shared/theme-colors'

const css = readFileSync(resolve(__dirname, '../../renderer/index.css'), 'utf8')

// The first value of a role in a block: `@theme {` for dark, `html.light {` for light.
function role(block: string, name: string): string | undefined {
  const start = css.indexOf(block)
  const end = css.indexOf('}', start)
  const m = css.slice(start, end).match(new RegExp(`--color-${name}:\\s*([^;]+);`))
  return m?.[1].trim()
}

describe('theme-colors', () => {
  it('keeps the window background equal to the CSS background role', () => {
    expect(role('@theme {', 'background')).toBe(WINDOW_BACKGROUND.dark)
    expect(role('html.light {', 'background')).toBe(WINDOW_BACKGROUND.light)
  })
})
