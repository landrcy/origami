import {
  applyLayerOffsets,
  createSheetMesh,
  DEG,
  foldByPlane,
  lerp,
  lerpVec3,
  meshToFrame,
  rotateMesh,
  rotatePointAroundAxis,
  stepLinear,
  stepT,
  translateMesh,
  trisToFrame,
} from '../meshOps'
import type { PaperVertex, TriDef } from '../meshOps'
import type { CreaseGuide, OrigamiModel, Vec2, Vec3 } from '../types'

const W = 0.72
const H = 1.0

function vtx(pos: Vec3, uv: Vec2): PaperVertex {
  return { pos, uv }
}

/**
 * Steps 0..3 (progress 0 -> 4):
 * Exact single-line hinge folds from a rectangular sheet -> classic Paper Hat!
 * White side up initially so the finished 3D Boat hull & sail are vibrant colored kami.
 */
function buildHatPhase(progress: number) {
  let mesh = rotateMesh(createSheetMesh(W, H, false), [0, 0, 0], [0, 0, 1], Math.PI)
  const guides: CreaseGuide[] = []
  const activeStep = Math.floor(Math.min(progress, 3.999))

  // Step 0: Book fold top half (z < 0) down onto bottom half (z > 0)
  const t0 = stepT(progress, 0)
  if (activeStep === 0 && stepLinear(progress, 0) < 0.85) {
    guides.push({ from: [-W, 0.012, 0], to: [W, 0.012, 0], type: 'valley' })
  }
  if (t0 > 0) {
    mesh = foldByPlane(mesh, [0, 0, 0], [0, 0, -1], [1, 0, 0], t0 * Math.PI, {
      retag: 'front',
      stackDir: 1,
    })
  }

  // Step 1: Fold top-left and top-right corners down to center line x = 0
  const t1 = stepT(progress, 1)
  if (activeStep === 1 && stepLinear(progress, 1) < 0.85) {
    guides.push(
      { from: [0, 0.022, 0], to: [-W, 0.022, W], type: 'valley' },
      { from: [0, 0.022, 0], to: [W, 0.022, W], type: 'valley' },
    )
  }
  if (t1 > 0) {
    mesh = foldByPlane(mesh, [0, 0, 0], [-1, 0, -1], [1, 0, -1], t1 * Math.PI, {
      retag: 'roofL',
      stackDir: 1,
    })
    mesh = foldByPlane(mesh, [0, 0, 0], [1, 0, -1], [1, 0, 1], t1 * Math.PI, {
      retag: 'roofR',
      stackDir: 1,
    })
  }

  // Step 2: Fold front bottom brim (z > W) up over triangle
  const t2 = stepT(progress, 2)
  if (activeStep === 2 && stepLinear(progress, 2) < 0.85) {
    guides.push({ from: [-W, 0.036, W], to: [W, 0.036, W], type: 'valley' })
  }
  if (t2 > 0) {
    mesh = foldByPlane(mesh, [0, 0, W], [0, 0, 1], [-1, 0, 0], t2 * Math.PI, {
      filter: (f) => f.tag === 'front',
      retag: 'brimFront',
      stackDir: 1,
    })
  }

  // Step 3: Mountain fold back bottom brim up behind triangle -> Paper Hat!
  const t3 = stepT(progress, 3)
  if (activeStep === 3 && stepLinear(progress, 3) < 0.85) {
    guides.push({ from: [-W, -0.02, W], to: [W, -0.02, W], type: 'mountain' })
  }
  if (t3 > 0) {
    mesh = foldByPlane(mesh, [0, 0, W], [0, 0, 1], [-1, 0, 0], -t3 * Math.PI, {
      filter: (f) => f.tag === 'base',
      retag: 'brimBack',
      stackDir: -1,
    })
  }

  mesh = applyLayerOffsets(mesh, 0.008)

  const shiftZ = -t0 * 0.42
  const shiftY = -t3 * 0.012
  mesh = translateMesh(mesh, [0, shiftY, shiftZ])
  const shiftedGuides = guides.map((g) => ({
    ...g,
    from: [g.from[0], g.from[1] + shiftY, g.from[2] + shiftZ] as Vec3,
    to: [g.to[0], g.to[1] + shiftY, g.to[2] + shiftZ] as Vec3,
  }))

  return meshToFrame(mesh, shiftedGuides)
}

