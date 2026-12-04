import {
  applyLayerOffsets,
  createSheetMesh,
  DEG,
  foldByPlane,
  meshToFrame,
  rotateMesh,
  stepLinear,
  stepT,
  translateMesh,
} from '../meshOps'
import type { CreaseGuide, OrigamiModel } from '../types'

const S = Math.SQRT2

export const foxModel: OrigamiModel = {
  id: 'fox',
  name: 'Origami Fox',
  japaneseName: '狐 · Kitsune',
  difficulty: 'Simple',
  defaultColor: '#C84B31',
  description:
    'A minimalist Japanese origami fox face — five clean, easy folds with crisp ears and a two-tone snout.',
  steps: [
    {
      title: 'Diagonal Half Fold',
      caption: 'Valley fold the top corner down to meet the bottom corner.',
      foldType: 'valley',
    },
    {
      title: 'Fold Left Ear Up',
      caption: 'Fold the left corner upward at a slight angle to form the left ear.',
      foldType: 'valley',
    },
    {
      title: 'Fold Right Ear Up',
      caption: 'Fold the right corner upward symmetrically to form the right ear.',
      foldType: 'valley',
    },
    {
      title: 'Shape the Snout',
      caption: 'Fold the bottom tip slightly upward to reveal the crisp white nose.',
      foldType: 'valley',
    },
    {
      title: 'Stand Upright',
      caption: 'Raise the finished origami fox upright to admire its clean silhouette.',
      foldType: 'open',
    },
  ],
  evaluate(progress: number) {
    // Start white side up so the colored vermilion kami appears on the outside of the fox face!
    let mesh = rotateMesh(createSheetMesh(1, 1, true), [0, 0, 0], [0, 0, 1], Math.PI)
    const guides: CreaseGuide[] = []
    const activeStep = Math.floor(Math.min(progress, 4.999))

    // Step 0: Diagonal fold top corner (0, -S) down to bottom corner (0, +S)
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

    // Step 1: Fold left corner (-S, 0) UP to (-0.70, -0.85) to form left fox ear
    const t1 = stepT(progress, 1)
    if (activeStep === 1 && stepLinear(progress, 1) < 0.85) {
      guides.push({ from: [-0.55, 0.022, 0], to: [-0.95, 0.022, 0.46], type: 'valley' })
    }
    if (t1 > 0) {
      // Normal pointing toward (-S, 0): (-0.642, 0, +0.766)
      // Axis so axis x normal = +Y: (-0.766, 0, -0.642) -> check (-0.766,0,-0.642) x (-0.642,0,+0.766) = (0, +1, 0)!
      mesh = foldByPlane(
        mesh,
        [-0.55, 0, 0],
        [-0.642, 0, 0.766],
        [-0.766, 0, -0.642],
        t1 * Math.PI,
        {
          retag: 'leftEar',
          stackDir: 1,
        },
      )
    }

    // Step 2: Fold right corner (+S, 0) UP symmetrically to (+0.70, -0.85) to form right fox ear
    const t2 = stepT(progress, 2)
    if (activeStep === 2 && stepLinear(progress, 2) < 0.85) {
      guides.push({ from: [0.55, 0.022, 0], to: [0.95, 0.022, 0.46], type: 'valley' })
    }
    if (t2 > 0) {
      // Normal pointing toward (+S, 0): (+0.642, 0, +0.766)
      // Axis so axis x normal = +Y: (-0.766, 0, +0.642) -> check (-0.766,0,+0.642) x (+0.642,0,+0.766) = (0, +1, 0)!
      mesh = foldByPlane(
        mesh,
        [0.55, 0, 0],
        [0.642, 0, 0.766],
        [-0.766, 0, 0.642],
        t2 * Math.PI,
        {
          retag: 'rightEar',
          stackDir: 1,
        },
      )
    }

    // Step 3: Fold front bottom chin tip slightly UP to reveal the crisp white snout
    const t3 = stepT(progress, 3)
    const snoutZ = 0.96
    if (activeStep === 3 && stepLinear(progress, 3) < 0.85) {
      guides.push({ from: [-0.42, 0.032, snoutZ], to: [0.42, 0.032, snoutZ], type: 'valley' })
    }
    if (t3 > 0) {
      mesh = foldByPlane(mesh, [0, 0, snoutZ], [0, 0, 1], [-1, 0, 0], t3 * Math.PI, {
        filter: (f) => f.tag === 'front',
        retag: 'snout',
        stackDir: 1,
      })
    }

    mesh = applyLayerOffsets(mesh, 0.008)

    const centerZShift = -t0 * 0.42
    mesh = translateMesh(mesh, [0, 0, centerZShift])

    // Step 4: Tilt gently upright so both ears and the white snout stay cleanly centered in frame
    const t4 = stepT(progress, 4)
    if (t4 > 0) {
      mesh = rotateMesh(mesh, [0, 0, 0.1], [1, 0, 0], t4 * 42 * DEG)
      mesh = translateMesh(mesh, [0, -t4 * 0.12, t4 * 0.15])
    }

    const shiftedGuides = guides.map((g) => ({
      ...g,
      from: [g.from[0], g.from[1], g.from[2] + centerZShift] as [number, number, number],
      to: [g.to[0], g.to[1], g.to[2] + centerZShift] as [number, number, number],
    }))

    return meshToFrame(mesh, t4 > 0.05 ? [] : shiftedGuides)
  },
}
