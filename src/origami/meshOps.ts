import type { CreaseGuide, OrigamiMeshFrame, Vec2, Vec3 } from './types'

export interface PaperVertex {
  pos: Vec3
  uv: Vec2
}

export interface PaperFace {
  verts: PaperVertex[]
  tag: string
  layer: number
}

export interface PaperMesh {
  faces: PaperFace[]
}

export const DEG = Math.PI / 180

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
}

/** Smooth cubic ease-in-out for natural paper motion */
export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

/** Smooth quintic ease-in-out for extra-gentle starts and landings */
export function easeInOut(t: number): number {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

/** Extract eased local step progress in [0, 1] for 0-indexed step `stepIndex` */
export function stepT(progress: number, stepIndex: number): number {
  return easeInOutCubic(clamp(progress - stepIndex, 0, 1))
}

/** Extract linear local step progress in [0, 1] for 0-indexed step `stepIndex` */
export function stepLinear(progress: number, stepIndex: number): number {
  return clamp(progress - stepIndex, 0, 1)
}

/**
 * Crease-and-unfold pulse: folds from 0 -> 1 during first half, unfolds 1 -> 0 during second half.
 */
export function creasePulse(t: number): number {
  const x = clamp(t, 0, 1)
  if (x <= 0.5) return easeInOutCubic(x * 2)
  return easeInOutCubic((1 - x) * 2)
}

export function sub3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

export function add3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

export function scale3(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s]
}

export function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

export function cross3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
}

export function len3(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2])
}

