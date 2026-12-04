import {
  applyLayerOffsets,
  creasePulse,
  createSheetMesh,
  DEG,
  easeInOutCubic,
  foldByPlane,
  meshToFrame,
  rotateMesh,
  stepLinear,
  stepT,
  translateMesh,
} from '../meshOps'
import type { CreaseGuide, OrigamiModel } from '../types'

const W = 0.72
const H = 1.05
const SIN22 = Math.sin(22.5 * DEG) // 0.38268
const COS22 = Math.cos(22.5 * DEG) // 0.92388

export const airplaneModel: OrigamiModel = {
  id: 'airplane',
  name: 'Paper Airplane',
  japaneseName: '紙飛行機 · Dart',
  difficulty: 'Simple',
  defaultColor: '#2E4A6B',
  description:
    'The classic dart paper airplane — six crisp, easy single-line folds from a flat sheet to a soaring glider.',
  steps: [
    {
      title: 'Center Crease',
      caption: 'Fold the sheet in half lengthwise and unfold to mark the center line.',
      foldType: 'valley',
    },
    {
      title: 'Fold Left Nose Corner',
      caption: 'Valley fold the top-left corner inward to meet the center line.',
      foldType: 'valley',
    },
    {
      title: 'Fold Right Nose Corner',
      caption: 'Valley fold the top-right corner inward to form a sharp nose.',
      foldType: 'valley',
    },
    {
      title: 'Narrow Left Dart Edge',
      caption: 'Fold the angled left edge inward again to meet the center line.',
      foldType: 'valley',
    },
    {
      title: 'Narrow Right Dart Edge',
      caption: 'Fold the angled right edge inward symmetrically to streamline the nose.',
      foldType: 'valley',
    },
    {
      title: 'Fold Spine & Spread Wings',
      caption: 'Fold in half along the center spine and level both wings for flight.',
      foldType: 'open',
    },
  ],
  evaluate(progress: number) {
    let mesh = createSheetMesh(W, H, false)
    const guides: CreaseGuide[] = []
    const activeStep = Math.floor(Math.min(progress, 5.999))

    // Step 0: Center crease & unfold along x = 0
    const p0 = creasePulse(stepLinear(progress, 0))
    if (activeStep === 0 && stepLinear(progress, 0) < 0.85) {
      guides.push({ from: [0, 0.014, -H], to: [0, 0.014, H], type: 'valley' })
    }
    if (p0 > 0) {
      mesh = foldByPlane(mesh, [0, 0, 0], [1, 0, 0], [0, 0, 1], p0 * 160 * DEG, {
        liftDir: [0, 1, 0],
        liftAmount: 0.02,
      })
    }

    // Step 1: Fold top-left corner (-W, -H) to center line along 45° crease (0, -H) -> (-W, -H + W)
    const t1 = stepT(progress, 1)
    if (activeStep === 1 && stepLinear(progress, 1) < 0.85) {
      guides.push({ from: [0, 0.016, -H], to: [-W, 0.016, -H + W], type: 'valley' })
    }
    if (t1 > 0) {
      mesh = foldByPlane(mesh, [0, 0, -H], [-1, 0, -1], [1, 0, -1], t1 * Math.PI, {
        retag: 'noseL',
        liftDir: [0, 1, 0],
        liftAmount: 0.02,
      })
    }

    // Step 2: Fold top-right corner (+W, -H) to center line along 45° crease (0, -H) -> (+W, -H + W)
    const t2 = stepT(progress, 2)
    if (activeStep === 2 && stepLinear(progress, 2) < 0.85) {
      guides.push({ from: [0, 0.016, -H], to: [W, 0.016, -H + W], type: 'valley' })
    }
    if (t2 > 0) {
      mesh = foldByPlane(mesh, [0, 0, -H], [1, 0, -1], [1, 0, 1], t2 * Math.PI, {
        retag: 'noseR',
        liftDir: [0, 1, 0],
        liftAmount: 0.02,
      })
    }

    // Step 3: Narrow left dart edge along 22.5° crease from (0, -H)
    const t3 = stepT(progress, 3)
    const dartEndZ = -H + W / Math.tan(22.5 * DEG)
    if (activeStep === 3 && stepLinear(progress, 3) < 0.85) {
      guides.push({ from: [0, 0.036, -H], to: [-W, 0.036, dartEndZ], type: 'valley' })
    }
    if (t3 > 0) {
      mesh = foldByPlane(
        mesh,
        [0, 0, -H],
        [-COS22, 0, -SIN22],
        [SIN22, 0, -COS22],
        t3 * Math.PI,
        {
          retag: 'dartL',
          liftDir: [0, 1, 0],
          liftAmount: 0.02,
        },
      )
    }

    // Step 4: Narrow right dart edge symmetrically along 22.5° crease from (0, -H)
    const t4 = stepT(progress, 4)
    if (activeStep === 4 && stepLinear(progress, 4) < 0.85) {
      guides.push({ from: [0, 0.036, -H], to: [W, 0.036, dartEndZ], type: 'valley' })
    }
    if (t4 > 0) {
      mesh = foldByPlane(
        mesh,
        [0, 0, -H],
        [COS22, 0, -SIN22],
        [SIN22, 0, COS22],
        t4 * Math.PI,
        {
          retag: 'dartR',
          liftDir: [0, 1, 0],
          liftAmount: 0.02,
        },
      )
    }

    // Separate flat stacked nose/dart layers cleanly before 3D wing & spine folds
    mesh = applyLayerOffsets(mesh, 0.007)

    // Step 5: Fold in half along center spine & level both wings into a 3D dart glider!
    const lin5 = stepLinear(progress, 5)
    if (activeStep === 5 && lin5 < 0.5) {
      guides.push({ from: [0, 0.04, -H], to: [0, 0.04, H], type: 'mountain' })
    }
    if (lin5 > 0) {
      const uSpine = easeInOutCubic(Math.min(lin5 / 0.55, 1))
      const uWings = easeInOutCubic(Math.max((lin5 - 0.35) / 0.65, 0))

      const wingCrease = 0.17
      const wingAng = uWings * 84 * DEG
      if (uWings > 0) {
        mesh = foldByPlane(mesh, [-wingCrease, 0, 0], [-1, 0, 0], [0, 0, -1], wingAng)
        mesh = foldByPlane(mesh, [wingCrease, 0, 0], [1, 0, 0], [0, 0, 1], wingAng)
      }

      const spineAng = uSpine * 82 * DEG
      mesh = foldByPlane(mesh, [0, 0, 0], [-1, 0, 0], [0, 0, -1], -spineAng)
      mesh = foldByPlane(mesh, [0, 0, 0], [1, 0, 0], [0, 0, 1], -spineAng)

      mesh = rotateMesh(mesh, [0, 0, 0], [0, 1, 0], uWings * -28 * DEG)
      mesh = rotateMesh(mesh, [0, 0, 0], [1, 0, 0], uWings * 8 * DEG)
      mesh = translateMesh(mesh, [0, uSpine * 0.28, 0])
    }

    return meshToFrame(mesh, guides)
  },
}
