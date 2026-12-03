import {
  creasePulse,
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

export const fortuneTellerModel: OrigamiModel = {
  id: 'fortune-teller',
  name: 'Fortune Teller',
  japaneseName: 'ぱっくんちょ · Pakkuncho',
  difficulty: 'Simple',
  defaultColor: '#CF8491',
  description:
    'The beloved playground paper oracle — double blintz-folded into four crisp pockets that pinch open in 3D.',
  steps: [
    {
      title: 'Fold Top Corners',
      caption: 'Valley fold the top-left and top-right corners into the center.',
      foldType: 'valley',
    },
    {
      title: 'Complete First Blintz',
      caption: 'Fold the bottom-left and bottom-right corners to meet in the middle.',
      foldType: 'valley',
    },
    {
      title: 'Flip Paper Over',
      caption: 'Turn the square over so the smooth colored face is on top.',
      foldType: 'open',
    },
    {
      title: 'Fold North & South',
      caption: 'Fold the top and bottom points inward to the center.',
      foldType: 'valley',
    },
    {
      title: 'Complete Second Blintz',
      caption: 'Fold the left and right points inward to form a compact square.',
      foldType: 'valley',
    },
    {
      title: 'Horizontal Crease',
      caption: 'Fold in half horizontally and unfold to soften the hinge.',
      foldType: 'valley',
    },
    {
      title: 'Vertical Crease',
      caption: 'Fold in half vertically and unfold to prepare the four pockets.',
      foldType: 'valley',
    },
    {
      title: 'Pop Open into 3D',
      caption: 'Pinch the four corners inward to raise the sculptural oracle.',
      foldType: 'open',
    },
  ],
  evaluate(progress: number) {
    let mesh = createSheetMesh(1, 1, false)
    const guides: CreaseGuide[] = []
    const activeStep = Math.floor(Math.min(progress, 7.999))

    // Step 0: Fold NW (-1,-1) and NE (1,-1) corners to center (0,0)
    const t0 = stepT(progress, 0)
    if (activeStep === 0) {
      guides.push(
        { from: [-1, 0.01, 0], to: [0, 0.01, -1], type: 'valley' },
        { from: [0, 0.01, -1], to: [1, 0.01, 0], type: 'valley' },
      )
    }
    if (t0 > 0) {
      // NW corner: x + z < -1
      mesh = foldByPlane(mesh, [-0.5, 0, -0.5], [-1, 0, -1], [1, 0, -1], t0 * 178.5 * DEG, {
        retag: 'blintz1',
        liftDir: [0, 1, 0],
        liftAmount: 0.008,
      })
      // NE corner: -x + z < -1 => x - z > 1
      mesh = foldByPlane(mesh, [0.5, 0, -0.5], [1, 0, -1], [1, 0, 1], t0 * 178.5 * DEG, {
        retag: 'blintz1',
        liftDir: [0, 1, 0],
        liftAmount: 0.008,
      })
    }

    // Step 1: Fold SW (-1,1) and SE (1,1) corners to center (0,0)
    const t1 = stepT(progress, 1)
    if (activeStep === 1) {
      guides.push(
        { from: [-1, 0.01, 0], to: [0, 0.01, 1], type: 'valley' },
        { from: [0, 0.01, 1], to: [1, 0.01, 0], type: 'valley' },
      )
    }
    if (t1 > 0) {
      // SW corner: -x + z > 1
      mesh = foldByPlane(mesh, [-0.5, 0, 0.5], [-1, 0, 1], [-1, 0, -1], t1 * 178.5 * DEG, {
        retag: 'blintz1',
        liftDir: [0, 1, 0],
        liftAmount: 0.008,
      })
      // SE corner: x + z > 1
      mesh = foldByPlane(mesh, [0.5, 0, 0.5], [1, 0, 1], [-1, 0, 1], t1 * 178.5 * DEG, {
        retag: 'blintz1',
        liftDir: [0, 1, 0],
        liftAmount: 0.008,
      })
    }

    // Step 2: Flip paper over 180° around Z axis
    const t2 = stepT(progress, 2)
    if (t2 > 0) {
      mesh = rotateMesh(mesh, [0, 0, 0], [0, 0, 1], t2 * Math.PI)
      // Gentle hover arc during the flip
      mesh = translateMesh(mesh, [0, Math.sin(t2 * Math.PI) * 0.25, 0])
    }

    // After flip, we have a diamond with corners at N(0,-1), S(0,1), W(-1,0), E(1,0)
    // Step 3: Fold North (0,-1) and South (0,1) corners to center (0,0)
    const t3 = stepT(progress, 3)
    if (activeStep === 3) {
      guides.push(
        { from: [-0.5, 0.014, -0.5], to: [0.5, 0.014, -0.5], type: 'valley' },
        { from: [-0.5, 0.014, 0.5], to: [0.5, 0.014, 0.5], type: 'valley' },
      )
    }
    if (t3 > 0) {
      mesh = foldByPlane(mesh, [0, 0, -0.5], [0, 0, -1], [1, 0, 0], t3 * 178 * DEG, {
        retag: 'blintz2',
        liftDir: [0, 1, 0],
        liftAmount: 0.011,
      })
      mesh = foldByPlane(mesh, [0, 0, 0.5], [0, 0, 1], [-1, 0, 0], t3 * 178 * DEG, {
        retag: 'blintz2',
        liftDir: [0, 1, 0],
        liftAmount: 0.011,
      })
    }

    // Step 4: Fold West (-1,0) and East (1,0) corners to center (0,0)
    const t4 = stepT(progress, 4)
    if (activeStep === 4) {
      guides.push(
        { from: [-0.5, 0.014, -0.5], to: [-0.5, 0.014, 0.5], type: 'valley' },
        { from: [0.5, 0.014, -0.5], to: [0.5, 0.014, 0.5], type: 'valley' },
      )
    }
    if (t4 > 0) {
      mesh = foldByPlane(mesh, [-0.5, 0, 0], [-1, 0, 0], [0, 0, -1], t4 * 178 * DEG, {
        retag: 'blintz2',
        liftDir: [0, 1, 0],
        liftAmount: 0.011,
      })
      mesh = foldByPlane(mesh, [0.5, 0, 0], [1, 0, 0], [0, 0, 1], t4 * 178 * DEG, {
        retag: 'blintz2',
        liftDir: [0, 1, 0],
        liftAmount: 0.011,
      })
    }

    // Step 5: Horizontal crease & unfold
    const t5 = creasePulse(stepLinear(progress, 5))
    if (activeStep === 5) {
      guides.push({ from: [-0.52, 0.025, 0], to: [0.52, 0.025, 0], type: 'valley' })
    }
    if (t5 > 0) {
      mesh = foldByPlane(mesh, [0, 0, 0], [0, 0, -1], [1, 0, 0], t5 * 165 * DEG, {
        liftDir: [0, 1, 0],
        liftAmount: 0.012,
      })
    }

    // Step 6: Vertical crease & unfold
    const t6 = creasePulse(stepLinear(progress, 6))
    if (activeStep === 6) {
      guides.push({ from: [0, 0.025, -0.52], to: [0, 0.025, 0.52], type: 'valley' })
    }
    if (t6 > 0) {
      mesh = foldByPlane(mesh, [0, 0, 0], [1, 0, 0], [0, 0, 1], t6 * 165 * DEG, {
        liftDir: [0, 1, 0],
        liftAmount: 0.012,
      })
    }

    // Step 7: Pop open into the 3D pinched Fortune Teller sculpture
    const t7 = stepT(progress, 7)
    if (t7 > 0) {
      // Fold all four quadrants downward symmetrically around the center cross to form the 3D beak-like pockets
      const pinchAngle = t7 * 52 * DEG
      mesh = foldByPlane(mesh, [0, 0, 0], [0, 0, -1], [1, 0, 0], -pinchAngle, {})
      mesh = foldByPlane(mesh, [0, 0, 0], [0, 0, 1], [-1, 0, 0], -pinchAngle, {})
      mesh = foldByPlane(mesh, [0, 0, 0], [-1, 0, 0], [0, 0, -1], -pinchAngle * 0.72, {})
      mesh = foldByPlane(mesh, [0, 0, 0], [1, 0, 0], [0, 0, 1], -pinchAngle * 0.72, {})
      mesh = translateMesh(mesh, [0, t7 * 0.42, 0])
    }

    return meshToFrame(mesh, guides)
  },
}
