import {
  add3,
  creasePulse,
  DEG,
  lerp,
  lerpVec3,
  rotatePointAroundAxis,
  stepLinear,
  stepT,
  trisToFrame,
} from '../meshOps'
import type { PaperVertex, TriDef } from '../meshOps'
import type { CreaseGuide, OrigamiModel, Vec2, Vec3 } from '../types'

const S = Math.SQRT1_2 // 0.70710678
const K = Math.SQRT2 - 1 // 0.41421356 = tan(22.5°)
const Z_H = S - 1 // -0.29289322 (horizontal Bird Base crease)

function vtx(pos: Vec3, uv: Vec2): PaperVertex {
  return { pos, uv }
}

/**
 * Steps 0..2: Pre-creases and smooth collapse into the 4-layered Square Base (Preliminary Base),
 * with generous layer clearance so thick paper never clips.
 */
function buildPreliminaryPhase(progress: number): { tris: TriDef[]; guides: CreaseGuide[] } {
  const activeStep = Math.floor(Math.min(progress, 2.999))
  const guides: CreaseGuide[] = []

  const p0 = creasePulse(stepLinear(progress, 0))
  const p1 = creasePulse(stepLinear(progress, 1))
  const t2 = stepT(progress, 2)

  if (activeStep === 0) {
    guides.push({ from: [-1, 0.016, -1], to: [1, 0.016, 1], type: 'valley' })
  } else if (activeStep === 1) {
    guides.push({ from: [1, 0.016, -1], to: [-1, 0.016, 1], type: 'valley' })
  } else if (activeStep === 2) {
    guides.push(
      { from: [-1, 0.016, 0], to: [1, 0.016, 0], type: 'mountain' },
      { from: [0, 0.016, -1], to: [0, 0.016, 1], type: 'mountain' },
      { from: [-1, 0.016, -1], to: [1, 0.016, 1], type: 'valley' },
      { from: [1, 0.016, -1], to: [-1, 0.016, 1], type: 'valley' },
    )
  }

  let O: Vec3 = [0, 0, 0]
  let N: Vec3 = [0, 0, -1]
  let E: Vec3 = [1, 0, 0]
  let South: Vec3 = [0, 0, 1]
  let W: Vec3 = [-1, 0, 0]
  let NW: Vec3 = [-1, 0, -1]
  let NE: Vec3 = [1, 0, -1]
  let SE: Vec3 = [1, 0, 1]
  let SW: Vec3 = [-1, 0, 1]

  if (p0 > 0) {
    const ang = p0 * 164 * DEG
    const axis: Vec3 = [1, 0, 1]
    N = rotatePointAroundAxis(N, O, axis, ang)
    E = rotatePointAroundAxis(E, O, axis, ang)
    NE = rotatePointAroundAxis(NE, O, axis, ang)
  }

  if (p1 > 0) {
    const ang = p1 * 164 * DEG
    const axis: Vec3 = [-1, 0, 1]
    E = rotatePointAroundAxis(E, O, axis, ang)
    South = rotatePointAroundAxis(South, O, axis, ang)
    SE = rotatePointAroundAxis(SE, O, axis, ang)
  }

  if (t2 > 0) {
    const lift = Math.sin(t2 * Math.PI) * 0.54
    O = lerpVec3([0, 0, 0], [0, 0, -S], t2)

    W = lerpVec3([-1, 0, 0], [-S, -0.008, 0], t2)
    E = lerpVec3([1, 0, 0], [S, 0.008, 0], t2)
    N = [lerp(0, -S, t2), lift + t2 * 0.032, lerp(-1, 0, t2)]
    South = [lerp(0, S, t2), -lift - t2 * 0.032, lerp(1, 0, t2)]

    NW = [lerp(-1, 0, t2), lift * 0.65 + t2 * 0.022, lerp(-1, S, t2)]
    NE = [lerp(1, 0, t2), lift * 0.85 + t2 * 0.042, lerp(-1, S, t2)]
    SE = [lerp(1, 0, t2), -lift * 0.65 - t2 * 0.022, lerp(1, S, t2)]
    SW = [lerp(-1, 0, t2), -lift * 0.85 - t2 * 0.042, lerp(1, S, t2)]
  }

  const vO = vtx(O, [0.5, 0.5])
  const vN = vtx(N, [0.5, 1])
  const vE = vtx(E, [1, 0.5])
  const vS = vtx(South, [0.5, 0])
  const vW = vtx(W, [0, 0.5])
  const vNW = vtx(NW, [0, 1])
  const vNE = vtx(NE, [1, 1])
  const vSE = vtx(SE, [1, 0])
  const vSW = vtx(SW, [0, 0])

  const tris: TriDef[] = [
    { a: vO, b: vN, c: vNW },
    { a: vO, b: vNW, c: vW },
    { a: vO, b: vW, c: vSW },
    { a: vO, b: vSW, c: vS },
    { a: vO, b: vS, c: vSE },
    { a: vO, b: vSE, c: vE },
    { a: vO, b: vE, c: vNE },
    { a: vO, b: vNE, c: vN },
  ]

  return { tris, guides }
}

