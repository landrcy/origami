import { airplaneModel } from './airplane'
import { craneModel } from './crane'
import { cupModel } from './cup'
import { envelopeModel } from './envelope'
import { foxModel } from './fox'
import type { OrigamiModel } from '../types'

export const STARTER_MODELS: OrigamiModel[] = [
  craneModel,
  airplaneModel,
  cupModel,
  foxModel,
  envelopeModel,
]

export { parseFoldFile } from './foldParser'
