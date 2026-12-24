import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // Sans identifiants Firebase : on alias les 3 sous-modules vers le backend local (localStorage).
  // Dès que VITE_FIREBASE_API_KEY est renseigné, le vrai SDK Firebase reprend la main.
  const demo = !env.VITE_FIREBASE_API_KEY
  const resolve = (file) => fileURLToPath(new URL(file, import.meta.url))

  return {
    plugins: [react()],
    resolve: {
      alias: demo ? {
        'firebase/app': resolve('./src/lib/demo/app.js'),
        'firebase/auth': resolve('./src/lib/demo/auth.js'),
        'firebase/firestore': resolve('./src/lib/demo/firestore.js'),
      } : {},
    },
    server: {
      port: 5173,
    },
  }
})
