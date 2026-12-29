// Store only the reviewed page pixels. The PDF contains no workout metadata,
// hidden text layer, source URLs, scripts, attachments or external resources.
export function encodeCanvas(canvas, type = 'image/png') {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob && blob.type === type
          ? resolve(blob)
          : reject(Error('Image creation failed. Try a shorter report.')),
      type,
      0.94,
    )
  })
}

export async function paperPDF(count, render, signal, onProgress) {
  if (!Number.isInteger(count) || count < 1 || count > 80)
    throw Error('Choose 80 pages or fewer, or turn off set details.')
  const chunks = [],
    offsets = [0],
    encoder = new TextEncoder()
  let size = 0
  function add(value) {
    const data = typeof value === 'string' ? encoder.encode(value) : value
    size += data.size ?? data.byteLength
    chunks.push(data)
  }
  function obj(id, content, stream) {
    offsets[id] = size
    add(id + ' 0 obj\n' + content)
    if (stream) {
      add('\nstream\n')
      add(stream)
      add('\nendstream')
    }
    add('\nendobj\n')
  }
  add('%PDF-1.4\n%')
  add(new Uint8Array([226, 227, 207, 211, 10]))
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
  const kids = Array.from({ length: count }, (_, i) => 3 + 3 * i + ' 0 R').join(' ')
  obj(2, '<< /Type /Pages /Count ' + count + ' /Kids [' + kids + '] >>')
  for (let i = 0; i < count; i++) {
    signal.throwIfAborted()
    onProgress?.(i + 1, count)
    const { width, height, blob } = await render(i)
    signal.throwIfAborted()
    const k = 3 + i * 3
    obj(
      k,
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 540 720] /Resources << /XObject << /Im ' +
        (k + 1) +
        ' 0 R >> >> /Contents ' +
        (k + 2) +
        ' 0 R >>',
    )
    obj(
      k + 1,
      '<< /Type /XObject /Subtype /Image /Width ' +
        width +
        ' /Height ' +
        height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
        blob.size +
        ' >>',
      blob,
    )
    const command = encoder.encode('q\n540 0 0 720 0 0 cm\n/Im Do\nQ')
    obj(k + 2, '<< /Length ' + command.byteLength + ' >>', command)
  }
  const xref = size
  add('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n')
  for (const n of offsets.slice(1)) add(String(n).padStart(10, '0') + ' 00000 n \n')
  add('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n')
  return new Blob(chunks, { type: 'application/pdf' })
}
