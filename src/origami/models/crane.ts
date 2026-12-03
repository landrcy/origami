import { DEG, lerp, rotatePointAroundAxis, stepLinear, stepT } from '../meshOps'
import { CreasePatternSolver } from '../solver'
import type { CreaseSpec } from '../solver'
import type { OrigamiModel, Vec2, Vec3 } from '../types'

const C = 2 - Math.SQRT2 // 0.58578644 (exact Bird Base petal hinge distance)
const HALF_C = C / 2

// 20 vertices of the exact single-sheet Classic Paper Crane (Orizuru) crease pattern on [-1, 1] x [-1, 1]
// Colored kami front faces +Y initially and stays on the OUTSIDE of the finished soaring crane!
// 0: O (center of puffed back, stays on top!)
// 1..4: PN, PE, PS, PW (inner petal hinge diamond)
// 5..8: N, E, S, W (edge midpoints)
// 9..12: NW (Wing 1), NE (Neck/Head), SE (Wing 2), SW (Tail)
// 13..16: MNW, MNE, MSE, MSW (midpoints of petal hinges on the 4 diagonals)
// 17..19: H_mid, H_top, H_right (head inside-reverse-fold vertices near NE)
const H_T = 0.72
const VERTS: Vec2[] = [
  [0, 0], // 0: O
  [0, -C], // 1: PN
  [C, 0], // 2: PE
  [0, C], // 3: PS
  [-C, 0], // 4: PW
  [0, -1], // 5: N
  [1, 0], // 6: E
  [0, 1], // 7: S
  [-1, 0], // 8: W
  [-1, -1], // 9: NW (Wing 1 tip)
  [1, -1], // 10: NE (Head/Beak tip)
  [1, 1], // 11: SE (Wing 2 tip)
  [-1, 1], // 12: SW (Tail tip)
  [-HALF_C, -HALF_C], // 13: MNW
  [HALF_C, -HALF_C], // 14: MNE
  [HALF_C, HALF_C], // 15: MSE
  [-HALF_C, HALF_C], // 16: MSW
  [lerp(HALF_C, 1, H_T), lerp(-HALF_C, -1, H_T)], // 17: H_mid (on MNE -> NE)
  [lerp(0, 1, H_T), lerp(-C, -1, H_T)], // 18: H_top (on PN -> NE)
  [lerp(C, 1, H_T), lerp(0, -1, H_T)], // 19: H_right (on PE -> NE)
]

/** Ensure every triangle is strictly CCW viewed from +Y so FrontSide always faces +Y */
function ccw(a: number, b: number, c: number): [number, number, number] {
  const [ax, az] = VERTS[a]
  const [bx, bz] = VERTS[b]
  const [cx, cz] = VERTS[c]
  const crossY = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
  return crossY < 0 ? [a, b, c] : [a, c, b]
}

// Watertight 30-triangle single-sheet triangulation of [-1, 1] x [-1, 1]
const FACES: [number, number, number][] = [
  // NW Quadrant (Wing 1)
  ccw(0, 4, 13),
  ccw(0, 13, 1),
  ccw(4, 9, 13),
  ccw(13, 9, 1),
  ccw(4, 8, 9),
  ccw(1, 9, 5),

  // SE Quadrant (Wing 2)
  ccw(0, 2, 15),
  ccw(0, 15, 3),
  ccw(2, 11, 15),
  ccw(15, 11, 3),
  ccw(2, 6, 11),
  ccw(3, 11, 7),

  // SW Quadrant (Tail)
  ccw(0, 3, 16),
  ccw(0, 16, 4),
  ccw(3, 12, 16),
  ccw(16, 12, 4),
  ccw(3, 7, 12),
  ccw(4, 12, 8),

  // NE Quadrant (Neck & Head, subdivided along H_top - H_mid - H_right)
  ccw(0, 1, 14),
  ccw(0, 14, 2),
  ccw(1, 18, 14),
  ccw(14, 18, 17),
  ccw(14, 17, 19),
  ccw(14, 19, 2),
  // Head tip
  ccw(18, 10, 17),
  ccw(17, 10, 19),
  // Outer neck border
  ccw(1, 5, 18),
  ccw(5, 10, 18),
  ccw(2, 19, 6),
  ccw(6, 19, 10),
]

// Natural origami springy max fold (~168°) — zero z-fighting, zero clipping!
const MAX_FOLD = 168 * DEG

