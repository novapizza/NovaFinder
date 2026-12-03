import { useEffect, useState } from 'react'
import { CantPreview } from './PreviewStates'

type Props = { filePath: string; ext: string }

/** The frame for an HTML fragment (a file with no <html> of its own), in
 *  the app's current roles. An iframe can't see the app's CSS variables, so
 *  the values are read at render time (Nova › Colour: code that draws
 *  outside CSS reads the roles at runtime). Mirrors .md-body in index.css. */
function iframeStyles(): string {
  const css = getComputedStyle(document.documentElement)
  const v = (name: string) => css.getPropertyValue(`--color-${name}`).trim()
  return `
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
      font-size: 13px;
      line-height: 1.7;
      color: ${v('fg')};
      background: transparent;
      padding: 4px 4px 16px;
    }
    h1, h2, h3, h4, h5, h6 { color: ${v('fg')}; font-weight: 600; margin: 1.2em 0 0.5em; line-height: 1.3; }
    h1 { font-size: 1.5em; border-bottom: 1px solid ${v('line')}; padding-bottom: 0.3em; }
    h2 { font-size: 1.25em; border-bottom: 1px solid ${v('line-subtle')}; padding-bottom: 0.2em; }
    h3 { font-size: 1.1em; }
    p  { margin: 0.7em 0; }
    a  { color: ${v('fg')}; text-decoration: underline; text-decoration-color: ${v('line-strong')}; }
    a:hover { text-decoration-color: ${v('fg')}; }
    code { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 0.85em; background: ${v('elevated')}; padding: 0.15em 0.4em; border-radius: 4px; }
    pre { background: ${v('elevated')}; border: 1px solid ${v('line')}; border-radius: 8px; padding: 12px 14px; overflow-x: auto; margin: 0.8em 0; }
    pre code { background: none; padding: 0; }
    blockquote { border-left: 3px solid ${v('line-strong')}; margin: 0.8em 0; padding: 0.4em 0.8em; color: ${v('fg-secondary')}; }
    ul, ol { padding-left: 1.5em; margin: 0.6em 0; }
    li { margin: 0.25em 0; }
    hr { border: none; border-top: 1px solid ${v('line')}; margin: 1.2em 0; }
    table { border-collapse: collapse; width: 100%; margin: 0.8em 0; }
    th, td { border: 1px solid ${v('line')}; padding: 6px 10px; text-align: left; }
    th { background: ${v('toolbar')}; font-weight: 600; }
    img { max-width: 100%; border-radius: 6px; }
  </style>
`
}

export function HtmlPreview({ filePath }: Props) {
  const [srcDoc, setSrcDoc] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  // Theme changes (html.light) redraw a fragment's frame in the new roles.
  const [themeTick, setThemeTick] = useState(0)
  useEffect(() => {
    const mo = new MutationObserver(() => setThemeTick((n) => n + 1))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => mo.disconnect()
  }, [])

  useEffect(() => {
    setLoading(true)
    window.fs.readTextFile(filePath)
      .then((text) => {
        if (!text) { setSrcDoc(''); return }
        const hasHtmlTag = /<html/i.test(text)
        setSrcDoc(hasHtmlTag ? text : `<html><head>${iframeStyles()}</head><body>${text}</body></html>`)
      })
      .catch(() => setSrcDoc(null))
      .finally(() => setLoading(false))
  }, [filePath, themeTick])

  // A quick read shows nothing while it loads.
  if (loading && srcDoc === null) return <div className="flex-1" />
  if (srcDoc === null) return <CantPreview />

  return (
    <iframe
      srcDoc={srcDoc}
      sandbox="allow-same-origin"
      className="flex-1 w-full border-none bg-transparent"
      style={{ minHeight: 0 }}
    />
  )
}
