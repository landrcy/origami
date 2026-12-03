import {
  createSheetMesh,
  DEG,
  foldByPlane,
  meshToFrame,
  rotateMesh,
  stepT,
  translateMesh,
} from '../meshOps'
import type { CreaseGuide, OrigamiModel } from '../types'

const S = Math.SQRT2

export const kabutoModel: OrigamiModel = {
  id: 'kabuto',
  name: 'Samurai Helmet',
  japaneseName: '兜 · Kabuto',
  difficulty: 'Simple',
  defaultColor: '#2E4A6B',
  description:
    'Traditional Japanese warrior helmet folded for Children’s Day, featuring flared kuwagata horns and a layered visor.',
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
      title: 'Raise Front Flaps',
      caption: 'Fold the two front triangular flaps upward to the top apex.',
      foldType: 'valley',
    },
    {
      title: 'Flare the Horns',
      caption: 'Angle both top flaps outward to form the samurai kuwagata horns.',
      foldType: 'valley',
    },
    {
      title: 'Fold Front Brim',
      caption: 'Lift the front bottom tip upward to form the helmet brow.',
      foldType: 'valley',
    },
    {
      title: 'Crease the Visor',
      caption: 'Fold the lower brow edge up once more for a crisp layered visor.',
      foldType: 'valley',
    },
    {
      title: 'Tuck Rear Flap',
      caption: 'Mountain fold the back bottom point up behind the helmet.',
      foldType: 'mountain',
    },
    {
      title: 'Stand Upright',
      caption: 'Raise the finished kabuto upright to admire its silhouette.',
      foldType: 'open',
    },
  ],
  evaluate(progress: number) {
    let mesh = createSheetMesh(1, 1, true)
    const guides: CreaseGuide[] = []
    const activeStep = Math.floor(Math.min(progress, 7.999))

    // Step 0: Diagonal fold top corner down to bottom
    const t0 = stepT(progress, 0)
    if (activeStep === 0) {
      guides.push({ from: [-S, 0.01, 0], to: [S, 0.01, 0], type: 'valley' })
    }
    if (t0 > 0) {
      mesh = foldByPlane(mesh, [0, 0, 0], [0, 0, -1], [1, 0, 0], t0 * 178.5 * DEG, {
        retag: 'front',
        liftDir: [0, 1, 0],
        liftAmount: 0.008,
      })
    }

    // Step 1: Fold left and right corners down to bottom apex
    const t1 = stepT(progress, 1)
    if (activeStep === 1) {
      guides.push(
        { from: [0, 0.016, 0], to: [-S / 2, 0.016, S / 2], type: 'valley' },
        { from: [0, 0.016, 0], to: [S / 2, 0.016, S / 2], type: 'valley' },
      )
    }
    if (t1 > 0) {
      // Left corner -> bottom
      mesh = foldByPlane(
        mesh,
        [0, 0, 0],
        [-1, 0, -1],
        [1, 0, -1],
        t1 * 178.5 * DEG,
        {
          filter: (f) => f.tag === 'front',
          retag: 'leftFlap',
          liftDir: [0, 1, 0],
          liftAmount: 0.008,
        },
      )
      // Right corner -> bottom
      mesh = foldByPlane(
        mesh,
        [0, 0, 0],
        [1, 0, -1],
        [1, 0, 1],
        t1 * 178.5 * DEG,
        {
          filter: (f) => f.tag === 'front',
          retag: 'rightFlap',
          liftDir: [0, 1, 0],
          liftAmount: 0.008,
        },
      )
    }

    // Step 2: Fold both front flaps up along z = S / 2
    const t2 = stepT(progress, 2)
    if (activeStep === 2) {
      guides.push({
        from: [-S / 2, 0.025, S / 2],
        to: [S / 2, 0.025, S / 2],
        type: 'valley',
      })
    }
    if (t2 > 0) {
      mesh = foldByPlane(
        mesh,
        [0, 0, S / 2],
        [0, 0, 1],
        [-1, 0, 0],
        t2 * 178 * DEG,
        {
          filter: (f) => f.tag === 'leftFlap',
          retag: 'leftHorn',
          liftDir: [0, 1, 0],
          liftAmount: 0.009,
        },
      )
      mesh = foldByPlane(
        mesh,
        [0, 0, S / 2],
        [0, 0, 1],
        [-1, 0, 0],
        t2 * 178 * DEG,
        {
          filter: (f) => f.tag === 'rightFlap',
          retag: 'rightHorn',
          liftDir: [0, 1, 0],
          liftAmount: 0.009,
        },
      )
    }

    // Step 3: Flare the two horns outward
    const t3 = stepT(progress, 3)
    const hornAnchorZ = S / 2
    if (activeStep === 3) {
      guides.push(
        { from: [-0.04, 0.036, hornAnchorZ], to: [-0.42, 0.036, 0.12], type: 'valley' },
        { from: [0.04, 0.036, hornAnchorZ], to: [0.42, 0.036, 0.12], type: 'valley' },
      )
    }
    if (t3 > 0) {
      // Left horn flares outward to -X
      mesh = foldByPlane(
        mesh,
        [-0.04, 0, hornAnchorZ],
        [0.48, 0, -0.88],
        [-0.88, 0, -0.48],
        -t3 * 176 * DEG,
        {
          filter: (f) => f.tag === 'leftHorn',
          retag: 'leftHornFlared',
          liftDir: [0, 1, 0],
          liftAmount: 0.009,
        },
      )
      // Right horn flares outward to +X
      mesh = foldByPlane(
        mesh,
        [0.04, 0, hornAnchorZ],
        [-0.48, 0, -0.88],
        [0.88, 0, -0.48],
        t3 * 176 * DEG,
        {
          filter: (f) => f.tag === 'rightHorn',
          retag: 'rightHornFlared',
          liftDir: [0, 1, 0],
          liftAmount: 0.009,
        },
      )
    }

    // Step 4: Fold front bottom brim up
    const t4 = stepT(progress, 4)
    const brimZ = 0.86
    if (activeStep === 4) {
      guides.push({ from: [-0.55, 0.042, brimZ], to: [0.55, 0.042, brimZ], type: 'valley' })
    }
    if (t4 > 0) {
      mesh = foldByPlane(
        mesh,
        [0, 0, brimZ],
        [0, 0, 1],
        [-1, 0, 0],
        t4 * 178 * DEG,
        {
          filter: (f) => f.tag === 'front',
          retag: 'brim',
          liftDir: [0, 1, 0],
          liftAmount: 0.012,
        },
      )
    }

    // Step 5: Fold lower visor band up once more
    const t5 = stepT(progress, 5)
    const visorZ = 0.72
    if (activeStep === 5) {
      guides.push({ from: [-0.62, 0.055, visorZ], to: [0.62, 0.055, visorZ], type: 'valley' })
    }
    if (t5 > 0) {
      mesh = foldByPlane(
        mesh,
        [0, 0, visorZ],
        [0, 0, 1],
        [-1, 0, 0],
        t5 * 177 * DEG,
        {
          filter: (f) => f.tag === 'brim',
          retag: 'visor',
          liftDir: [0, 1, 0],
          liftAmount: 0.011,
        },
      )
    }

    // Step 6: Mountain fold back flap up behind the helmet
    const t6 = stepT(progress, 6)
    if (activeStep === 6) {
      guides.push({ from: [-0.58, -0.012, brimZ], to: [0.58, -0.012, brimZ], type: 'mountain' })
    }
    if (t6 > 0) {
      mesh = foldByPlane(
        mesh,
        [0, 0, brimZ],
        [0, 0, 1],
        [-1, 0, 0],
        -t6 * 176 * DEG,
        {
          filter: (f) => f.tag === 'base',
          retag: 'backFlap',
          liftDir: [0, -1, 0],
          liftAmount: 0.01,
        },
      )
    }

    // Center the model smoothly over the studio origin as it folds
    const centerZShift = -t0 * 0.42
    mesh = translateMesh(mesh, [0, 0, centerZShift])

    // Step 7: Raise the helmet upright to stand proudly
    const t7 = stepT(progress, 7)
    if (t7 > 0) {
      mesh = rotateMesh(mesh, [0, 0, 0.25], [1, 0, 0], t7 * 72 * DEG)
      mesh = translateMesh(mesh, [0, t7 * 0.36, 0])
    }

    // Shift guides to match centerZShift
    const shiftedGuides = guides.map((g) => ({
      ...g,
      from: [g.from[0], g.from[1], g.from[2] + centerZShift] as [number, number, number],
      to: [g.to[0], g.to[1], g.to[2] + centerZShift] as [number, number, number],
    }))

    return meshToFrame(mesh, t7 > 0.05 ? [] : shiftedGuides)
  },
}
