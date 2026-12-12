import { cpSync, createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// The website's data is the backend export in <repo>/data/web/ (pipeline.export_static,
// pipeline.findings, pipeline.s2_layers). It is served at <base>data/ in dev and copied into
// dist/data/ on build, so the site runs offline from dist/ alone.
const DATA_DIR = resolve(import.meta.dirname, '../data/web')
// Unpublished MChS numbers (gitignored). Served ONLY by the dev server and ONLY when
// SEL_PRIVATE=1, for the local "for official use" report. Never copied into a build.
const PRIVATE_FILE = resolve(import.meta.dirname, '../data/private/event-private.json')
const SERVE_PRIVATE = process.env.SEL_PRIVATE === '1'
const TYPES: Record<string, string> = {
  '.json': 'application/json',
  '.geojson': 'application/geo+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
}

function siteData(): Plugin {
  let outDir = 'dist'
  return {
    name: 'site-data',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    configureServer(server) {
      const prefix = `${server.config.base}data/`
      const privateUrl = `${server.config.base}private/event-private.json`
      server.middlewares.use((req, res, next) => {
        if ((req.url ?? '').split('?')[0] === privateUrl) {
          if (!SERVE_PRIVATE || !existsSync(PRIVATE_FILE)) {
            res.statusCode = 404
            return res.end()
          }
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Cache-Control', 'no-store')
          return createReadStream(PRIVATE_FILE).pipe(res)
        }
        const url = (req.url ?? '').split('?')[0] ?? ''
        if (!url.startsWith(prefix)) return next()
        const file = normalize(join(DATA_DIR, decodeURIComponent(url.slice(prefix.length))))
        if (!file.startsWith(DATA_DIR + sep) || !existsSync(file) || !statSync(file).isFile()) {
          res.statusCode = 404
          return res.end()
        }
        res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
        createReadStream(file).pipe(res)
      })
    },
    closeBundle() {
      cpSync(DATA_DIR, join(outDir, 'data'), { recursive: true })
    },
  }
}

export default defineConfig({
  plugins: [react(), siteData()],
  build: { chunkSizeWarningLimit: 1200 },
})
