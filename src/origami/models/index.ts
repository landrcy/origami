import { airplaneModel } from './airplane'
import { cupModel } from './cup'
import { envelopeModel } from './envelope'
import { foxModel } from './fox'
import type { OrigamiModel } from '../types'

export const STARTER_MODELS: OrigamiModel[] = [
  airplaneModel,
  cupModel,
  foxModel,
  envelopeModel,
]

export { parseFoldFile } from './foldParser'
