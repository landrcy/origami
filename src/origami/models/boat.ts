import {
  createSheetMesh,
  DEG,
  foldByPlane,
  lerp,
  meshToFrame,
  rotatePointAroundAxis,
  stepT,
  translateMesh,
  trisToFrame,
} from '../meshOps'
import type { PaperVertex, TriDef } from '../meshOps'
import type { CreaseGuide, OrigamiModel, Vec2, Vec3 } from '../types'

const W = 0.72 // half-width of classic boat sheet
const H = 1.0 // half-height of classic boat sheet

function vtx(pos: Vec3, uv: Vec2): PaperVertex {
  return { pos, uv }
}

/**
 * Steps 0-3: Exact planar folding of the Paper Hat from a rectangular sheet.
 */
function buildHatPhase(progress: number) {
  let mesh = createSheetMesh(W, H, false)
  const guides: CreaseGuide[] = []
  const activeStep = Math.floor(Math.min(progress, 3.999))

  // Step 0: Book fold top half (z < 0) down onto bottom half (z > 0)
  const t0 = stepT(progress, 0)
  if (activeStep === 0) {
    guides.push({ from: [-W, 0.01, 0], to: [W, 0.01, 0], type: 'valley' })
  }
  if (t0 > 0) {
    mesh = foldByPlane(mesh, [0, 0, 0], [0, 0, -1], [1, 0, 0], t0 * 178.5 * DEG, {
      retag: 'front',
      liftDir: [0, 1, 0],
      liftAmount: 0.008,
    })
  }

  // Step 1: Fold top-left and top-right corners down to meet along x = 0
  const t1 = stepT(progress, 1)
  if (activeStep === 1) {
    guides.push(
      { from: [0, 0.016, 0], to: [-W, 0.016, W], type: 'valley' },
      { from: [0, 0.016, 0], to: [W, 0.016, W], type: 'valley' },
    )
  }
  if (t1 > 0) {
    // Left corner (-W, 0) -> (0, W)
    mesh = foldByPlane(mesh, [0, 0, 0], [-1, 0, -1], [1, 0, -1], t1 * 178 * DEG, {
      retag: 'roofL',
      liftDir: [0, 1, 0],
      liftAmount: 0.009,
    })
    // Right corner (+W, 0) -> (0, W)
    mesh = foldByPlane(mesh, [0, 0, 0], [1, 0, -1], [1, 0, 1], t1 * 178 * DEG, {
      retag: 'roofR',
      liftDir: [0, 1, 0],
      liftAmount: 0.009,
    })
  }

  // Step 2: Fold front bottom brim (z > W) up over triangle
  const t2 = stepT(progress, 2)
  if (activeStep === 2) {
    guides.push({ from: [-W, 0.024, W], to: [W, 0.024, W], type: 'valley' })
  }
  if (t2 > 0) {
    mesh = foldByPlane(mesh, [0, 0, W], [0, 0, 1], [-1, 0, 0], t2 * 178 * DEG, {
      filter: (f) => f.tag === 'front',
      retag: 'brimFront',
      liftDir: [0, 1, 0],
      liftAmount: 0.012,
    })
  }

  // Step 3: Mountain fold back bottom brim (z > W) up behind triangle -> Paper Hat!
  const t3 = stepT(progress, 3)
  if (activeStep === 3) {
    guides.push({ from: [-W, -0.012, W], to: [W, -0.012, W], type: 'mountain' })
  }
  if (t3 > 0) {
    mesh = foldByPlane(mesh, [0, 0, W], [0, 0, 1], [-1, 0, 0], -t3 * 178 * DEG, {
      filter: (f) => f.tag === 'base',
      retag: 'brimBack',
      liftDir: [0, -1, 0],
      liftAmount: 0.012,
    })
  }

  // Center vertically as it folds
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
 * Steps 4-7: Exact continuous kinematic transition from the Paper Hat -> Diamond -> Smaller Triangle -> 3D Paper Boat!
 */
function buildBoatPhase(progress: number) {
  const activeStep = Math.floor(Math.min(progress, 7.999))
  const guides: CreaseGuide[] = []

  const tOpenDiamond = stepT(progress, 4) // Open hat into diamond
  const tFoldFrontUp = stepT(progress, 5) // Fold front bottom point up
  const tFoldBackUp = stepT(progress, 6) // Fold back bottom point up
  const tPullBoat = stepT(progress, 7) // Pull sides apart -> 3D Boat!

  // At tOpenDiamond = 0, the Paper Hat sits in XZ plane centered at z = -0.42:
  // Apex = (0, 0, -0.42), Left/Right = (±W, 0, W - 0.42 = 0.30)
  // As tOpenDiamond goes 0 -> 1, the hat opens into a diamond of half-diag D = 0.62:
  // Top = (0, 0, -0.42), Left/Right = (±0.62, 0, 0.20), Bottom = (0, 0, 0.82)
  const zTop = -0.42
  const zMid = lerp(W - 0.42, 0.16, tOpenDiamond)
  const zBot = lerp(W - 0.42, 0.74, tOpenDiamond)
  const halfSpan = lerp(W, 0.58, tOpenDiamond)
  const openLift = Math.sin(tOpenDiamond * Math.PI) * 0.38

  if (activeStep === 5) {
    guides.push({ from: [-halfSpan, 0.025, zMid], to: [halfSpan, 0.025, zMid], type: 'valley' })
  } else if (activeStep === 6) {
    guides.push({ from: [-halfSpan, -0.025, zMid], to: [halfSpan, -0.025, zMid], type: 'mountain' })
  }

  const tris: TriDef[] = []

  // Central Sail / Mast (emerges cleanly in the center of the boat when sides pull apart)
  const sailTop: Vec3 = [0, 0, lerp(zTop, zTop - 0.08, tPullBoat)]
  const sailL: Vec3 = [lerp(-halfSpan, -0.34, tPullBoat), 0, lerp(zMid, zMid + 0.16, tPullBoat)]
  const sailR: Vec3 = [lerp(halfSpan, 0.34, tPullBoat), 0, lerp(zMid, zMid + 0.16, tPullBoat)]
  const sailBaseF: Vec3 = [0, 0.008 + tPullBoat * 0.12, zMid + 0.16 * tPullBoat]
  const sailBaseB: Vec3 = [0, -0.008 - tPullBoat * 0.12, zMid + 0.16 * tPullBoat]

  // Front sail face
  tris.push(
    { a: vtx(sailTop, [0.5, 0.9]), b: vtx(sailL, [0.2, 0.5]), c: vtx(sailBaseF, [0.5, 0.5]) },
    { a: vtx(sailTop, [0.5, 0.9]), b: vtx(sailBaseF, [0.5, 0.5]), c: vtx(sailR, [0.8, 0.5]) },
  )
  // Back sail face
  tris.push(
    { a: vtx(sailTop, [0.5, 0.9]), b: vtx(sailBaseB, [0.5, 0.5]), c: vtx(sailL, [0.2, 0.5]) },
    { a: vtx(sailTop, [0.5, 0.9]), b: vtx(sailR, [0.8, 0.5]), c: vtx(sailBaseB, [0.5, 0.5]) },
  )

  // Front & Back outer flaps (become the Boat's Hull walls as they pull outward in Step 7!)
  function addHullSide(sideSign: 1 | -1, tFoldUp: number) {
    const yOff = sideSign * 0.016
    const foldAxis: Vec3 = sideSign > 0 ? [-1, 0, 0] : [1, 0, 0]

    // Bottom point of diamond before folding up
    const rawBot: Vec3 = [0, yOff + sideSign * openLift, zBot]
    // Rotate bottom tip up to meet top apex during Step 5 (front) or Step 6 (back)
    let tipUp = rotatePointAroundAxis(rawBot, [0, yOff, zMid], foldAxis, tFoldUp * 176 * DEG)

    // Left & right gunwale corners
    let gunL: Vec3 = [-halfSpan, yOff, zMid]
    let gunR: Vec3 = [halfSpan, yOff, zMid]
    let keelL: Vec3 = [-halfSpan * 0.52, yOff, zMid + 0.14]
    let keelR: Vec3 = [halfSpan * 0.52, yOff, zMid + 0.14]
    let keelC: Vec3 = [0, yOff, zMid + 0.18]

    // Step 7: Pull left and right hull bows outward into a crisp 3D origami boat hull!
    if (tPullBoat > 0) {
      const hullDepth = sideSign * tPullBoat * 0.36
      const bowX = lerp(halfSpan, 1.08, tPullBoat)
      const bowZ = lerp(zMid, zTop + 0.16, tPullBoat)
      gunL = [-bowX, sideSign * 0.02, bowZ]
      gunR = [bowX, sideSign * 0.02, bowZ]

      // Upper hull rim flares outward in ±Y (which becomes ±Z width once stood upright!)
      tipUp = [0, hullDepth, lerp(tipUp[2], zMid - 0.14, tPullBoat)]
      keelL = [-0.62 * tPullBoat - halfSpan * 0.52 * (1 - tPullBoat), hullDepth * 0.45, zMid + 0.24]
      keelR = [0.62 * tPullBoat + halfSpan * 0.52 * (1 - tPullBoat), hullDepth * 0.45, zMid + 0.24]
      keelC = [0, hullDepth * 0.55, zMid + 0.28]
    }

    const push = (a: Vec3, b: Vec3, c: Vec3, ua: Vec2, ub: Vec2, uc: Vec2) => {
      if (sideSign > 0) {
        tris.push({ a: vtx(a, ua), b: vtx(b, ub), c: vtx(c, uc) })
      } else {
        tris.push({ a: vtx(a, ua), b: vtx(c, uc), c: vtx(b, ub) })
      }
    }

    // Outer hull faces
    push(gunL, keelL, tipUp, [0.05, 0.2], [0.25, 0.05], [0.5, 0.45])
    push(keelL, keelC, tipUp, [0.25, 0.05], [0.5, 0.05], [0.5, 0.45])
    push(keelC, keelR, tipUp, [0.5, 0.05], [0.75, 0.05], [0.5, 0.45])
    push(keelR, gunR, tipUp, [0.75, 0.05], [0.95, 0.2], [0.5, 0.45])
  }

  addHullSide(1, tFoldFrontUp)
  addHullSide(-1, tFoldBackUp)

  // Stand the finished Paper Boat upright on its keel during Step 7!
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
