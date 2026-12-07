import { airplaneModel } from './airplane'
import { boatModel } from './boat'
import { butterflyModel } from './butterfly'
import { craneModel } from './crane'
import { kabutoModel } from './kabuto'
import type { OrigamiModel } from '../types'

export const STARTER_MODELS: OrigamiModel[] = [
  craneModel,
  boatModel,
  kabutoModel,
  butterflyModel,
  airplaneModel,
]

export { parseFoldFile } from './foldParser'
