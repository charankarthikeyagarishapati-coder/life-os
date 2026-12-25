import dns from 'node:dns'
import https from 'node:https'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

// Use Node's c-ares Resolver with public DNS so Windows OS/ISP DNS blocks on *.supabase.co don't stall localhost proxy
const publicResolver = new dns.Resolver()
try {
  publicResolver.setServers(['1.1.1.1', '8.8.8.8'])
} catch {
  // Ignore if environment forbids overriding DNS servers
}

const supabaseProxyAgent = new https.Agent({
  keepAlive: true,
  lookup: (hostname, options, callback) => {
    const wantsAll = typeof options === 'object' && options !== null && Boolean(options.all)
    publicResolver.resolve4(hostname, (err, addresses) => {
      if (!err && Array.isArray(addresses) && addresses.length > 0) {
        if (wantsAll) {
          ;(callback as unknown as (e: NodeJS.ErrnoException | null, res: dns.LookupAddress[]) => void)(
            null,
            addresses.map((address) => ({ address, family: 4 })),
          )
        } else {
          ;(callback as unknown as (e: NodeJS.ErrnoException | null, address: string, family: number) => void)(
            null,
            addresses[0],
            4,
          )
        }
        return
      }
      // Fallback to OS dns.lookup if public resolver fails
      dns.lookup(hostname, options, callback)
    })
  },
})

function normalizeOrigin(raw: string): string {
  const cleaned = raw.trim().replace(/^['"]|['"]$/g, '')
  if (!cleaned) return ''
  try {
    return new URL(cleaned).origin
  } catch {
    return cleaned.replace(/\/+$/, '')
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const proxyTarget = normalizeOrigin(
    env.VITE_SUPABASE_PROXY_TARGET || env.VITE_SUPABASE_URL || '',
  )

  return {
    plugins: [react(), tailwindcss()],
    server: proxyTarget
      ? {
          proxy: {
            '/supabase': {
              target: proxyTarget,
              changeOrigin: true,
              secure: true,
              agent: supabaseProxyAgent,
              rewrite: (path) => path.replace(/^\/supabase/, ''),
            },
          },
        }
      : undefined,
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-three',
                test: /node_modules[\\/](three|@react-three)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-recharts',
                test: /node_modules[\\/]recharts[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-motion',
                test: /node_modules[\\/]framer-motion[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-supabase',
                test: /node_modules[\\/]@supabase[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-pdfjs',
                test: /node_modules[\\/]pdfjs-dist[\\/]/,
                priority: 25,
              },
              {
                name: 'vendor-jspdf',
                test: /node_modules[\\/](jspdf|jspdf-autotable)[\\/]/,
                priority: 25,
              },
            ],
          },
        },
      },
    },
  }
})
