import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

/** Writes dist/sw.js from pwa/sw.template.js with this build's file list, so the app shell works offline. */
function serviceWorker() {
  return {
    name: 'flatmate-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      // Keep the app's own screens available offline, but not the chart library (~120 KB gzipped), which is
      // fetched and cached the first time Reports is opened. This keeps the first install small on mobile data.
      // Files the first screen needs (the entry and everything it imports statically) are always kept.
      const required = new Set()
      const visit = (name) => {
        if (required.has(name) || !bundle[name] || bundle[name].type !== 'chunk') return
        required.add(name)
        bundle[name].imports.forEach(visit)
      }
      Object.values(bundle).filter((chunk) => chunk.type === 'chunk' && chunk.isEntry).forEach((chunk) => visit(chunk.fileName))
      const files = Object.entries(bundle)
        .filter(([name, chunk]) => /\.css$/.test(name) || required.has(name) || (/\.js$/.test(name) && (chunk.code?.length ?? 0) < 120_000))
        .map(([name]) => `/${name}`)
      const precache = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png', ...files]
      const version = createHash('sha1').update(files.join('|')).digest('hex').slice(0, 10)
      const source = readFileSync(new URL('./pwa/sw.template.js', import.meta.url), 'utf8')
        .replace('__VERSION__', version)
        .replace('__PRECACHE__', JSON.stringify(precache))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  build: {
    rolldownOptions: {
      output: {
        // Long-lived libraries get their own files: cached across releases and downloaded in parallel.
        // The chart library is deliberately NOT grouped: it stays in the lazily loaded chart chunk so the first screen never downloads it.
        codeSplitting: {
          groups: [
            { name: 'vendor-supabase', test: /node_modules[\\/]@supabase[\\/]/, priority: 30 },
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler|@remix-run)[\\/]/, priority: 20 },
            { name: 'vendor-query', test: /node_modules[\\/]@tanstack[\\/]/, priority: 15 },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.js', 'supabase/tests/**/*.test.js'],
    testTimeout: 30000,
  },
})
