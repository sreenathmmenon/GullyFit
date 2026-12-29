/* Silk Gallery Daylight & Refined Evening Slate Atmospheric Light Fields
   Lightweight procedural ambient sheen with zero muddy beige and strict
   prefers-reduced-motion compliance. */

const PALETTES = {
  kinetic: {
    light: ['#fbfbfa', '#e6f4ee', '#edeaf9', '#fbfbfa'],
    dark: ['#0c0f14', '#132722', '#171b2e', '#0c0f14'],
  },
  recovery: {
    light: ['#f8fafc', '#e3effa', '#eaf4f1', '#fbfbfa'],
    dark: ['#0c0f14', '#11253a', '#142033', '#0c0f14'],
  },
  fuel: {
    light: ['#fbfbfa', '#f5ede4', '#eef3f0', '#fbfbfa'],
    dark: ['#0e1015', '#271e16', '#181a24', '#0c0f14'],
  },
  voice: {
    light: ['#faf9fe', '#e8e3fa', '#e8f4f0', '#fbfbfa'],
    dark: ['#0d0f18', '#1e1938', '#122224', '#0c0f14'],
  },
}

export function currentTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

export function paintAtmosphere(canvas, { domain, strength = 50, theme = currentTheme() } = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const key = domain || canvas.dataset.atmosphere || 'kinetic'
  const colors = (PALETTES[key] || PALETTES.kinetic)[theme]
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2)
  const w = Math.max(220, canvas.clientWidth || 340)
  const h = Math.max(120, canvas.clientHeight || 180)
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  ctx.fillStyle = colors[0]
  ctx.fillRect(0, 0, w, h)

  const glow = Math.min(1, 0.58 + (Number(strength) || 0) / 220)
  const grad = ctx.createLinearGradient(0, h, w, 0)
  grad.addColorStop(0, colors[3])
  grad.addColorStop(0.52, colors[1])
  grad.addColorStop(1, colors[2])
  ctx.globalAlpha = 0.72 * glow
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  ctx.save()
  if ('filter' in ctx) ctx.filter = 'blur(28px)'
  const blobs = [
    [w * 0.78, h * 0.22, w * 0.54, h * 0.44, -0.45, colors[1], (theme === 'dark' ? 0.5 : 0.65) * glow],
    [w * 0.30, h * 0.68, w * 0.58, h * 0.36, -0.42, colors[2], (theme === 'dark' ? 0.42 : 0.55) * glow],
    [w * 0.84, h * 0.78, w * 0.44, h * 0.32, -0.32, colors[3], theme === 'dark' ? 0.32 : 0.48],
  ]
  for (const [cx, cy, rx, ry, rot, col, alpha] of blobs) {
    ctx.globalAlpha = alpha
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  ctx.globalAlpha = 1
}

/* Whisper-subtle full-viewport Solaris Daylight / Obsidian Kinetic WebGL2 caustic wash */
let bgMounted = false
let bgGl = null
let bgProg = null
let bgUniforms = null
let bgCanvas = null
let bgRaf = 0
let bgMouse = [0.72, 0.28]

function resizeBg() {
  if (!bgCanvas) return
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 1.5)
  bgCanvas.width = Math.max(1, Math.floor(window.innerWidth * dpr))
  bgCanvas.height = Math.max(1, Math.floor(window.innerHeight * dpr))
  if (bgGl) bgGl.viewport(0, 0, bgCanvas.width, bgCanvas.height)
}

function drawBg(ts = 0) {
  if (!bgGl || !bgProg || !bgCanvas) return
  const dark = currentTheme() === 'dark' ? 1.0 : 0.0
  bgGl.uniform2f(bgUniforms.res, bgCanvas.width, bgCanvas.height)
  bgGl.uniform1f(bgUniforms.time, ts * 0.001)
  bgGl.uniform2f(bgUniforms.mouse, bgMouse[0], bgMouse[1])
  bgGl.uniform1f(bgUniforms.dark, dark)
  bgGl.drawArrays(bgGl.TRIANGLES, 0, 6)
}

