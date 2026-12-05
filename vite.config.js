import { defineConfig } from 'vite'
import { resolve } from 'path'
import { readdirSync, existsSync } from 'fs'

function getSubdirEntries(subdir) {
  const dir = resolve(__dirname, subdir)
  if (!existsSync(dir)) return {}

  const entries = {}
  for (const name of readdirSync(dir)) {
    const indexPath = resolve(dir, name, 'index.html')
    if (existsSync(indexPath)) {
      entries[`${subdir}/${name}/index`] = indexPath
    }
  }
  return entries
}

export default defineConfig({
  base: './',
  publicDir: false,
  build: {
    outDir: 'public',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        ...getSubdirEntries('talks'),
        ...getSubdirEntries('blog'),
      },
    },
  },
})
