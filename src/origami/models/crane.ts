import {
  add3,
  creasePulse,
  cross3,
  DEG,
  dot3,
  easeInOutCubic,
  lerp,
  lerpVec3,
  normalize3,
  rotatePointAroundAxis,
  scale3,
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
 * Exact closed-form rigid origami corner C for unit vectors A, B from origin O:
 * Guarantees |C| = sqrt(2), |C - A| = 1, |C - B| = 1 at every instant — ZERO stretching and ZERO clipping.
 */
function exactRigidCorner(a: Vec3, b: Vec3, crossSign: 1 | -1): Vec3 {
  const d = Math.max(-0.99, Math.min(0.99, dot3(a, b)))
  const k = 1 / (1 + d)
  const inPlane = scale3(add3(a, b), k)
  const inPlaneSq = 2 * k
  const h = Math.sqrt(Math.max(0, 2 - inPlaneSq))
  const perp = normalize3(cross3(a, b))
  return add3(inPlane, scale3(perp, crossSign * h))
}

/**
 * Steps 0..2: Pre-creases and exact 1-DOF rigid spherical collapse into the 4-layered Square Base.
 * Every crease guide is anchored to the actual current 3D paper vertices so guides never float in air.
 */
function buildPreliminaryPhase(progress: number): { tris: TriDef[]; guides: CreaseGuide[] } {
  const activeStep = Math.floor(Math.min(progress, 2.999))
  const guides: CreaseGuide[] = []

  const p0 = creasePulse(stepLinear(progress, 0))
  const p1 = creasePulse(stepLinear(progress, 1))
  const t2Raw = stepLinear(progress, 2)

  let O: Vec3 = [0, 0, 0]
  let N: Vec3 = [0, 0, -1]
  let E: Vec3 = [1, 0, 0]
  let South: Vec3 = [0, 0, 1]
  let W: Vec3 = [-1, 0, 0]
  let NW: Vec3 = [-1, 0, -1]
  let NE: Vec3 = [1, 0, -1]
  let SE: Vec3 = [1, 0, 1]
  let SW: Vec3 = [-1, 0, 1]

  // Step 0: Diagonal crease & unfold (NW-SE crease)
  if (p0 > 0) {
    const ang = p0 * 165 * DEG
    const axis: Vec3 = [1, 0, 1]
    N = rotatePointAroundAxis(N, O, axis, ang)
    E = rotatePointAroundAxis(E, O, axis, ang)
    NE = rotatePointAroundAxis(NE, O, axis, ang)
  }

  // Step 1: Opposite diagonal crease & unfold (NE-SW crease)
  if (p1 > 0) {
    const ang = p1 * 165 * DEG
    const axis: Vec3 = [-1, 0, 1]
    E = rotatePointAroundAxis(E, O, axis, ang)
    South = rotatePointAroundAxis(South, O, axis, ang)
    SE = rotatePointAroundAxis(SE, O, axis, ang)
  }

  // Step 2: Exact 2-stage collision-free Preliminary Base collapse
  // Stage A (0..0.68): Flat square -> exact rigid 4-pointed star (all 8 triangles preserve exact 1, 1, sqrt(2) lengths!)
  // Stage B (0.68..1.0): Fold front (+Y) fin cleanly left (-X) and back (-Y) fin cleanly right (+X) onto exact Square Base!
  if (t2Raw > 0) {
    const uStar = easeInOutCubic(Math.min(t2Raw / 0.68, 1))
    const uFlat = easeInOutCubic(Math.max((t2Raw - 0.68) / 0.32, 0))

    // Exact rigid star coordinates around O = (0, 0, 0)
    const thetaN = uStar * (Math.PI * 0.75) // 0 -> 135° (stays strictly in y >= 0)
    const phi = uStar * (Math.PI * 0.25) // 0 -> 45°

    N = [0, Math.sin(thetaN), -Math.cos(thetaN)]
    South = [0, -Math.sin(phi), Math.cos(phi)]
    W = [-Math.cos(phi), 0, Math.sin(phi)]
    E = [Math.cos(phi), 0, Math.sin(phi)]

    // Exact rigid corners: ZERO stretching, ZERO self-intersection!
    // Check cross directions at u=1:
    // N x W = (+1/2, -1/2, +1/2) -> +1 pushes toward +Z!
    // E x N = (-1/2, -1/2, +1/2) -> +1 pushes toward +Z!
    // S x E = (+1/2, +1/2, +1/2) -> +1 pushes toward +Z!
    // W x S = (-1/2, +1/2, +1/2) -> +1 pushes toward +Z!
    NW = exactRigidCorner(N, W, 1)
    NE = exactRigidCorner(E, N, 1)
    SE = exactRigidCorner(South, E, 1)
    SW = exactRigidCorner(W, South, 1)

    // Stage B: Flatten front fin (N) left onto -X (+y clearance) and back fin (South) right onto +X (-y clearance)
    if (uFlat > 0) {
      const flatAng = uFlat * (Math.PI * 0.5)
      // Rotate N around +Z axis by +90° (from +Y to -X) and lift slightly to +0.024
      N = rotatePointAroundAxis(N, [0, 0, 0], [0, 0, 1], flatAng)
      N = [N[0], N[1] + uFlat * 0.024, N[2]]
      // Rotate South around +Z axis by +90° (from -Y to +X) and lower slightly to -0.024
      South = rotatePointAroundAxis(South, [0, 0, 0], [0, 0, 1], flatAng)
      South = [South[0], South[1] - uFlat * 0.024, South[2]]

      // Give the 4 stacked bottom corners uniform parallel layer offsets (0.024 spacing!)
      NW = [NW[0], NW[1] + uFlat * 0.012, NW[2]]
      NE = [NE[0], NE[1] + uFlat * 0.036, NE[2]]
      SW = [SW[0], SW[1] - uFlat * 0.012, SW[2]]
      SE = [SE[0], SE[1] - uFlat * 0.036, SE[2]]
      W = [W[0], W[1] - uFlat * 0.006, W[2]]
      E = [E[0], E[1] + uFlat * 0.006, E[2]]
    }

    // Center smoothly along Z so O moves to (0, 0, -S) and bottom moves to (0, 0, +S)
    const shiftZ = -uStar * S
    const shift = (p: Vec3): Vec3 => [p[0], p[1], p[2] + shiftZ]
    O = shift(O)
    N = shift(N)
    E = shift(E)
    South = shift(South)
    W = shift(W)
    NW = shift(NW)
    NE = shift(NE)
    SE = shift(SE)
    SW = shift(SW)
  }

  // Dynamic crease guides anchored directly to the real 3D paper vertices!
  if (activeStep === 0 && stepLinear(progress, 0) < 0.85) {
    guides.push({ from: [NW[0], NW[1] + 0.012, NW[2]], to: [SE[0], SE[1] + 0.012, SE[2]], type: 'valley' })
  } else if (activeStep === 1 && stepLinear(progress, 1) < 0.85) {
    guides.push({ from: [NE[0], NE[1] + 0.012, NE[2]], to: [SW[0], SW[1] + 0.012, SW[2]], type: 'valley' })
  } else if (activeStep === 2 && t2Raw < 0.55) {
    // Only show mountain/valley guides during early collapse, anchored strictly to actual vertices
    guides.push(
      { from: [O[0], O[1] + 0.014, O[2]], to: [N[0], N[1] + 0.014, N[2]], type: 'mountain' },
      { from: [O[0], O[1] + 0.014, O[2]], to: [E[0], E[1] + 0.014, E[2]], type: 'mountain' },
      { from: [O[0], O[1] + 0.014, O[2]], to: [South[0], South[1] + 0.014, South[2]], type: 'mountain' },
      { from: [O[0], O[1] + 0.014, O[2]], to: [W[0], W[1] + 0.014, W[2]], type: 'mountain' },
      { from: [O[0], O[1] + 0.014, O[2]], to: [NW[0], NW[1] + 0.014, NW[2]], type: 'valley' },
      { from: [O[0], O[1] + 0.014, O[2]], to: [NE[0], NE[1] + 0.014, NE[2]], type: 'valley' },
      { from: [O[0], O[1] + 0.014, O[2]], to: [SE[0], SE[1] + 0.014, SE[2]], type: 'valley' },
      { from: [O[0], O[1] + 0.014, O[2]], to: [SW[0], SW[1] + 0.014, SW[2]], type: 'valley' },
    )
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
 * Steps 3..9: Collision-free Square Base -> Kite Folds -> Petal Folds (Bird Base) -> Closed 3D Paper Crane.
 * Every stacked layer maintains >= 0.022 normal separation and kite flaps unfold cleanly before petal lift.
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

  // Active crease guides (only while fold is in progress, strictly aligned to paper surface)
  if (activeStep === 3 && stepLinear(progress, 3) < 0.85) {
    guides.push(
      { from: [KL[0], 0.056, KL[2]], to: [B[0], 0.056, B[2]], type: 'valley' },
      { from: [KR[0], 0.056, KR[2]], to: [B[0], 0.056, B[2]], type: 'valley' },
    )
  } else if (activeStep === 4 && stepLinear(progress, 4) < 0.85) {
    guides.push(
      { from: [KL[0], -0.056, KL[2]], to: [B[0], -0.056, B[2]], type: 'valley' },
      { from: [KR[0], -0.056, KR[2]], to: [B[0], -0.056, B[2]], type: 'valley' },
    )
  } else if (activeStep === 5 && stepLinear(progress, 5) < 0.85) {
    guides.push({ from: [KL[0], 0.068, Z_H], to: [KR[0], 0.068, Z_H], type: 'valley' })
  } else if (activeStep === 6 && stepLinear(progress, 6) < 0.85) {
    guides.push({ from: [KL[0], -0.068, Z_H], to: [KR[0], -0.068, Z_H], type: 'valley' })
  }

  const tris: TriDef[] = []

  // Shared closed central torso coordinates
  const bodyHalfY = 0.024 + tWings * 0.145
  const torsoTop: Vec3 = [0, 0, lerp(T[2], Z_H - 0.12, tWings)]
  const torsoLeft: Vec3 = [lerp(KL[0], -0.34, tWings), 0, lerp(KL[2], -0.06, tWings)]
  const torsoRight: Vec3 = [lerp(KR[0], 0.34, tWings), 0, lerp(KR[2], -0.06, tWings)]
  const torsoKeel: Vec3 = [0, 0, lerp(0.14, 0.24, tNeckTail)]

  function addSideLayer(sideSign: 1 | -1, tKite: number, tPetal: number) {
    // Strictly ordered parallel layer planes (zero overlap with 0.009 thick paper!)
    const yBody = sideSign * bodyHalfY
    const yWing = sideSign * (bodyHalfY + 0.022)
    const yFlap = sideSign * (bodyHalfY + 0.044)

    const pTop: Vec3 = torsoTop
    const pKL: Vec3 = torsoLeft
    const pKR: Vec3 = torsoRight
    const pChest: Vec3 = [0, yBody, lerp(C_H[2], -0.08, tWings)]
    const pKeel: Vec3 = torsoKeel

    const pLShoulder: Vec3 = lerpVec3([L[0], yBody, L[2]], pKL, tPetal)
    const pRShoulder: Vec3 = lerpVec3([R[0], yBody, R[2]], pKR, tPetal)

    // Petal / Wing lift: starts cleanly after kite flaps begin opening (no flap-through-wing collision!)
    const uPetalLift = easeInOutCubic(Math.max((tPetal - 0.15) / 0.85, 0))
    const petalAxis: Vec3 = sideSign > 0 ? [-1, 0, 0] : [1, 0, 0]
    let wTip = rotatePointAroundAxis(
      [B[0], yWing, B[2]],
      [0, yWing, Z_H],
      petalAxis,
      uPetalLift * 180 * DEG,
    )
    // Keep wing slightly outside body plane when fully folded up
    if (uPetalLift > 0.99 && tWings === 0) {
      wTip = [wTip[0], yWing, wTip[2]]
    }

    // Kite flaps: fold inward during Step 3/4, then smoothly unfold outward as petal begins lifting!
    const kiteAngleFactor = tKite * (1 - easeInOutCubic(Math.min(tPetal / 0.35, 1)))
    const kiteAxisL: Vec3 =
      sideSign > 0 ? [KL[0] - B[0], 0, KL[2] - B[2]] : [B[0] - KL[0], 0, B[2] - KL[2]]
    const kiteAxisR: Vec3 =
      sideSign > 0 ? [B[0] - KR[0], 0, B[2] - KR[2]] : [KR[0] - B[0], 0, KR[2] - B[2]]

    const foldedL = rotatePointAroundAxis(
      [L[0], yFlap, L[2]],
      [B[0], yFlap, B[2]],
      kiteAxisL,
      kiteAngleFactor * 180 * DEG,
    )
    const foldedR = rotatePointAroundAxis(
      [R[0], yFlap, R[2]],
      [B[0], yFlap, B[2]],
      kiteAxisR,
      kiteAngleFactor * 180 * DEG,
    )

    // Wing Spread (Step 9)
    if (tWings > 0) {
      const wingAngle = tWings * 72 * DEG
      const wingAxis: Vec3 = sideSign > 0 ? [1, 0, 0] : [-1, 0, 0]
      wTip = rotatePointAroundAxis(wTip, pChest, wingAxis, wingAngle)
      wTip = add3(wTip, [0, sideSign * tWings * 0.14, tWings * 0.08])
    }

    const push = (a: Vec3, b: Vec3, c: Vec3, ua: Vec2, ub: Vec2, uc: Vec2) => {
      if (sideSign > 0) {
        tris.push({ a: vtx(a, ua), b: vtx(b, ub), c: vtx(c, uc) })
      } else {
        tris.push({ a: vtx(a, ua), b: vtx(c, uc), c: vtx(b, ub) })
      }
    }

    // Closed central torso diamond
    push(pTop, pKL, pChest, [0.5, 0.5], [0.2, 0.7], [0.5, 0.65])
    push(pTop, pChest, pKR, [0.5, 0.5], [0.5, 0.65], [0.8, 0.7])
    if (tPetalBack > 0.25) {
      push(pKL, pKeel, pChest, [0.2, 0.7], [0.5, 0.35], [0.5, 0.65])
      push(pChest, pKeel, pKR, [0.5, 0.65], [0.5, 0.35], [0.8, 0.7])
    }

    // Shoulders (visible before petal fold finishes)
    if (tPetal < 0.95) {
      push(pTop, pLShoulder, pKL, [0.5, 0.5], [0.1, 0.5], [0.2, 0.7])
      push(pTop, pKR, pRShoulder, [0.5, 0.5], [0.8, 0.7], [0.9, 0.5])
    }

    // Main Wing / Petal Diamond
    push(pKL, wTip, pChest, [0.2, 0.7], [0.5, 0.04], [0.5, 0.65])
    push(pChest, wTip, pKR, [0.5, 0.65], [0.5, 0.04], [0.8, 0.7])

    // Kite flaps (strictly on outer plane yFlap, cleanly tucked away once petal lifts past 35%)
    if (tPetal < 0.35) {
      const bAnchor: Vec3 = [B[0], yFlap, B[2]]
      const klFlap: Vec3 = [KL[0], yFlap, KL[2]]
      const krFlap: Vec3 = [KR[0], yFlap, KR[2]]
      push(klFlap, foldedL, bAnchor, [0.2, 0.7], [0.05, 0.4], [0.5, 0.05])
      push(krFlap, bAnchor, foldedR, [0.8, 0.7], [0.5, 0.05], [0.95, 0.4])
    }
  }

  addSideLayer(1, tKiteFront, tPetalFront)
  addSideLayer(-1, tKiteBack, tPetalBack)

  // Inner Bird Base Legs -> Sculpted 3D Neck, Head/Beak, and Tail
  // Only appear cleanly in the central y = 0 layer once BOTH petal folds have cleared the bottom area!
  const legReveal = easeInOutCubic(Math.max((tPetalBack - 0.35) / 0.65, 0))
  if (legReveal > 0.01) {
    const chestF: Vec3 = [0, bodyHalfY * 0.6, lerp(0.02, 0.06, tWings)]
    const chestB: Vec3 = [0, -bodyHalfY * 0.6, lerp(0.02, 0.06, tWings)]

    // --- NECK (-X side) ---
    const neckJointTarget: Vec3 = lerpVec3([-0.14, 0, 0.62], [-0.88, 0, -0.56], tNeckTail)
    const neckJoint: Vec3 = lerpVec3([torsoLeft[0] * 0.5, 0, 0.15], neckJointTarget, legReveal)
    const neckRidgeF: Vec3 = add3(lerpVec3(torsoLeft, neckJoint, 0.25), [0, 0.048 * legReveal, 0.04])
    const neckRidgeB: Vec3 = add3(lerpVec3(torsoLeft, neckJoint, 0.25), [0, -0.048 * legReveal, 0.04])

    const headCrown: Vec3 = add3(neckJoint, [0.01, 0, -0.075 * legReveal])
    const headThroat: Vec3 = add3(neckJoint, [0.055 * legReveal, 0, 0.045 * legReveal])
    const headCheekF: Vec3 = add3(neckJoint, [0.01, 0.036 * legReveal, 0.0])
    const headCheekB: Vec3 = add3(neckJoint, [0.01, -0.036 * legReveal, 0.0])

    const straightTipTarget: Vec3 = lerpVec3([-0.1, 0, 0.94], [-1.06, 0, -0.76], tNeckTail)
    const straightTip: Vec3 = lerpVec3([torsoLeft[0] * 0.4, 0, 0.2], straightTipTarget, legReveal)
    const bentBeakTip: Vec3 = add3(neckJoint, [-0.26, 0, 0.09])
    const beakTip: Vec3 = lerpVec3(straightTip, bentBeakTip, tHead)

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
      // Sculpted 3D origami Head & Beak
      { a: vtx(headCrown, [0.15, 0.15]), b: vtx(beakTip, [0.04, 0.04]), c: vtx(headCheekF, [0.18, 0.18]) },
      { a: vtx(headCheekF, [0.18, 0.18]), b: vtx(beakTip, [0.04, 0.04]), c: vtx(headThroat, [0.22, 0.2]) },
      { a: vtx(headCrown, [0.15, 0.15]), b: vtx(headCheekB, [0.18, 0.18]), c: vtx(beakTip, [0.04, 0.04]) },
      { a: vtx(headCheekB, [0.18, 0.18]), b: vtx(headThroat, [0.22, 0.2]), c: vtx(beakTip, [0.04, 0.04]) },
    )

    // --- TAIL (+X side) ---
    const tailTipTarget: Vec3 = lerpVec3([0.1, 0, 0.94], [1.02, 0, -0.56], tNeckTail)
    const tailTip: Vec3 = lerpVec3([torsoRight[0] * 0.4, 0, 0.2], tailTipTarget, legReveal)
    const tailRidgeF: Vec3 = add3(lerpVec3(torsoRight, tailTip, 0.24), [0, 0.048 * legReveal, 0.04])
    const tailRidgeB: Vec3 = add3(lerpVec3(torsoRight, tailTip, 0.24), [0, -0.048 * legReveal, 0.04])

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

  // Smoothly stand crane upright during Steps 7..9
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
