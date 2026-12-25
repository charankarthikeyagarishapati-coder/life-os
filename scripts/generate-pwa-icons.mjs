import fs from 'node:fs'
import path from 'node:path'
import { createCanvas } from '@napi-rs/canvas'

const OUT_DIR = path.resolve('public/icons')
fs.mkdirSync(OUT_DIR, { recursive: true })

function drawLifeOSIcon(size, options = {}) {
  const { maskable = false, appleOpaque = false } = options
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')

  // Solid opaque #07090F Obsidian background (zero transparency for iOS & maskable)
  ctx.fillStyle = '#07090F'
  ctx.fillRect(0, 0, size, size)

  // Scale emblem into center ~68% safe zone for maskable / clean padding for Apple
  const scale = maskable ? 0.66 : appleOpaque ? 0.78 : 0.86
  const cx = size / 2
  const cy = size / 2
  const s = (size * scale) / 64

  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(s, s)
  ctx.translate(-32, -32)

  // Subtle top-lit ambient radial glow behind prism
  const glow = ctx.createRadialGradient(32, 26, 2, 32, 32, 30)
  glow.addColorStop(0, 'rgba(79, 70, 229, 0.34)')
  glow.addColorStop(0.55, 'rgba(34, 211, 238, 0.12)')
  glow.addColorStop(1, 'rgba(7, 9, 15, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 64, 64)

  // Outer subtle glass frame (skip hard outer border on maskable so circles don't clip)
  if (!maskable && !appleOpaque) {
    ctx.beginPath()
    ctx.roundRect(4, 4, 56, 56, 14)
    const frameGrad = ctx.createLinearGradient(6, 6, 58, 58)
    frameGrad.addColorStop(0, 'rgba(129, 140, 248, 0.45)')
    frameGrad.addColorStop(1, 'rgba(34, 211, 238, 0.35)')
    ctx.strokeStyle = frameGrad
    ctx.lineWidth = 1.6
    ctx.stroke()
  }

  // Geometric layered diamond prism (Indigo -> Cyan gradient)
  const prismGrad = ctx.createLinearGradient(15, 11, 49, 53)
  prismGrad.addColorStop(0, '#818CF8')
  prismGrad.addColorStop(0.52, '#4F46E5')
  prismGrad.addColorStop(1, '#22D3EE')

  ctx.beginPath()
  ctx.moveTo(32, 10.5)
  ctx.lineTo(49.5, 32)
  ctx.lineTo(32, 53.5)
  ctx.lineTo(14.5, 32)
  ctx.closePath()
  ctx.fillStyle = prismGrad
  ctx.fill()

  // Specular upper-right facet highlight
  ctx.beginPath()
  ctx.moveTo(32, 10.5)
  ctx.lineTo(49.5, 32)
  ctx.lineTo(32, 34.8)
  ctx.closePath()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)'
  ctx.fill()

  // Soft lower-left shadow facet
  ctx.beginPath()
  ctx.moveTo(32, 34.8)
  ctx.lineTo(14.5, 32)
  ctx.lineTo(32, 53.5)
  ctx.closePath()
  ctx.fillStyle = 'rgba(7, 9, 15, 0.22)'
  ctx.fill()

  // Tilted orbital ring
  ctx.save()
  ctx.translate(32, 32)
  ctx.rotate((-24 * Math.PI) / 180)
  ctx.beginPath()
  ctx.ellipse(0, 0, 24, 9.2, 0, 0, Math.PI * 2)
  const orbitGrad = ctx.createLinearGradient(-24, 6, 24, -6)
  orbitGrad.addColorStop(0, 'rgba(34, 211, 238, 0.95)')
  orbitGrad.addColorStop(1, 'rgba(129, 140, 248, 0.45)')
  ctx.strokeStyle = orbitGrad
  ctx.lineWidth = 2.6
  ctx.stroke()

  // Orbital satellite node
  ctx.beginPath()
  ctx.arc(21.2, -3.5, 3.6, 0, Math.PI * 2)
  ctx.fillStyle = '#22D3EE'
  ctx.fill()
  ctx.restore()

  ctx.restore()
  return canvas.toBuffer('image/png')
}

const targets = [
  { name: 'icon-192.png', size: 192, opts: {} },
  { name: 'icon-512.png', size: 512, opts: {} },
  { name: 'icon-maskable-512.png', size: 512, opts: { maskable: true } },
  { name: 'apple-touch-icon-180.png', size: 180, opts: { appleOpaque: true } },
]

for (const t of targets) {
  const buf = drawLifeOSIcon(t.size, t.opts)
  const dest = path.join(OUT_DIR, t.name)
  fs.writeFileSync(dest, buf)
  console.log(`Generated ${t.name} (${t.size}x${t.size}, ${buf.length} bytes)`)
}
