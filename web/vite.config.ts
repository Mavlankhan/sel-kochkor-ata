import { cpSync, createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// The website's data is the backend export in <repo>/data/web/ (pipeline.export_static,
// pipeline.findings, pipeline.s2_layers). It is served at <base>data/ in dev and copied into
// dist/data/ on build, so the site runs offline from dist/ alone.
const DATA_DIR = resolve(import.meta.dirname, '../data/web')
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
      server.middlewares.use((req, res, next) => {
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
