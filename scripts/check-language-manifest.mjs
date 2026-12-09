import { readFile } from 'node:fs/promises'

const manifest = JSON.parse(await readFile(new URL('../lang-manifest.json', import.meta.url), 'utf8'))
const total = manifest.languages.reduce((sum, language) => sum + language.targetPercent, 0)
const typescript = manifest.languages.find((language) => language.name === 'TypeScript')
if (Math.abs(total - 100) > 0.01) throw new Error(`Language allocation totals ${total}%, expected 100%`)
if (!typescript || typescript.targetPercent !== 0) throw new Error('TypeScript allocation must remain 0.0%')
const required = ['Vue', 'JavaScript', 'Rust', 'Java', 'Go', 'GLSL/CSS']
for (const name of required) if (!manifest.languages.some((language) => language.name === name)) throw new Error(`Missing language: ${name}`)
console.log('✓ Stack B language manifest verified · TypeScript 0.0%')
