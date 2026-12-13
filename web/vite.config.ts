import { execSync } from 'node:child_process'
import { cpSync, createReadStream, existsSync, mkdirSync, statSync } from 'node:fs'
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
// Public printed materials offered for download on the analysis screen (never data/private/).
const MATERIALS_DIR = resolve(import.meta.dirname, '../docs/materials')
const MATERIALS = ['report-ru.pdf', 'report-en.pdf', 'notes-ru.pdf']
// "Calculation version" shown in the analysis header: the last commit that changed data/web/.
function dataVersion(): string {
  try {
    return execSync('git log -1 --format=%h·%cs -- data/web', { cwd: resolve(import.meta.dirname, '..') }).toString().trim() || 'local'
  } catch {
    return 'local'
  }
}
const TYPES: Record<string, string> = {
  '.json': 'application/json',
  '.geojson': 'application/geo+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.pdf': 'application/pdf',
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
        const mat = `${server.config.base}materials/`
        if (url.startsWith(mat) && MATERIALS.includes(url.slice(mat.length))) {
          res.setHeader('Content-Type', 'application/pdf')
          return createReadStream(join(MATERIALS_DIR, url.slice(mat.length))).pipe(res)
        }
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
      mkdirSync(join(outDir, 'materials'), { recursive: true })
      for (const f of MATERIALS) cpSync(join(MATERIALS_DIR, f), join(outDir, 'materials', f))
    },
  }
}

export default defineConfig({
  plugins: [react(), siteData()],
  define: { __DATA_VERSION__: JSON.stringify(dataVersion()) },
  build: { chunkSizeWarningLimit: 1200 },
})
