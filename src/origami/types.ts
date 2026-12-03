export type Vec2 = [number, number]
export type Vec3 = [number, number, number]

export type FoldType = 'valley' | 'mountain' | 'squash' | 'petal' | 'reverse' | 'open'

export interface CreaseGuide {
  from: Vec3
  to: Vec3
  type: 'valley' | 'mountain'
}

export interface OrigamiStep {
  title: string
  caption: string
  foldType: FoldType
}

export interface OrigamiMeshFrame {
  /** Non-indexed triangle vertices (length = triCount * 9) */
  positions: Float32Array
  /** Corresponding paper-space UVs (length = triCount * 6) */
  uvs: Float32Array
  /** Active crease guide segments for the current step */
  guides: CreaseGuide[]
}

export interface OrigamiModel {
  id: string
  name: string
  japaneseName: string
  difficulty: 'Simple' | 'Classic' | 'Intermediate'
  defaultColor: string
  description: string
  steps: OrigamiStep[]
  /**
   * Evaluate the 3D paper mesh at continuous progress in [0, steps.length].
   * progress = 0 is the flat sheet; progress = k is the completion of step k.
   */
  evaluate: (progress: number) => OrigamiMeshFrame
}

export interface KamiSwatch {
  name: string
  japanese: string
  hex: string
}

export const KAMI_SWATCHES: KamiSwatch[] = [
  { name: 'Vermilion', japanese: '朱', hex: '#C84B31' },
  { name: 'Indigo', japanese: '藍', hex: '#2E4A6B' },
  { name: 'Matcha', japanese: '抹茶', hex: '#637E5D' },
  { name: 'Ochre', japanese: '黄土', hex: '#C59642' },
  { name: 'Sakura', japanese: '桜', hex: '#CF8491' },
  { name: 'Sumi', japanese: '墨', hex: '#3A3835' },
]
