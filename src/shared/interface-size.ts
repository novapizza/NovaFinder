// Interface size (Nova › Settings › Interface size): the whole window zooms
// by one of these factors (Electron's setZoomFactor), so every px value in
// the style guide grows by the same amount. The maths the main process needs
// lives here, free of Electron, so it can be tested.

export const INTERFACE_SIZES = [1, 1.1, 1.25, 1.5] as const
export const DEFAULT_INTERFACE_SIZE = 1

/** The saved value if it is one of the steps, else null. */
export function validInterfaceSize(v: unknown): number | null {
  return typeof v === 'number' && (INTERFACE_SIZES as readonly number[]).includes(v) ? v : null
}

/** One step up (+1) or down (-1), stopping at the ends. A value off the
 *  steps starts from 100%. */
export function stepInterfaceSize(z: number, dir: 1 | -1): number {
  const i = (INTERFACE_SIZES as readonly number[]).indexOf(z)
  if (i < 0) return DEFAULT_INTERFACE_SIZE
  return INTERFACE_SIZES[Math.min(INTERFACE_SIZES.length - 1, Math.max(0, i + dir))]
}

/** The traffic lights' native height (they don't zoom) and the top bar's
 *  content height above its 1px edge line (Nova › Window chrome › Top bar). */
const LIGHTS_H = 14
const BAR_CONTENT_H = 52

/** Where the traffic lights go so they stay centred on the zoomed top bar:
 *  (20, 19) at 100%. Centred on the bar's 52px of content, as at 100%;
 *  (53z - 14) / 2 gives 19.5 there, which rounds to 20. */
export function trafficLightPosition(z: number): { x: number; y: number } {
  return { x: Math.round(20 * z), y: Math.round((BAR_CONTENT_H * z - LIGHTS_H) / 2) }
}

type Size = { width: number; height: number }
type Rect = { x: number; y: number; width: number; height: number }

/** The window's minimum size at z, no larger than the display's work area. */
export function minimumSize(base: Size, z: number, workArea: Size): Size {
  return {
    width: Math.min(Math.round(base.width * z), workArea.width),
    height: Math.min(Math.round(base.height * z), workArea.height),
  }
}

/** The window's bounds after its minimum grows: unchanged if it already
 *  fits, otherwise grown to the minimum and moved back inside the work area.
 *  Null when nothing changes. */
export function grownBounds(bounds: Rect, min: Size, workArea: Rect): Rect | null {
  if (bounds.width >= min.width && bounds.height >= min.height) return null
  const width = Math.max(bounds.width, min.width)
  const height = Math.max(bounds.height, min.height)
  const x = Math.max(workArea.x, Math.min(bounds.x, workArea.x + workArea.width - width))
  const y = Math.max(workArea.y, Math.min(bounds.y, workArea.y + workArea.height - height))
  return { x, y, width, height }
}
