import { crc32 } from './shareCodes.js'

const encoder = new TextEncoder()
const dosTime = 0
const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 9

function header(value, size) {
  const bytes = new Uint8Array(size)
  new DataView(bytes.buffer).setUint32(0, value, true)
  return bytes
}

function localFile(file) {
  const name = encoder.encode(file.name)
  const data = encoder.encode(file.content)
  const checksum = crc32(data)
  const part = new Uint8Array(30 + name.length + data.length)
  const view = new DataView(part.buffer)
  view.setUint32(0, 0x04034b50, true)
  view.setUint16(4, 20, true)
  view.setUint16(6, 0x0800, true)
  view.setUint16(8, 0, true)
  view.setUint16(10, dosTime, true)
  view.setUint16(12, dosDate, true)
  view.setUint32(14, checksum, true)
  view.setUint32(18, data.length, true)
  view.setUint32(22, data.length, true)
  view.setUint16(26, name.length, true)
  view.setUint16(28, 0, true)
  part.set(name, 30); part.set(data, 30 + name.length)
  return { part, name, data, checksum, offset: 0 }
}

function centralFile(file, offset) {
  const part = new Uint8Array(46 + file.name.length)
  const view = new DataView(part.buffer)
  view.setUint32(0, 0x02014b50, true)
  view.setUint16(4, 20, true)
  view.setUint16(6, 20, true)
  view.setUint16(8, 0x0800, true)
  view.setUint16(10, 0, true)
  view.setUint16(12, dosTime, true)
  view.setUint16(14, dosDate, true)
  view.setUint32(16, file.checksum, true)
  view.setUint32(20, file.data.length, true)
  view.setUint32(24, file.data.length, true)
  view.setUint16(28, file.name.length, true)
  view.setUint16(30, 0, true)
  view.setUint16(32, 0, true)
  view.setUint16(34, 0, true)
  view.setUint16(36, 0, true)
  view.setUint32(38, 0, true)
  view.setUint32(42, offset, true)
  part.set(file.name, 46)
  return part
}

export function bootstrapFiles(options = {}) {
  const appUrl = options.appUrl ?? 'https://flow-boards.local'
  const version = options.version ?? '1.0.0-build.52'
  const readme = `FLOW-BOARDS ${version}\n=====================\n\nThis is a BOOTSTRAP PACKAGE, not an installable Android APK.\nIt is a ZIP-structured shortcut bundle used only when the CI-built APK is unavailable.\n\nInstall the real APK from the Download Hub when build source is "ci-artifact".\nUntil then, open this URL in Android Chrome:\n${appUrl}\n\nThe web app is offline-first and can be installed from Chrome's menu.\n\nPackage: com.flowboards.app\nMinimum Android: 7.0 (API 24)\nTarget Android: API 34\n`
  const shortcut = JSON.stringify({ name: 'FLOW-BOARDS', shortName: 'FLOW', url: appUrl, package: 'com.flowboards.app', version, type: 'web-shortcut', honestLabel: 'Bootstrap shortcut — not an installable APK' }, null, 2)
  const manifest = JSON.stringify({ format: 'FLOW-BOARDS/bootstrap-v1', version, generatedAt: new Date().toISOString(), files: { 'README-INSTALL.txt': crc32(readme).toString(16), 'shortcut.json': crc32(shortcut).toString(16) }, warning: 'Not an installable APK' }, null, 2)
  return [
    { name: 'README-INSTALL.txt', content: readme },
    { name: 'shortcut.json', content: shortcut },
    { name: 'checksum-manifest.json', content: manifest }
  ]
}

export function createBootstrapApkBytes(options = {}) {
  const files = bootstrapFiles(options).map(localFile)
  let offset = 0
  for (const file of files) { file.offset = offset; offset += file.part.length }
  const centralSize = files.reduce((sum, file) => sum + 46 + file.name.length, 0)
  const total = offset + centralSize + 22
  const output = new Uint8Array(total)
  let cursor = 0
  for (const file of files) { output.set(file.part, cursor); cursor += file.part.length }
  for (const file of files) { const central = centralFile(file, file.offset); output.set(central, cursor); cursor += central.length }
  const view = new DataView(output.buffer)
  view.setUint32(cursor, 0x06054b50, true)
  view.setUint16(cursor + 4, 0, true); view.setUint16(cursor + 6, 0, true)
  view.setUint16(cursor + 8, files.length, true); view.setUint16(cursor + 10, files.length, true)
  view.setUint32(cursor + 12, centralSize, true); view.setUint32(cursor + 16, offset, true)
  view.setUint16(cursor + 20, 0, true)
  return output
}

export function createBootstrapApkStream(options = {}) {
  const bytes = createBootstrapApkBytes(options)
  return new ReadableStream({
    start(controller) {
      const chunkSize = 64 * 1024
      for (let offset = 0; offset < bytes.length; offset += chunkSize) controller.enqueue(bytes.slice(offset, offset + chunkSize))
      controller.close()
    }
  })
}

export function bootstrapApkResponse(options = {}, headers = {}) {
  return new Response(createBootstrapApkStream(options), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="flow-boards-bootstrap.zip"',
      'X-Flow-Build-Source': 'bootstrap',
      'X-Flow-Honest-Label': 'Bootstrap ZIP shortcut - not an installable APK',
      'Cache-Control': 'no-store',
      ...headers
    }
  })
}
