// Colour values the main process needs (Nova › Window chrome › Shared copy
// of values). The `background` role, held equal to src/renderer/index.css by
// src/tests/lib/themeColors.test.ts.
export type Theme = 'light' | 'dark'

export const WINDOW_BACKGROUND: Record<Theme, string> = {
  dark: '#131313',
  light: '#f5f5f5',
}
