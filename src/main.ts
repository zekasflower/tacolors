import { createApp } from 'vue'
import { inject } from '@vercel/analytics'
import '@fontsource/geist-mono/300.css'
import '@fontsource/geist-mono/400.css'
import '@fontsource/young-serif/400.css'
import './style.css'
import App from './App.vue'

createApp(App).mount('#app')

// Vercel Web Analytics: page views only, no cookies. Does nothing in local dev.
inject()
