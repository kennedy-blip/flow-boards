import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

const html = await readFile('dist/index.html', 'utf8')
const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map((match) => match[1]).sort()
const buildId = createHash('sha256').update(assets.join('|')).digest('hex').slice(0, 12)
const workerPath = 'dist/sw.js'
const worker = await readFile(workerPath, 'utf8')
const versioned = worker.replace(/const CACHE = '[^']+'/, `const CACHE = 'flow-boards-shell-${buildId}'`)
await writeFile(workerPath, versioned)
console.log(`✓ Service-worker cache versioned for ${buildId}`)
