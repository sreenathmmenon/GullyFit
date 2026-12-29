// A lightweight articulated anatomical diagram. All motion is evaluated in rig space.
import * as T from './three.module.min.js'
import { pose, add, sub, guides, v } from './poses.mjs'
const X = v(1),
  Y = v(0, 1),
  Z = v(0, 0, 1)
const mid = (a, b, f = 0.5) => a.clone().lerp(b, f)
const radians = (n) => (n * Math.PI) / 180
const basis = (x, y, z) => new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z))
const faces = (a, b) => new T.Quaternion().setFromUnitVectors(a, b.clone().normalize())

function resources() {
  const lathe = (points) =>
    new T.LatheGeometry(
      points.map(([y, x]) => new T.Vector2(x, y)),
      28,
    )
  const geo = {
    sphere: new T.SphereGeometry(1, 24, 16),
    rod: new T.CylinderGeometry(1, 1, 1, 20),
    box: new T.BoxGeometry(1, 1, 1),
    chest: lathe([
      [-0.02, 0],
      [-0.008, 0.119],
      [0.015, 0.146],
      [0.085, 0.139],
      [0.137, 0.115],
      [0.208, 0.119],
      [0.285, 0.142],
      [0.375, 0.168],
      [0.435, 0.186],
      [0.486, 0.187],
      [0.513, 0.158],
      [0.546, 0.115],
      [0.563, 0.068],
      [0.566, 0],
    ]),
    thigh: lathe([
      [-0.08, 0],
      [-0.058, 0.068],
      [0, 0.097],
      [0.12, 0.093],
      [0.19, 0.079],
      [0.24, 0.074],
      [0.3, 0.068],
      [0.36, 0.057],
      [0.436, 0.054],
      [0.483, 0],
    ]),
    short: lathe([
      [-0.078, 0],
      [-0.048, 0.082],
      [0, 0.101],
      [0.086, 0.104],
      [0.165, 0.098],
      [0.211, 0.091],
      [0.232, 0.088],
      [0.235, 0],
    ]),
    calf: lathe([
      [-0.048, 0],
      [-0.018, 0.046],
      [0.04, 0.053],
      [0.113, 0.066],
      [0.145, 0.064],
      [0.212, 0.055],
      [0.32, 0.039],
      [0.392, 0.032],
      [0.427, 0.034],
      [0.46, 0],
    ]),
    arm: lathe([
      [-0.063, 0],
      [-0.04, 0.046],
      [0, 0.067],
      [0.052, 0.067],
      [0.095, 0.059],
      [0.142, 0.057],
      [0.197, 0.053],
      [0.262, 0.038],
      [0.293, 0.038],
      [0.334, 0],
    ]),
    fore: lathe([
      [-0.039, 0],
      [-0.012, 0.036],
      [0.04, 0.047],
      [0.078, 0.045],
      [0.19, 0.033],
      [0.252, 0.025],
      [0.28, 0.022],
      [0.296, 0],
    ]),
    head: lathe([
      [-0.116, 0],
      [-0.109, 0.042],
      [-0.087, 0.063],
      [-0.037, 0.078],
      [0.005, 0.085],
      [0.055, 0.081],
      [0.095, 0.062],
      [0.114, 0.033],
      [0.119, 0],
    ]),
    ring: new T.TorusGeometry(1, 0.0025, 6, 96),
  }
  const colors = {
    skin: 0xc8b8a7,
    jersey: 0xbafa42,
    seam: 0x61861d,
    shorts: 0x252936,
    detail: 0x404657,
    shoes: 0x212532,
    sole: 0xe0e5da,
    bar: 0x9ba4b3,
    grip: 0x303744,
    hair: 0x252b31,
  }
  const mat = {}
  for (const [key, color] of Object.entries(colors))
    mat[key] = new T.MeshStandardMaterial({
      color,
      roughness: key === 'bar' ? 0.33 : 0.71,
      metalness: key === 'bar' ? 0.55 : 0,
    })
  mat.ring = new T.MeshBasicMaterial({ color: 0x566071, transparent: true, opacity: 0.36 })
  mat.wall = new T.MeshBasicMaterial({
    color: 0xabcdef,
    transparent: true,
    opacity: 0.13,
    side: T.DoubleSide,
    depthWrite: false,
  })
  mat.shadow = new T.MeshBasicMaterial({
    color: 0x02050a,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  })
  return { geo, mat }
}

