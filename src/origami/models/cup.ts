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

export const cupModel: OrigamiModel = {
  id: 'cup',
  name: 'Origami Cup',
  japaneseName: '紙コップ · Kamikoppu',
  difficulty: 'Simple',
  defaultColor: '#637E5D',
  description:
    'The classic folded paper drinking cup — six effortless single-line folds that lock together into a crisp vessel.',
  steps: [
    {
      title: 'Diagonal Half Fold',
      caption: 'Valley fold the bottom corner upward to meet the top corner.',
      foldType: 'valley',
    },
    {
      title: 'Fold Right Corner Across',
      caption: 'Bring the right corner across to touch the opposite slanted edge.',
      foldType: 'valley',
    },
    {
      title: 'Fold Left Corner Across',
      caption: 'Bring the left corner across to meet the right edge cleanly.',
      foldType: 'valley',
    },
    {
      title: 'Fold Front Flap Down',
      caption: 'Valley fold the front top triangle downward over the cup.',
      foldType: 'valley',
    },
    {
      title: 'Fold Back Flap Down',
      caption: 'Mountain fold the rear top triangle downward behind the cup.',
      foldType: 'mountain',
    },
    {
      title: 'Stand Upright',
      caption: 'Tilt the finished origami cup upright on its flat base.',
      foldType: 'open',
    },
  ],
  evaluate(progress: number) {
    let mesh = rotateMesh(createSheetMesh(1, 1, true), [0, 0, 0], [0, 0, 1], Math.PI)
    const guides: CreaseGuide[] = []
    const activeStep = Math.floor(Math.min(progress, 5.999))

    // Step 0: Fold bottom corner (0, +S) UP to top corner (0, -S) along z = 0
    const t0 = stepT(progress, 0)
    if (activeStep === 0 && stepLinear(progress, 0) < 0.85) {
      guides.push({ from: [-S, 0.012, 0], to: [S, 0.012, 0], type: 'valley' })
    }
    if (t0 > 0) {
      mesh = foldByPlane(mesh, [0, 0, 0], [0, 0, 1], [-1, 0, 0], t0 * Math.PI, {
        retag: 'front',
        stackDir: 1,
      })
    }

    // Step 1: Fold right corner (+S, 0) across to left slanted edge
    const t1 = stepT(progress, 1)
    const cupSideX = 0.44
    const cupTopZ = -0.82
    if (activeStep === 1 && stepLinear(progress, 1) < 0.85) {
      guides.push({ from: [cupSideX, 0.022, 0], to: [0.64, 0.022, cupTopZ], type: 'valley' })
    }
    if (t1 > 0) {
      mesh = foldByPlane(
        mesh,
        [cupSideX, 0, 0],
        [0.82, 0, 0.2],
        [-0.2, 0, 0.82],
        t1 * Math.PI,
        {
          retag: 'rightWing',
          stackDir: 1,
        },
      )
    }

    // Step 2: Fold left corner (-S, 0) across symmetrically to right slanted edge
    const t2 = stepT(progress, 2)
    if (activeStep === 2 && stepLinear(progress, 2) < 0.85) {
      guides.push({ from: [-cupSideX, 0.032, 0], to: [-0.64, 0.032, cupTopZ], type: 'valley' })
    }
    if (t2 > 0) {
      mesh = foldByPlane(
        mesh,
        [-cupSideX, 0, 0],
        [-0.82, 0, 0.2],
        [-0.2, 0, -0.82],
        t2 * Math.PI,
        {
          retag: 'leftWing',
          stackDir: 1,
        },
      )
    }

    // Step 3: Fold front top triangle (tag === 'front', z < cupTopZ) down over front
    const t3 = stepT(progress, 3)
    if (activeStep === 3 && stepLinear(progress, 3) < 0.85) {
      guides.push({ from: [-0.58, 0.042, cupTopZ], to: [0.58, 0.042, cupTopZ], type: 'valley' })
    }
    if (t3 > 0) {
      mesh = foldByPlane(mesh, [0, 0, cupTopZ], [0, 0, -1], [1, 0, 0], t3 * Math.PI, {
        filter: (f) => f.tag === 'front',
        retag: 'frontLip',
        stackDir: 1,
      })
    }

    // Step 4: Mountain fold back top triangle (tag === 'base', z < cupTopZ) down behind
    const t4 = stepT(progress, 4)
    if (activeStep === 4 && stepLinear(progress, 4) < 0.85) {
      guides.push({ from: [-0.58, -0.02, cupTopZ], to: [0.58, -0.02, cupTopZ], type: 'mountain' })
    }
    if (t4 > 0) {
      mesh = foldByPlane(mesh, [0, 0, cupTopZ], [0, 0, -1], [1, 0, 0], -t4 * Math.PI, {
        filter: (f) => f.tag === 'base',
        retag: 'backLip',
        stackDir: -1,
      })
    }

    mesh = applyLayerOffsets(mesh, 0.008)

    const centerZShift = t0 * 0.45
    mesh = translateMesh(mesh, [0, 0, centerZShift])

    // Step 5: Stand upright!
    const t5 = stepT(progress, 5)
    if (t5 > 0) {
      mesh = rotateMesh(mesh, [0, 0, 0.45], [1, 0, 0], t5 * 78 * DEG)
      mesh = translateMesh(mesh, [0, t5 * 0.16, 0])
    }

    const shiftedGuides = guides.map((g) => ({
      ...g,
      from: [g.from[0], g.from[1], g.from[2] + centerZShift] as [number, number, number],
      to: [g.to[0], g.to[1], g.to[2] + centerZShift] as [number, number, number],
    }))

    return meshToFrame(mesh, t5 > 0.05 ? [] : shiftedGuides)
  },
}
