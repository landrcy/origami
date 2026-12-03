import { createModelFromFold, createModelFromSvg } from '../foldEngine'
import type { FoldObject } from '../foldEngine'
import type { OrigamiModel } from '../types'

/**
 * Parse a user-uploaded .fold JSON file OR Origami Simulator .svg crease pattern
 * via Rabbit Ear + CreasePatternSolver.
 */
export function parseFoldFile(text: string, filename: string): OrigamiModel {
  const title = filename.replace(/\.(fold|json|svg)$/i, '')
  const trimmed = text.trim()

  if (filename.toLowerCase().endsWith('.svg') || trimmed.startsWith('<svg') || trimmed.startsWith('<?xml')) {
    return createModelFromSvg(text, {
      id: `svg-${Date.now()}`,
      name: title,
      japaneseName: 'SVG Crease Pattern',
      difficulty: 'Intermediate',
      defaultColor: '#C59642',
      description: `Imported Origami Simulator SVG crease pattern (${filename}).`,
    })
  }

  const data = JSON.parse(text) as FoldObject
  if (!data.vertices_coords || !data.faces_vertices) {
    throw new Error('This .fold file must contain vertices_coords and faces_vertices.')
  }

  return createModelFromFold(data, {
    id: `fold-${Date.now()}`,
    name: data.file_title || title,
    japaneseName: 'FOLD Import',
    difficulty: 'Intermediate',
    defaultColor: '#C59642',
    description: data.file_description || `Imported from ${filename}`,
  })
}