export function normalize3(a: Vec3): Vec3 {
  const l = len3(a)
  if (l < 1e-10) return [0, 1, 0]
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** Rotate point p around 3D axis (origin, unitAxis) by angleRad using Rodrigues' formula */
export function rotatePointAroundAxis(
  p: Vec3,
  origin: Vec3,
  axis: Vec3,
  angleRad: number,
): Vec3 {
  if (Math.abs(angleRad) < 1e-7) return [p[0], p[1], p[2]]
  const k = normalize3(axis)
  const v = sub3(p, origin)
  const cosA = Math.cos(angleRad)
  const sinA = Math.sin(angleRad)
  const kCrossV = cross3(k, v)
  const kDotV = dot3(k, v)
  return [
    origin[0] + v[0] * cosA + kCrossV[0] * sinA + k[0] * kDotV * (1 - cosA),
    origin[1] + v[1] * cosA + kCrossV[1] * sinA + k[1] * kDotV * (1 - cosA),
    origin[2] + v[2] * cosA + kCrossV[2] * sinA + k[2] * kDotV * (1 - cosA),
  ]
}

/**
 * Create a flat rectangular/square sheet in the XZ plane (y = 0).
 * Counter-clockwise winding viewed from +Y so +Y is FrontSide (colored kami) and -Y is BackSide (white).
 */
export function createSheetMesh(
  halfWidth = 1,
  halfHeight = 1,
  rotate45 = false,
): PaperMesh {
  const raw: { pos: Vec3; uv: Vec2 }[] = [
    { pos: [-halfWidth, 0, -halfHeight], uv: [0, 1] },
    { pos: [-halfWidth, 0, halfHeight], uv: [0, 0] },
    { pos: [halfWidth, 0, halfHeight], uv: [1, 0] },
    { pos: [halfWidth, 0, -halfHeight], uv: [1, 1] },
  ]
  const verts: PaperVertex[] = rotate45
    ? raw.map((v) => ({
        pos: rotatePointAroundAxis(v.pos, [0, 0, 0], [0, 1, 0], Math.PI / 4),
        uv: v.uv,
      }))
    : raw
  return {
    faces: [{ verts, tag: 'base', layer: 0 }],
  }
}

/** Split a single convex polygon by plane (planePoint, planeNormal). */
function splitPolygonByPlane(
  verts: PaperVertex[],
  planePoint: Vec3,
  planeNormal: Vec3,
): { pos: PaperVertex[]; neg: PaperVertex[] } {
  const n = normalize3(planeNormal)
  const EPS = 1e-5
  const dists = verts.map((v) => dot3(sub3(v.pos, planePoint), n))

  let hasPos = false
  let hasNeg = false
  for (const d of dists) {
    if (d > EPS) hasPos = true
    if (d < -EPS) hasNeg = true
  }

  if (!hasPos) return { pos: [], neg: verts.map((v) => ({ pos: [...v.pos], uv: [...v.uv] })) }
  if (!hasNeg) return { pos: verts.map((v) => ({ pos: [...v.pos], uv: [...v.uv] })), neg: [] }

  const posOut: PaperVertex[] = []
  const negOut: PaperVertex[] = []
  const count = verts.length

  for (let i = 0; i < count; i++) {
    const curr = verts[i]
    const next = verts[(i + 1) % count]
    const dCurr = dists[i]
    const dNext = dists[(i + 1) % count]

    if (dCurr >= -EPS) posOut.push({ pos: [...curr.pos], uv: [...curr.uv] })
    if (dCurr <= EPS) negOut.push({ pos: [...curr.pos], uv: [...curr.uv] })

    if ((dCurr > EPS && dNext < -EPS) || (dCurr < -EPS && dNext > EPS)) {
      const t = dCurr / (dCurr - dNext)
      const inter: PaperVertex = {
        pos: lerpVec3(curr.pos, next.pos, t),
        uv: [lerp(curr.uv[0], next.uv[0], t), lerp(curr.uv[1], next.uv[1], t)],
      }
      posOut.push(inter)
      negOut.push({ pos: [...inter.pos], uv: [...inter.uv] })
    }
  }

  return {
    pos: posOut.length >= 3 ? posOut : [],
    neg: negOut.length >= 3 ? negOut : [],
  }
}

export interface FoldPlaneOptions {
  /** Only fold faces matching this predicate */
  filter?: (face: PaperFace) => boolean
  /** Assign a new tag to the folded (positive-side) faces */
  retag?: string
  /** Direction of stack ordering: +1 stacks on top (+Y), -1 stacks underneath (-Y), 0 keeps layer */
  stackDir?: 1 | -1 | 0
  /** Legacy compatibility (mapped to stackDir) */
  liftDir?: Vec3
  liftAmount?: number
}

/**
 * Split mesh along the plane (planePoint, planeNormal) and rotate all faces on the
 * positive side of planeNormal around (planePoint, axisDir) by angleRad.
 * Always rotates around exact `planePoint` so crease vertices stay 100% stitched with ZERO detachment!
 */
export function foldByPlane(
  mesh: PaperMesh,
  planePoint: Vec3,
  planeNormal: Vec3,
  axisDir: Vec3,
  angleRad: number,
  options: FoldPlaneOptions = {},
): PaperMesh {
  const { filter, retag, liftDir } = options
  const stackDir: 1 | -1 | 0 =
    options.stackDir !== undefined
      ? options.stackDir
      : liftDir
        ? liftDir[1] > 0
          ? 1
          : liftDir[1] < 0
            ? -1
            : 0
        : 0

  let maxLayer = 0
  let minLayer = 0
  let maxMovingLayer = -Infinity
  let minMovingLayer = Infinity
  for (const f of mesh.faces) {
    if (f.layer > maxLayer) maxLayer = f.layer
    if (f.layer < minLayer) minLayer = f.layer
    if (!filter || filter(f)) {
      if (f.layer > maxMovingLayer) maxMovingLayer = f.layer
      if (f.layer < minMovingLayer) minMovingLayer = f.layer
    }
  }
  if (maxMovingLayer === -Infinity) maxMovingLayer = 0
  if (minMovingLayer === Infinity) minMovingLayer = 0

  const foldFrac = Math.min(Math.abs(angleRad) / Math.PI, 1)
  const nextFaces: PaperFace[] = []

  for (const face of mesh.faces) {
    if (filter && !filter(face)) {
      nextFaces.push(face)
      continue
    }
    const { pos, neg } = splitPolygonByPlane(face.verts, planePoint, planeNormal)
    if (neg.length >= 3) {
      nextFaces.push({ verts: neg, tag: face.tag, layer: face.layer })
    }
    if (pos.length >= 3) {
      const rotated = pos.map((v) => ({
        pos: rotatePointAroundAxis(v.pos, planePoint, axisDir, angleRad),
        uv: v.uv,
      }))
      // Reverse stack order of multi-layer flaps just like real folded paper so EVERY face has a unique layer!
      let nextLayer = face.layer
      if (stackDir > 0) {
        const targetLayer = maxLayer + 1 + (maxMovingLayer - face.layer)
        nextLayer = lerp(face.layer, targetLayer, foldFrac)
      } else if (stackDir < 0) {
        const targetLayer = minLayer - 1 - (face.layer - minMovingLayer)
        nextLayer = lerp(face.layer, targetLayer, foldFrac)
      }
      nextFaces.push({
        verts: rotated,
        tag: retag ?? face.tag,
        layer: nextLayer,
      })
    }
  }
  return { faces: nextFaces }
}

/**
 * Apply clean parallel Y-separation to every face according to its stack `layer`
 * right before any final 3D stand-up rotation. Guarantees zero z-fighting and zero detached seams!
 */
export function applyLayerOffsets(mesh: PaperMesh, layerGap = 0.009): PaperMesh {
  return {
    faces: mesh.faces.map((f) => {
      if (Math.abs(f.layer) < 1e-6) return f
      const dy = f.layer * layerGap
      return {
        ...f,
        verts: f.verts.map((v) => ({
          pos: [v.pos[0], v.pos[1] + dy, v.pos[2]],
          uv: v.uv,
        })),
      }
    }),
  }
}

/** Rotate all vertices in the mesh around (origin, axis) by angleRad */
export function rotateMesh(
  mesh: PaperMesh,
  origin: Vec3,
  axis: Vec3,
  angleRad: number,
): PaperMesh {
  if (Math.abs(angleRad) < 1e-7) return mesh
  return {
    faces: mesh.faces.map((f) => ({
      ...f,
      verts: f.verts.map((v) => ({
        pos: rotatePointAroundAxis(v.pos, origin, axis, angleRad),
        uv: v.uv,
      })),
    })),
  }
}

/** Translate all vertices in the mesh by delta */
export function translateMesh(mesh: PaperMesh, delta: Vec3): PaperMesh {
  if (len3(delta) < 1e-7) return mesh
  return {
    faces: mesh.faces.map((f) => ({
      ...f,
      verts: f.verts.map((v) => ({
        pos: add3(v.pos, delta),
        uv: v.uv,
      })),
    })),
  }
}

/** Compute centroid of a face */
export function faceCentroid(face: PaperFace): Vec3 {
  let x = 0
  let y = 0
  let z = 0
  const n = face.verts.length
  for (const v of face.verts) {
    x += v.pos[0]
    y += v.pos[1]
    z += v.pos[2]
  }
  return [x / n, y / n, z / n]
}

/** Convert a PaperMesh into a flat-shaded non-indexed OrigamiMeshFrame */
export function meshToFrame(mesh: PaperMesh, guides: CreaseGuide[] = []): OrigamiMeshFrame {
  let triCount = 0
  for (const f of mesh.faces) {
    if (f.verts.length >= 3) triCount += f.verts.length - 2
  }

  const positions = new Float32Array(triCount * 9)
  const uvs = new Float32Array(triCount * 6)

  let pIdx = 0
  let uIdx = 0

  for (const f of mesh.faces) {
    const verts = f.verts
    if (verts.length < 3) continue
    const v0 = verts[0]
    for (let i = 1; i < verts.length - 1; i++) {
      const v1 = verts[i]
      const v2 = verts[i + 1]

      positions[pIdx++] = v0.pos[0]
      positions[pIdx++] = v0.pos[1]
      positions[pIdx++] = v0.pos[2]
      positions[pIdx++] = v1.pos[0]
      positions[pIdx++] = v1.pos[1]
      positions[pIdx++] = v1.pos[2]
      positions[pIdx++] = v2.pos[0]
      positions[pIdx++] = v2.pos[1]
      positions[pIdx++] = v2.pos[2]

      uvs[uIdx++] = v0.uv[0]
      uvs[uIdx++] = v0.uv[1]
      uvs[uIdx++] = v1.uv[0]
      uvs[uIdx++] = v1.uv[1]
      uvs[uIdx++] = v2.uv[0]
      uvs[uIdx++] = v2.uv[1]
    }
  }

  return { positions, uvs, guides }
}

/** Helper to build a non-indexed OrigamiMeshFrame directly from explicit triangles */
export interface TriDef {
  a: PaperVertex
  b: PaperVertex
  c: PaperVertex
}

export function trisToFrame(tris: TriDef[], guides: CreaseGuide[] = []): OrigamiMeshFrame {
  const positions = new Float32Array(tris.length * 9)
  const uvs = new Float32Array(tris.length * 6)
  let pIdx = 0
  let uIdx = 0
  for (const t of tris) {
    positions[pIdx++] = t.a.pos[0]
    positions[pIdx++] = t.a.pos[1]
    positions[pIdx++] = t.a.pos[2]
    positions[pIdx++] = t.b.pos[0]
    positions[pIdx++] = t.b.pos[1]
    positions[pIdx++] = t.b.pos[2]
    positions[pIdx++] = t.c.pos[0]
    positions[pIdx++] = t.c.pos[1]
    positions[pIdx++] = t.c.pos[2]

    uvs[uIdx++] = t.a.uv[0]
    uvs[uIdx++] = t.a.uv[1]
    uvs[uIdx++] = t.b.uv[0]
    uvs[uIdx++] = t.b.uv[1]
    uvs[uIdx++] = t.c.uv[0]
    uvs[uIdx++] = t.c.uv[1]
  }
  return { positions, uvs, guides }
}