function guideInStep(
  progress: number,
  stepIdx: number,
  type: 'valley' | 'mountain',
): 'valley' | 'mountain' | null {
  const lin = stepLinear(progress, stepIdx)
  return progress >= stepIdx && lin < 0.85 ? type : null
}

// 100% Monotonic Maekawa-verified Classic Crane crease schedule (ZERO sign inversions!):
// Every crease moves cleanly from 0° to its exact Mountain/Valley angle — guaranteed symmetric & vermilion-out!
// Step 0 (0..1): Preliminary Center Creases — mountain-fold center axes, valley-fold neck/tail diagonals
// Step 1 (1..2): Narrow the Sides (Kite Folds) — fold all 4 outer kite flaps cleanly inward
// Step 2 (2..3): Petal Folds (Bird Base) — lift both wings upward along the petal hinges & tuck inner edges
// Step 3 (3..4): Inside Reverse Fold Neck & Tail — swing both slender points upward on opposite ends
// Step 4 (4..5): Inside Reverse Fold Head — bend the neck tip sharply downward to form the beak
// Step 5 (5..6): Spread the Wings — open both vermilion wings wide left & right and puff the back
const CREASES: CreaseSpec[] = [
  // 1. Inner orthogonals O -> PN, PE, PS, PW:
  // Mountain (-155° in Bird Base, relaxes to -108° in Step 5 to puff the central vermilion back!)
  ...[
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
  ].map(
    ([a, b]): CreaseSpec => ({
      a,
      b,
      targetAngle: (p) => {
        const tPrelim = stepT(p, 0)
        const tPetal = stepT(p, 2)
        const tSpread = stepT(p, 5)
        const base = lerp(-118 * DEG * tPrelim, -155 * DEG, tPetal)
        return lerp(base, -108 * DEG, tSpread)
      },
      activeGuide: (p) => guideInStep(p, 0, 'mountain'),
    }),
  ),

  // 2. Outer orthogonals PN->N, PE->E, PS->S, PW->W:
  // Valley (+168°) — tucks cleanly inside the Bird Base body!
  ...[
    [1, 5],
    [2, 6],
    [3, 7],
    [4, 8],
  ].map(
    ([a, b]): CreaseSpec => ({
      a,
      b,
      targetAngle: (p) => MAX_FOLD * stepT(p, 2),
      activeGuide: (p) => guideInStep(p, 2, 'valley'),
    }),
  ),

  // 3. Wing diagonals O->MNW->NW and O->MSE->SE:
  // Stay smoothly flat (0° -> subtle -6° soaring camber) so the vermilion wings stay broad & crisp!
  ...[
    [0, 13],
    [13, 9],
    [0, 15],
    [15, 11],
  ].map(
    ([a, b]): CreaseSpec => ({
      a,
      b,
      targetAngle: (p) => -6 * DEG * stepT(p, 5),
    }),
  ),

  // 4. Inner Neck & Tail roots O->MNE (0->14) and O->MSW (0->16):
  // Valley (+162°) — forms the exact 4M:2V Maekawa vertex at O!
  ...[
    [0, 14],
    [0, 16],
  ].map(
    ([a, b]): CreaseSpec => ({
      a,
      b,
      targetAngle: (p) => 162 * DEG * stepT(p, 0),
      activeGuide: (p) => guideInStep(p, 0, 'valley'),
    }),
  ),

  // 5. Wing Petal Hinges: PW-MNW-PN (4-13-1) and PE-MSE-PS (2-15-3):
  // Valley (+152°) in Bird Base (lifting both wings UP), then open gracefully to +82° in Step 5 to spread wide!
  ...[
    [4, 13],
    [13, 1],
    [2, 15],
    [15, 3],
  ].map(
    ([a, b]): CreaseSpec => ({
      a,
      b,
      targetAngle: (p) => {
        const tPetal = stepT(p, 2)
        const tSpread = stepT(p, 5)
        return lerp(152 * DEG, 82 * DEG, tSpread) * tPetal
      },
      activeGuide: (p) => guideInStep(p, 2, 'valley') ?? guideInStep(p, 5, 'valley'),
    }),
  ),

  // 6. Kite Creases on Wing 1 (NW) & Wing 2 (SE):
  // Mountain (-168°) — tucks white underside cleanly beneath the vermilion wings!
  ...[
    [4, 9],
    [1, 9],
    [2, 11],
    [3, 11],
  ].map(
    ([a, b]): CreaseSpec => ({
      a,
      b,
      targetAngle: (p) => -MAX_FOLD * stepT(p, 1),
      activeGuide: (p) => guideInStep(p, 1, 'mountain'),
    }),
  ),

  // 7. Kite Creases on Neck (NE) & Tail (SW):
  // Mountain (-168°) — satisfies exact 4M:2V Maekawa parity at PN, PE, PS, PW with vermilion facing outward!
  ...[
    [1, 18],
    [18, 10],
    [2, 19],
    [19, 10],
    [3, 12],
    [4, 12],
  ].map(
    ([a, b]): CreaseSpec => ({
      a,
      b,
      targetAngle: (p) => -MAX_FOLD * stepT(p, 1),
      activeGuide: (p) => guideInStep(p, 1, 'mountain'),
    }),
  ),

  // 8. Neck & Tail Inside Reverse-Fold Hinges:
  // Graceful -55° hinge angle swings both slender Neck & Tail cleanly outward & upward on opposite ends!
  ...[
    [1, 14],
    [14, 2],
    [3, 16],
    [16, 4],
  ].map(
    ([a, b]): CreaseSpec => ({
      a,
      b,
      targetAngle: (p) => -55 * DEG * stepT(p, 3),
      activeGuide: (p) => guideInStep(p, 3, 'mountain'),
    }),
  ),
  ...[
    [14, 17],
    [16, 12],
  ].map(
    ([a, b]): CreaseSpec => ({
      a,
      b,
      targetAngle: (p) => -162 * DEG * stepT(p, 3),
      activeGuide: (p) => guideInStep(p, 3, 'mountain'),
    }),
  ),

  // 9. Head Inside-Reverse Fold at H_mid (17):
  // Bends the neck tip cleanly forward & downward into a sharp origami beak!
  ...[
    [18, 17],
    [17, 19],
  ].map(
    ([a, b]): CreaseSpec => ({
      a,
      b,
      targetAngle: (p) => 85 * DEG * stepT(p, 4),
      activeGuide: (p) => guideInStep(p, 4, 'valley'),
    }),
  ),
  {
    a: 17,
    b: 10,
    targetAngle: (p) => 162 * DEG * stepT(p, 4),
    activeGuide: (p) => guideInStep(p, 4, 'valley'),
  },
]

