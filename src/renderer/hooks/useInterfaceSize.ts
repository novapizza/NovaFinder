import { useEffect, useState } from 'react'
import { DEFAULT_INTERFACE_SIZE } from '../../shared/interface-size'

/** The interface size (Settings › Appearance), as the main process keeps it.
 *  Follows changes from any window, the View menu and ⌘+ / ⌘- / ⌘0. */
export function useInterfaceSize(): [number, (factor: number) => void] {
  const [size, setSize] = useState(DEFAULT_INTERFACE_SIZE)

  useEffect(() => {
    let live = true
    window.fs?.getInterfaceSize?.().then((z) => { if (live) setSize(z) })
    const off = window.fs?.onInterfaceSize?.(setSize)
    return () => { live = false; off?.() }
  }, [])

  return [size, (factor) => window.fs?.setInterfaceSize?.(factor)]
}
