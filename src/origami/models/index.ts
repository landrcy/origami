import { fortuneTellerModel } from './fortuneTeller'
import { kabutoModel } from './kabuto'
import { LIBRARY_MODELS } from './library'
import type { OrigamiModel } from '../types'

export const STARTER_MODELS: OrigamiModel[] = [
  ...LIBRARY_MODELS,
  kabutoModel,
  fortuneTellerModel,
]

export { parseFoldFile } from './foldParser'
