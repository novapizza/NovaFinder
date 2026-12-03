import { Dialog } from './Dialog'
import { ACCENT_BUTTON, BUTTON } from './button-classes'

type Props = {
  onClose: () => void
}

const HELP_URL = 'https://support.apple.com/en-us/HT204025'

export function ICloudOffModal({ onClose }: Props) {
  return (
    <Dialog
      title="iCloud Drive is off"
      body={<>
        Turn on iCloud Drive to keep your files in iCloud and open them on all your devices.
        <br /><br />
        {/* A link to a web page: fg with a line-strong underline, the pointing hand. */}
        <a
          href={HELP_URL}
          onClick={(e) => { e.preventDefault(); window.open(HELP_URL, '_blank') }}
          className="cursor-pointer text-fg underline decoration-line-strong underline-offset-2 hover:decoration-fg"
        >
          Learn more about iCloud Drive
        </a>
      </>}
      onCancel={onClose}
      buttons={<>
        <button onClick={onClose} className={BUTTON}>Cancel</button>
        <button onClick={() => { window.fs.openAppleIdSettings(); onClose() }} className={ACCENT_BUTTON}>Open Apple Account settings</button>
      </>}
    />
  )
}
