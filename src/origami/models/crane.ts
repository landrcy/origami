import {
  add3,
  applyLayerOffsets,
  createSheetMesh,
  DEG,
  easeInOutCubic,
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

const S = Math.SQRT2 // 1.41421356
const H = Math.SQRT1_2 // 0.70710678
const K = Math.SQRT2 - 1 // 0.41421356 = tan(22.5°)
const Z_H = H - 1 // -0.29289322 (exact horizontal Bird Base crease)

function vtx(pos: Vec3, uv: Vec2): PaperVertex {
  return { pos, uv }
}

/**
 * Steps 0..1 (progress 0 -> 2):
 * Pure exact hinge folding from a flat white-up diamond -> vermilion triangle -> exact centered Square Base diamond!
 * Zero physics, zero clipping, exact silhouette match at progress = 2.0.
 */
function buildSquareBasePhase(progress: number) {
  // Start white side up so the folded Square Base and finished Crane are vibrant colored kami!
  let mesh = rotateMesh(createSheetMesh(1, 1, true), [0, 0, 0], [0, 0, 1], Math.PI)
  const guides: CreaseGuide[] = []
  const activeStep = Math.floor(Math.min(progress, 1.999))

  // Step 0: Diagonal fold top corner (0, -S) down to bottom corner (0, +S) along z = 0
  const t0 = stepT(progress, 0)
  if (activeStep === 0 && stepLinear(progress, 0) < 0.85) {
    guides.push({ from: [-S, 0.012, 0], to: [S, 0.012, 0], type: 'valley' })
  }
  if (t0 > 0) {
    mesh = foldByPlane(mesh, [0, 0, 0], [0, 0, -1], [1, 0, 0], t0 * Math.PI, {
      retag: 'front',
      stackDir: 1,
    })
  }

  // Step 1: Fold left (-S, 0) and right (+S, 0) corners down to bottom apex (0, +S) -> Square Base diamond!
  const t1 = stepT(progress, 1)
  if (activeStep === 1 && stepLinear(progress, 1) < 0.85) {
    guides.push(
      { from: [0, 0.024, 0], to: [-H, 0.024, H], type: 'valley' },
      { from: [0, 0.024, 0], to: [H, 0.024, H], type: 'valley' },
    )
  }
  if (t1 > 0) {
    // Left corner -> bottom apex
    mesh = foldByPlane(mesh, [0, 0, 0], [-1, 0, -1], [1, 0, -1], t1 * Math.PI, {
      retag: 'leftBase',
      stackDir: 1,
    })
    // Right corner -> bottom apex
    mesh = foldByPlane(mesh, [0, 0, 0], [1, 0, -1], [1, 0, 1], t1 * Math.PI, {
      retag: 'rightBase',
      stackDir: 1,
    })
  }

  mesh = applyLayerOffsets(mesh, 0.008)

  // Center the diamond smoothly in BOTH Z and Y so progress = 1.999 matches progress = 2.001 seamlessly!
  const shiftZ = -t0 * 0.42 - t1 * (H - 0.42)
  const shiftY = -t1 * 0.016
  mesh = translateMesh(mesh, [0, shiftY, shiftZ])

  const shiftedGuides = guides.map((g) => ({
    ...g,
    from: [g.from[0], g.from[1] + shiftY, g.from[2] + shiftZ] as Vec3,
    to: [g.to[0], g.to[1] + shiftY, g.to[2] + shiftZ] as Vec3,
  }))

  return meshToFrame(mesh, shiftedGuides)
}

/**
 * Steps 2..7 (progress 2 -> 8):
 * Choreographed, watertight 3D Paper Crane Rig — 100% seamless with zero cuts or pops!
 */
function buildChoreographedCrane(progress: number) {
  const activeStep = Math.floor(Math.min(progress, 7.999))
  const guides: CreaseGuide[] = []

  const tKiteFront = stepT(progress, 2)
  const tKiteBack = stepT(progress, 3)
  const tPetal = stepT(progress, 4)
  const tNeckTail = stepT(progress, 5)
  const tHead = stepT(progress, 6)
  const tWings = stepT(progress, 7)

  const T: Vec3 = [0, 0, -H]
  const KL: Vec3 = [-K, 0, Z_H]
  const KR: Vec3 = [K, 0, Z_H]
  const C_H: Vec3 = [0, 0, Z_H]
  const B: Vec3 = [0, 0, H]
  const L: Vec3 = [-H, 0, 0]
  const R: Vec3 = [H, 0, 0]

  // Active crease guides (only while fold is moving, strictly on paper surface)
  if (activeStep === 2 && stepLinear(progress, 2) < 0.85) {
    guides.push(
      { from: [KL[0], 0.036, KL[2]], to: [B[0], 0.036, B[2]], type: 'valley' },
      { from: [KR[0], 0.036, KR[2]], to: [B[0], 0.036, B[2]], type: 'valley' },
    )
  } else if (activeStep === 3 && stepLinear(progress, 3) < 0.85) {
    guides.push(
      { from: [KL[0], -0.036, KL[2]], to: [B[0], -0.036, B[2]], type: 'valley' },
      { from: [KR[0], -0.036, KR[2]], to: [B[0], -0.036, B[2]], type: 'valley' },
    )
  } else if (activeStep === 4 && stepLinear(progress, 4) < 0.85) {
    guides.push({ from: [KL[0], 0.042, Z_H], to: [KR[0], 0.042, Z_H], type: 'valley' })
  }

  const tris: TriDef[] = []

  // Closed watertight central torso diamond (puffs smoothly outward as wings spread)
  const bodyHalfY = 0.016 + tWings * 0.145
  const torsoTop: Vec3 = [0, 0, lerp(T[2], Z_H - 0.12, tWings)]
  const torsoLeft: Vec3 = [lerp(KL[0], -0.34, tWings), 0, lerp(KL[2], -0.06, tWings)]
  const torsoRight: Vec3 = [lerp(KR[0], 0.34, tWings), 0, lerp(KR[2], -0.06, tWings)]
  const torsoKeel: Vec3 = [0, 0, lerp(0.14, 0.24, tNeckTail)]

  // Smoothly sequenced petal lift: kite flaps tuck cleanly as wings lift — zero abrupt cut!
  const uKiteTuck = easeInOutCubic(Math.min(tPetal / 0.45, 1))
  const uPetalLift = easeInOutCubic(Math.max((tPetal - 0.12) / 0.88, 0))

  function addSideLayer(sideSign: 1 | -1, tKite: number) {
    // At tKite = 0 (progress = 2.0), all front/back diamond vertices lie strictly coplanar (zero seam or jump!)
    const yBody = sideSign * bodyHalfY
    const yWing = sideSign * (bodyHalfY + uPetalLift * 0.012)
    const yFlap = sideSign * (bodyHalfY + tKite * (1 - uKiteTuck) * 0.014)

    const pTop: Vec3 = [torsoTop[0], lerp(yBody, 0, tWings), torsoTop[2]]
    const pKL: Vec3 = [torsoLeft[0], lerp(yBody, 0, tWings), torsoLeft[2]]
    const pKR: Vec3 = [torsoRight[0], lerp(yBody, 0, tWings), torsoRight[2]]
    const pChest: Vec3 = [0, yBody, lerp(C_H[2], -0.08, tWings)]
    // Smoothly grow the lower belly keel out from pChest during petal lift (zero abrupt pop!)
    const pKeel: Vec3 = lerpVec3(pChest, torsoKeel, uPetalLift)

    // Petal / Wing tip swings cleanly 180° up around horizontal crease Z_H
    const petalAxis: Vec3 = sideSign > 0 ? [-1, 0, 0] : [1, 0, 0]
    let wTip = rotatePointAroundAxis(
      [B[0], yWing, B[2]],
      [0, yWing, Z_H],
      petalAxis,
      uPetalLift * Math.PI,
    )
    if (uPetalLift > 0.99 && tWings === 0) {
      wTip = [wTip[0], yWing, wTip[2]]
    }

    // Kite flaps fold cleanly inward during Steps 2-3, then smoothly tuck into the KL/KR crease during Step 4!
    const kiteAxisL: Vec3 =
      sideSign > 0 ? [KL[0] - B[0], 0, KL[2] - B[2]] : [B[0] - KL[0], 0, B[2] - KL[2]]
    const kiteAxisR: Vec3 =
      sideSign > 0 ? [B[0] - KR[0], 0, B[2] - KR[2]] : [KR[0] - B[0], 0, KR[2] - B[2]]

    const rawFoldedL = rotatePointAroundAxis(
      [L[0], yFlap, L[2]],
      [B[0], yFlap, B[2]],
      kiteAxisL,
      tKite * Math.PI,
    )
    const rawFoldedR = rotatePointAroundAxis(
      [R[0], yFlap, R[2]],
      [B[0], yFlap, B[2]],
      kiteAxisR,
      tKite * Math.PI,
    )
    // Smoothly collapse tucked kite tips directly into KL/KR so they disappear seamlessly with ZERO pop!
    const klFlap: Vec3 = [KL[0], yFlap, KL[2]]
    const krFlap: Vec3 = [KR[0], yFlap, KR[2]]
    const foldedL = lerpVec3(rawFoldedL, klFlap, uKiteTuck)
    const foldedR = lerpVec3(rawFoldedR, krFlap, uKiteTuck)

    // Step 7: Spread Wings outward left & right with a graceful soaring dihedral!
    if (tWings > 0) {
      const wingAngle = tWings * 72 * DEG
      const wingAxis: Vec3 = sideSign > 0 ? [1, 0, 0] : [-1, 0, 0]
      wTip = rotatePointAroundAxis(wTip, pChest, wingAxis, wingAngle)
      wTip = add3(wTip, [0, sideSign * tWings * 0.14, tWings * 0.08])
    }

    // Consistent outward CCW winding so colored vermilion kami faces OUTWARD on the entire crane!
    const push = (a: Vec3, b: Vec3, c: Vec3, ua: Vec2, ub: Vec2, uc: Vec2) => {
      if (sideSign > 0) {
        tris.push({ a: vtx(a, ua), b: vtx(b, ub), c: vtx(c, uc) })
      } else {
        tris.push({ a: vtx(a, ua), b: vtx(c, uc), c: vtx(b, ub) })
      }
    }

    // Closed central torso diamond (upper back + smoothly emerging lower belly)
    push(pTop, pKL, pChest, [0.5, 0.5], [0.2, 0.7], [0.5, 0.65])
    push(pTop, pChest, pKR, [0.5, 0.5], [0.5, 0.65], [0.8, 0.7])
    if (uPetalLift > 0.01) {
      push(pKL, pKeel, pChest, [0.2, 0.7], [0.5, 0.35], [0.5, 0.65])
      push(pChest, pKeel, pKR, [0.5, 0.65], [0.5, 0.35], [0.8, 0.7])
    }

    // Main soaring Wing (anchored cleanly to pKL, pChest, pKR)
    push(pKL, wTip, pChest, [0.2, 0.7], [0.5, 0.04], [0.5, 0.65])
    push(pChest, wTip, pKR, [0.5, 0.65], [0.5, 0.04], [0.8, 0.7])

    // Kite flaps: smoothly shrink to zero area as uKiteTuck -> 1 (100% seamless, zero cut!)
    if (uKiteTuck < 0.99) {
      const bAnchor = lerpVec3([B[0], yFlap, B[2]], klFlap, uKiteTuck * 0.4)
      const bAnchorR = lerpVec3([B[0], yFlap, B[2]], krFlap, uKiteTuck * 0.4)
      push(klFlap, foldedL, bAnchor, [0.2, 0.7], [0.05, 0.4], [0.5, 0.05])
      push(krFlap, bAnchorR, foldedR, [0.8, 0.7], [0.5, 0.05], [0.95, 0.4])
    }
  }

  addSideLayer(1, tKiteFront)
  addSideLayer(-1, tKiteBack)

  // Sculpted 3D Neck, Head/Beak, and Tail in the central y = 0 layer (emerge cleanly after wings lift!)
  const legReveal = easeInOutCubic(Math.max((uPetalLift - 0.35) / 0.65, 0))
  if (legReveal > 0.01) {
    const chestF: Vec3 = [0, bodyHalfY * 0.58, lerp(0.02, 0.06, tWings)]
    const chestB: Vec3 = [0, -bodyHalfY * 0.58, lerp(0.02, 0.06, tWings)]

    // --- NECK & SCULPTED 3D HEAD/BEAK (-X side) ---
    const neckJointTarget: Vec3 = lerpVec3([-0.14, 0, 0.62], [-0.88, 0, -0.56], tNeckTail)
    const neckJoint: Vec3 = lerpVec3([torsoLeft[0] * 0.5, 0, 0.14], neckJointTarget, legReveal)
    const neckRidgeF: Vec3 = add3(lerpVec3(torsoLeft, neckJoint, 0.25), [0, 0.046 * legReveal, 0.04])
    const neckRidgeB: Vec3 = add3(lerpVec3(torsoLeft, neckJoint, 0.25), [0, -0.046 * legReveal, 0.04])

    const headCrown: Vec3 = add3(neckJoint, [0.01, 0, -0.072 * legReveal])
    const headThroat: Vec3 = add3(neckJoint, [0.055 * legReveal, 0, 0.044 * legReveal])
    const headCheekF: Vec3 = add3(neckJoint, [0.01, 0.036 * legReveal, 0.0])
    const headCheekB: Vec3 = add3(neckJoint, [0.01, -0.036 * legReveal, 0.0])

    const straightTipTarget: Vec3 = lerpVec3([-0.1, 0, 0.94], [-1.06, 0, -0.76], tNeckTail)
    const straightTip: Vec3 = lerpVec3([torsoLeft[0] * 0.4, 0, 0.18], straightTipTarget, legReveal)
    const bentBeakTip: Vec3 = add3(neckJoint, [-0.26, 0, 0.09])
    const beakTip: Vec3 = lerpVec3(straightTip, bentBeakTip, tHead)

    tris.push(
      // Front side of neck (stitched watertight to torsoLeft, chestF, torsoKeel)
      { a: vtx(torsoLeft, [0.25, 0.6]), b: vtx(headCrown, [0.15, 0.15]), c: vtx(neckRidgeF, [0.3, 0.45]) },
      { a: vtx(neckRidgeF, [0.3, 0.45]), b: vtx(headCrown, [0.15, 0.15]), c: vtx(headCheekF, [0.18, 0.18]) },
      { a: vtx(torsoKeel, [0.45, 0.35]), b: vtx(neckRidgeF, [0.3, 0.45]), c: vtx(headThroat, [0.22, 0.2]) },
      { a: vtx(neckRidgeF, [0.3, 0.45]), b: vtx(headCheekF, [0.18, 0.18]), c: vtx(headThroat, [0.22, 0.2]) },
      { a: vtx(torsoLeft, [0.25, 0.6]), b: vtx(neckRidgeF, [0.3, 0.45]), c: vtx(chestF, [0.45, 0.55]) },
      { a: vtx(chestF, [0.45, 0.55]), b: vtx(neckRidgeF, [0.3, 0.45]), c: vtx(torsoKeel, [0.45, 0.35]) },
      // Back side of neck
      { a: vtx(torsoLeft, [0.25, 0.6]), b: vtx(neckRidgeB, [0.3, 0.45]), c: vtx(headCrown, [0.15, 0.15]) },
      { a: vtx(neckRidgeB, [0.3, 0.45]), b: vtx(headCheekB, [0.18, 0.18]), c: vtx(headCrown, [0.15, 0.15]) },
      { a: vtx(torsoKeel, [0.45, 0.35]), b: vtx(headThroat, [0.22, 0.2]), c: vtx(neckRidgeB, [0.3, 0.45]) },
      { a: vtx(neckRidgeB, [0.3, 0.45]), b: vtx(headThroat, [0.22, 0.2]), c: vtx(headCheekB, [0.18, 0.18]) },
      { a: vtx(torsoLeft, [0.25, 0.6]), b: vtx(chestB, [0.45, 0.55]), c: vtx(neckRidgeB, [0.3, 0.45]) },
      { a: vtx(chestB, [0.45, 0.55]), b: vtx(torsoKeel, [0.45, 0.35]), c: vtx(neckRidgeB, [0.3, 0.45]) },
      // Sculpted 3D origami Head & Beak (4 solid facets)
      { a: vtx(headCrown, [0.15, 0.15]), b: vtx(beakTip, [0.04, 0.04]), c: vtx(headCheekF, [0.18, 0.18]) },
      { a: vtx(headCheekF, [0.18, 0.18]), b: vtx(beakTip, [0.04, 0.04]), c: vtx(headThroat, [0.22, 0.2]) },
      { a: vtx(headCrown, [0.15, 0.15]), b: vtx(headCheekB, [0.18, 0.18]), c: vtx(beakTip, [0.04, 0.04]) },
      { a: vtx(headCheekB, [0.18, 0.18]), b: vtx(headThroat, [0.22, 0.2]), c: vtx(beakTip, [0.04, 0.04]) },
    )

    // --- TAIL (+X side) ---
    const tailTipTarget: Vec3 = lerpVec3([0.1, 0, 0.94], [1.02, 0, -0.56], tNeckTail)
    const tailTip: Vec3 = lerpVec3([torsoRight[0] * 0.4, 0, 0.18], tailTipTarget, legReveal)
    const tailRidgeF: Vec3 = add3(lerpVec3(torsoRight, tailTip, 0.24), [0, 0.046 * legReveal, 0.04])
    const tailRidgeB: Vec3 = add3(lerpVec3(torsoRight, tailTip, 0.24), [0, -0.046 * legReveal, 0.04])

    tris.push(
      { a: vtx(torsoRight, [0.75, 0.6]), b: vtx(tailRidgeF, [0.7, 0.45]), c: vtx(tailTip, [0.96, 0.04]) },
      { a: vtx(torsoKeel, [0.55, 0.35]), b: vtx(tailTip, [0.96, 0.04]), c: vtx(tailRidgeF, [0.7, 0.45]) },
      { a: vtx(torsoRight, [0.75, 0.6]), b: vtx(chestF, [0.55, 0.55]), c: vtx(tailRidgeF, [0.7, 0.45]) },
      { a: vtx(chestF, [0.55, 0.55]), b: vtx(torsoKeel, [0.55, 0.35]), c: vtx(tailRidgeF, [0.7, 0.45]) },
      { a: vtx(torsoRight, [0.75, 0.6]), b: vtx(tailTip, [0.96, 0.04]), c: vtx(tailRidgeB, [0.7, 0.45]) },
      { a: vtx(torsoKeel, [0.55, 0.35]), b: vtx(tailRidgeB, [0.7, 0.45]), c: vtx(tailTip, [0.96, 0.04]) },
      { a: vtx(torsoRight, [0.75, 0.6]), b: vtx(tailRidgeB, [0.7, 0.45]), c: vtx(chestB, [0.55, 0.55]) },
      { a: vtx(chestB, [0.55, 0.55]), b: vtx(tailRidgeB, [0.7, 0.45]), c: vtx(torsoKeel, [0.55, 0.35]) },
    )
  }

  // Smoothly stand crane upright and present in a balanced 3/4 soaring pose during Steps 5..7
  const standAngle = tNeckTail * 86 * DEG
  const yawAngle = tWings * 24 * DEG
  const hoverY = tNeckTail * 0.12 + tWings * 0.06

  if (standAngle > 0 || hoverY > 0) {
    const xform = (p: Vec3): Vec3 => {
      let r = rotatePointAroundAxis(p, [0, 0, -0.15], [1, 0, 0], standAngle)
      if (yawAngle > 0) {
        r = rotatePointAroundAxis(r, [0, 0, 0], [0, 1, 0], yawAngle)
      }
      return [r[0], r[1] + hoverY, r[2]]
    }
    for (const tri of tris) {
      tri.a.pos = xform(tri.a.pos)
      tri.b.pos = xform(tri.b.pos)
      tri.c.pos = xform(tri.c.pos)
    }
  }

  return trisToFrame(tris, guides)
}

export const craneModel: OrigamiModel = {
  id: 'crane',
  name: 'Paper Crane',
  japaneseName: '折鶴 · Orizuru',
  difficulty: 'Classic',
  defaultColor: '#C84B31',
  description:
    'The timeless Japanese symbol of peace — choreographed step-by-step from a flat sheet through the Square and Bird bases to soaring flight.',
  steps: [
    {
      title: 'Diagonal Half Fold',
      caption: 'Valley fold the top corner down to meet the bottom corner.',
      foldType: 'valley',
    },
    {
      title: 'Form the Square Base',
      caption: 'Fold both side corners down to the bottom point to create the diamond base.',
      foldType: 'valley',
    },
    {
      title: 'Front Kite Folds',
      caption: 'Fold the front-left and front-right lower edges inward to the centerline.',
      foldType: 'valley',
    },
    {
      title: 'Back Kite Folds',
      caption: 'Repeat the kite folds symmetrically on the reverse face.',
      foldType: 'valley',
    },
    {
      title: 'Petal Folds — Bird Base',
      caption: 'Lift both wing tips upward along the horizontal crease to reveal the Bird Base.',
      foldType: 'petal',
    },
    {
      title: 'Raise Neck & Tail',
      caption: 'Swing both slender lower points upward and outward to form the neck and tail.',
      foldType: 'reverse',
    },
    {
      title: 'Shape the Head',
      caption: 'Fold the tip of the neck forward and downward to create the beak.',
      foldType: 'reverse',
    },
    {
      title: 'Spread the Wings',
      caption: 'Gently fold both wings outward and puff the back to bring the crane to flight.',
      foldType: 'open',
    },
  ],
  evaluate(progress: number) {
    return progress < 2
      ? buildSquareBasePhase(progress)
      : buildChoreographedCrane(progress)
  },
}
