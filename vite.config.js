import { defineConfig } from 'vite'
import { resolve } from 'path'
import { readdirSync, existsSync } from 'fs'
import { erzeugeSeiten } from './fdp/_src/generator.js'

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

const fdpSeiten = erzeugeSeiten()

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [{
    name: 'fdp-daten',
    // Im Dev-Server: Seiten bei geänderten Datendateien neu erzeugen
    configureServer(server) {
      const daten = resolve(__dirname, 'fdp/_src/daten')
      server.watcher.add(daten)
      server.watcher.on('change', file => { if (file.startsWith(daten)) erzeugeSeiten() })
    },
  }],
  build: {
    outDir: 'public',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        ...getSubdirEntries('talks'),
        ...getSubdirEntries('blog'),
        ...fdpSeiten,
      },
    },
  },
})
