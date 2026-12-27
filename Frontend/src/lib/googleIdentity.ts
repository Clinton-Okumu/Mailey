export const GOOGLE_CLIENT_ID = (
  import.meta.env.VITE_GOOGLE_CLIENT_ID || ''
).trim()

// Google's GIS popup can hang on a blank screen in some mobile browsers.
// Phones/tablets use the server-side OAuth redirect flow instead.
export const USE_GOOGLE_REDIRECT =
  typeof window !== 'undefined' &&
  (window.matchMedia('(pointer: coarse)').matches ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent))

export interface GoogleCredentialResponse {
  credential?: string
}

interface GoogleAccountsId {
  initialize(config: {
    client_id: string
    callback: (response: GoogleCredentialResponse) => void
    ux_mode?: 'popup' | 'redirect'
    context?: 'signin' | 'signup' | 'use'
    auto_select?: boolean
    cancel_on_tap_outside?: boolean
  }): void
  renderButton(
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon'
      theme?: 'outline' | 'filled_blue' | 'filled_black'
      size?: 'large' | 'medium' | 'small'
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin'
      shape?: 'rectangular' | 'pill' | 'circle' | 'square'
      logo_alignment?: 'left' | 'center'
      width?: number
    },
  ): void
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId
      }
    }
  }
}

const GOOGLE_SCRIPT_SRC = 'https://accounts.google.com/gsi/client'
let googleScriptPromise: Promise<void> | null = null

export function getGoogleAccountsId(): GoogleAccountsId | null {
  return window.google?.accounts?.id ?? null
}

export function loadGoogleIdentityScript(): Promise<void> {
  if (getGoogleAccountsId()) return Promise.resolve()
  if (googleScriptPromise) return googleScriptPromise

  googleScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-mailey-google-gsi]',
    )
    const script = existing ?? document.createElement('script')

    const onLoad = () => {
      if (getGoogleAccountsId()) {
        resolve()
        return
      }
      googleScriptPromise = null
      reject(new Error('Google sign-in loaded without accounts.id'))
    }
    const onError = () => {
      googleScriptPromise = null
      script.remove()
      reject(new Error('Failed to load Google sign-in'))
    }

    script.addEventListener('load', onLoad, { once: true })
    script.addEventListener('error', onError, { once: true })

    if (!existing) {
      script.src = GOOGLE_SCRIPT_SRC
      script.async = true
      script.defer = true
      script.dataset.maileyGoogleGsi = 'true'
      document.head.appendChild(script)
    }
  })

  return googleScriptPromise
}
