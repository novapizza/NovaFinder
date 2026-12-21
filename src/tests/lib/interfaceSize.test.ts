import {
  INTERFACE_SIZES, validInterfaceSize, stepInterfaceSize, trafficLightPosition, minimumSize, grownBounds,
} from '../../shared/interface-size'

describe('interface size', () => {
  it('has the four steps', () => {
    expect(INTERFACE_SIZES).toEqual([1, 1.1, 1.25, 1.5])
  })

  it('accepts only a step as a saved value', () => {
    expect(validInterfaceSize(1.25)).toBe(1.25)
    expect(validInterfaceSize(0.9)).toBeNull()
    expect(validInterfaceSize('1.25')).toBeNull()
    expect(validInterfaceSize(undefined)).toBeNull()
  })

  it('steps one at a time and stops at the ends', () => {
    expect(stepInterfaceSize(1, 1)).toBe(1.1)
    expect(stepInterfaceSize(1.25, 1)).toBe(1.5)
    expect(stepInterfaceSize(1.5, 1)).toBe(1.5)
    expect(stepInterfaceSize(1.1, -1)).toBe(1)
    expect(stepInterfaceSize(1, -1)).toBe(1)
    expect(stepInterfaceSize(1.3, 1)).toBe(1)
  })

  it('keeps the 14px traffic lights centred on the 52px of top bar content', () => {
    expect(trafficLightPosition(1)).toEqual({ x: 20, y: 19 })
    for (const z of INTERFACE_SIZES) {
      const { y } = trafficLightPosition(z)
      // Light centre vs bar centre, within half a point (rounding).
      expect(Math.abs(y + 7 - 26 * z)).toBeLessThanOrEqual(0.5)
    }
    expect(INTERFACE_SIZES.map((z) => trafficLightPosition(z))).toEqual([
      { x: 20, y: 19 }, { x: 22, y: 22 }, { x: 25, y: 26 }, { x: 30, y: 32 },
    ])
  })

  it('grows the minimum size by z, up to the work area', () => {
    const base = { width: 800, height: 500 }
    const big = { width: 2000, height: 1200 }
    expect(minimumSize(base, 1, big)).toEqual({ width: 800, height: 500 })
    expect(minimumSize(base, 1.25, big)).toEqual({ width: 1000, height: 625 })
    expect(minimumSize(base, 1.5, big)).toEqual({ width: 1200, height: 750 })
    expect(minimumSize(base, 1.5, { width: 1100, height: 700 })).toEqual({ width: 1100, height: 700 })
  })

  it('grows a window smaller than its minimum, inside the work area, and leaves others alone', () => {
    const work = { x: 0, y: 25, width: 1440, height: 875 }
    expect(grownBounds({ x: 100, y: 100, width: 1280, height: 800 }, { width: 1200, height: 750 }, work)).toBeNull()
    expect(grownBounds({ x: 600, y: 300, width: 800, height: 500 }, { width: 1200, height: 750 }, work))
      .toEqual({ x: 240, y: 150, width: 1200, height: 750 })
  })
})
