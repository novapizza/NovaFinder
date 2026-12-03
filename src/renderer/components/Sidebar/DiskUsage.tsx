import { useEffect, useState } from 'react'
import { formatBytesCoarse } from '../../lib/formatters'

type Usage = { total: number; free: number; used: number }

export function DiskUsage({ label = 'Macintosh HD', path = '/' }: { label?: string; path?: string }) {
  const [usage, setUsage] = useState<Usage | null>(null)

  useEffect(() => {
    let cancelled = false
    let id: ReturnType<typeof setInterval> | null = null

    const tick = () => {
      window.fs.diskUsage(path)
        .then((u) => { if (!cancelled) setUsage(u) })
        .catch(() => { if (!cancelled) setUsage(null) })
    }

    // Only poll while the window is visible. When it's hidden/occluded the
    // disk figures aren't on screen, so polling just burns CPU/disk wakeups
    // and battery. Resume (with an immediate refresh) when shown again.
    const start = () => {
      if (id != null) return
      tick()
      id = setInterval(tick, 30_000)
    }
    const stop = () => {
      if (id != null) { clearInterval(id); id = null }
    }
    const onVisibility = () => {
      if (document.hidden) stop()
      else start()
    }

    if (!document.hidden) start()
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelled = true
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [path])

  if (!usage || !usage.total) return null
  const pct = Math.min(100, Math.max(0, (usage.used / usage.total) * 100))

  // A group box (Nova › Settings › Group) holding a meter that copies the
  // slider track: 4px line-strong, the used part in the accent, no knob,
  // no motion.
  return (
    <div className="rounded-lg border border-line px-2.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-fg truncate">{label}</span>
        <span className="text-[10px] font-medium text-fg-secondary tabular-nums flex-shrink-0">{formatBytesCoarse(usage.free)} free</span>
      </div>
      <div className="mt-2 h-1 rounded-full bg-line-strong overflow-hidden">
        <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1.5 text-[10px] font-medium text-fg-secondary tabular-nums">
        {formatBytesCoarse(usage.used)} of {formatBytesCoarse(usage.total)} used
      </div>
    </div>
  )
}
