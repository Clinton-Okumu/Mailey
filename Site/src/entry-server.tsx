import { renderToString } from 'react-dom/server'
import App from './App'
import { setServerLocation } from './lib/router'

/** Renders the app markup for a route at build time. */
export function render(pathname: string): string {
  setServerLocation(pathname)
  return renderToString(<App />)
}
