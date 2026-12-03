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
const Z_H = S - 1 // -0.29289322 (exact horizontal Bird Base crease)

function vtx(pos: Vec3, uv: Vec2): PaperVertex {
  return { pos, uv }
}

/**
 * Evaluates a flat square [-1, 1] x [-1, 1] during Steps 0-3 (pre-creases + exact Square Base collapse),
 * then transitions seamlessly at progress = 3 into the Bird Base -> Paper Crane kinematics.
 */
function buildPreliminaryPhase(progress: number): { tris: TriDef[]; guides: CreaseGuide[] } {
  const activeStep = Math.floor(Math.min(progress, 3.999))
  const guides: CreaseGuide[] = []

  // Step 0: Diagonal crease & unfold
  const p0 = creasePulse(stepLinear(progress, 0))
  // Step 1: Opposite diagonal crease & unfold
  const p1 = creasePulse(stepLinear(progress, 1))
  // Step 2: Collapse flat square into 4-layered Square Base (Preliminary Base)
  const t2 = stepT(progress, 2)

  if (activeStep === 0) {
    guides.push({ from: [-1, 0.012, -1], to: [1, 0.012, 1], type: 'valley' })
  } else if (activeStep === 1) {
    guides.push({ from: [1, 0.012, -1], to: [-1, 0.012, 1], type: 'valley' })
  } else if (activeStep === 2) {
    guides.push(
      { from: [-1, 0.012, 0], to: [1, 0.012, 0], type: 'mountain' },
      { from: [0, 0.012, -1], to: [0, 0.012, 1], type: 'mountain' },
      { from: [-1, 0.012, -1], to: [1, 0.012, 1], type: 'valley' },
      { from: [1, 0.012, -1], to: [-1, 0.012, 1], type: 'valley' },
    )
  }

  // 9 key vertices of the square: center O, 4 edge midpoints N,E,S,W, 4 corners NW,NE,SE,SW
  // Start positions (flat square in XZ plane)
  let O: Vec3 = [0, 0, 0]
  let N: Vec3 = [0, 0, -1]
  let E: Vec3 = [1, 0, 0]
  let South: Vec3 = [0, 0, 1]
  let W: Vec3 = [-1, 0, 0]
  let NW: Vec3 = [-1, 0, -1]
  let NE: Vec3 = [1, 0, -1]
  let SE: Vec3 = [1, 0, 1]
  let SW: Vec3 = [-1, 0, 1]

  // Apply Step 0 diagonal fold (NE half folds over NW-SE diagonal)
  if (p0 > 0) {
    const ang = p0 * 168 * DEG
    const axis: Vec3 = [1, 0, 1]
    N = rotatePointAroundAxis(N, O, axis, ang)
    E = rotatePointAroundAxis(E, O, axis, ang)
    NE = rotatePointAroundAxis(NE, O, axis, ang)
  }

  // Apply Step 1 opposite diagonal fold (SE half folds over NE-SW diagonal)
  if (p1 > 0) {
    const ang = p1 * 168 * DEG
    const axis: Vec3 = [-1, 0, 1]
    E = rotatePointAroundAxis(E, O, axis, ang)
    South = rotatePointAroundAxis(South, O, axis, ang)
    SE = rotatePointAroundAxis(SE, O, axis, ang)
  }

  // Apply Step 2 exact 3D Preliminary Base collapse
  // Target Square Base:
  // O -> (0, 0, -S) (top closed apex)
  // W -> (-S, 0, 0) (left corner)
  // E -> (+S, 0, 0) (right corner)
  // N -> (-S, +0.016, 0) (front-left flap edge, rises in +Y during collapse)
  // South -> (+S, -0.016, 0) (back-right flap edge, dips in -Y during collapse)
  // All 4 corners NW, NE, SE, SW -> (0, layerY, +S) (bottom open point)
  if (t2 > 0) {
    const lift = Math.sin(t2 * Math.PI) * 0.52
    O = lerpVec3([0, 0, 0], [0, 0, -S], t2)

    // Midpoints move smoothly along 3D arcs keeping approximate length 1 from O
    W = lerpVec3([-1, 0, 0], [-S, -0.004, 0], t2)
    E = lerpVec3([1, 0, 0], [S, 0.004, 0], t2)
    N = [
      lerp(0, -S, t2),
      lift + t2 * 0.014,
      lerp(-1, 0, t2),
    ]
    South = [
      lerp(0, S, t2),
      -lift - t2 * 0.014,
      lerp(1, 0, t2),
    ]

    // Four corners sweep smoothly inward to the bottom open tip (0, ±layer, +S)
    NW = [lerp(-1, 0, t2), lift * 0.65 + t2 * 0.01, lerp(-1, S, t2)]
    NE = [lerp(1, 0, t2), lift * 0.85 + t2 * 0.018, lerp(-1, S, t2)]
    SE = [lerp(1, 0, t2), -lift * 0.65 - t2 * 0.01, lerp(1, S, t2)]
    SW = [lerp(-1, 0, t2), -lift * 0.85 - t2 * 0.018, lerp(1, S, t2)]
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

  // 8 congruent right-isosceles triangles of the square (CCW viewed from +Y)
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
 * Evaluates Steps 3..9:
 * - Step 3: Kite Fold (Front)
 * - Step 4: Kite Fold (Back)
 * - Step 5: Petal Fold (Front)
 * - Step 6: Petal Fold (Back) -> Bird Base
 * - Step 7: Inside Reverse Fold Neck & Tail (and stand crane upright)
 * - Step 8: Inside Reverse Fold Head
 * - Step 9: Spread the Wings into soaring Crane pose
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

  // Key reference points in Square Base coordinates (XZ plane, +Y front, -Y back)
  // Apex T = (0, 0, -S), Left L = (-S, 0, 0), Right R = (+S, 0, 0), Bottom B = (0, 0, +S)
  // Horizontal Bird Base crease Z_H = S - 1 = -0.2929, at KL = (-K, 0, Z_H), KR = (+K, 0, Z_H)
  const T: Vec3 = [0, 0, -S]
  const KL: Vec3 = [-K, 0, Z_H]
  const KR: Vec3 = [K, 0, Z_H]
  const C_H: Vec3 = [0, 0, Z_H]
  const B: Vec3 = [0, 0, S]
  const L: Vec3 = [-S, 0, 0]
  const R: Vec3 = [S, 0, 0]

  // Active guides for steps 3..9
  if (activeStep === 3) {
    guides.push(
      { from: [KL[0], 0.028, KL[2]], to: [B[0], 0.028, B[2]], type: 'valley' },
      { from: [KR[0], 0.028, KR[2]], to: [B[0], 0.028, B[2]], type: 'valley' },
    )
  } else if (activeStep === 4) {
    guides.push(
      { from: [KL[0], -0.028, KL[2]], to: [B[0], -0.028, B[2]], type: 'valley' },
      { from: [KR[0], -0.028, KR[2]], to: [B[0], -0.028, B[2]], type: 'valley' },
    )
  } else if (activeStep === 5) {
    guides.push({ from: [KL[0], 0.035, Z_H], to: [KR[0], 0.035, Z_H], type: 'valley' })
  } else if (activeStep === 6) {
    guides.push({ from: [KL[0], -0.035, Z_H], to: [KR[0], -0.035, Z_H], type: 'valley' })
  }

  const tris: TriDef[] = []

  // Helper to build one side (front = +1, back = -1) of the Square Base -> Kite -> Petal -> Wing
  function addSideLayer(sideSign: 1 | -1, tKite: number, tPetal: number) {
    const yBase = sideSign * 0.008
    const yMid = sideSign * 0.016
    const yFlap = sideSign * 0.024

    // Inner core triangle (T - KL - KR) — stays as the central body diamond / back
    // As wings spread (tWings), the crane's central back puffs gently outward
    const bodyPuff = sideSign * tWings * 0.14
    const pT: Vec3 = [T[0], yBase + bodyPuff * 0.35, T[2]]
    const pKL: Vec3 = [KL[0], yBase + bodyPuff * 0.25, KL[2]]
    const pKR: Vec3 = [KR[0], yBase + bodyPuff * 0.25, KR[2]]
    const pCH: Vec3 = [C_H[0], yBase + bodyPuff, C_H[2]]

    // Outer shoulder triangles (T - L - KL) and (T - KR - R) — shrink inward during petal fold
    // When petal fold happens, the outer corners L and R pull inward toward center to narrow the body
    const pL_inner: Vec3 = lerpVec3([L[0], yBase, L[2]], [-0.24, yBase + bodyPuff * 0.2, 0.05], tPetal)
    const pR_inner: Vec3 = lerpVec3([R[0], yBase, R[2]], [0.24, yBase + bodyPuff * 0.2, 0.05], tPetal)

    // Front/back wing tip:
    // During kite fold (tPetal = 0), bottom tip is at B = (0, yMid, +S).
    // During petal fold (tPetal 0 -> 1), tip B rotates 180° around the horizontal crease KL-KR (z = Z_H)
    // upward to B_wing = (0, yMid, Z_H - 1.0) = (0, yMid, -1.2929)!
    // Then during tWings (0 -> 1), the wing folds outward along the diagonal body crease!
    const petalAxis: Vec3 = sideSign > 0 ? [-1, 0, 0] : [1, 0, 0]
    let wingTip = rotatePointAroundAxis(
      [B[0], yMid, B[2]],
      [0, yMid, Z_H],
      petalAxis,
      tPetal * 176 * DEG,
    )

    // Left & right kite flaps:
    // During tKite (0 -> 1), corner L rotates 178° around crease B-KL onto C_H!
    // During tPetal (0 -> 1), these kite flaps smoothly tuck into the elongated petal diamond!
    const kiteAxisL: Vec3 = sideSign > 0 ? [KL[0] - B[0], 0, KL[2] - B[2]] : [B[0] - KL[0], 0, B[2] - KL[2]]
    const kiteAxisR: Vec3 = sideSign > 0 ? [B[0] - KR[0], 0, B[2] - KR[2]] : [KR[0] - B[0], 0, KR[2] - B[2]]

    const foldedL = rotatePointAroundAxis([L[0], yMid, L[2]], [B[0], yMid, B[2]], kiteAxisL, tKite * 178 * DEG)
    const foldedR = rotatePointAroundAxis([R[0], yMid, R[2]], [B[0], yMid, B[2]], kiteAxisR, tKite * 178 * DEG)

    // During petal fold, the folded kite tips smoothly become the wing's inner edges
    const flapLPos = lerpVec3(
      [foldedL[0], foldedL[1] + sideSign * tKite * 0.008, foldedL[2]],
      [KL[0] * 0.82, yFlap, Z_H - 0.14],
      tPetal,
    )
    const flapRPos = lerpVec3(
      [foldedR[0], foldedR[1] + sideSign * tKite * 0.008, foldedR[2]],
      [KR[0] * 0.82, yFlap, Z_H - 0.14],
      tPetal,
    )

    // Apply Wing Spread (Step 9) — fold the big upper wing outward and slightly downward!
    let wKL = pKL
    let wKR = pKR
    let wTip = wingTip
    let wMidL = flapLPos
    let wMidR = flapRPos

    if (tWings > 0) {
      // Hinge the wing outward along the horizontal crease Z_H
      // Front wing (+Y) folds toward +Y (downward/outward from crane body when upright)
      const wingAngle = tWings * 78 * DEG
      const wingHingeAxis: Vec3 = sideSign > 0 ? [1, 0, 0] : [-1, 0, 0]
      const hingeOrigin: Vec3 = [0, yBase + bodyPuff * 0.4, Z_H + 0.04]
      wTip = rotatePointAroundAxis(wTip, hingeOrigin, wingHingeAxis, wingAngle)
      // Gentle elegant upward wingtip sweep
      wTip = add3(wTip, [0, sideSign * tWings * 0.08, tWings * 0.06])
      wMidL = rotatePointAroundAxis(wMidL, hingeOrigin, wingHingeAxis, wingAngle * 0.55)
      wMidR = rotatePointAroundAxis(wMidR, hingeOrigin, wingHingeAxis, wingAngle * 0.55)
    }

    // Emit triangles with consistent winding (FrontSide = colored on outer face of crane!)
    const pushTri = (a: Vec3, b: Vec3, c: Vec3, uvA: Vec2, uvB: Vec2, uvC: Vec2) => {
      if (sideSign > 0) {
        tris.push({ a: vtx(a, uvA), b: vtx(b, uvB), c: vtx(c, uvC) })
      } else {
        tris.push({ a: vtx(a, uvA), b: vtx(c, uvC), c: vtx(b, uvB) })
      }
    }

    // Central body diamond (crane's back / chest)
    pushTri(pT, pKL, pCH, [0.5, 0.5], [0.2, 0.7], [0.5, 0.7])
    pushTri(pT, pCH, pKR, [0.5, 0.5], [0.5, 0.7], [0.8, 0.7])

    // Shoulders
    pushTri(pT, pL_inner, pKL, [0.5, 0.5], [0.1, 0.5], [0.2, 0.7])
    pushTri(pT, pKR, pR_inner, [0.5, 0.5], [0.8, 0.7], [0.9, 0.5])

    // Main Wing / Petal Diamond (clean, single-layer faceted wing with zero z-bleed)
    pushTri(wKL, wTip, pCH, [0.2, 0.7], [0.5, 0.05], [0.5, 0.7])
    pushTri(pCH, wTip, wKR, [0.5, 0.7], [0.5, 0.05], [0.8, 0.7])

    // Kite flaps (visible during steps 3-5, smoothly tucked away as petal fold completes)
    if (tPetal < 0.98) {
      const bAnchor = lerpVec3([B[0], yMid, B[2]], wTip, tPetal)
      pushTri(wKL, wMidL, bAnchor, [0.2, 0.7], [0.05, 0.4], [0.5, 0.05])
      pushTri(wKR, bAnchor, wMidR, [0.8, 0.7], [0.5, 0.05], [0.95, 0.4])
    }
  }

  // Add front (+Y) and back (-Y) layers
  addSideLayer(1, tKiteFront, tPetalFront)
  addSideLayer(-1, tKiteBack, tPetalBack)

  // Close the crane's puffed diamond back bridge between front and back wing roots so there is no center split
  if (tWings > 0.02) {
    const backRidge: Vec3 = [0, 0, Z_H - 0.16 * tWings]
    const frontHinge: Vec3 = [0, 0.008 + tWings * 0.14, Z_H]
    const backHinge: Vec3 = [0, -0.008 - tWings * 0.14, Z_H]
    const leftEdge: Vec3 = [-K, 0, Z_H]
    const rightEdge: Vec3 = [K, 0, Z_H]
    tris.push(
      { a: vtx(leftEdge, [0.2, 0.7]), b: vtx(backRidge, [0.5, 0.85]), c: vtx(frontHinge, [0.5, 0.7]) },
      { a: vtx(rightEdge, [0.8, 0.7]), b: vtx(frontHinge, [0.5, 0.7]), c: vtx(backRidge, [0.5, 0.85]) },
      { a: vtx(leftEdge, [0.2, 0.7]), b: vtx(backHinge, [0.5, 0.7]), c: vtx(backRidge, [0.5, 0.85]) },
      { a: vtx(rightEdge, [0.8, 0.7]), b: vtx(backRidge, [0.5, 0.85]), c: vtx(backHinge, [0.5, 0.7]) },
    )
  }

  // Add the two slender Bird Base legs (which become the Crane's Neck & Tail!)
  // They emerge cleanly as the petal folds complete (from the lower half of the Square Base)
  const legReveal = Math.max(tPetalFront, tPetalBack)
  if (legReveal > 0.01) {
    const neckPivot: Vec3 = [-0.2, 0, -0.04]
    const tailPivot: Vec3 = [0.2, 0, -0.04]

    const neckAngle = -tNeckTail * 124 * DEG
    const tailAngle = tNeckTail * 116 * DEG

    // Build 3D V-folded triangular-prism neck (has real origami crease ridge!)
    const neckBaseIn: Vec3 = [-0.04, 0, 0.04]
    const neckBaseOut: Vec3 = [-0.28, 0, -0.18]
    const neckJointRaw: Vec3 = [-0.14, 0, 0.64] // Where the head bends!
    const neckTipRaw: Vec3 = [-0.1, 0, 0.92]

    const rotNeck = (p: Vec3) => rotatePointAroundAxis(p, neckPivot, [0, 1, 0], neckAngle)
    const nBaseIn = rotNeck(neckBaseIn)
    const nBaseOut = rotNeck(neckBaseOut)
    const nJoint = rotNeck(neckJointRaw)
    const nJointL = add3(nJoint, [0, 0.03, 0])
    const nJointR = add3(nJoint, [0, -0.03, 0])
    const nBaseRidgeF = add3(lerpVec3(nBaseIn, nBaseOut, 0.5), [0, 0.055, 0])
    const nBaseRidgeB = add3(lerpVec3(nBaseIn, nBaseOut, 0.5), [0, -0.055, 0])

    // Head tip: bends forward and downward in Step 8 (tHead 0 -> 1)
    let nTip = rotNeck(neckTipRaw)
    if (tHead > 0) {
      nTip = rotatePointAroundAxis(nTip, nJoint, [0, 1, 0], tHead * 108 * DEG)
    }

    tris.push(
      { a: vtx(nBaseIn, [0.4, 0.4]), b: vtx(nJointL, [0.2, 0.1]), c: vtx(nBaseRidgeF, [0.3, 0.3]) },
      { a: vtx(nBaseRidgeF, [0.3, 0.3]), b: vtx(nJointL, [0.2, 0.1]), c: vtx(nBaseOut, [0.2, 0.4]) },
      { a: vtx(nBaseIn, [0.4, 0.4]), b: vtx(nBaseRidgeB, [0.3, 0.3]), c: vtx(nJointR, [0.2, 0.1]) },
      { a: vtx(nBaseRidgeB, [0.3, 0.3]), b: vtx(nBaseOut, [0.2, 0.4]), c: vtx(nJointR, [0.2, 0.1]) },
      // Head / Beak facets
      { a: vtx(nJoint, [0.2, 0.15]), b: vtx(nTip, [0.05, 0.05]), c: vtx(nJointL, [0.22, 0.12]) },
      { a: vtx(nJoint, [0.2, 0.15]), b: vtx(nJointR, [0.22, 0.12]), c: vtx(nTip, [0.05, 0.05]) },
    )

    // Build 3D V-folded Tail symmetrically on +X side
    const tailBaseIn: Vec3 = [0.04, 0, 0.04]
    const tailBaseOut: Vec3 = [0.28, 0, -0.18]
    const tailTipRaw: Vec3 = [0.1, 0, 0.94]

    const rotTail = (p: Vec3) => rotatePointAroundAxis(p, tailPivot, [0, 1, 0], tailAngle)
    const tBaseIn = rotTail(tailBaseIn)
    const tBaseOut = rotTail(tailBaseOut)
    const tTip = rotTail(tailTipRaw)
    const tBaseRidgeF = add3(lerpVec3(tBaseIn, tBaseOut, 0.5), [0, 0.055, 0])
    const tBaseRidgeB = add3(lerpVec3(tBaseIn, tBaseOut, 0.5), [0, -0.055, 0])

    tris.push(
      { a: vtx(tBaseIn, [0.6, 0.4]), b: vtx(tBaseRidgeF, [0.7, 0.3]), c: vtx(tTip, [0.95, 0.05]) },
      { a: vtx(tBaseRidgeF, [0.7, 0.3]), b: vtx(tBaseOut, [0.8, 0.4]), c: vtx(tTip, [0.95, 0.05]) },
      { a: vtx(tBaseIn, [0.6, 0.4]), b: vtx(tTip, [0.95, 0.05]), c: vtx(tBaseRidgeB, [0.7, 0.3]) },
      { a: vtx(tBaseRidgeB, [0.7, 0.3]), b: vtx(tTip, [0.95, 0.05]), c: vtx(tBaseOut, [0.8, 0.4]) },
    )

    // Closed sculptural underside body belly connecting neck & tail roots to the lower torso
    const bellyF: Vec3 = [0, 0.055, 0.08]
    const bellyB: Vec3 = [0, -0.055, 0.08]
    tris.push(
      { a: vtx(nBaseIn, [0.45, 0.45]), b: vtx(bellyF, [0.5, 0.4]), c: vtx(tBaseIn, [0.55, 0.45]) },
      { a: vtx(nBaseIn, [0.45, 0.45]), b: vtx(tBaseIn, [0.55, 0.45]), c: vtx(bellyB, [0.5, 0.4]) },
    )
  }

  // Smoothly lift and angle the crane into a balanced, centered 3/4 soaring pose during Steps 7..9
  const standAngle = tNeckTail * 86 * DEG
  const yawAngle = tWings * 26 * DEG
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
