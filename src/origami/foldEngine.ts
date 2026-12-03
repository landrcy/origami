import ear from 'rabbit-ear'
import { DEG, easeInOutCubic, rotatePointAroundAxis } from './meshOps'
import { CreasePatternSolver } from './solver'
import type { CreaseSpec } from './solver'
import type { OrigamiModel, OrigamiStep, Vec2, Vec3 } from './types'

export interface FoldObject {
  file_title?: string
  file_description?: string
  vertices_coords?: number[][]
  edges_vertices?: [number, number][]
  edges_assignment?: string[]
  edges_foldAngle?: (number | null)[]
  faces_vertices?: number[][]
}

export interface LibraryPatternMeta {
  id: string
  name: string
  japaneseName: string
  difficulty: 'Simple' | 'Classic' | 'Intermediate'
  defaultColor: string
  description: string
  /** Optional display rotation (degrees around X, Y, Z) to present the finished 3D sculpture upright */
  displayRotateDeg?: Vec3
  /** Optional vertical lift when folded */
  liftY?: number
  /** Max fold tightness factor (default 0.955 -> ~172° natural origami springiness) */
  maxFoldFactor?: number
  /** Custom step titles/captions (defaults to 4 clean progressive stages) */
  steps?: OrigamiStep[]
}

const DEFAULT_STEPS: OrigamiStep[] = [
  {
    title: 'Pre-Crease & Gather',
    caption: 'Begin folding along all valley and mountain creases to gather the sheet.',
    foldType: 'valley',
  },
  {
    title: 'Half-Fold Structure',
    caption: 'Bring the creases to 50% as the 3D origami base takes shape.',
    foldType: 'squash',
  },
  {
    title: 'Deepen the Folds',
    caption: 'Draw the flaps inward to 75% to sharpen the silhouette.',
    foldType: 'petal',
  },
  {
    title: 'Final Sculpted Form',
    caption: 'Complete the fold into its finished 3D origami posture.',
    foldType: 'open',
  },
]

/** Ensure every triangle is strictly CCW viewed from +Y so FrontSide always faces +Y */
function ensureCCW(verts: Vec2[], a: number, b: number, c: number): [number, number, number] {
  const [ax, az] = verts[a]
  const [bx, bz] = verts[b]
  const [cx, cz] = verts[c]
  const crossY = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
  return crossY < 0 ? [a, b, c] : [a, c, b]
}

/**
 * Convert a validated FOLD object (from Rabbit Ear svgToFold or user .fold upload)
 * into a lazy-baked interactive OrigamiModel powered by CreasePatternSolver.
 */
