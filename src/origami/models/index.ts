import { airplaneModel } from './airplane'
import { cupModel } from './cup'
import { fortuneTellerModel } from './fortuneTeller'
import { foxModel } from './fox'
import type { OrigamiModel } from '../types'

export const STARTER_MODELS: OrigamiModel[] = [
  airplaneModel,
  foxModel,
  cupModel,
  fortuneTellerModel,
]

export { parseFoldFile } from './foldParser'
