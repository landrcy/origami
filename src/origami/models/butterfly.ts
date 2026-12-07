import {
  applyLayerOffsets,
  createSheetMesh,
  DEG,
  foldByPlane,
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

const S = Math.SQRT2
const H = Math.SQRT1_2

function vtx(pos: Vec3, uv: Vec2): PaperVertex {
  return { pos, uv }
}

/**
 * Steps 0..1 (progress 0 -> 2):
 * Clean exact hinge folding from flat square -> triangle -> Waterbomb Triangle Base.
 */
function buildButterflyBase(progress: number) {
  let mesh = rotateMesh(createSheetMesh(1, 1, true), [0, 0, 0], [0, 0, 1], Math.PI)
  const guides: CreaseGuide[] = []
  const activeStep = Math.floor(Math.min(progress, 1.999))

  // Step 0: Diagonal fold top corner down to bottom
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

  // Step 1: Fold left and right corners down to bottom apex -> Diamond Base!
  const t1 = stepT(progress, 1)
  if (activeStep === 1 && stepLinear(progress, 1) < 0.85) {
    guides.push(
      { from: [0, 0.022, 0], to: [-H, 0.022, H], type: 'valley' },
      { from: [0, 0.022, 0], to: [H, 0.022, H], type: 'valley' },
    )
  }
  if (t1 > 0) {
    mesh = foldByPlane(mesh, [0, 0, 0], [-1, 0, -1], [1, 0, -1], t1 * Math.PI, {
      retag: 'leftWing',
      stackDir: 1,
    })
    mesh = foldByPlane(mesh, [0, 0, 0], [1, 0, -1], [1, 0, 1], t1 * Math.PI, {
      retag: 'rightWing',
      stackDir: 1,
    })
  }

  mesh = applyLayerOffsets(mesh, 0.008)
  const shiftZ = -t0 * 0.42 - t1 * (H - 0.42)
  const shiftY = -t1 * 0.014
  mesh = translateMesh(mesh, [0, shiftY, shiftZ])

  const shiftedGuides = guides.map((g) => ({
    ...g,
    from: [g.from[0], g.from[1] + shiftY, g.from[2] + shiftZ] as Vec3,
    to: [g.to[0], g.to[1] + shiftY, g.to[2] + shiftZ] as Vec3,
  }))

  return meshToFrame(mesh, shiftedGuides)
}

/**
 * Steps 2..5 (progress 2 -> 6):
 * Choreographed 3D Origami Butterfly (Yoshizawa-inspired sculptural butterfly):
 * - Step 2 (2..3): Fold Front Upper Wings outward into broad forewings
 * - Step 3 (3..4): Shape Lower Hindwings & Swallowtail tips
 * - Step 4 (4..5): Fold Center Head/Thorax Clasp over the spine
 * - Step 5 (5..6): Lift & Flutter Wings into a hovering 3D butterfly pose!
 */
function buildButterflyRig(progress: number) {
  const activeStep = Math.floor(Math.min(progress, 5.999))
  const guides: CreaseGuide[] = []

  const tUpperWings = stepT(progress, 2)
  const tLowerWings = stepT(progress, 3)
  const tClasp = stepT(progress, 4)
  const tHover = stepT(progress, 5)

  if (activeStep === 2 && stepLinear(progress, 2) < 0.85) {
    guides.push(
      { from: [0, 0.032, -0.35], to: [-0.55, 0.032, 0.2], type: 'valley' },
      { from: [0, 0.032, -0.35], to: [0.55, 0.032, 0.2], type: 'valley' },
    )
  } else if (activeStep === 4 && stepLinear(progress, 4) < 0.85) {
    guides.push({ from: [-0.28, 0.04, -0.45], to: [0.28, 0.04, -0.45], type: 'valley' })
  }

  const tris: TriDef[] = []

  // Central spine V-trough (gently pinches in 3D as the butterfly hovers!)
  const spineDip = -tHover * 0.14
  const headPt: Vec3 = [0, spineDip + 0.01, -0.44]
  const thoraxPt: Vec3 = [0, spineDip, 0.02]
  const tailPt: Vec3 = [0, spineDip + 0.02, 0.42]

  // Build symmetric Left (-1) and Right (+1) Upper Forewings & Lower Hindwings
  for (const side of [-1, 1] as const) {
    const wingLiftAng = tHover * 32 * DEG
    const hingeAxis: Vec3 = side < 0 ? [0, 0, -1] : [0, 0, 1]
    const rotWing = (p: Vec3, extraAng = 0): Vec3 =>
      rotatePointAroundAxis(p, thoraxPt, hingeAxis, wingLiftAng + extraAng)

    // Upper Forewing (starts folded in diamond at Step 2=0, fans gracefully out into a broad forewing!)
    const uOuterTip = rotWing(
      lerpVec3([side * H, 0.012, 0], [side * 1.18, 0.016, -0.58], tUpperWings),
      tHover * 8 * DEG,
    )
    const uFrontEdge = rotWing(
      lerpVec3([side * 0.35, 0.012, -0.36], [side * 0.62, 0.016, -0.68], tUpperWings),
      tHover * 5 * DEG,
    )
    const uMidOuter = rotWing(
      lerpVec3([side * 0.42, 0.012, 0.28], [side * 0.96, 0.012, 0.06], tUpperWings),
    )

    // Lower Hindwing (sits cleanly 0.012 below upper forewing so zero clipping!)
    const lOuter = rotWing(
      lerpVec3([side * H * 0.92, -0.012, 0.02], [side * 0.86, -0.012, 0.36], tLowerWings),
      -tHover * 6 * DEG,
    )
    const lTip = rotWing(
      lerpVec3([side * 0.04, -0.012, H], [side * 0.48, -0.012, 0.84], tLowerWings),
      -tHover * 8 * DEG,
    )

    if (side < 0) {
      // Left upper forewing
      tris.push(
        { a: vtx(headPt, [0.5, 0.8]), b: vtx(uFrontEdge, [0.2, 0.9]), c: vtx(thoraxPt, [0.5, 0.5]) },
        { a: vtx(uFrontEdge, [0.2, 0.9]), b: vtx(uOuterTip, [0.02, 0.85]), c: vtx(thoraxPt, [0.5, 0.5]) },
        { a: vtx(uOuterTip, [0.02, 0.85]), b: vtx(uMidOuter, [0.1, 0.45]), c: vtx(thoraxPt, [0.5, 0.5]) },
        // Left lower hindwing
        { a: vtx(thoraxPt, [0.5, 0.5]), b: vtx(lOuter, [0.15, 0.3]), c: vtx(tailPt, [0.5, 0.2]) },
        { a: vtx(lOuter, [0.15, 0.3]), b: vtx(lTip, [0.28, 0.05]), c: vtx(tailPt, [0.5, 0.2]) },
      )
    } else {
      // Right upper forewing
      tris.push(
        { a: vtx(headPt, [0.5, 0.8]), b: vtx(thoraxPt, [0.5, 0.5]), c: vtx(uFrontEdge, [0.8, 0.9]) },
        { a: vtx(uFrontEdge, [0.8, 0.9]), b: vtx(thoraxPt, [0.5, 0.5]), c: vtx(uOuterTip, [0.98, 0.85]) },
        { a: vtx(uOuterTip, [0.98, 0.85]), b: vtx(thoraxPt, [0.5, 0.5]), c: vtx(uMidOuter, [0.9, 0.45]) },
        // Right lower hindwing
        { a: vtx(thoraxPt, [0.5, 0.5]), b: vtx(tailPt, [0.5, 0.2]), c: vtx(lOuter, [0.85, 0.3]) },
        { a: vtx(lOuter, [0.85, 0.3]), b: vtx(tailPt, [0.5, 0.2]), c: vtx(lTip, [0.72, 0.05]) },
      )
    }
  }

  // Step 4: Crisp Center Head/Thorax Clasp folding cleanly over the top spine
  if (tClasp > 0.01) {
    const yC = spineDip + 0.028
    const claspL: Vec3 = [-0.14, yC, -0.44]
    const claspR: Vec3 = [0.14, yC, -0.44]
    const claspTip = rotatePointAroundAxis([0, yC, -H], [0, yC, -0.44], [1, 0, 0], tClasp * Math.PI)
    tris.push({
      a: vtx(claspL, [0.44, 0.75]),
      b: vtx(claspTip, [0.5, 0.55]),
      c: vtx(claspR, [0.56, 0.75]),
    })
  }

  // Step 5: Gently hover & pitch the butterfly into a graceful 3D floating pose!
  if (tHover > 0) {
    const pitchAng = tHover * 28 * DEG
    const yawAng = tHover * -22 * DEG
    const hoverY = tHover * 0.26
    const xform = (p: Vec3): Vec3 => {
      let r = rotatePointAroundAxis(p, [0, 0, 0], [1, 0, 0], pitchAng)
      r = rotatePointAroundAxis(r, [0, 0, 0], [0, 1, 0], yawAng)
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

export const butterflyModel: OrigamiModel = {
  id: 'butterfly',
  name: 'Origami Butterfly',
  japaneseName: '蝶 · Chō',
  difficulty: 'Classic',
  defaultColor: '#CF8491',
  description:
    'A sculptural Yoshizawa-inspired origami butterfly — broad upper forewings, swallowtail hindwings, and a hovering 3D wing dihedral.',
  steps: [
    {
      title: 'Diagonal Half Fold',
      caption: 'Valley fold the top corner down to meet the bottom corner.',
      foldType: 'valley',
    },
    {
      title: 'Diamond Base',
      caption: 'Fold both side corners down to meet at the bottom apex.',
      foldType: 'valley',
    },
    {
      title: 'Spread Upper Forewings',
      caption: 'Fan both upper wing flaps outward into broad symmetrical forewings.',
      foldType: 'valley',
    },
    {
      title: 'Shape Lower Hindwings',
      caption: 'Sweep the lower hindwings outward into elegant tapered tails.',
      foldType: 'valley',
    },
    {
      title: 'Lock the Center Clasp',
      caption: 'Fold the top head tip gently over the spine to lock the wings together.',
      foldType: 'valley',
    },
    {
      title: 'Lift into Flight',
      caption: 'Pinch the center body and raise both wings into a hovering 3D pose.',
      foldType: 'open',
    },
  ],
  evaluate(progress: number) {
    return progress < 2 ? buildButterflyBase(progress) : buildButterflyRig(progress)
  },
}
