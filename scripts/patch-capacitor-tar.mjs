import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const file = 'node_modules/@capacitor/cli/dist/util/template.js'
if (!existsSync(file)) {
  // Capacitor CLI is a development dependency and may be absent in production-only installs.
  process.exit(0)
}

const source = readFileSync(file, 'utf8')
const oldImport = 'const tar_1 = tslib_1.__importDefault(require("tar"));'
const newImport = 'const tar_1 = require("tar");'
const oldCall = 'await tar_1.default.extract({ file: src, cwd: dir });'
const newCall = 'await tar_1.extract({ file: src, cwd: dir });'

if (source.includes(newImport) && source.includes(newCall)) process.exit(0)
if (!source.includes(oldImport) || !source.includes(oldCall)) {
  throw new Error('Capacitor tar compatibility patch did not match the installed CLI version')
}

writeFileSync(file, source.replace(oldImport, newImport).replace(oldCall, newCall))
console.log('Patched Capacitor 6 CommonJS tar import for tar 8')
