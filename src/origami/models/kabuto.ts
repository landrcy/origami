import {
  add3,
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

const S = Math.SQRT2
const H = Math.SQRT1_2

function vtx(pos: Vec3, uv: Vec2): PaperVertex {
  return { pos, uv }
}

/**
 * Steps 0..1 (progress 0 -> 2):
 * Clean exact hinge folding from flat square -> triangle -> Square Base diamond.
 */
function buildKabutoBase(progress: number) {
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

  // Step 1: Fold left & right corners down to bottom apex -> Diamond Base!
  const t1 = stepT(progress, 1)
  if (activeStep === 1 && stepLinear(progress, 1) < 0.85) {
    guides.push(
      { from: [0, 0.022, 0], to: [-H, 0.022, H], type: 'valley' },
      { from: [0, 0.022, 0], to: [H, 0.022, H], type: 'valley' },
    )
  }
  if (t1 > 0) {
    mesh = foldByPlane(mesh, [0, 0, 0], [-1, 0, -1], [1, 0, -1], t1 * Math.PI, {
      retag: 'leftFlap',
      stackDir: 1,
    })
    mesh = foldByPlane(mesh, [0, 0, 0], [1, 0, -1], [1, 0, 1], t1 * Math.PI, {
      retag: 'rightFlap',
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
 * Choreographed 3D Samurai Helmet (Kabuto) Rig:
 * - Step 2 (2..3): Raise Front Horn Flaps UP
 * - Step 3 (3..4): Flare Kuwagata Samurai Horns proudly outward!
 * - Step 4 (4..5): Fold Layered Front Visor Brim UP
 * - Step 5 (5..6): Open Helmet into a real 3D sculptural dome & stand upright!
 */
function buildKabutoRig(progress: number) {
  const activeStep = Math.floor(Math.min(progress, 5.999))
  const guides: CreaseGuide[] = []

  const tRaiseHorns = stepT(progress, 2)
  const tFlareHorns = stepT(progress, 3)
  const tVisor = stepT(progress, 4)
  const tOpen3D = stepT(progress, 5)

  if (activeStep === 2 && stepLinear(progress, 2) < 0.85) {
    guides.push({ from: [-H, 0.036, 0], to: [H, 0.036, 0], type: 'valley' })
  } else if (activeStep === 3 && stepLinear(progress, 3) < 0.85) {
    guides.push(
      { from: [-0.08, 0.048, -0.05], to: [-0.46, 0.048, -0.58], type: 'valley' },
      { from: [0.08, 0.048, -0.05], to: [0.46, 0.048, -0.58], type: 'valley' },
    )
  } else if (activeStep === 4 && stepLinear(progress, 4) < 0.85) {
    guides.push({ from: [-0.56, 0.06, 0.24], to: [0.56, 0.06, 0.24], type: 'valley' })
  }

  const tris: TriDef[] = []

  // Helmet dome puffs open smoothly in ±Y during Step 5 (creating a real hollow 3D warrior helmet!)
  const domeDepth = 0.016 + tOpen3D * 0.26
  const topApex: Vec3 = [0, 0, -H]
  const leftCorner: Vec3 = [-H, 0, 0]
  const rightCorner: Vec3 = [H, 0, 0]
  const frontRimC: Vec3 = [0, domeDepth, lerp(H, 0.34, tVisor)]
  const backRimC: Vec3 = [0, -domeDepth, lerp(H, 0.32, tOpen3D)]
  const frontMidC: Vec3 = [0, domeDepth * 0.72, -0.06]
  const backMidC: Vec3 = [0, -domeDepth * 0.72, -0.06]

  // 1. Main Front & Back Helmet Crown Dome (indigo/colored kami outside!)
  tris.push(
    // Front crown
    { a: vtx(topApex, [0.5, 0.95]), b: vtx(leftCorner, [0.05, 0.5]), c: vtx(frontMidC, [0.5, 0.5]) },
    { a: vtx(topApex, [0.5, 0.95]), b: vtx(frontMidC, [0.5, 0.5]), c: vtx(rightCorner, [0.95, 0.5]) },
    { a: vtx(leftCorner, [0.05, 0.5]), b: vtx(frontRimC, [0.5, 0.1]), c: vtx(frontMidC, [0.5, 0.5]) },
    { a: vtx(frontMidC, [0.5, 0.5]), b: vtx(frontRimC, [0.5, 0.1]), c: vtx(rightCorner, [0.95, 0.5]) },
    // Back crown
    { a: vtx(topApex, [0.5, 0.95]), b: vtx(backMidC, [0.5, 0.5]), c: vtx(leftCorner, [0.05, 0.5]) },
    { a: vtx(topApex, [0.5, 0.95]), b: vtx(rightCorner, [0.95, 0.5]), c: vtx(backMidC, [0.5, 0.5]) },
    { a: vtx(leftCorner, [0.05, 0.5]), b: vtx(backMidC, [0.5, 0.5]), c: vtx(backRimC, [0.5, 0.1]) },
    { a: vtx(backMidC, [0.5, 0.5]), b: vtx(rightCorner, [0.95, 0.5]), c: vtx(backRimC, [0.5, 0.1]) },
  )

  // 2. Iconic Kuwagata Samurai Horns (Left & Right) — sitting cleanly on front surface (domeDepth + 0.014)
  for (const side of [-1, 1] as const) {
    const yH = domeDepth + 0.014
    const baseIn: Vec3 = [side * 0.02, yH, 0.02]
    const baseOut: Vec3 = [side * H * 0.96, yH * 0.4, 0.02]

    // At tRaiseHorns = 0, horn tip sits at bottom (0, yH, +H); rotates 180° UP to (0, yH, -H) during Step 2!
    let hornTip = rotatePointAroundAxis(
      [side * 0.02, yH, H],
      [side * 0.02, yH, 0.02],
      [-1, 0, 0],
      tRaiseHorns * Math.PI,
    )
    // During Step 3 (tFlareHorns), flare the horn tip proudly outward & upward!
    if (tFlareHorns > 0) {
      const flaredTip: Vec3 = [side * 0.92, yH + 0.014, -0.78]
      const midFlare = add3(lerpVec3(hornTip, flaredTip, tFlareHorns), [0, Math.sin(tFlareHorns * Math.PI) * 0.16, 0])
      hornTip = midFlare
    }
    const hornMid: Vec3 = [
      lerp(side * 0.34, side * 0.44, tFlareHorns),
      yH + 0.006,
      lerp(-0.18, -0.22, tFlareHorns),
    ]

    if (side < 0) {
      tris.push(
        { a: vtx(baseIn, [0.48, 0.5]), b: vtx(hornMid, [0.2, 0.7]), c: vtx(hornTip, [0.05, 0.95]) },
        { a: vtx(baseIn, [0.48, 0.5]), b: vtx(baseOut, [0.05, 0.5]), c: vtx(hornMid, [0.2, 0.7]) },
      )
    } else {
      tris.push(
        { a: vtx(baseIn, [0.52, 0.5]), b: vtx(hornTip, [0.95, 0.95]), c: vtx(hornMid, [0.8, 0.7]) },
        { a: vtx(baseIn, [0.52, 0.5]), b: vtx(hornMid, [0.8, 0.7]), c: vtx(baseOut, [0.95, 0.5]) },
      )
    }
  }

  // 3. Layered Front Samurai Visor Brim (folds cleanly UP in Step 4, strictly in front of horns!)
  if (tVisor > 0.01) {
    const yV = domeDepth + 0.03
    const brimZ = 0.24
    const brimL: Vec3 = [-0.54, yV * 0.55, brimZ]
    const brimR: Vec3 = [0.54, yV * 0.55, brimZ]
    const brimC: Vec3 = [0, yV, brimZ]
    const tipRaw: Vec3 = [0, yV, H]
    const visorTop = rotatePointAroundAxis(tipRaw, [0, yV, brimZ], [-1, 0, 0], tVisor * Math.PI)

    // Crisp visor triangle (two-tone white inner peak or colored front visor)
    tris.push(
      { a: vtx(brimL, [0.15, 0.3]), b: vtx(brimC, [0.5, 0.3]), c: vtx(visorTop, [0.5, 0.65]) },
      { a: vtx(brimC, [0.5, 0.3]), b: vtx(brimR, [0.85, 0.3]), c: vtx(visorTop, [0.5, 0.65]) },
    )

    // Lower crisp rolled visor band right along the brow
    const bandTopL: Vec3 = [-0.46, yV * 0.65 + 0.012, brimZ - 0.14 * tVisor]
    const bandTopR: Vec3 = [0.46, yV * 0.65 + 0.012, brimZ - 0.14 * tVisor]
    const bandBotL: Vec3 = [-0.54, yV * 0.55 + 0.012, brimZ]
    const bandBotR: Vec3 = [0.54, yV * 0.55 + 0.012, brimZ]
    tris.push(
      { a: vtx(bandBotL, [0.15, 0.25]), b: vtx(bandBotR, [0.85, 0.25]), c: vtx(bandTopR, [0.8, 0.35]) },
      { a: vtx(bandBotL, [0.15, 0.25]), b: vtx(bandTopR, [0.8, 0.35]), c: vtx(bandTopL, [0.2, 0.35]) },
    )
  }

  // Step 5: Stand the finished 3D Samurai Helmet proudly upright in a 3/4 view!
  if (tOpen3D > 0) {
    const standAng = tOpen3D * 76 * DEG
    const yawAng = tOpen3D * 20 * DEG
    const liftY = tOpen3D * 0.12
    const xform = (p: Vec3): Vec3 => {
      let r = rotatePointAroundAxis(p, [0, 0, 0.2], [1, 0, 0], standAng)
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

export const kabutoModel: OrigamiModel = {
  id: 'kabuto',
  name: 'Samurai Helmet',
  japaneseName: '兜 · Kabuto',
  difficulty: 'Classic',
  defaultColor: '#2E4A6B',
  description:
    'Traditional Japanese warrior helmet — choreographed with flared kuwagata horns, a layered brow visor, and an open 3D dome.',
  steps: [
    {
      title: 'Diagonal Half Fold',
      caption: 'Valley fold the top corner down to meet the bottom corner.',
      foldType: 'valley',
    },
    {
      title: 'Diamond Base',
      caption: 'Fold both left and right corners down to the bottom point.',
      foldType: 'valley',
    },
    {
      title: 'Raise Front Horn Flaps',
      caption: 'Fold both front triangular flaps straight upward to the top apex.',
      foldType: 'valley',
    },
    {
      title: 'Flare the Samurai Horns',
      caption: 'Angle both top flaps proudly outward to form the kuwagata horns.',
      foldType: 'valley',
    },
    {
      title: 'Fold Layered Visor Brim',
      caption: 'Lift and fold the front lower brow upward to form the crisp visor.',
      foldType: 'valley',
    },
    {
      title: 'Open into 3D Dome',
      caption: 'Open the hollow helmet base and stand the kabuto upright.',
      foldType: 'open',
    },
  ],
  evaluate(progress: number) {
    return progress < 2 ? buildKabutoBase(progress) : buildKabutoRig(progress)
  },
}