export function mountPageCaustics() {
  if (bgMounted || typeof document === 'undefined') return
  bgMounted = true
  bgCanvas = document.createElement('canvas')
  bgCanvas.id = 'gfCausticBg'
  bgCanvas.setAttribute('aria-hidden', 'true')
  document.body.prepend(bgCanvas)

  const gl = bgCanvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' }) ||
    bgCanvas.getContext('webgl', { alpha: false, antialias: false })
  if (!gl) {
    bgCanvas.remove()
    return
  }
  bgGl = gl
  const vs = 'attribute vec2 a_p; void main(){ gl_Position = vec4(a_p, 0.0, 1.0); }'
  const fs = `precision mediump float;
    uniform vec2 u_res; uniform float u_time; uniform vec2 u_mouse; uniform float u_dark;
    void main(){
      vec2 uv = gl_FragCoord.xy / u_res;
      float t = u_time * 0.18;
      float c1 = sin(uv.x * 3.1 + t + cos(uv.y * 2.5 - t * 0.7));
      float c2 = cos(uv.y * 2.9 - t * 0.6 + sin(uv.x * 2.7 + t * 0.4));
      float caust = smoothstep(-0.35, 1.25, (c1 + c2) * 0.5);
      float ptr = smoothstep(0.62, 0.0, length(uv - u_mouse));

      vec3 lBase = vec3(0.984, 0.984, 0.980);
      vec3 lMist = vec3(0.949, 0.953, 0.988);
      vec3 lMint = vec3(0.941, 0.976, 0.961);
      vec3 lightCol = mix(lBase, lMist, caust * 0.24);
      lightCol = mix(lightCol, lMint, smoothstep(0.15, 0.95, uv.y) * 0.18);
      lightCol = mix(lightCol, vec3(0.965, 0.972, 0.996), ptr * 0.16);

      vec3 dBase = vec3(0.047, 0.059, 0.078);
      vec3 dEmerald = vec3(0.068, 0.118, 0.102);
      vec3 dIndigo = vec3(0.082, 0.088, 0.148);
      vec3 darkCol = mix(dBase, dEmerald, caust * 0.22 * (1.0 - uv.y * 0.4));
      darkCol = mix(darkCol, dIndigo, smoothstep(0.2, 0.95, uv.x) * 0.22);
      darkCol = mix(darkCol, vec3(0.095, 0.125, 0.155), ptr * 0.16);

      gl_FragColor = vec4(mix(lightCol, darkCol, u_dark), 1.0);
    }`
  const compile = (type, src) => {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return s
  }
  const prog = gl.createProgram()
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs))
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs))
  gl.linkProgram(prog)
  gl.useProgram(prog)
  bgProg = prog

  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'a_p')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

  bgUniforms = {
    res: gl.getUniformLocation(prog, 'u_res'),
    time: gl.getUniformLocation(prog, 'u_time'),
    mouse: gl.getUniformLocation(prog, 'u_mouse'),
    dark: gl.getUniformLocation(prog, 'u_dark'),
  }

  resizeBg()
  window.addEventListener('resize', resizeBg, { passive: true })
  window.addEventListener(
    'pointermove',
    (e) => {
      bgMouse[0] = e.clientX / Math.max(1, window.innerWidth)
      bgMouse[1] = 1 - e.clientY / Math.max(1, window.innerHeight)
    },
    { passive: true },
  )

  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reduce) {
    drawBg(0)
    return
  }
  let last = 0
  const loop = (ts) => {
    if (!document.hidden && ts - last > 33) {
      last = ts
      drawBg(ts)
    }
    bgRaf = requestAnimationFrame(loop)
  }
  bgRaf = requestAnimationFrame(loop)
}

export function paintAllAtmospheres(root = document, strength = 50) {
  mountPageCaustics()
  drawBg(performance.now())
  if (!root?.querySelectorAll) return
  const theme = currentTheme()
  for (const canvas of root.querySelectorAll('canvas[data-atmosphere]')) {
    paintAtmosphere(canvas, {
      domain: canvas.dataset.atmosphere,
      strength: Number(canvas.dataset.strength || strength),
      theme,
    })
  }
}
