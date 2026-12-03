import airplaneSvg from '../patterns/svg/airplane.svg?raw'
import boatBaseSvg from '../patterns/svg/boatBase.svg?raw'
import flappingBirdSvg from '../patterns/svg/flappingBird.svg?raw'
import hyparSvg from '../patterns/svg/hypar.svg?raw'
import pinwheelBaseSvg from '../patterns/svg/pinwheelBase.svg?raw'
import traditionalCraneSvg from '../patterns/svg/traditionalCrane.svg?raw'
import { createModelFromSvg } from '../foldEngine'
import type { OrigamiModel } from '../types'

export const traditionalCraneModel: OrigamiModel = createModelFromSvg(traditionalCraneSvg, {
  id: 'crane',
  name: 'Traditional Crane',
  japaneseName: '折鶴 · Orizuru',
  difficulty: 'Classic',
  defaultColor: '#C84B31',
  description:
    'The iconic Japanese paper crane — folded from the authentic Origami Simulator crease pattern via Rabbit Ear.',
  displayRotateDeg: [0, 35, 0],
  liftY: 0.18,
  maxFoldFactor: 0.94,
  steps: [
    {
      title: 'Gather the Creases',
      caption: 'Begin folding along the valley and mountain crease network.',
      foldType: 'valley',
    },
    {
      title: 'Collapse the Bird Base',
      caption: 'Draw all four quadrants smoothly inward toward the central spine.',
      foldType: 'squash',
    },
    {
      title: 'Form Neck, Head & Tail',
      caption: 'Deepen the reverse folds as the slender neck, beak, and tail emerge.',
      foldType: 'reverse',
    },
    {
      title: 'Soaring Paper Crane',
      caption: 'Settle the wings and puffed body into the finished traditional crane.',
      foldType: 'open',
    },
  ],
})

export const paperAirplaneModel: OrigamiModel = createModelFromSvg(airplaneSvg, {
  id: 'airplane',
  name: 'Paper Airplane',
  japaneseName: '紙飛行機 · Kamihikōki',
  difficulty: 'Simple',
  defaultColor: '#2E4A6B',
  description:
    'A sleek dart paper airplane folded cleanly along symmetric nose and wing creases.',
  displayRotateDeg: [10, -32, 0],
  liftY: 0.16,
  maxFoldFactor: 0.95,
  steps: [
    {
      title: 'Crease Center & Nose',
      caption: 'Begin folding the center spine and upper nose triangles inward.',
      foldType: 'valley',
    },
    {
      title: 'Taper the Fuselage',
      caption: 'Draw the angled dart folds together to streamline the nose.',
      foldType: 'valley',
    },
    {
      title: 'Form the Wing Hinges',
      caption: 'Fold the spine closed and crease both wide wings outward.',
      foldType: 'mountain',
    },
    {
      title: 'Ready for Flight',
      caption: 'Level the wings into a crisp aerodynamic dart silhouette.',
      foldType: 'open',
    },
  ],
})

export const flappingBirdModel: OrigamiModel = createModelFromSvg(flappingBirdSvg, {
  id: 'flapping-bird',
  name: 'Flapping Bird',
  japaneseName: '羽ばたく鳥 · Habataku Tori',
  difficulty: 'Classic',
  defaultColor: '#C59642',
  description:
    'Traditional Japanese action origami bird with broad outstretched wings, neck, head, and tail.',
  displayRotateDeg: [0, 28, 0],
  liftY: 0.18,
  maxFoldFactor: 0.94,
})

export const hyparModel: OrigamiModel = createModelFromSvg(hyparSvg, {
  id: 'hypar',
  name: 'Hyperbolic Paraboloid',
  japaneseName: '双曲放物面 · Hypar',
  difficulty: 'Intermediate',
  defaultColor: '#637E5D',
  description:
    'Famous geometric origami saddle surface formed by concentric alternating mountain and valley pleats.',
  displayRotateDeg: [18, 30, 0],
  liftY: 0.14,
  maxFoldFactor: 0.92,
})

export const pinwheelModel: OrigamiModel = createModelFromSvg(pinwheelBaseSvg, {
  id: 'pinwheel',
  name: 'Pinwheel',
  japaneseName: '風車 · Kazaguruma',
  difficulty: 'Simple',
  defaultColor: '#CF8491',
  description:
    'A classic four-blade origami pinwheel with rotational symmetry from a single square sheet.',
  displayRotateDeg: [0, 15, 0],
  liftY: 0.08,
  maxFoldFactor: 0.95,
})

export const boatBaseModel: OrigamiModel = createModelFromSvg(boatBaseSvg, {
  id: 'boat',
  name: 'Twin Boat',
  japaneseName: '双舟 · Futabune',
  difficulty: 'Simple',
  defaultColor: '#3A3835',
  description:
    'Traditional Japanese double-hulled origami boat folded cleanly from the classic boat base.',
  displayRotateDeg: [0, 24, 0],
  liftY: 0.12,
  maxFoldFactor: 0.95,
})

export const LIBRARY_MODELS: OrigamiModel[] = [
  traditionalCraneModel,
  paperAirplaneModel,
  flappingBirdModel,
  pinwheelModel,
  boatBaseModel,
  hyparModel,
]
