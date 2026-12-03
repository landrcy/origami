import { lerpVec3, stepT, trisToFrame } from '../meshOps'
import type { TriDef } from '../meshOps'
import type { CreaseGuide, OrigamiModel, OrigamiStep, Vec3 } from '../types'

interface FoldFrame {
  frame_title?: string
  frame_description?: string
  vertices_coords?: number[][]
  faces_vertices?: number[][]
  edges_vertices?: [number, number][]
  edges_assignment?: string[]
}

interface FoldFile extends FoldFrame {
  file_title?: string
  file_author?: string
  file_description?: string
  file_frames?: FoldFrame[]
}

function normalizeCoords(raw: number[][]): Vec3[] {
  if (raw.length === 0) return []
  let minX = Infinity,
    maxX = -Infinity
  let minY = Infinity,
    maxY = -Infinity
  let minZ = Infinity,
    maxZ = -Infinity

  const pts: Vec3[] = raw.map((c) => {
    const x = c[0] ?? 0
    const y = c[1] ?? 0
    const z = c[2] ?? 0
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
    return [x, z, -y] // Map FOLD Z-up to Three.js Y-up
  })

  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  const cz = (minZ + maxZ) / 2
  const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1e-4)
  const scale = 2.0 / span

  return pts.map((p) => [
    (p[0] - cx) * scale,
    (p[1] - cz) * scale,
    (p[2] + cy) * scale,
  ])
}

/**
 * Parse a standard .fold JSON file into an interactive OrigamiModel.
 * Supports both multi-frame animated .fold files (`file_frames`) and single-frame 3D .fold files
 * (which animate smoothly from their flat projection to their 3D folded coordinates).
 */
export function parseFoldFile(jsonText: string, filename: string): OrigamiModel {
  const data = JSON.parse(jsonText) as FoldFile
  const title = data.file_title || filename.replace(/\.fold$/i, '')

  // Gather keyframes
  const frames: { coords: Vec3[]; faces: number[][]; guides: CreaseGuide[]; title: string; caption: string }[] = []

  const baseFaces = data.faces_vertices ?? []
  const baseEdges = data.edges_vertices ?? []
  const baseAssign = data.edges_assignment ?? []

  if (data.file_frames && data.file_frames.length >= 2) {
    for (let i = 0; i < data.file_frames.length; i++) {
      const f = data.file_frames[i]
      const coords = normalizeCoords(f.vertices_coords ?? data.vertices_coords ?? [])
      const faces = f.faces_vertices ?? baseFaces
      const edges = f.edges_vertices ?? baseEdges
      const assign = f.edges_assignment ?? baseAssign
      const guides: CreaseGuide[] = []
      for (let e = 0; e < edges.length; e++) {
        const a = assign[e]
        if (a === 'V' || a === 'M') {
          const [i0, i1] = edges[e]
          if (coords[i0] && coords[i1]) {
            guides.push({
              from: coords[i0],
              to: coords[i1],
              type: a === 'V' ? 'valley' : 'mountain',
            })
          }
        }
      }
      frames.push({
        coords,
        faces,
        guides,
        title: f.frame_title || `Fold Step ${i}`,
        caption: f.frame_description || `Transition to frame ${i + 1} of ${data.file_frames.length}.`,
      })
    }
  } else if (data.vertices_coords && baseFaces.length > 0) {
    const folded = normalizeCoords(data.vertices_coords)
    // Flat start frame (projected onto XZ plane)
    const flat: Vec3[] = folded.map((p) => [p[0], 0, p[2]])
    const guides: CreaseGuide[] = []
    for (let e = 0; e < baseEdges.length; e++) {
      const a = baseAssign[e]
      if (a === 'V' || a === 'M') {
        const [i0, i1] = baseEdges[e]
        if (flat[i0] && flat[i1]) {
          guides.push({
            from: [flat[i0][0], 0.01, flat[i0][2]],
            to: [flat[i1][0], 0.01, flat[i1][2]],
            type: a === 'V' ? 'valley' : 'mountain',
          })
        }
      }
    }
    frames.push({ coords: flat, faces: baseFaces, guides, title: 'Flat Sheet', caption: 'Starting sheet.' })
    frames.push({
      coords: folded,
      faces: baseFaces,
      guides: [],
      title: 'Fold Along Creases',
      caption: data.file_description || 'Smoothly fold the imported .fold geometry into 3D.',
    })
  } else {
    throw new Error('This .fold file does not contain vertices_coords and faces_vertices.')
  }

  const steps: OrigamiStep[] = frames.slice(1).map((f) => ({
    title: f.title,
    caption: f.caption,
    foldType: 'valley',
  }))

  return {
    id: `fold-${Date.now()}`,
    name: title,
    japaneseName: 'FOLD Import',
    difficulty: 'Intermediate',
    defaultColor: '#C59642',
    description: data.file_description || `Imported from ${filename}`,
    steps,
    evaluate(progress: number) {
      const maxStep = steps.length
      const clamped = Math.max(0, Math.min(progress, maxStep))
      const idx = Math.min(Math.floor(clamped), maxStep - 1)
      const t = stepT(clamped, idx)

      const fA = frames[idx]
      const fB = frames[idx + 1]
      const coords = fA.coords.map((p, i) =>
        fB.coords[i] ? lerpVec3(p, fB.coords[i], t) : p,
      )
      const faces = fA.faces.length ? fA.faces : fB.faces

      const tris: TriDef[] = []
      for (const poly of faces) {
        if (poly.length < 3) continue
        const p0 = coords[poly[0]]
        if (!p0) continue
        for (let i = 1; i < poly.length - 1; i++) {
          const p1 = coords[poly[i]]
          const p2 = coords[poly[i + 1]]
          if (!p1 || !p2) continue
          tris.push({
            a: { pos: p0, uv: [(p0[0] + 1) / 2, (p0[2] + 1) / 2] },
            b: { pos: p1, uv: [(p1[0] + 1) / 2, (p1[2] + 1) / 2] },
            c: { pos: p2, uv: [(p2[0] + 1) / 2, (p2[2] + 1) / 2] },
          })
        }
      }
      return trisToFrame(tris, fA.guides)
    },
  }
}
