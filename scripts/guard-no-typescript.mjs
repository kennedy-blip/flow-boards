import { readdir, readFile, stat } from 'node:fs/promises'
import { join, extname } from 'node:path'

const ignored = new Set(['node_modules', '.git', 'dist', 'android', 'target', '.vite'])
const violations = []

async function walk(dir) {
  let entries
  try { entries = await readdir(dir, { withFileTypes: true }) } catch { return }
  for (const entry of entries) {
    if (ignored.has(entry.name)) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) await walk(path)
    else if (entry.isFile()) {
      if (['.ts', '.tsx'].includes(extname(path)) || entry.name === 'tsconfig.json') violations.push(path)
      if (extname(path) === '.vue' || extname(path) === '.json') {
        const text = await readFile(path, 'utf8')
        if (/lang\s*=\s*["']ts["']/.test(text)) violations.push(`${path}: lang="ts"`)
      }
    }
  }
}

await walk('.')
if (violations.length) {
  console.error('TypeScript guard failed:\n' + violations.map(v => ` - ${v}`).join('\n'))
  process.exit(1)
}
console.log('✓ Zero-TypeScript guard passed')
