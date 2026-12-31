import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Only our own files may load in the built app. The development server needs looser rules.
const policy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'"

export default defineConfig({
  base: './',
  build: { license: { fileName: 'licences.md' } }, // The licences of React and of every other package in the screens
  plugins: [
    react(),
    {
      name: 'content-security-policy',
      apply: 'build',
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
      ],
    },
  ],
})
