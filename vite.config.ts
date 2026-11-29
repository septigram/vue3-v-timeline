// Copyright 2026 STUDIO Septigram
import { copyFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    vue(),
    {
      name: 'copy-public-types',
      closeBundle() {
        copyFileSync(
          fileURLToPath(new URL('./types/index.d.ts', import.meta.url)),
          fileURLToPath(new URL('./dist/index.d.ts', import.meta.url)),
        )
      },
    },
  ],
  resolve: {
    alias: {
      'vue3-v-timeline': fileURLToPath(new URL('./src/index.ts', import.meta.url)),
    },
  },
  build: {
    lib: {
      entry: fileURLToPath(new URL('./src/index.ts', import.meta.url)),
      name: 'Vue3VTimeline',
      fileName: 'vue3-v-timeline',
      formats: ['es'],
    },
    rollupOptions: {
      external: [
        'vue',
        'dayjs',
        'dayjs/plugin/utc',
        'dayjs/plugin/timezone',
        'dayjs/plugin/isoWeek',
      ],
    },
  },
})
