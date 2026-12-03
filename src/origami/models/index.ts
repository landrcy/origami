import { boatModel } from './boat'
import { craneModel } from './crane'
import { fortuneTellerModel } from './fortuneTeller'
import { kabutoModel } from './kabuto'
import type { OrigamiModel } from '../types'

export const STARTER_MODELS: OrigamiModel[] = [
  craneModel,
  kabutoModel,
  boatModel,
  fortuneTellerModel,
]

export { boatModel, craneModel, fortuneTellerModel, kabutoModel }
export { parseFoldFile } from './foldParser'
