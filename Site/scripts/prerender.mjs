// Injects prerendered app markup into the built per-route HTML shells so
// crawlers and no-JS clients receive the full page content in the static HTML.
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
// Force production semantics so import.meta.env.DEV is false during the
// prerender pass (matching the built client bundle).
process.env.NODE_ENV = 'production'

import { createServer } from 'vite'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const ROUTES = ['/', '/features', '/pricing', '/contact', '/blog']
const MARKER = '<!--app-html-->'

const vite = await createServer({
  root,
  // Production mode so import.meta.env matches the built client bundle
  // (DEV=false); otherwise prerendered markup embeds localhost defaults and
  // hydration mismatches.
  mode: 'production',
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

try {
  const { render } = await vite.ssrLoadModule('/src/entry-server.tsx')
  for (const route of ROUTES) {
    const file =
      route === '/'
        ? path.join(dist, 'index.html')
        : path.join(dist, `${route.slice(1)}.html`)
    const source = await fs.readFile(file, 'utf8')
    if (!source.includes(MARKER)) {
      throw new Error(`Prerender marker missing in ${path.relative(root, file)}`)
    }
    const html = render(route)
    await fs.writeFile(file, source.replace(MARKER, html), 'utf8')
  }
  console.log(`Prerendered ${ROUTES.length} routes into dist/`)
} finally {
  await vite.close()
}
