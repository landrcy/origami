import {
  createSheetMesh,
  DEG,
  foldByPlane,
  lerp,
  lerpVec3,
  meshToFrame,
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
 * Steps 0-3: Exact 180° parallel folding of the Paper Hat from a rectangular sheet.
 */
function buildHatPhase(progress: number) {
  let mesh = createSheetMesh(W, H, false)
  const guides: CreaseGuide[] = []
  const activeStep = Math.floor(Math.min(progress, 3.999))

  // Step 0: Book fold top half down onto bottom half
  const t0 = stepT(progress, 0)
  if (activeStep === 0 && stepLinear(progress, 0) < 0.85) {
    guides.push({ from: [-W, 0.014, 0], to: [W, 0.014, 0], type: 'valley' })
  }
  if (t0 > 0) {
    mesh = foldByPlane(mesh, [0, 0, 0], [0, 0, -1], [1, 0, 0], t0 * Math.PI, {
      retag: 'front',
      liftDir: [0, 1, 0],
      liftAmount: 0.022,
    })
  }

  // Step 1: Fold top-left and top-right corners down to meet along x = 0
  const t1 = stepT(progress, 1)
  if (activeStep === 1 && stepLinear(progress, 1) < 0.85) {
    guides.push(
      { from: [0, 0.036, 0], to: [-W, 0.036, W], type: 'valley' },
      { from: [0, 0.036, 0], to: [W, 0.036, W], type: 'valley' },
    )
  }
  if (t1 > 0) {
    mesh = foldByPlane(mesh, [0, 0, 0], [-1, 0, -1], [1, 0, -1], t1 * Math.PI, {
      retag: 'roofL',
      liftDir: [0, 1, 0],
      liftAmount: 0.022,
    })
    mesh = foldByPlane(mesh, [0, 0, 0], [1, 0, -1], [1, 0, 1], t1 * Math.PI, {
      retag: 'roofR',
      liftDir: [0, 1, 0],
      liftAmount: 0.022,
    })
  }

  // Step 2: Fold front bottom brim (z > W) up over triangle
  const t2 = stepT(progress, 2)
  if (activeStep === 2 && stepLinear(progress, 2) < 0.85) {
    guides.push({ from: [-W, 0.058, W], to: [W, 0.058, W], type: 'valley' })
  }
  if (t2 > 0) {
    mesh = foldByPlane(mesh, [0, 0, W], [0, 0, 1], [-1, 0, 0], t2 * Math.PI, {
      filter: (f) => f.tag === 'front',
      retag: 'brimFront',
      liftDir: [0, 1, 0],
      liftAmount: 0.044, // Clears roofL/roofR layers cleanly
    })
  }

  // Step 3: Mountain fold back bottom brim up behind triangle -> Paper Hat!
  const t3 = stepT(progress, 3)
  if (activeStep === 3 && stepLinear(progress, 3) < 0.85) {
    guides.push({ from: [-W, -0.024, W], to: [W, -0.024, W], type: 'mountain' })
  }
  if (t3 > 0) {
    mesh = foldByPlane(mesh, [0, 0, W], [0, 0, 1], [-1, 0, 0], -t3 * Math.PI, {
      filter: (f) => f.tag === 'base',
      retag: 'brimBack',
      liftDir: [0, -1, 0],
      liftAmount: 0.022,
    })
  }

  const shiftZ = -t0 * 0.42
  mesh = translateMesh(mesh, [0, 0, shiftZ])
  const shiftedGuides = guides.map((g) => ({
    ...g,
    from: [g.from[0], g.from[1], g.from[2] + shiftZ] as Vec3,
    to: [g.to[0], g.to[1], g.to[2] + shiftZ] as Vec3,
  }))

  return meshToFrame(mesh, shiftedGuides)
}

/**
 * Steps 4-7: Seamless transition from Paper Hat (at tOpenDiamond = 0) -> Diamond -> Triangle -> 3D Paper Boat!
 */
function buildBoatPhase(progress: number) {
  const activeStep = Math.floor(Math.min(progress, 7.999))
  const guides: CreaseGuide[] = []

  const tOpenDiamond = stepT(progress, 4)
  const tFoldFrontUp = stepT(progress, 5)
  const tFoldBackUp = stepT(progress, 6)
  const tPullBoat = stepT(progress, 7)

  const zTop = -0.42
  const zHatBase = W - 0.42 // 0.30 (matches buildHatPhase end exactly!)
  const zMid = lerp(zHatBase, 0.16, tOpenDiamond)
  const zBot = lerp(zHatBase, 0.74, tOpenDiamond)
  const halfSpan = lerp(W, 0.58, tOpenDiamond)
  const openLift = Math.sin(tOpenDiamond * Math.PI) * 0.34

  if (activeStep === 5 && stepLinear(progress, 5) < 0.85) {
    guides.push({ from: [-halfSpan, 0.052, zMid], to: [halfSpan, 0.052, zMid], type: 'valley' })
  } else if (activeStep === 6 && stepLinear(progress, 6) < 0.85) {
    guides.push({ from: [-halfSpan, -0.052, zMid], to: [halfSpan, -0.052, zMid], type: 'mountain' })
  }

  const tris: TriDef[] = []

  // Central Sail / Mast — front/back lower edges open symmetrically with the diamond mouth (ZERO air gap!)
  const sailTop: Vec3 = [0, 0, lerp(zTop, zTop - 0.08, tPullBoat)]
  const sailL: Vec3 = [lerp(-halfSpan, -0.34, tPullBoat), 0, lerp(zMid, zMid + 0.16, tPullBoat)]
  const sailR: Vec3 = [lerp(halfSpan, 0.34, tPullBoat), 0, lerp(zMid, zMid + 0.16, tPullBoat)]
  const sailBaseF: Vec3 = [0, 0.016 + openLift * 0.5 + tPullBoat * 0.12, zMid + 0.16 * tPullBoat]
  const sailBaseB: Vec3 = [0, -0.016 - openLift * 0.5 - tPullBoat * 0.12, zMid + 0.16 * tPullBoat]

  tris.push(
    { a: vtx(sailTop, [0.5, 0.9]), b: vtx(sailL, [0.2, 0.5]), c: vtx(sailBaseF, [0.5, 0.5]) },
    { a: vtx(sailTop, [0.5, 0.9]), b: vtx(sailBaseF, [0.5, 0.5]), c: vtx(sailR, [0.8, 0.5]) },
    { a: vtx(sailTop, [0.5, 0.9]), b: vtx(sailBaseB, [0.5, 0.5]), c: vtx(sailL, [0.2, 0.5]) },
    { a: vtx(sailTop, [0.5, 0.9]), b: vtx(sailR, [0.8, 0.5]), c: vtx(sailBaseB, [0.5, 0.5]) },
  )

  // Outer Hull walls (stitched directly to sailL, sailR, and sailBaseF/B during diamond open!)
  function addHullSide(sideSign: 1 | -1, tFoldUp: number) {
    const yOff = sideSign * 0.04
    const foldAxis: Vec3 = sideSign > 0 ? [-1, 0, 0] : [1, 0, 0]
    const hingeMid: Vec3 = sideSign > 0 ? sailBaseF : sailBaseB

    const rawBot: Vec3 = [0, yOff + sideSign * openLift * 0.55, zBot]
    let tipUp = rotatePointAroundAxis(rawBot, [0, yOff, zMid], foldAxis, tFoldUp * Math.PI)
    if (tFoldUp > 0 && tPullBoat === 0) {
      tipUp = [tipUp[0], tipUp[1] + sideSign * tFoldUp * 0.018, tipUp[2]]
    }

    let gunL: Vec3 = lerpVec3(sailL, [-halfSpan, yOff, zMid], tFoldUp)
    let gunR: Vec3 = lerpVec3(sailR, [halfSpan, yOff, zMid], tFoldUp)
    const keelDrop = tOpenDiamond * 0.14
    let keelL: Vec3 = [-halfSpan * 0.52, hingeMid[1] * 0.6 + yOff * 0.4, zMid + keelDrop]
    let keelR: Vec3 = [halfSpan * 0.52, hingeMid[1] * 0.6 + yOff * 0.4, zMid + keelDrop]
    let keelC: Vec3 = [0, hingeMid[1] * 0.85 + yOff * 0.15, zMid + keelDrop * 1.25]

    if (tPullBoat > 0) {
      const hullDepth = sideSign * (0.04 + tPullBoat * 0.34)
      const bowX = lerp(halfSpan, 1.08, tPullBoat)
      const bowZ = lerp(zMid, zTop + 0.16, tPullBoat)
      gunL = [-bowX, sideSign * 0.024, bowZ]
      gunR = [bowX, sideSign * 0.024, bowZ]

      tipUp = [0, hullDepth, lerp(tipUp[2], zMid - 0.14, tPullBoat)]
      keelL = [-lerp(halfSpan * 0.52, 0.62, tPullBoat), hullDepth * 0.45, zMid + 0.24]
      keelR = [lerp(halfSpan * 0.52, 0.62, tPullBoat), hullDepth * 0.45, zMid + 0.24]
      keelC = [0, hullDepth * 0.55, zMid + 0.28]
    }

    const push = (a: Vec3, b: Vec3, c: Vec3, ua: Vec2, ub: Vec2, uc: Vec2) => {
      if (sideSign > 0) {
        tris.push({ a: vtx(a, ua), b: vtx(b, ub), c: vtx(c, uc) })
      } else {
        tris.push({ a: vtx(a, ua), b: vtx(c, uc), c: vtx(b, ub) })
      }
    }

    // Bridge between sail base hinge and keel during diamond open so the middle stays 100% sealed
    if (tFoldUp < 0.99) {
      push(gunL, keelL, hingeMid, [0.05, 0.45], [0.25, 0.25], [0.5, 0.5])
      push(hingeMid, keelL, keelC, [0.5, 0.5], [0.25, 0.25], [0.5, 0.25])
      push(hingeMid, keelC, keelR, [0.5, 0.5], [0.5, 0.25], [0.75, 0.25])
      push(hingeMid, keelR, gunR, [0.5, 0.5], [0.75, 0.25], [0.95, 0.45])
    }

    push(gunL, keelL, tipUp, [0.05, 0.2], [0.25, 0.05], [0.5, 0.45])
    push(keelL, keelC, tipUp, [0.25, 0.05], [0.5, 0.05], [0.5, 0.45])
    push(keelC, keelR, tipUp, [0.5, 0.05], [0.75, 0.05], [0.5, 0.45])
    push(keelR, gunR, tipUp, [0.75, 0.05], [0.95, 0.2], [0.5, 0.45])
  }

  addHullSide(1, tFoldFrontUp)
  addHullSide(-1, tFoldBackUp)

  if (tPullBoat > 0) {
    const standAng = tPullBoat * 88 * DEG
    const liftY = tPullBoat * 0.36
    const xform = (p: Vec3): Vec3 => {
      const r = rotatePointAroundAxis(p, [0, 0, 0.1], [1, 0, 0], standAng)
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
    'A crisp traditional origami sailboat that transforms from a folded paper hat into a buoyant 3D hull with a central mast.',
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
      caption: 'Fold the front lower strip upward over the base of the triangle.',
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
      title: 'Fold Front Point Up',
      caption: 'Valley fold the front bottom tip upward to meet the top corner.',
      foldType: 'valley',
    },
    {
      title: 'Fold Back Point Up',
      caption: 'Fold the rear bottom tip up symmetrically to form a compact triangle.',
      foldType: 'mountain',
    },
    {
      title: 'Pull Hull Apart',
      caption: 'Gently pull both outer tips apart to open the 3D hull and raise the sail.',
      foldType: 'open',
    },
  ],
  evaluate(progress: number) {
    return progress < 4 ? buildHatPhase(progress) : buildBoatPhase(progress)
  },
}