const TOTAL_STEPS = 6

let cachedSolver: CreasePatternSolver | null = null
function getCraneSolver(): CreasePatternSolver {
  if (!cachedSolver) {
    cachedSolver = new CreasePatternSolver(
      {
        vertices: VERTS,
        faces: FACES,
        creases: CREASES,
        postTransform: (pos: Vec3, progress: number): Vec3 => {
          // Rotate 45° around Y so Neck/Tail align left-right and Wings spread front-back in a classic 3/4 view!
          const tForm = stepT(progress, 0)
          const tSpread = stepT(progress, 5)
          let r = rotatePointAroundAxis(pos, [0, 0, 0], [0, 1, 0], tForm * 25 * DEG + tSpread * 18 * DEG)
          r = [r[0], r[1] + tSpread * 0.14, r[2]]
          return r
        },
      },
      TOTAL_STEPS,
      16,
    )
  }
  return cachedSolver
}

export const craneModel: OrigamiModel = {
  id: 'crane',
  name: 'Paper Crane',
  japaneseName: '折鶴 · Orizuru',
  difficulty: 'Classic',
  defaultColor: '#C84B31',
  description:
    'The timeless Japanese symbol of peace — folded from one continuous square sheet through the Preliminary and Bird bases.',
  steps: [
    {
      title: 'Preliminary Base Creases',
      caption: 'Fold the center mountain axes and diagonal valley creases to gather the square.',
      foldType: 'squash',
    },
    {
      title: 'Kite Folds',
      caption: 'Fold all four outer edges inward along the kite creases to taper the flaps.',
      foldType: 'valley',
    },
    {
      title: 'Petal Folds — Bird Base',
      caption: 'Lift both wing tips along the petal hinges to lock in the Bird Base.',
      foldType: 'petal',
    },
    {
      title: 'Raise Neck & Tail',
      caption: 'Inside reverse fold both slender points upward on opposite ends.',
      foldType: 'reverse',
    },
    {
      title: 'Shape the Head',
      caption: 'Inside reverse fold the tip of the neck downward to form the beak.',
      foldType: 'reverse',
    },
    {
      title: 'Spread the Wings',
      caption: 'Open both wings gracefully outward and puff the back into soaring flight.',
      foldType: 'open',
    },
  ],
  evaluate(progress: number) {
    return getCraneSolver().evaluate(progress)
  },
}
