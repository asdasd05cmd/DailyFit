import { execFileSync } from 'node:child_process'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { ProxyAgent, fetch as undiciFetch } from 'undici'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { handleGeminiProxy, type ProxyFetchFn } from './api/gemini.ts'

function normalizeProxyUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  // 处理 Windows 注册表中可能出现的 "http=127.0.0.1:7890;https=127.0.0.1:7890" 格式
  let candidate = trimmed
  if (trimmed.includes('=')) {
    const entries = trimmed.split(';').map((s) => s.trim())
    const httpsEntry = entries.find((e) => e.toLowerCase().startsWith('https='))
    const httpEntry = entries.find((e) => e.toLowerCase().startsWith('http='))
    const picked = httpsEntry ?? httpEntry
    if (!picked) return null
    candidate = picked.slice(picked.indexOf('=') + 1).trim()
  }

  if (!candidate) return null
  if (/^https?:\/\//i.test(candidate)) {
    return candidate
  }
  return `http://${candidate}`
}

function readWindowsSystemProxy(): string | null {
  if (process.platform !== 'win32') return null

  const regKey =
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'
  try {
    const enableOutput = execFileSync(
      'reg',
      ['query', regKey, '/v', 'ProxyEnable'],
      { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] },
    )
    const enableMatch = enableOutput.match(/ProxyEnable\s+REG_DWORD\s+0x([0-9a-f]+)/i)
    if (!enableMatch || Number.parseInt(enableMatch[1], 16) !== 1) {
      return null
    }

    const serverOutput = execFileSync(
      'reg',
      ['query', regKey, '/v', 'ProxyServer'],
      { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] },
    )
    const serverMatch = serverOutput.match(/ProxyServer\s+REG_SZ\s+(.+)/i)
    if (!serverMatch) {
      return null
    }
    return normalizeProxyUrl(serverMatch[1])
  } catch {
    return null
  }
}

function resolveProxyUrl(): string | null {
  const envProxy =
    process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy
  if (envProxy) {
    return normalizeProxyUrl(envProxy)
  }
  return readWindowsSystemProxy()
}

function geminiLocalProxyPlugin(): Plugin {
  let cachedProxyUrl: string | null = null
  let cachedAgent: ProxyAgent | null = null

  const devFetch: ProxyFetchFn = (url, init) => {
    const proxyUrl = resolveProxyUrl()
    if (!proxyUrl) {
      return fetch(url, init)
    }
    if (proxyUrl !== cachedProxyUrl || !cachedAgent) {
      cachedProxyUrl = proxyUrl
      cachedAgent = new ProxyAgent(proxyUrl)
    }
    return undiciFetch(url, {
      ...init,
      dispatcher: cachedAgent,
    })
  }

  return {
    name: 'dailyfit-gemini-local-proxy',
    configureServer(server) {
      server.middlewares.use('/api/gemini', (req, res) => {
        void handleGeminiProxy(req, res, devFetch)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    geminiLocalProxyPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.svg',
        'apple-touch-icon.png',
        'icon-192.png',
        'icon-512.png',
      ],
      manifest: {
        name: 'DailyFit',
        short_name: 'DailyFit',
        description: '个人 AI 营养与健康管理助手',
        theme_color: '#090B0E',
        background_color: '#090B0E',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /^\/api\/.*/i,
            handler: 'NetworkOnly',
          },
          {
            urlPattern:
              /^https:\/\/(?:api|geocoding-api)\.open-meteo\.com\/.*/i,
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
})
