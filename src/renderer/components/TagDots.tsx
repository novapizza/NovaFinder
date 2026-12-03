import { fallbackTagHex, type TagColor } from '../store/tagStore'
import { useAllTagDefs } from '../store/settingsStore'

export function TagDots({ colors, size = 8 }: { colors: TagColor[]; size?: number }) {
  const allTagDefs = useAllTagDefs()
  if (!colors.length) return null
  return (
    <span className="inline-flex items-center gap-0.5 flex-shrink-0 align-middle">
      {colors.slice(0, 4).map((c) => {
        const def = allTagDefs.find((t) => t.name === c)
        const bg = def ? def.hex : fallbackTagHex(c)
        return (
          <span
            key={c}
            style={{ backgroundColor: bg, width: size, height: size }}
            className="rounded-full ring-1 ring-inset ring-line"
          />
        )
      })}
    </span>
  )
}
