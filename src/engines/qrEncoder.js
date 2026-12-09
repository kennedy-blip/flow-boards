import QRCode from 'qrcode'

/** Real byte-mode QR, error correction level M, with a four-module quiet zone. */
export function encodeQrMatrix(text, options = {}) {
  const qr = QRCode.create([{ data: String(text), mode: 'byte' }], { errorCorrectionLevel: 'M' })
  const size = qr.modules.size
  const quiet = options.quietZone ?? 4
  const cells = []
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) if (qr.modules.get(row, column)) cells.push([column + quiet, row + quiet])
  }
  return { size: size + quiet * 2, cells, version: qr.version, errorCorrection: 'M', mode: 'byte' }
}

export function qrToSvgPath(text, options = {}) {
  const matrix = encodeQrMatrix(text, options)
  return { ...matrix, path: matrix.cells.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('') }
}