export function createModelFromFold(foldInput: FoldObject, meta: LibraryPatternMeta): OrigamiModel {
  const steps = meta.steps ?? DEFAULT_STEPS
  const totalSteps = steps.length
  const maxFoldFactor = meta.maxFoldFactor ?? 0.955

  let cachedSolver: CreasePatternSolver | null = null

  function getSolver(): CreasePatternSolver {
    if (cachedSolver) return cachedSolver

    const rawCoords = foldInput.vertices_coords ?? []
    const rawFaces = foldInput.faces_vertices ?? []
    const rawEdges = foldInput.edges_vertices ?? []
    const rawAssign = foldInput.edges_assignment ?? []
    const rawAngles = foldInput.edges_foldAngle ?? []

    if (rawCoords.length === 0 || rawFaces.length === 0) {
      throw new Error(`FOLD model "${meta.name}" is missing vertices_coords or faces_vertices.`)
    }

    // Normalize 2D coordinates cleanly into [-1, 1] x [-1, 1] centered at (0, 0)
    let minX = Infinity, maxX = -Infinity
    let minY = Infinity, maxY = -Infinity
    for (const c of rawCoords) {
      const x = c[0] ?? 0
      const y = c[1] ?? 0
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    const scale = 2.0 / Math.max(maxX - minX, maxY - minY, 1e-4)

    const vertices: Vec2[] = rawCoords.map((c) => [
      ((c[0] ?? 0) - cx) * scale,
      ((c[1] ?? 0) - cy) * scale,
    ])

    // Triangulate every polygon face cleanly (fan triangulation for convex faces)
    const faces: [number, number, number][] = []
    for (const poly of rawFaces) {
      if (poly.length < 3) continue
      const v0 = poly[0]
      for (let i = 1; i < poly.length - 1; i++) {
        faces.push(ensureCCW(vertices, v0, poly[i], poly[i + 1]))
      }
    }

    // Build CreaseSpecs from real FOLD edges_assignment & edges_foldAngle
    const creases: CreaseSpec[] = []
    for (let i = 0; i < rawEdges.length; i++) {
      const [a, b] = rawEdges[i]
      const assign = (rawAssign[i] ?? '').toUpperCase()
      if (assign !== 'M' && assign !== 'V') continue

      let deg = rawAngles[i]
      if (deg === null || deg === undefined || Number.isNaN(deg)) {
        deg = assign === 'M' ? -180 : 180
      } else {
        // Ensure sign matches M (-) / V (+) assignment
        if (assign === 'M' && deg > 0) deg = -deg
        if (assign === 'V' && deg < 0) deg = -deg
      }

      const finalRad = deg * maxFoldFactor * DEG
      const guideType: 'valley' | 'mountain' = assign === 'V' ? 'valley' : 'mountain'

      creases.push({
        a,
        b,
        targetAngle: (progress: number) => {
          const globalT = easeInOutCubic(progress / totalSteps)
          return finalRad * globalT
        },
        activeGuide: (progress: number) => {
          // Show crisp crease lines cleanly during early folding, fading out once fully sculpted
          return progress < totalSteps * 0.72 ? guideType : null
        },
      })
    }

    const rotDeg = meta.displayRotateDeg
    const liftY = meta.liftY ?? 0.12

    cachedSolver = new CreasePatternSolver(
      {
        vertices,
        faces,
        creases,
        postTransform: (pos: Vec3, progress: number): Vec3 => {
          const t = easeInOutCubic(progress / totalSteps)
          let r: Vec3 = pos
          if (rotDeg && t > 0) {
            if (rotDeg[0]) r = rotatePointAroundAxis(r, [0, 0, 0], [1, 0, 0], rotDeg[0] * DEG * t)
            if (rotDeg[1]) r = rotatePointAroundAxis(r, [0, 0, 0], [0, 1, 0], rotDeg[1] * DEG * t)
            if (rotDeg[2]) r = rotatePointAroundAxis(r, [0, 0, 0], [0, 0, 1], rotDeg[2] * DEG * t)
          }
          return [r[0], r[1] + liftY * t, r[2]]
        },
      },
      totalSteps,
      14,
    )

    return cachedSolver
  }

  return {
    id: meta.id,
    name: meta.name,
    japaneseName: meta.japaneseName,
    difficulty: meta.difficulty,
    defaultColor: meta.defaultColor,
    description: meta.description,
    steps,
    evaluate(progress: number) {
      return getSolver().evaluate(progress)
    },
  }
}

/**
 * Lift Inkscape-style inline CSS (`style="stroke:#0000ff;stroke-opacity:0.5"`)
 * into standard XML `stroke` and `opacity` attributes so Rabbit Ear's svgToFold
 * parses all mountain/valley creases and fold angles reliably.
 */
function normalizeSvgInlineStyles(svgString: string): string {
  return svgString.replace(/<([a-zA-Z0-9:_-]+)([^>]*?)\s+style="([^"]*)"([^>]*?)(\/?)>/g, (_m, tag, before, styleStr, after, selfClose) => {
    let extra = ''
    const hasStroke = /\bstroke\s*=/.test(before + after)
    const hasOpacity = /\bopacity\s*=/.test(before + after)

    const strokeMatch = styleStr.match(/(?:^|;)\s*stroke\s*:\s*([^;]+)/i)
    if (strokeMatch && !hasStroke) {
      extra += ` stroke="${strokeMatch[1].trim()}"`
    }

    const opMatch =
      styleStr.match(/(?:^|;)\s*stroke-opacity\s*:\s*([^;]+)/i) ||
      styleStr.match(/(?:^|;)\s*opacity\s*:\s*([^;]+)/i)
    if (opMatch && !hasOpacity) {
      extra += ` opacity="${opMatch[1].trim()}"`
    }

    return `<${tag}${before}${extra} style="${styleStr}"${after}${selfClose}>`
  })
}

/**
 * Parse an Origami Simulator SVG crease pattern via Rabbit Ear (`ear.convert.svgToFold`)
 * and build a ready-to-fold 3D OrigamiModel.
 */
export function createModelFromSvg(svgString: string, meta: LibraryPatternMeta): OrigamiModel {
  let cachedModel: OrigamiModel | null = null

  function getModel(): OrigamiModel {
    if (!cachedModel) {
      const normalized = normalizeSvgInlineStyles(svgString)
      const fold = ear.convert.svgToFold(normalized, {}) as FoldObject
      cachedModel = createModelFromFold(fold, meta)
    }
    return cachedModel
  }

  const steps = meta.steps ?? DEFAULT_STEPS
  return {
    id: meta.id,
    name: meta.name,
    japaneseName: meta.japaneseName,
    difficulty: meta.difficulty,
    defaultColor: meta.defaultColor,
    description: meta.description,
    steps,
    evaluate(progress: number) {
      return getModel().evaluate(progress)
    },
  }
}
