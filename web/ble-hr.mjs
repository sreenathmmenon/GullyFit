/* Live Web Bluetooth Heart Rate Service (GATT 0x180D / 0x2A37) + HR Zone telemetry.
   Works on Android Chrome and Desktop Chrome/Edge. Honestly reports Apple WebKit iOS limits. */

export const HR_SERVICE = 0x180d
export const HR_CHARACTERISTIC = 0x2a37

export function bleSupported() {
  return typeof navigator !== 'undefined' && typeof navigator.bluetooth?.requestDevice === 'function'
}

export function bleUnavailableReason() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : ''
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return 'Apple blocks Web Bluetooth in iOS Safari and PWAs. Use iOS Shortcuts for Apple Watch sync, or open GullyFit in Bluefy for a live Bluetooth chest strap.'
  }
  return 'Web Bluetooth requires Chrome or Edge on Android, macOS, or Windows.'
}

/**
 * Parses official Bluetooth SIG Heart Rate Measurement characteristic (0x2A37).
 * Supports both 8-bit and 16-bit BPM plus optional RR-interval extraction.
 */
export function parseHeartRate(view) {
  if (!view || view.byteLength < 2) return null
  const flags = view.getUint8(0)
  const is16Bit = (flags & 0x01) !== 0
  const hasEnergy = (flags & 0x08) !== 0
  const hasRR = (flags & 0x10) !== 0
  let offset = 1
  if (is16Bit && view.byteLength < 3) return null
  const bpm = is16Bit ? view.getUint16(offset, true) : view.getUint8(offset)
  offset += is16Bit ? 2 : 1
  if (hasEnergy) offset += 2
  const rrMs = []
  if (hasRR) {
    while (offset + 1 < view.byteLength) {
      rrMs.push(Math.round((view.getUint16(offset, true) * 1000) / 1024))
      offset += 2
    }
  }
  if (!Number.isFinite(bpm) || bpm < 25 || bpm > 240) return null
  return { bpm, rrMs, stamp: Date.now() }
}

export function hrZone(bpm, maxHr = 190) {
  const safeMax = Math.max(130, Math.min(220, Number(maxHr) || 190))
  const pct = Math.min(100, Math.max(0, Math.round((bpm / safeMax) * 100)))
  if (pct < 60) return { zone: 1, label: 'Z1 Recovery', color: '#5ec8f2', pct }
  if (pct < 70) return { zone: 2, label: 'Z2 Aerobic', color: '#6ee7b7', pct }
  if (pct < 80) return { zone: 3, label: 'Z3 Tempo', color: '#c0fa56', pct }
  if (pct < 90) return { zone: 4, label: 'Z4 Threshold', color: '#fbbf24', pct }
  return { zone: 5, label: 'Z5 Peak', color: '#fb7185', pct }
}

export function createHeartRateClient({ maxHr = 190, onReading, onStatus } = {}) {
  let device = null
  let characteristic = null
  let samples = []
  let latest = null

  const summary = () => {
    if (!samples.length) return { count: 0, avg: null, max: null, latest: null }
    let sum = 0
    let max = 0
    for (const s of samples) {
      sum += s.bpm
      if (s.bpm > max) max = s.bpm
    }
    return {
      count: samples.length,
      avg: Math.round(sum / samples.length),
      max,
      latest,
    }
  }

  function handleChange(e) {
    const parsed = parseHeartRate(e.target?.value)
    if (!parsed) return
    const zone = hrZone(parsed.bpm, maxHr)
    latest = { ...parsed, ...zone }
    samples.push(latest)
    if (samples.length > 7200) samples.shift()
    onReading?.(latest, summary())
  }

  async function connect() {
    if (!bleSupported()) {
      onStatus?.({ state: 'unsupported', message: bleUnavailableReason() })
      return false
    }
    try {
      onStatus?.({ state: 'connecting', message: 'Searching for HR strap…' })
      device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [HR_SERVICE] }],
      })
      device.addEventListener('gattserverdisconnected', () => {
        onStatus?.({ state: 'disconnected', message: 'HR monitor disconnected' })
      })
      const server = await device.gatt.connect()
      const service = await server.getPrimaryService(HR_SERVICE)
      characteristic = await service.getCharacteristic(HR_CHARACTERISTIC)
      characteristic.addEventListener('characteristicvaluechanged', handleChange)
      await characteristic.startNotifications()
      onStatus?.({
        state: 'connected',
        name: device.name || 'Heart Rate Monitor',
        message: 'Connected to ' + (device.name || 'HR strap'),
      })
      return true
    } catch (e) {
      onStatus?.({
        state: 'idle',
        message: e?.name === 'NotFoundError' ? 'No monitor selected.' : e?.message || 'Bluetooth connection cancelled.',
      })
      return false
    }
  }

  function disconnect() {
    try {
      characteristic?.removeEventListener('characteristicvaluechanged', handleChange)
      characteristic?.stopNotifications?.().catch(() => {})
      if (device?.gatt?.connected) device.gatt.disconnect()
    } catch {}
    characteristic = null
    device = null
    onStatus?.({ state: 'idle', message: 'HR monitor off' })
  }

  return {
    connect,
    disconnect,
    summary,
    connected: () => Boolean(device?.gatt?.connected),
    reset: () => {
      samples = []
      latest = null
    },
  }
}
