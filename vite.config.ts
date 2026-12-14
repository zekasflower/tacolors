import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// The link preview needs the site's full address. On Vercel it is known at
// build time, so use it unless VITE_SITE_URL was set by hand.
const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
if (!process.env.VITE_SITE_URL && vercelUrl) process.env.VITE_SITE_URL = `https://${vercelUrl}`

export default defineConfig({
  plugins: [vue()],
})