/**
 * Steps 3..9: Watertight Square Base -> Kite Folds -> Bird Base -> Closed 3D Paper Crane.
 * Every torso, wing, neck, head, and tail vertex shares exact crease junctions with zero gaps or z-fighting.
 */
function buildCranePhase(progress: number): { tris: TriDef[]; guides: CreaseGuide[] } {
  const activeStep = Math.floor(Math.min(progress, 9.999))
  const guides: CreaseGuide[] = []

  const tKiteFront = stepT(progress, 3)
  const tKiteBack = stepT(progress, 4)
  const tPetalFront = stepT(progress, 5)
  const tPetalBack = stepT(progress, 6)
  const tNeckTail = stepT(progress, 7)
  const tHead = stepT(progress, 8)
  const tWings = stepT(progress, 9)

  const T: Vec3 = [0, 0, -S]
  const KL: Vec3 = [-K, 0, Z_H]
  const KR: Vec3 = [K, 0, Z_H]
  const C_H: Vec3 = [0, 0, Z_H]
  const B: Vec3 = [0, 0, S]
  const L: Vec3 = [-S, 0, 0]
  const R: Vec3 = [S, 0, 0]

  if (activeStep === 3) {
    guides.push(
      { from: [KL[0], 0.055, KL[2]], to: [B[0], 0.055, B[2]], type: 'valley' },
      { from: [KR[0], 0.055, KR[2]], to: [B[0], 0.055, B[2]], type: 'valley' },
    )
  } else if (activeStep === 4) {
    guides.push(
      { from: [KL[0], -0.055, KL[2]], to: [B[0], -0.055, B[2]], type: 'valley' },
      { from: [KR[0], -0.055, KR[2]], to: [B[0], -0.055, B[2]], type: 'valley' },
    )
  } else if (activeStep === 5) {
    guides.push({ from: [KL[0], 0.065, Z_H], to: [KR[0], 0.065, Z_H], type: 'valley' })
  } else if (activeStep === 6) {
    guides.push({ from: [KL[0], -0.065, Z_H], to: [KR[0], -0.065, Z_H], type: 'valley' })
  }

  const tris: TriDef[] = []

  // Shared closed central torso coordinates (puffs out smoothly as wings spread)
  const bodyHalfY = 0.022 + tWings * 0.145
  const torsoTop: Vec3 = [0, 0, lerp(T[2], Z_H - 0.12, tWings)]
  const torsoLeft: Vec3 = [lerp(KL[0], -0.34, tWings), 0, lerp(KL[2], -0.06, tWings)]
  const torsoRight: Vec3 = [lerp(KR[0], 0.34, tWings), 0, lerp(KR[2], -0.06, tWings)]
  const torsoKeel: Vec3 = [0, 0, lerp(0.14, 0.24, tNeckTail)]

  function addSideLayer(sideSign: 1 | -1, tKite: number, tPetal: number) {
    const yBody = sideSign * bodyHalfY
    const yWing = sideSign * (bodyHalfY + 0.018)
    const yFlap = sideSign * (bodyHalfY + 0.038)

    const pTop: Vec3 = torsoTop
    const pKL: Vec3 = torsoLeft
    const pKR: Vec3 = torsoRight
    const pChest: Vec3 = [0, yBody, lerp(C_H[2], -0.08, tWings)]
    const pKeel: Vec3 = torsoKeel

    // Outer shoulder corners (only visible before petal fold completes)
    const pLShoulder: Vec3 = lerpVec3([L[0], yBody * 0.5, L[2]], pKL, tPetal)
    const pRShoulder: Vec3 = lerpVec3([R[0], yBody * 0.5, R[2]], pKR, tPetal)

    // Petal / Wing tip: rotates 176° up around horizontal crease Z_H during petal fold
    const petalAxis: Vec3 = sideSign > 0 ? [-1, 0, 0] : [1, 0, 0]
    let wTip = rotatePointAroundAxis(
      [B[0], yWing, B[2]],
      [0, yWing, Z_H],
      petalAxis,
      tPetal * 176 * DEG,
    )

    // Kite flaps (Steps 3-4)
    const kiteAxisL: Vec3 =
      sideSign > 0 ? [KL[0] - B[0], 0, KL[2] - B[2]] : [B[0] - KL[0], 0, B[2] - KL[2]]
    const kiteAxisR: Vec3 =
      sideSign > 0 ? [B[0] - KR[0], 0, B[2] - KR[2]] : [KR[0] - B[0], 0, KR[2] - B[2]]

    const foldedL = rotatePointAroundAxis(
      [L[0], yFlap, L[2]],
      [B[0], yFlap, B[2]],
      kiteAxisL,
      tKite * 174 * DEG,
    )
    const foldedR = rotatePointAroundAxis(
      [R[0], yFlap, R[2]],
      [B[0], yFlap, B[2]],
      kiteAxisR,
      tKite * 174 * DEG,
    )

    // Wing Spread (Step 9): hinge wing cleanly outward from pKL -> pChest -> pKR
    if (tWings > 0) {
      const wingAngle = tWings * 72 * DEG
      const wingAxis: Vec3 = sideSign > 0 ? [1, 0, 0] : [-1, 0, 0]
      wTip = rotatePointAroundAxis(wTip, pChest, wingAxis, wingAngle)
      // Gentle sweeping dihedral lift at wingtip
      wTip = add3(wTip, [0, sideSign * tWings * 0.14, tWings * 0.08])
    }

    const push = (a: Vec3, b: Vec3, c: Vec3, ua: Vec2, ub: Vec2, uc: Vec2) => {
      if (sideSign > 0) {
        tris.push({ a: vtx(a, ua), b: vtx(b, ub), c: vtx(c, uc) })
      } else {
        tris.push({ a: vtx(a, ua), b: vtx(c, uc), c: vtx(b, ub) })
      }
    }

    // Closed central torso diamond (upper back + lower belly — 100% solid, zero hole!)
    push(pTop, pKL, pChest, [0.5, 0.5], [0.2, 0.7], [0.5, 0.65])
    push(pTop, pChest, pKR, [0.5, 0.5], [0.5, 0.65], [0.8, 0.7])
    if (tPetal > 0.05) {
      push(pKL, pKeel, pChest, [0.2, 0.7], [0.5, 0.35], [0.5, 0.65])
      push(pChest, pKeel, pKR, [0.5, 0.65], [0.5, 0.35], [0.8, 0.7])
    }

    // Outer shoulder facets before petal fold finishes
    if (tPetal < 0.98) {
      push(pTop, pLShoulder, pKL, [0.5, 0.5], [0.1, 0.5], [0.2, 0.7])
      push(pTop, pKR, pRShoulder, [0.5, 0.5], [0.8, 0.7], [0.9, 0.5])
    }

    // Main soaring Wing (anchored cleanly to pKL, pChest, pKR so there is never a gap)
    push(pKL, wTip, pChest, [0.2, 0.7], [0.5, 0.04], [0.5, 0.65])
    push(pChest, wTip, pKR, [0.5, 0.65], [0.5, 0.04], [0.8, 0.7])

    // Kite flaps during steps 3-5
    if (tPetal < 0.96) {
      const bAnchor = lerpVec3([B[0], yWing, B[2]], wTip, tPetal)
      const fL = lerpVec3(foldedL, pKL, tPetal)
      const fR = lerpVec3(foldedR, pKR, tPetal)
      push(pKL, fL, bAnchor, [0.2, 0.7], [0.05, 0.4], [0.5, 0.05])
      push(pKR, bAnchor, fR, [0.8, 0.7], [0.5, 0.05], [0.95, 0.4])
    }
  }

  addSideLayer(1, tKiteFront, tPetalFront)
  addSideLayer(-1, tKiteBack, tPetalBack)

  // Sculpted 3D Neck, Head/Beak, and Tail — anchored directly to torsoLeft / torsoRight / torsoKeel (ZERO hole!)
  const legReveal = Math.max(tPetalFront, tPetalBack)
  if (legReveal > 0.01) {
    const chestF: Vec3 = [0, bodyHalfY * 0.65, lerp(0.02, 0.06, tWings)]
    const chestB: Vec3 = [0, -bodyHalfY * 0.65, lerp(0.02, 0.06, tWings)]

    // --- NECK (-X side) ---
    // Swings smoothly from Bird Base leg (-0.12, 0, +0.92) up & out to (-0.98, 0, -0.58)
    const neckJoint: Vec3 = lerpVec3([-0.14, 0, 0.64], [-0.88, 0, -0.56], tNeckTail)
    const neckRidgeF: Vec3 = add3(lerpVec3(torsoLeft, neckJoint, 0.25), [0, 0.055, 0.04])
    const neckRidgeB: Vec3 = add3(lerpVec3(torsoLeft, neckJoint, 0.25), [0, -0.055, 0.04])

    // Crown & throat at neck joint (gives the head real 3D sculptural thickness & silhouette!)
    const headCrown: Vec3 = add3(neckJoint, [0.01, 0, -0.075])
    const headThroat: Vec3 = add3(neckJoint, [0.055, 0, 0.045])
    const headCheekF: Vec3 = add3(neckJoint, [0.01, 0.036, 0.0])
    const headCheekB: Vec3 = add3(neckJoint, [0.01, -0.036, 0.0])

    // Beak tip: starts aligned with neck extension, bends crisply forward/down in Step 8 (tHead)
    const straightTip: Vec3 = lerpVec3([-0.1, 0, 0.96], [-1.06, 0, -0.76], tNeckTail)
    const bentBeakTip: Vec3 = add3(neckJoint, [-0.26, 0, 0.09])
    const beakTip: Vec3 = lerpVec3(straightTip, bentBeakTip, tHead)

    // Left/Front & Right/Back neck walls — seamlessly stitched to torsoLeft & torsoKeel
    tris.push(
      // Front side of neck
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
      // Sculpted 3D origami Head & Beak (4 crisp facets so it reads clearly from every angle!)
      { a: vtx(headCrown, [0.15, 0.15]), b: vtx(beakTip, [0.04, 0.04]), c: vtx(headCheekF, [0.18, 0.18]) },
      { a: vtx(headCheekF, [0.18, 0.18]), b: vtx(beakTip, [0.04, 0.04]), c: vtx(headThroat, [0.22, 0.2]) },
      { a: vtx(headCrown, [0.15, 0.15]), b: vtx(headCheekB, [0.18, 0.18]), c: vtx(beakTip, [0.04, 0.04]) },
      { a: vtx(headCheekB, [0.18, 0.18]), b: vtx(headThroat, [0.22, 0.2]), c: vtx(beakTip, [0.04, 0.04]) },
    )

    // --- TAIL (+X side) ---
    // Swings smoothly from Bird Base leg (+0.10, 0, +0.96) up & back to (+1.02, 0, -0.58)
    const tailTip: Vec3 = lerpVec3([0.1, 0, 0.96], [1.02, 0, -0.56], tNeckTail)
    const tailRidgeF: Vec3 = add3(lerpVec3(torsoRight, tailTip, 0.24), [0, 0.055, 0.04])
    const tailRidgeB: Vec3 = add3(lerpVec3(torsoRight, tailTip, 0.24), [0, -0.055, 0.04])

    tris.push(
      // Front side of tail
      { a: vtx(torsoRight, [0.75, 0.6]), b: vtx(tailRidgeF, [0.7, 0.45]), c: vtx(tailTip, [0.96, 0.04]) },
      { a: vtx(torsoKeel, [0.55, 0.35]), b: vtx(tailTip, [0.96, 0.04]), c: vtx(tailRidgeF, [0.7, 0.45]) },
      { a: vtx(torsoRight, [0.75, 0.6]), b: vtx(chestF, [0.55, 0.55]), c: vtx(tailRidgeF, [0.7, 0.45]) },
      { a: vtx(chestF, [0.55, 0.55]), b: vtx(torsoKeel, [0.55, 0.35]), c: vtx(tailRidgeF, [0.7, 0.45]) },
      // Back side of tail
      { a: vtx(torsoRight, [0.75, 0.6]), b: vtx(tailTip, [0.96, 0.04]), c: vtx(tailRidgeB, [0.7, 0.45]) },
      { a: vtx(torsoKeel, [0.55, 0.35]), b: vtx(tailRidgeB, [0.7, 0.45]), c: vtx(tailTip, [0.96, 0.04]) },
      { a: vtx(torsoRight, [0.75, 0.6]), b: vtx(tailRidgeB, [0.7, 0.45]), c: vtx(chestB, [0.55, 0.55]) },
      { a: vtx(chestB, [0.55, 0.55]), b: vtx(tailRidgeB, [0.7, 0.45]), c: vtx(torsoKeel, [0.55, 0.35]) },
    )
  }

  // Smoothly raise the crane upright and turn slightly into a graceful 3/4 view during Steps 7..9
  const standAngle = tNeckTail * 86 * DEG
  const yawAngle = tWings * 24 * DEG
  const hoverY = tNeckTail * 0.14 + tWings * 0.04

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

  return { tris, guides }
}