/**
 * Steps 4..6 (progress 4 -> 7):
 * Watertight Choreographed 3D Paper Boat Rig:
 * - Step 4 (4..5): Open Paper Hat smoothly into a Diamond
 * - Step 5 (5..6): Fold Front & Back Bottom Points Up into compact triangle
 * - Step 6 (6..7): Pull Sides Apart into a crisp, sculptural 3D Sailboat with tall center mast!
 */
function buildBoatRig(progress: number) {
  const activeStep = Math.floor(Math.min(progress, 6.999))
  const guides: CreaseGuide[] = []

  const tDiamond = stepT(progress, 4)
  const tFoldUp = stepT(progress, 5)
  const tOpenBoat = stepT(progress, 6)

  const zTop = -0.42
  const zHatBase = W - 0.42 // 0.30 (matches buildHatPhase end!)
  const zMid = lerp(zHatBase, 0.16, tDiamond)
  const zBot = lerp(zHatBase, 0.74, tDiamond)
  const halfSpan = lerp(W, 0.58, tDiamond)
  const openMouth = Math.sin(tDiamond * Math.PI) * 0.28

  if (activeStep === 5 && stepLinear(progress, 5) < 0.85) {
    guides.push({ from: [-halfSpan, 0.04, zMid], to: [halfSpan, 0.04, zMid], type: 'valley' })
  }

  const tris: TriDef[] = []

  // Central Sail / Mast (watertight 4-facet pyramid rising cleanly out of the boat center!)
  const sailTop: Vec3 = [0, 0, lerp(zTop, zTop - 0.14, tOpenBoat)]
  const sailL: Vec3 = [lerp(-halfSpan, -0.36, tOpenBoat), 0, lerp(zMid, zMid + 0.18, tOpenBoat)]
  const sailR: Vec3 = [lerp(halfSpan, 0.36, tOpenBoat), 0, lerp(zMid, zMid + 0.18, tOpenBoat)]
  const sailBaseF: Vec3 = [0, 0.014 + openMouth * 0.55 + tOpenBoat * 0.13, zMid + 0.18 * tOpenBoat]
  const sailBaseB: Vec3 = [0, -0.014 - openMouth * 0.55 - tOpenBoat * 0.13, zMid + 0.18 * tOpenBoat]

  tris.push(
    { a: vtx(sailTop, [0.5, 0.9]), b: vtx(sailL, [0.2, 0.5]), c: vtx(sailBaseF, [0.5, 0.5]) },
    { a: vtx(sailTop, [0.5, 0.9]), b: vtx(sailBaseF, [0.5, 0.5]), c: vtx(sailR, [0.8, 0.5]) },
    { a: vtx(sailTop, [0.5, 0.9]), b: vtx(sailBaseB, [0.5, 0.5]), c: vtx(sailL, [0.2, 0.5]) },
    { a: vtx(sailTop, [0.5, 0.9]), b: vtx(sailR, [0.8, 0.5]), c: vtx(sailBaseB, [0.5, 0.5]) },
  )

  // Outer Hull walls (stitched watertight along sailL, sailR, sailBaseF/B — ZERO air gap!)
  function addHullSide(sideSign: 1 | -1) {
    const yOff = sideSign * (0.022 + tFoldUp * 0.012)
    const foldAxis: Vec3 = sideSign > 0 ? [-1, 0, 0] : [1, 0, 0]
    const hingeMid: Vec3 = sideSign > 0 ? sailBaseF : sailBaseB

    const rawBot: Vec3 = [0, yOff + sideSign * openMouth * 0.65, zBot]
    let tipUp = rotatePointAroundAxis(rawBot, [0, yOff, zMid], foldAxis, tFoldUp * Math.PI)
    if (tFoldUp > 0 && tOpenBoat === 0) {
      tipUp = [tipUp[0], tipUp[1] + sideSign * tFoldUp * 0.014, tipUp[2]]
    }

    let gunL: Vec3 = lerpVec3(sailL, [-halfSpan, yOff, zMid], tFoldUp)
    let gunR: Vec3 = lerpVec3(sailR, [halfSpan, yOff, zMid], tFoldUp)
    const keelDrop = tDiamond * 0.14
    let keelL: Vec3 = [-halfSpan * 0.52, hingeMid[1] * 0.6 + yOff * 0.4, zMid + keelDrop]
    let keelR: Vec3 = [halfSpan * 0.52, hingeMid[1] * 0.6 + yOff * 0.4, zMid + keelDrop]
    let keelC: Vec3 = [0, hingeMid[1] * 0.85 + yOff * 0.15, zMid + keelDrop * 1.25]

    if (tOpenBoat > 0) {
      const hullDepth = sideSign * (0.034 + tOpenBoat * 0.36)
      const bowX = lerp(halfSpan, 1.12, tOpenBoat)
      const bowZ = lerp(zMid, zTop + 0.14, tOpenBoat)
      gunL = [-bowX, sideSign * 0.018, bowZ]
      gunR = [bowX, sideSign * 0.018, bowZ]

      tipUp = [0, hullDepth, lerp(tipUp[2], zMid - 0.12, tOpenBoat)]
      keelL = [-lerp(halfSpan * 0.52, 0.64, tOpenBoat), hullDepth * 0.42, zMid + 0.24]
      keelR = [lerp(halfSpan * 0.52, 0.64, tOpenBoat), hullDepth * 0.42, zMid + 0.24]
      keelC = [0, hullDepth * 0.52, zMid + 0.28]
    }

    const push = (a: Vec3, b: Vec3, c: Vec3, ua: Vec2, ub: Vec2, uc: Vec2) => {
      if (sideSign > 0) {
        tris.push({ a: vtx(a, ua), b: vtx(b, ub), c: vtx(c, uc) })
      } else {
        tris.push({ a: vtx(a, ua), b: vtx(c, uc), c: vtx(b, ub) })
      }
    }

    // Seamless Paper Hat brim strip at tDiamond = 0 (matches buildHatPhase brim height = 0.28!)
    // Smoothly folds down into the diamond edge during Step 4 so there is ZERO pop across progress = 4.0!
    if (tDiamond < 0.99) {
      const brimH = (H - W) * (1 - tDiamond) // 0.28 -> 0 smoothly
      const yBrim = sideSign * (0.042 + openMouth * 0.55)
      const bL: Vec3 = [-halfSpan, yBrim, zMid]
      const bR: Vec3 = [halfSpan, yBrim, zMid]
      const bTL: Vec3 = [-halfSpan + brimH * 0.2, yBrim, zMid - brimH]
      const bTR: Vec3 = [halfSpan - brimH * 0.2, yBrim, zMid - brimH]
      // Note: reversed winding on front brim shows the crisp off-white brim contrast matching Step 3!
      if (sideSign > 0) {
        tris.push(
          { a: vtx(bL, [0.1, 0.1]), b: vtx(bTL, [0.1, 0.3]), c: vtx(bR, [0.9, 0.1]) },
          { a: vtx(bTL, [0.1, 0.3]), b: vtx(bTR, [0.9, 0.3]), c: vtx(bR, [0.9, 0.1]) },
        )
      } else {
        tris.push(
          { a: vtx(bL, [0.1, 0.1]), b: vtx(bR, [0.9, 0.1]), c: vtx(bTL, [0.1, 0.3]) },
          { a: vtx(bTL, [0.1, 0.3]), b: vtx(bR, [0.9, 0.1]), c: vtx(bTR, [0.9, 0.3]) },
        )
      }
    }

    // Watertight diamond mouth bridge during Step 4 -> smoothly folds into hull floor
    if (tFoldUp < 0.99) {
      push(gunL, keelL, hingeMid, [0.05, 0.45], [0.25, 0.25], [0.5, 0.5])
      push(hingeMid, keelL, keelC, [0.5, 0.5], [0.25, 0.25], [0.5, 0.25])
      push(hingeMid, keelC, keelR, [0.5, 0.5], [0.5, 0.25], [0.75, 0.25])
      push(hingeMid, keelR, gunR, [0.5, 0.5], [0.75, 0.25], [0.95, 0.45])
    }

    // Sculpted outer hull walls
    push(gunL, keelL, tipUp, [0.05, 0.2], [0.25, 0.05], [0.5, 0.45])
    push(keelL, keelC, tipUp, [0.25, 0.05], [0.5, 0.05], [0.5, 0.45])
    push(keelC, keelR, tipUp, [0.5, 0.05], [0.75, 0.05], [0.5, 0.45])
    push(keelR, gunR, tipUp, [0.75, 0.05], [0.95, 0.2], [0.5, 0.45])
  }

  addHullSide(1)
  addHullSide(-1)

  // Stand the finished Paper Boat upright on its keel and turn gently 24° into a classic 3/4 view!
  if (tOpenBoat > 0) {
    const standAng = tOpenBoat * 88 * DEG
    const yawAng = tOpenBoat * 24 * DEG
    const liftY = tOpenBoat * 0.22
    const xform = (p: Vec3): Vec3 => {
      let r = rotatePointAroundAxis(p, [0, 0, 0.1], [1, 0, 0], standAng)
      r = rotatePointAroundAxis(r, [0, 0, 0], [0, 1, 0], yawAng)
      return [r[0], r[1] + liftY, r[2]]
    }
    for (const tri of tris) {
      tri.a.pos = xform(tri.a.pos)
      tri.b.pos = xform(tri.b.pos)
      tri.c.pos = xform(tri.c.pos)
    }
  }

  return trisToFrame(tris, guides)
}

