import {
  applyLayerOffsets,
  creasePulse,
  createSheetMesh,
  DEG,
  foldByPlane,
  meshToFrame,
  rotateMesh,
  rotatePointAroundAxis,
  stepLinear,
  stepT,
  translateMesh,
} from '../meshOps'
import type { CreaseGuide, OrigamiModel, Vec3 } from '../types'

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

    // Step 0: Fold NW and NE corners to center (exact 180° parallel folds)
    const t0 = stepT(progress, 0)
    if (activeStep === 0 && stepLinear(progress, 0) < 0.85) {
      guides.push(
        { from: [-1, 0.014, 0], to: [0, 0.014, -1], type: 'valley' },
        { from: [0, 0.014, -1], to: [1, 0.014, 0], type: 'valley' },
      )
    }
    if (t0 > 0) {
      mesh = foldByPlane(mesh, [-0.5, 0, -0.5], [-1, 0, -1], [1, 0, -1], t0 * Math.PI, {
        retag: 'blintz1',
        liftDir: [0, 1, 0],
        liftAmount: 0.022,
      })
      mesh = foldByPlane(mesh, [0.5, 0, -0.5], [1, 0, -1], [1, 0, 1], t0 * Math.PI, {
        retag: 'blintz1',
        liftDir: [0, 1, 0],
        liftAmount: 0.022,
      })
    }

    // Step 1: Fold SW and SE corners to center
    const t1 = stepT(progress, 1)
    if (activeStep === 1 && stepLinear(progress, 1) < 0.85) {
      guides.push(
        { from: [-1, 0.014, 0], to: [0, 0.014, 1], type: 'valley' },
        { from: [0, 0.014, 1], to: [1, 0.014, 0], type: 'valley' },
      )
    }
    if (t1 > 0) {
      mesh = foldByPlane(mesh, [-0.5, 0, 0.5], [-1, 0, 1], [-1, 0, -1], t1 * Math.PI, {
        retag: 'blintz1',
        liftDir: [0, 1, 0],
        liftAmount: 0.022,
      })
      mesh = foldByPlane(mesh, [0.5, 0, 0.5], [1, 0, 1], [-1, 0, 1], t1 * Math.PI, {
        retag: 'blintz1',
        liftDir: [0, 1, 0],
        liftAmount: 0.022,
      })
    }

    // Step 2: Flip paper over 180° around Z axis
    const t2 = stepT(progress, 2)
    if (t2 > 0) {
      mesh = rotateMesh(mesh, [0, 0, 0], [0, 0, 1], t2 * Math.PI)
      mesh = translateMesh(mesh, [0, Math.sin(t2 * Math.PI) * 0.25, 0])
      if (t2 > 0.5) {
        mesh = {
          faces: mesh.faces.map((f) => ({ ...f, layer: -f.layer })),
        }
      }
    }

    // Step 3: Fold North and South corners to center
    const t3 = stepT(progress, 3)
    if (activeStep === 3 && stepLinear(progress, 3) < 0.85) {
      guides.push(
        { from: [-0.5, 0.016, -0.5], to: [0.5, 0.016, -0.5], type: 'valley' },
        { from: [-0.5, 0.016, 0.5], to: [0.5, 0.016, 0.5], type: 'valley' },
      )
    }
    if (t3 > 0) {
      mesh = foldByPlane(mesh, [0, 0, -0.5], [0, 0, -1], [1, 0, 0], t3 * Math.PI, {
        retag: 'blintz2',
        stackDir: 1,
      })
      mesh = foldByPlane(mesh, [0, 0, 0.5], [0, 0, 1], [-1, 0, 0], t3 * Math.PI, {
        retag: 'blintz2',
        stackDir: 1,
      })
    }

    // Step 4: Fold West and East corners to center
    const t4 = stepT(progress, 4)
    if (activeStep === 4 && stepLinear(progress, 4) < 0.85) {
      guides.push(
        { from: [-0.5, 0.016, -0.5], to: [-0.5, 0.016, 0.5], type: 'valley' },
        { from: [0.5, 0.016, -0.5], to: [0.5, 0.016, 0.5], type: 'valley' },
      )
    }
    if (t4 > 0) {
      mesh = foldByPlane(mesh, [-0.5, 0, 0], [-1, 0, 0], [0, 0, -1], t4 * Math.PI, {
        retag: 'blintz2',
        stackDir: 1,
      })
      mesh = foldByPlane(mesh, [0.5, 0, 0], [1, 0, 0], [0, 0, 1], t4 * Math.PI, {
        retag: 'blintz2',
        stackDir: 1,
      })
    }

    // Step 5: Horizontal crease & unfold
    const t5 = creasePulse(stepLinear(progress, 5))
    if (activeStep === 5 && stepLinear(progress, 5) < 0.85) {
      guides.push({ from: [-0.52, 0.036, 0], to: [0.52, 0.036, 0], type: 'valley' })
    }
    if (t5 > 0) {
      mesh = foldByPlane(mesh, [0, 0, 0], [0, 0, -1], [1, 0, 0], t5 * 160 * DEG, {
        stackDir: 1,
      })
    }

    // Step 6: Vertical crease & unfold
    const t6 = creasePulse(stepLinear(progress, 6))
    if (activeStep === 6 && stepLinear(progress, 6) < 0.85) {
      guides.push({ from: [0, 0.036, -0.52], to: [0, 0.036, 0.52], type: 'valley' })
    }
    if (t6 > 0) {
      mesh = foldByPlane(mesh, [0, 0, 0], [1, 0, 0], [0, 0, 1], t6 * 160 * DEG, {
        stackDir: 1,
      })
    }

    // Step 7: Symmetric 4-way 3D pinch open into sculptural Fortune Teller!
    // Keep all faces at y = 0 during rotation so center vertices stay 100% stitched,
    // then offset each face along its own quadrant's rotated up-vector!
    const t7 = stepT(progress, 7)
    if (t7 > 0) {
      mesh = foldByPlane(mesh, [0, 0, 0], [1, 0, 0], [0, 0, 1], 0)
      mesh = foldByPlane(mesh, [0, 0, 0], [0, 0, 1], [-1, 0, 0], 0)

      const pinchAng = t7 * 44 * DEG
      const layerGap = 0.006
      mesh = {
        faces: mesh.faces.map((f) => {
          let cx = 0
          let cz = 0
          for (const v of f.verts) {
            cx += v.pos[0]
            cz += v.pos[2]
          }
          cx /= f.verts.length
          cz /= f.verts.length

          const sx = cx >= 0 ? 1 : -1
          const sz = cz >= 0 ? 1 : -1
          const axis: Vec3 = [-sz, 0, sx]
          const rotUp = rotatePointAroundAxis([0, 1, 0], [0, 0, 0], axis, -pinchAng)
          const off = f.layer * layerGap
          return {
            ...f,
            verts: f.verts.map((v) => {
              const rp = rotatePointAroundAxis(v.pos, [0, 0, 0], axis, -pinchAng)
              return {
                pos: [rp[0] + rotUp[0] * off, rp[1] + rotUp[1] * off, rp[2] + rotUp[2] * off],
                uv: v.uv,
              }
            }),
          }
        }),
      }
      mesh = translateMesh(mesh, [0, t7 * 0.36, 0])
    } else {
      mesh = applyLayerOffsets(mesh, 0.006)
    }

    return meshToFrame(mesh, guides)
  },
}
