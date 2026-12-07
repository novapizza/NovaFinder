import { lazy, Suspense } from 'react'
import { isImageExt, isVideoExt, isPdfExt, isHtmlPreviewExt, isTextExt } from '../../lib/fileIcons'
import { ImagePreview } from './ImagePreview'
import { VideoPreview } from './VideoPreview'
import { TextPreview } from './TextPreview'
import { ZipPreview } from './ZipPreview'
import { MetaInfo } from './MetaInfo'
import { PreviewState, PreviewWait, CantPreview } from './PreviewStates'

const ARCHIVE_EXTS = new Set(['zip', 'jar', 'war', 'apk', 'ipa'])

// Heavy preview deps (pdfjs-dist ~37MB, marked, react-markdown, mermaid) load only when first used.
const PdfPreview = lazy(() => import('./PdfPreview').then((m) => ({ default: m.PdfPreview })))
const HtmlPreview = lazy(() => import('./HtmlPreview').then((m) => ({ default: m.HtmlPreview })))
const MarkdownPreview = lazy(() => import('./MarkdownPreview').then((m) => ({ default: m.MarkdownPreview })))

type Props = {
  filePath: string | null
  ext: string
}

export function PreviewPanel({ filePath, ext }: Props) {
  const isArchive = ARCHIVE_EXTS.has(ext.toLowerCase())
  if (!filePath) {
    return (
      <div className="h-full flex flex-col bg-toolbar">
        <PreviewState icon="file">Nothing selected</PreviewState>
      </div>
    )
  }

  return (
    // A docked side panel on the toolbar layer, 10px in like a bar.
    <div className="h-full flex flex-col overflow-hidden bg-toolbar px-2.5 pt-2.5">
      {isImageExt(ext) && <ImagePreview filePath={filePath} />}
      {isVideoExt(ext) && <VideoPreview filePath={filePath} />}
      {isPdfExt(ext) && (
        <Suspense fallback={<PreviewWait />}>
          <PdfPreview filePath={filePath} />
        </Suspense>
      )}
      {ext.toLowerCase() === 'md' && (
        <Suspense fallback={<PreviewWait />}>
          <MarkdownPreview filePath={filePath} />
        </Suspense>
      )}
      {(ext.toLowerCase() === 'html' || ext.toLowerCase() === 'htm') && (
        <Suspense fallback={<PreviewWait />}>
          <HtmlPreview filePath={filePath} ext={ext} />
        </Suspense>
      )}
      {isArchive && <ZipPreview filePath={filePath} />}
      {isTextExt(ext) && !isImageExt(ext) && !isVideoExt(ext) && !isPdfExt(ext) && !isHtmlPreviewExt(ext) && !isArchive && (
        <TextPreview filePath={filePath} />
      )}
      {!isImageExt(ext) && !isVideoExt(ext) && !isPdfExt(ext) && !isHtmlPreviewExt(ext) && !isTextExt(ext) && !isArchive && (
        <CantPreview />
      )}
      <MetaInfo filePath={filePath} />
    </div>
  )
}