export const boatModel: OrigamiModel = {
  id: 'boat',
  name: 'Paper Boat',
  japaneseName: '紙舟 · Kamibune',
  difficulty: 'Classic',
  defaultColor: '#637E5D',
  description:
    'A crisp traditional origami sailboat — choreographed seamlessly from a paper hat into a sculptural 3D hull and central mast.',
  steps: [
    {
      title: 'Book Fold in Half',
      caption: 'Valley fold the rectangular sheet in half from top to bottom.',
      foldType: 'valley',
    },
    {
      title: 'Peaked Roof',
      caption: 'Fold both top corners down to meet neatly along the centerline.',
      foldType: 'valley',
    },
    {
      title: 'Fold Front Brim',
      caption: 'Fold the front lower strip upward over the triangle base.',
      foldType: 'valley',
    },
    {
      title: 'Fold Back Brim — Paper Hat',
      caption: 'Mountain fold the rear strip upward to complete the paper hat.',
      foldType: 'mountain',
    },
    {
      title: 'Open into a Diamond',
      caption: 'Open the hat from underneath and flatten it smoothly into a diamond.',
      foldType: 'squash',
    },
    {
      title: 'Fold Bottom Points Up',
      caption: 'Fold both front and back bottom points upward to meet the top apex.',
      foldType: 'valley',
    },
    {
      title: 'Pull Hull Apart',
      caption: 'Gently pull both outer tips apart to open the 3D hull and raise the sail.',
      foldType: 'open',
    },
  ],
  evaluate(progress: number) {
    return progress < 4 ? buildHatPhase(progress) : buildBoatRig(progress)
  },
}
