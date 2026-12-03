import { Icon, type IconName } from '../Icon'

/* The preview panel's states, Nova's empty-state layout: a bare 24px icon
   in fg-tertiary, 8px above its message at the Caption rank, centred in the
   area. A real wait (a PDF rendering, a preview's code loading) shows the
   grey spinner with its label; a quick read shows nothing. */

export function PreviewState({ icon, spin, children }: { icon: IconName; spin?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-2 p-4 text-center">
      <Icon name={icon} className={`text-[24px] text-fg-tertiary ${spin ? 'animate-spin' : ''}`} />
      <span className="text-xs font-medium text-fg-secondary">{children}</span>
    </div>
  )
}

export function PreviewWait() {
  return <PreviewState icon="spinner" spin>Loading preview…</PreviewState>
}

export function CantPreview() {
  return <PreviewState icon="file">Can't preview this file</PreviewState>
}
