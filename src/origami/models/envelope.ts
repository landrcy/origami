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

export const envelopeModel: OrigamiModel = {
  id: 'envelope',
  name: 'Origami Envelope',
  japaneseName: '封筒 · Fūtō',
  difficulty: 'Simple',
  defaultColor: '#CF8491',
  description:
    'A classic minimalist paper letterfold envelope — five effortless folds from a single square sheet.',
  steps: [
    {
      title: 'Fold Left Corner In',
      caption: 'Valley fold the left corner inward to meet the center.',
      foldType: 'valley',
    },
    {
      title: 'Fold Right Corner In',
      caption: 'Valley fold the right corner inward to meet the left tip.',
      foldType: 'valley',
    },
    {
      title: 'Fold Bottom Flap Up',
      caption: 'Fold the bottom corner upward past the center to form the pocket.',
      foldType: 'valley',
    },
    {
      title: 'Seal the Top Flap',
      caption: 'Fold the top corner downward to close the envelope cleanly.',
      foldType: 'valley',
    },
    {
      title: 'Present Envelope',
      caption: 'Tilt the finished origami envelope gently toward you.',
      foldType: 'open',
    },
  ],
  evaluate(progress: number) {
    // Start white side up so the outer folded envelope flaps show crisp colored kami!
    let mesh = rotateMesh(createSheetMesh(1, 1, true), [0, 0, 0], [0, 0, 1], Math.PI)
    const guides: CreaseGuide[] = []
    const activeStep = Math.floor(Math.min(progress, 4.999))

    // Step 0: Fold West corner (-S, 0) inward to center along x = -0.68
    const t0 = stepT(progress, 0)
    const sideX = 0.68
    if (activeStep === 0 && stepLinear(progress, 0) < 0.85) {
      guides.push({ from: [-sideX, 0.012, -(S - sideX)], to: [-sideX, 0.012, S - sideX], type: 'valley' })
    }
    if (t0 > 0) {
      mesh = foldByPlane(mesh, [-sideX, 0, 0], [-1, 0, 0], [0, 0, -1], t0 * Math.PI, {
        retag: 'leftFlap',
        stackDir: 1,
      })
    }

    // Step 1: Fold East corner (+S, 0) inward symmetrically along x = +0.68
    const t1 = stepT(progress, 1)
    if (activeStep === 1 && stepLinear(progress, 1) < 0.85) {
      guides.push({ from: [sideX, 0.02, -(S - sideX)], to: [sideX, 0.02, S - sideX], type: 'valley' })
    }
    if (t1 > 0) {
      mesh = foldByPlane(mesh, [sideX, 0, 0], [1, 0, 0], [0, 0, 1], t1 * Math.PI, {
        retag: 'rightFlap',
        stackDir: 1,
      })
    }

    // Step 2: Fold South corner (0, +S) UP past center along z = +0.52
    const t2 = stepT(progress, 2)
    const botZ = 0.52
    if (activeStep === 2 && stepLinear(progress, 2) < 0.85) {
      guides.push({ from: [-sideX, 0.03, botZ], to: [sideX, 0.03, botZ], type: 'valley' })
    }
    if (t2 > 0) {
      mesh = foldByPlane(mesh, [0, 0, botZ], [0, 0, 1], [-1, 0, 0], t2 * Math.PI, {
        retag: 'bottomFlap',
        stackDir: 1,
      })
    }

    // Step 3: Fold North corner (0, -S) DOWN to seal along z = -0.52
    const t3 = stepT(progress, 3)
    const topZ = -0.52
    if (activeStep === 3 && stepLinear(progress, 3) < 0.85) {
      guides.push({ from: [-sideX, 0.04, topZ], to: [sideX, 0.04, topZ], type: 'valley' })
    }
    if (t3 > 0) {
      mesh = foldByPlane(mesh, [0, 0, topZ], [0, 0, -1], [1, 0, 0], t3 * Math.PI, {
        retag: 'topFlap',
        stackDir: 1,
      })
    }

    mesh = applyLayerOffsets(mesh, 0.008)

    // Step 4: Gentle 38° presentation tilt
    const t4 = stepT(progress, 4)
    if (t4 > 0) {
      mesh = rotateMesh(mesh, [0, 0, 0], [1, 0, 0], t4 * 38 * DEG)
      mesh = translateMesh(mesh, [0, t4 * 0.14, 0])
    }

    return meshToFrame(mesh, t4 > 0.05 ? [] : guides)
  },
}
