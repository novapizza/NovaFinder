import { useEffect, useRef, useState } from 'react'
import { usePromptStore } from '../store/promptStore'
import { Dialog } from './Dialog'
import { ACCENT_BUTTON, BUTTON, TEXT_FIELD } from './button-classes'

export function PromptModal() {
  const current = usePromptStore((s) => s.current)
  const close = usePromptStore((s) => s.close)
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (current) {
      setValue(current.defaultValue ?? '')
      setTimeout(() => {
        inputRef.current?.focus()
        inputRef.current?.select()
      }, 0)
    }
  }, [current])

  if (!current) return null

  function submit() {
    const v = value.trim()
    close(v || null)
  }

  return (
    <Dialog
      title={current.title}
      body={current.message}
      onCancel={() => close(null)}
      width={380}
      buttons={<>
        <button onClick={() => close(null)} className={BUTTON}>Cancel</button>
        <button onClick={submit} className={ACCENT_BUTTON}>{current.confirmLabel ?? 'Save'}</button>
      </>}
    >
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submit()
          if (e.key === 'Escape') close(null)
        }}
        className={`${TEXT_FIELD} w-full`}
      />
    </Dialog>
  )
}