export const craneModel: OrigamiModel = {
  id: 'crane',
  name: 'Paper Crane',
  japaneseName: '折鶴 · Orizuru',
  difficulty: 'Classic',
  defaultColor: '#C84B31',
  description:
    'The timeless Japanese symbol of peace and longevity — folded from a single square through the Preliminary and Bird bases.',
  steps: [
    {
      title: 'First Diagonal Crease',
      caption: 'Valley fold diagonally corner to corner, press sharply, and unfold.',
      foldType: 'valley',
    },
    {
      title: 'Second Diagonal Crease',
      caption: 'Fold along the opposite diagonal and unfold to mark the center.',
      foldType: 'valley',
    },
    {
      title: 'Square Base Collapse',
      caption: 'Draw all four corners inward along the creases into the Preliminary Base.',
      foldType: 'squash',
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
      title: 'Front Petal Fold',
      caption: 'Lift the front bottom tip upward along the horizontal crease.',
      foldType: 'petal',
    },
    {
      title: 'Back Petal Fold — Bird Base',
      caption: 'Lift the rear bottom tip to complete the slender Bird Base.',
      foldType: 'petal',
    },
    {
      title: 'Reverse Fold Neck & Tail',
      caption: 'Swing both lower points upward and outward to form the neck and tail.',
      foldType: 'reverse',
    },
    {
      title: 'Shape the Head',
      caption: 'Inside reverse fold the tip of the neck downward to create the beak.',
      foldType: 'reverse',
    },
    {
      title: 'Spread the Wings',
      caption: 'Gently fold both wings outward and puff the back to bring the crane to flight.',
      foldType: 'open',
    },
  ],
  evaluate(progress: number) {
    const { tris, guides } =
      progress < 3 ? buildPreliminaryPhase(progress) : buildCranePhase(progress)
    return trisToFrame(tris, guides)
  },
}
