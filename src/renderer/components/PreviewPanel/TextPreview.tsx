import { useEffect, useState } from 'react'
import { CantPreview } from './PreviewStates'

type Props = { filePath: string }

export function TextPreview({ filePath }: Props) {
  const [text, setText] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setLoading(true)
    window.fs.readTextFile(filePath)
      .then(setText)
      .catch(() => setText(null))
      .finally(() => setLoading(false))
  }, [filePath])

  // A quick read shows nothing while it loads.
  if (loading) return <div className="flex-1" />
  if (text === null) return <CantPreview />

  return (
    // The file's own text: mono, its content size.
    <div className="flex-1 overflow-auto py-1">
      <pre className="text-[12px] text-fg font-mono whitespace-pre-wrap break-words leading-[1.55]">{text}</pre>
    </div>
  )
}