export function makeScene(canvas, id, { capture = false } = {}) {
  let gl
  try {
    gl = new T.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: capture,
      powerPreference: 'low-power',
    })
  } catch {
    return null
  }
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 32)
  const { geo, mat } = resources()
  const meshes = []
  let ix = 0
  function put(type, col, point, size, rotation) {
    let m = meshes[ix]
    if (!m) {
      m = new T.Mesh(geo[type], mat[col])
      scene.add(m)
      meshes.push(m)
    }
    m.visible = true
    ix++
    m.geometry = geo[type]
    m.material = mat[col]
    m.position.copy(point)
    m.scale.copy(size)
    if (rotation) m.quaternion.copy(rotation)
    else m.quaternion.identity()
  }
  const sphere = (color, pos, x, y = x, z = x, rot) => put('sphere', color, pos, v(x, y, z), rot)
  const line = (color, a, b, r) =>
    put('rod', color, mid(a, b), v(r, a.distanceTo(b), r), faces(Y, sub(b, a)))
  const limb = (shape, color, a, b) => put(shape, color, a, v(1, 1, 1), faces(Y, sub(b, a)))
  const box = (color, at, x, y, z) => put('box', color, at, v(x, y, z))
  const ringRot = faces(Z, Y)
  const dim = (pos, x, z) => sphere('shadow', v(pos.x, 0.001, pos.z), x, 0.002, z)
  scene.add(new T.HemisphereLight(0xf1f4ff, 0x8c92ac, 1.22))
  function light(at, color, n) {
    const l = new T.DirectionalLight(color, n)
    l.position.copy(at)
    scene.add(l)
  }
  light(v(3, 6, 3), 0xfffaf3, 2.38)
  light(v(-3, 3, -4), 0xc9e3ff, 2.25)
  light(v(-3, 0, 3), 0xffe5ce, 0.5)
  const floor = [
    'swim',
    'bird',
    'push',
    'touch',
    'knees',
    'clams',
    'raise',
    'taps',
    'bug',
    'bridge',
    'floor',
  ].includes(id)
  function draw(p) {
    ix = 0
    const { right: x, up: u, face: f, head, headUp: hu, neck, hip, shoulder, parts } = p
    const torso = basis(x, u, f),
      headRot = basis(x, hu, x.clone().cross(hu))
    for (const r of [0.42, 0.74, 1.08]) put('ring', 'ring', v(), v(r, r, r), ringRot)
    dim(hip, 0.32, floor ? 0.55 : 0.27)
    dim(shoulder, 0.34, 0.27)
    sphere('shorts', hip, 0.179, 0.118, 0.123, torso)
    put('chest', 'jersey', hip, v(1, 1, 0.75), torso)
    put('rod', 'shorts', add(hip, u, 0.064), v(0.145, 0.043, 0.112), torso)
    put('rod', 'detail', add(hip, u, 0.084), v(0.146, 0.008, 0.114), torso)
    line('skin', shoulder, head, 0.055)
    line('seam', add(shoulder, u, 0.026), add(shoulder, u, 0.044), 0.078)
    const forward = x.clone().cross(hu)
    put('head', 'skin', head, v(1, 1, 1.18), headRot)
    sphere('hair', add(add(head, hu, 0.063), forward, -0.007), 0.093, 0.068, 0.116, headRot)
    sphere('hair', add(add(head, hu, 0.01), forward, -0.047), 0.084, 0.094, 0.079, headRot)
    sphere('skin', add(add(head, hu, -0.026), forward, 0.091), 0.019, 0.027, 0.021, headRot)
    // A small woven mark on the left chest.
    for (let i = 0; i < 2; i++) {
      const mark = add(add(add(hip, u, 0.421), f, 0.122), x, 0.052 + 0.015 * i)
      line('shorts', add(mark, x, -0.006), add(add(mark, u, 0.024), x, 0.009), 0.0055)
    }
    for (const { s, h, knee: k, ankle: a, sole, toe, sh, elbow: e, wrist: w, hand } of parts) {
      sphere('skin', add(head, x, 0.083 * s), 0.015, 0.027, 0.018, headRot)
      limb('thigh', 'skin', h, k)
      limb('short', 'shorts', h, k)
      line('detail', mid(h, k, 0.483), mid(h, k, 0.513), 0.093)
      line('jersey', mid(h, k, 0.513), mid(h, k, 0.527), 0.091)
      sphere('skin', k, 0.055)
      limb('calf', 'skin', k, a)
      line('shoes', mid(k, a, 0.785), mid(k, a, 0.977), 0.042)
      line('sole', mid(k, a, 0.785), mid(k, a, 0.81), 0.043)
      const footRot = basis(sole.clone().cross(toe), sole, toe)
      const shoe = add(add(a, toe, 0.051), sole, -0.037)
      sphere('shoes', shoe, 0.055, 0.047, 0.126, footRot)
      sphere('shoes', add(a, sole, -0.011), 0.05, 0.053, 0.067, footRot)
      sphere('sole', add(shoe, sole, -0.037), 0.056, 0.016, 0.13, footRot)
      sphere('jersey', add(add(shoe, toe, 0.035), sole, 0.038), 0.036, 0.009, 0.036, footRot)
      if (a.y < 0.24) dim(shoe, 0.079, 0.154)
      limb('arm', 'skin', sh, e)
      sphere('jersey', sh, 0.077, 0.074, 0.081, torso)
      line('jersey', sh, mid(sh, e, 0.355), 0.071)
      line('seam', mid(sh, e, 0.35), mid(sh, e, 0.377), 0.069)
      sphere('skin', e, 0.041)
      limb('fore', 'skin', e, w)
      line('grip', mid(e, w, 0.805), mid(e, w, 0.915), 0.032)
      sphere('skin', mid(w, hand, 0.57), 0.038, 0.071, 0.026, faces(Y, sub(hand, w)))
      if (w.y < 0.07) dim(hand, 0.07, 0.09)
      if (id === 'floor' || id === 'chest') {
        const center = mid(w, hand, 0.62)
        line('bar', add(center, X, -0.12), add(center, X, 0.12), 0.017)
        if (id === 'floor')
          for (const side of [-1, 1])
            line('grip', add(center, X, side * 0.071), add(center, X, side * 0.122), 0.073)
        else line('bar', add(center, X, s * 0.12), v(s * 0.422, 0.23, -0.27), 0.025)
      }
    }
    if (id === 'rdl') {
      const a = mid(parts[0].wrist, parts[0].hand)
      line('bar', v(-0.89, a.y, a.z), v(0.89, a.y, a.z), 0.017)
      for (const s of [-1, 1]) {
        line('grip', v(s * 0.653, a.y, a.z), v(s * 0.72, a.y, a.z), 0.171)
        line('detail', v(s * 0.72, a.y, a.z), v(s * 0.724, a.y, a.z), 0.128)
        line('bar', v(s * 0.72, a.y, a.z), v(s * 0.761, a.y, a.z), 0.033)
      }
    }
    if (id === 'goblet') {
      const a = mid(parts[0].wrist, parts[1].wrist)
      line('bar', a, add(a, Y, -0.147), 0.021)
      for (const lift of [0.047, -0.146])
        line('grip', add(a, Y, lift - 0.025), add(a, Y, lift + 0.026), 0.081)
    }
    for (const prop of p.props) {
      const { z, type } = prop
      if (type === 'chair' || type === 'machine') {
        box('grip', v(0, 0.416, z), 0.47, 0.063, 0.421)
        box('detail', v(0, 0.762, z - 0.191), 0.45, 0.643, 0.052)
        for (const s of [-1, 1])
          for (const q of [-1, 1]) box('bar', v(s * 0.191, 0.2, z + 0.166 * q), 0.035, 0.4, 0.035)
        if (type === 'machine') {
          box('grip', v(0, 0.565, z - 0.305), 0.408, 1.13, 0.158)
          box('detail', v(0, 0.191, -0.27), 0.879, 0.085, 0.124)
        }
      }
      if (type === 'rail' || type === 'sideRail') {
        const side = type === 'sideRail'
        for (const s of [-1, 1])
          line(
            'bar',
            v(side ? -0.414 : 0.376 * s, 0, side ? s * 0.376 : z),
            v(side ? -0.414 : 0.376 * s, 1.09, side ? s * 0.376 : z),
            0.018,
          )
        if (side) line('bar', v(-0.414, 1.09, -0.39), v(-0.414, 1.09, 0.39), 0.021)
        else line('bar', v(-0.39, 1.09, z), v(0.39, 1.09, z), 0.021)
      }
      if (type === 'wall') {
        box('wall', v(0, 0.9, z), 1.064, 1.8, 0.012)
        for (const s of [-1, 1]) box('detail', v(s * 0.526, 0.9, z), 0.012, 1.804, 0.016)
      }
    }
    for (let i = ix; i < meshes.length; i++) meshes[i].visible = false
  }
  const samples = Array.from({ length: 13 }, (_, i) => pose(id, i / 12))
  const points = samples.flatMap((q) => [
    q.hip,
    q.head,
    q.shoulder,
    ...q.parts.flatMap((s) => [s.sh, s.elbow, s.hand, s.knee, s.ankle, add(s.ankle, s.toe, 0.18)]),
  ])
  if (id === 'rdl')
    for (const p of samples) for (const s of [-1, 1]) points.push(v(s * 0.91, p.parts[0].wrist.y, 0.15))
  let angle = guides[id][0],
    elevation = floor ? 22 : 7,
    aspect = 1
  if (id === 'clams' || id === 'raise') elevation = 17
  if (id === 'taps') elevation = 54
  if (id === 'touch') elevation = -7
  function view(a = angle, h = elevation) {
    angle = a
    elevation = h
    const yaw = radians(a),
      pitch = radians(h)
    const dir = v(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    const side = Y.clone().cross(dir).normalize(),
      up = dir.clone().cross(side)
    const xs = points.map((p) => p.dot(side)),
      ys = points.map((p) => p.dot(up))
    const x0 = Math.min(...xs) - 0.16,
      x1 = Math.max(...xs) + 0.16,
      y0 = Math.min(...ys) - 0.119,
      y1 = Math.max(...ys) + 0.2
    const center = add(add(v(), side, (x0 + x1) * 0.5), up, (y0 + y1) * 0.5)
    const extent = Math.max(y1 - y0, (x1 - x0) / aspect) * 0.513
    Object.assign(cam, { top: extent, bottom: -extent, left: -extent * aspect, right: extent * aspect })
    cam.position.copy(add(center, dir, 6))
    cam.lookAt(center)
    cam.updateProjectionMatrix()
  }
  function resize(w, h) {
    aspect = w / h
    gl.setSize(w, h, false)
    view()
  }
  return {
    resize,
    view,
    render(t) {
      draw(pose(id, t))
      gl.render(scene, cam)
    },
    dispose() {
      Object.values(geo).forEach((g) => g.dispose())
      Object.values(mat).forEach((m) => m.dispose())
      gl.dispose()
      gl.forceContextLoss()
    },
  }
}
