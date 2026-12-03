import type { OrigamiMeshFrame } from './types'

export interface ThickPaperGeometryData {
  frontPositions: Float32Array
  frontUvs: Float32Array
  backPositions: Float32Array
  backUvs: Float32Array
  sidePositions: Float32Array
  outlinePositions: Float32Array
}

/**
 * Extrude a flat-shaded non-indexed OrigamiMeshFrame into a solid, tactile sheet of paper
 * with real physical thickness (front kami face, back white face, paper-pulp edge walls)
 * and clean minimalist outline segments along boundary and crease edges.
 */
export function buildThickPaperData(
  frame: OrigamiMeshFrame,
  thickness = 0.012,
): ThickPaperGeometryData {
  const srcPos = frame.positions
  const srcUvs = frame.uvs
  const triCount = Math.floor(srcPos.length / 9)
  const halfT = thickness * 0.5

  const frontPositions = new Float32Array(triCount * 9)
  const frontUvs = new Float32Array(triCount * 6)
  const backPositions = new Float32Array(triCount * 9)
  const backUvs = new Float32Array(triCount * 6)

  // Each triangle has 3 edges -> 3 side quads -> 6 side triangles -> 54 floats
  // We'll only emit side walls & outlines on real boundary/crease edges to keep it ultra-clean!
  // Quantize vertices to detect shared edges & compute dihedral angle between adjacent faces.
  const QUANT = 1000
  const keyOf = (x: number, y: number, z: number) =>
    `${Math.round(x * QUANT)},${Math.round(y * QUANT)},${Math.round(z * QUANT)}`

  interface TriInfo {
    ax: number; ay: number; az: number
    bx: number; by: number; bz: number
    cx: number; cy: number; cz: number
    nx: number; ny: number; nz: number
    valid: boolean
  }

  const tris: TriInfo[] = new Array(triCount)
  // Map undirected edge key -> list of { triIdx, nx, ny, nz }
  const edgeMap = new Map<string, { nx: number; ny: number; nz: number }[]>()

  const edgeKey = (k1: string, k2: string) => (k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`)

  for (let i = 0; i < triCount; i++) {
    const p = i * 9
    const u = i * 6
    const ax = srcPos[p], ay = srcPos[p + 1], az = srcPos[p + 2]
    const bx = srcPos[p + 3], by = srcPos[p + 4], bz = srcPos[p + 5]
    const cx = srcPos[p + 6], cy = srcPos[p + 7], cz = srcPos[p + 8]

    // Face normal (B - A) x (C - A)
    const abx = bx - ax, aby = by - ay, abz = bz - az
    const acx = cx - ax, acy = cy - ay, acz = cz - az
    let nx = aby * acz - abz * acy
    let ny = abz * acx - abx * acz
    let nz = abx * acy - aby * acx
    const len = Math.hypot(nx, ny, nz)

    const valid = len > 1e-6
    if (valid) {
      nx /= len
      ny /= len
      nz /= len
    } else {
      nx = 0; ny = 1; nz = 0
    }

    tris[i] = { ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, valid }

    const ox = nx * halfT
    const oy = ny * halfT
    const oz = nz * halfT

    // Front triangle (+halfT)
    frontPositions[p] = ax + ox
    frontPositions[p + 1] = ay + oy
    frontPositions[p + 2] = az + oz
    frontPositions[p + 3] = bx + ox
    frontPositions[p + 4] = by + oy
    frontPositions[p + 5] = bz + oz
    frontPositions[p + 6] = cx + ox
    frontPositions[p + 7] = cy + oy
    frontPositions[p + 8] = cz + oz

    frontUvs[u] = srcUvs[u]
    frontUvs[u + 1] = srcUvs[u + 1]
    frontUvs[u + 2] = srcUvs[u + 2]
    frontUvs[u + 3] = srcUvs[u + 3]
    frontUvs[u + 4] = srcUvs[u + 4]
    frontUvs[u + 5] = srcUvs[u + 5]

    // Back triangle (-halfT, reversed winding A, C, B so outward normal is -N)
    backPositions[p] = ax - ox
    backPositions[p + 1] = ay - oy
    backPositions[p + 2] = az - oz
    backPositions[p + 3] = cx - ox
    backPositions[p + 4] = cy - oy
    backPositions[p + 5] = cz - oz
    backPositions[p + 6] = bx - ox
    backPositions[p + 7] = by - oy
    backPositions[p + 8] = bz - oz

    backUvs[u] = srcUvs[u]
    backUvs[u + 1] = srcUvs[u + 1]
    backUvs[u + 2] = srcUvs[u + 4]
    backUvs[u + 3] = srcUvs[u + 5]
    backUvs[u + 4] = srcUvs[u + 2]
    backUvs[u + 5] = srcUvs[u + 3]

    if (valid) {
      const ka = keyOf(ax, ay, az)
      const kb = keyOf(bx, by, bz)
      const kc = keyOf(cx, cy, cz)
      const pairs: [string, string][] = [
        [ka, kb],
        [kb, kc],
        [kc, ka],
      ]
      for (const [k1, k2] of pairs) {
        if (k1 === k2) continue
        const ek = edgeKey(k1, k2)
        let list = edgeMap.get(ek)
        if (!list) {
          list = []
          edgeMap.set(ek, list)
        }
        list.push({ nx, ny, nz })
      }
    }
  }

  // Build paper-edge side walls and minimalist ink outlines for boundary & sharp crease edges
  const sideList: number[] = []
  const outlineList: number[] = []
  const emittedOutlineEdges = new Set<string>()

  // Cosine threshold: edges with normal angle > ~14° (cos < 0.97) or boundary edges (count === 1)
  const CREASE_COS = 0.97

  const pushSideQuad = (
    x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number,
    ox: number, oy: number, oz: number,
  ) => {
    const f1x = x1 + ox, f1y = y1 + oy, f1z = z1 + oz
    const f2x = x2 + ox, f2y = y2 + oy, f2z = z2 + oz
    const b1x = x1 - ox, b1y = y1 - oy, b1z = z1 - oz
    const b2x = x2 - ox, b2y = y2 - oy, b2z = z2 - oz

    // Two triangles forming the thin paper rim
    sideList.push(
      f1x, f1y, f1z, b1x, b1y, b1z, f2x, f2y, f2z,
      f2x, f2y, f2z, b1x, b1y, b1z, b2x, b2y, b2z,
    )
  }

  for (let i = 0; i < triCount; i++) {
    const t = tris[i]
    if (!t.valid) continue

    const ox = t.nx * halfT
    const oy = t.ny * halfT
    const oz = t.nz * halfT

    const verts: [number, number, number][] = [
      [t.ax, t.ay, t.az],
      [t.bx, t.by, t.bz],
      [t.cx, t.cy, t.cz],
    ]
    const keys = verts.map(([x, y, z]) => keyOf(x, y, z))

    for (let e = 0; e < 3; e++) {
      const i1 = e
      const i2 = (e + 1) % 3
      const k1 = keys[i1]
      const k2 = keys[i2]
      if (k1 === k2) continue

      const ek = edgeKey(k1, k2)
      const adj = edgeMap.get(ek)
      const isBoundary = !adj || adj.length === 1

      let isCrease = false
      if (!isBoundary && adj.length >= 2) {
        const n0 = adj[0]
        for (let j = 1; j < adj.length; j++) {
          const dot = n0.nx * adj[j].nx + n0.ny * adj[j].ny + n0.nz * adj[j].nz
          if (Math.abs(dot) < CREASE_COS) {
            isCrease = true
            break
          }
        }
      }

      const [x1, y1, z1] = verts[i1]
      const [x2, y2, z2] = verts[i2]

      if (isBoundary || isCrease) {
        pushSideQuad(x1, y1, z1, x2, y2, z2, ox, oy, oz)

        // Emit crisp minimalist outline on both front & back rim of boundary edges,
        // and a single clean crease line on sharp folds
        if (isBoundary) {
          outlineList.push(
            x1 + ox * 1.08, y1 + oy * 1.08, z1 + oz * 1.08,
            x2 + ox * 1.08, y2 + oy * 1.08, z2 + oz * 1.08,
            x1 - ox * 1.08, y1 - oy * 1.08, z1 - oz * 1.08,
            x2 - ox * 1.08, y2 - oy * 1.08, z2 - oz * 1.08,
          )
        } else if (!emittedOutlineEdges.has(ek)) {
          emittedOutlineEdges.add(ek)
          outlineList.push(
            x1 + ox * 1.08, y1 + oy * 1.08, z1 + oz * 1.08,
            x2 + ox * 1.08, y2 + oy * 1.08, z2 + oz * 1.08,
          )
        }
      }
    }
  }

  return {
    frontPositions,
    frontUvs,
    backPositions,
    backUvs,
    sidePositions: new Float32Array(sideList),
    outlinePositions: new Float32Array(outlineList),
  }
}
