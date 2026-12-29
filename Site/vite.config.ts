import { fileURLToPath, URL } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { ROUTE_SEO, renderSeoHead } from './src/lib/seo-meta.ts'

const SEO_START = '<!-- seo:start -->'
const SEO_END = '<!-- seo:end -->'

function seoPlugin(): Plugin {
  return {
    name: 'mailey-seo',
    // Only run during `vite build`; prerender uses a dev server and must not
    // have closeBundle rewrite the per-route HTML from index.html.
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<!--seo-->',
        `${SEO_START}\n${renderSeoHead('/')}\n${SEO_END}`,
      )
    },
    closeBundle() {
      const root = fileURLToPath(new URL('.', import.meta.url))
      const outDir = path.resolve(root, 'dist')
      const indexPath = path.join(outDir, 'index.html')
      if (!fs.existsSync(indexPath)) return

      const indexHtml = fs.readFileSync(indexPath, 'utf8')
      for (const [route, meta] of Object.entries(ROUTE_SEO)) {
        if (route === '/') continue
        const updated = indexHtml.replace(
          new RegExp(`${SEO_START}[\\s\\S]*?${SEO_END}`),
          `${SEO_START}\n${renderSeoHead(meta.path)}\n${SEO_END}`,
        )
        fs.writeFileSync(
          path.join(outDir, `${route.slice(1)}.html`),
          updated,
          'utf8',
        )
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), seoPlugin()],
  build: {
    rollupOptions: {
      output: {
        // Keep React in a stable chunk so deploys don't bust its cache.
        manualChunks(id: string) {
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/')
          ) {
            return 'vendor'
          }
        },
      },
    },
  },
})
