import fs from 'node:fs'
import path from 'node:path'

const src = path.resolve('node_modules/pdfjs-dist/build/pdf.worker.min.mjs')
const destDir = path.resolve('public')
const dest = path.join(destDir, 'pdf.worker.min.mjs')

if (!fs.existsSync(src)) {
  console.warn('[ensure-pdf-worker] Missing source worker:', src)
  process.exit(0)
}

fs.mkdirSync(destDir, { recursive: true })
const srcStat = fs.statSync(src)
const needsCopy =
  !fs.existsSync(dest) ||
  fs.statSync(dest).size !== srcStat.size ||
  fs.readFileSync(src).compare(fs.readFileSync(dest)) !== 0

if (needsCopy) {
  fs.copyFileSync(src, dest)
  console.log(`[ensure-pdf-worker] Synced pdf.worker.min.mjs (${srcStat.size} bytes) to public/`)
}
