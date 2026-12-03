import { useEffect, useRef, useState } from 'react'
import { ToastBox, ToastSlot, TOAST_ACTION, useLeaving } from './Toast'
import type { IconName } from './Icon'
import type { ToastKind } from '../lib/toast'

type UpdateState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'available'; version: string }
  | { status: 'not-available' }
  | { status: 'downloading'; percent: number }
  | { status: 'downloaded'; version: string }
  | { status: 'error'; message: string }

const TRANSIENT_MS = 4000

export function UpdateNotification() {
  const [state, setState] = useState<UpdateState>({ status: 'idle' })
  const manualRef = useRef(false)
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function clearTimer() {
    if (dismissTimer.current !== null) {
      clearTimeout(dismissTimer.current)
      dismissTimer.current = null
    }
  }

  function scheduleTransientDismiss() {
    clearTimer()
    dismissTimer.current = setTimeout(() => {
      setState({ status: 'idle' })
      manualRef.current = false
    }, TRANSIENT_MS)
  }

  useEffect(() => {
    const offCheck = window.fs.onCheckUpdate(() => {
      manualRef.current = true
      window.update.check()
    })

    const offStatus = window.update.onStatus((payload) => {
      const { status } = payload

      if (status === 'downloaded') {
        clearTimer()
        setState({ status: 'downloaded', version: payload['version'] as string })
        manualRef.current = false
        return
      }

      if (!manualRef.current) return

      if (status === 'checking') {
        setState({ status: 'checking' })
        scheduleTransientDismiss()
      } else if (status === 'available') {
        setState({ status: 'available', version: payload['version'] as string })
        scheduleTransientDismiss()
      } else if (status === 'not-available') {
        setState({ status: 'not-available' })
        scheduleTransientDismiss()
      } else if (status === 'downloading') {
        clearTimer()
        setState({ status: 'downloading', percent: payload['percent'] as number })
      } else if (status === 'error') {
        setState({ status: 'error', message: payload['message'] as string })
        scheduleTransientDismiss()
      }
    })

    return () => {
      offCheck()
      offStatus()
      clearTimer()
    }
  }, [])

  function dismiss() {
    clearTimer()
    setState({ status: 'idle' })
    manualRef.current = false
  }

  // A toast in the host under the top bar (Nova › Toasts): progress while
  // it checks and downloads, info with Restart once the update is in.
  const { shown, leaving } = useLeaving(state.status === 'idle' ? null : state, (s) => s.status)
  if (!shown || shown.status === 'idle') return null
  const look = TOASTS(shown)
  return (
    <ToastSlot key={shown.status} leaving={leaving}>
      <ToastBox
        kind={look.kind}
        icon={look.icon}
        message={look.message}
        detail={look.detail}
        action={shown.status === 'downloaded'
          ? <button type="button" onClick={() => window.update.install()} className={TOAST_ACTION}>Restart</button>
          : undefined}
        onClose={dismiss}
      />
    </ToastSlot>
  )
}

function TOASTS(s: Exclude<UpdateState, { status: 'idle' }>): { kind: ToastKind; icon: IconName; message: string; detail?: string } {
  switch (s.status) {
    case 'checking': return { kind: 'progress', icon: 'spinner', message: 'Checking for updates…' }
    case 'available': return { kind: 'progress', icon: 'spinner', message: `Downloading NovaFinder ${s.version}…` }
    case 'not-available': return { kind: 'success', icon: 'success', message: 'NovaFinder is up to date' }
    case 'downloading': return { kind: 'progress', icon: 'spinner', message: `Downloading update (${Math.round(s.percent)}%)` }
    case 'downloaded': return { kind: 'info', icon: 'info', message: `NovaFinder ${s.version} is ready`, detail: 'Restart to update.' }
    case 'error': return { kind: 'error', icon: 'error', message: "Couldn't update NovaFinder", detail: s.message }
  }
}
