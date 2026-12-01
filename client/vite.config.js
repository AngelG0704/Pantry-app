import react from '@vitejs/plugin-react'
import { sentryVitePlugin } from '@sentry/vite-plugin'
import { defineConfig } from 'vitest/config'

// The same name on both sides ties browser errors to the build that produced them.
const release = process.env.SENTRY_RELEASE || process.env.RENDER_GIT_COMMIT || ''
const uploadSourceMaps = Boolean(process.env.SENTRY_AUTH_TOKEN)

export default defineConfig({
  plugins: [
    react(),
    // Only with a token (set on Render): CI and local builds skip the upload.
    uploadSourceMaps &&
      sentryVitePlugin({
        org: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        authToken: process.env.SENTRY_AUTH_TOKEN,
        release: { name: release || undefined },
        telemetry: false,
        // Uploaded, then removed, so the source code is not served publicly.
        sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
      }),
  ],
  define: {
    'import.meta.env.VITE_SENTRY_RELEASE': JSON.stringify(release),
  },
  build: {
    // Maps are only built when they will be uploaded (and then deleted); 'hidden'
    // leaves the link to them out of the bundle.
    sourcemap: uploadSourceMaps ? 'hidden' : false,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    env: {
      VITE_API_URL: 'http://api.test',
    },
  },
})
