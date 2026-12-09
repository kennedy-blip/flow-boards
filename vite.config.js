import { existsSync } from 'node:fs'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createBootstrapApkBytes } from './src/engines/apkStreamGenerator.js'

function bootstrapDownloadPlugin() {
  const middleware = (request, response, next) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
    if (pathname !== '/api/download/apk') return next()
    const origin = `${request.headers['x-forwarded-proto'] ?? 'http'}://${request.headers['x-forwarded-host'] ?? request.headers.host}`
    const bytes = createBootstrapApkBytes({ appUrl: origin })
    response.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="flow-boards-bootstrap.zip"',
      'Content-Length': bytes.length,
      'X-Flow-Build-Source': 'bootstrap',
      'X-Flow-Honest-Label': 'Bootstrap ZIP shortcut - not an installable APK',
      'X-Flow-Version': '1.0.0-build.52',
      'X-Flow-Package': 'com.flowboards.app',
      'Cache-Control': 'no-store'
    })
    response.end(Buffer.from(bytes))
  }
  return {
    name: 'flow-boards-bootstrap-download',
    configureServer(server) { server.middlewares.use(middleware) },
    configurePreviewServer(server) { server.middlewares.use(middleware) }
  }
}

export default defineConfig({
  define: {
    __FLOW_WASM_AVAILABLE__: existsSync('public/rust-flowboards/pkg/flow_boards.js'),
    __FLOW_GO_API_URL__: JSON.stringify(process.env.VITE_GO_API_URL ?? '')
  },
  plugins: [vue(), bootstrapDownloadPlugin()],
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
        ws: true
      }
    }
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 650
  }
})
