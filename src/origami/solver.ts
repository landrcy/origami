import type { CreaseGuide, OrigamiMeshFrame, Vec2, Vec3 } from './types'

export type EdgeKind = 'border' | 'facet' | 'crease'

export interface CreaseSpec {
  /** Vertex index A */
  a: number
  /** Vertex index B */
  b: number
  /**
   * Returns the target dihedral angle in radians at continuous progress in [0, totalSteps].
   * +PI is a full valley fold (adjacent faces fold UP toward +Y);
   * -PI is a full mountain fold (adjacent faces fold DOWN toward -Y);
   * 0 is flat.
   */
  targetAngle: (progress: number) => number
  /** Optional: return guide type when this crease is actively folding at `progress` */
  activeGuide?: (progress: number) => 'valley' | 'mountain' | null
}

export interface CreasePatternSpec {
  /** Flat 2D sheet coordinates (x, z) in [-1, 1] x [-1, 1] */
  vertices: Vec2[]
  /** CCW triangle vertex indices (viewed from +Y so +Y is colored kami front) */
  faces: [number, number, number][]
  /** Scheduled fold creases */
  creases: CreaseSpec[]
  /** Optional global orientation / lift transform applied cleanly after physics solve */
  postTransform?: (pos: Vec3, progress: number) => Vec3
}

interface SolverEdge {
  u: number
  v: number
  restLen: number
  kind: EdgeKind
  /** Adjacent triangle 1 opposite vertex (where (u, v, opp1) is CCW) */
  opp1: number
  /** Adjacent triangle 2 opposite vertex (where (v, u, opp2) is CCW), or -1 for border */
  opp2: number
  crease?: CreaseSpec
}

interface SolvedFrame {
  positions: Float64Array // length = numVerts * 3
  guides: CreaseGuide[]
}

/**
 * Unified Crease-Pattern Origami Physics Solver (dynamic relaxation with axial springs
 * + exact momentum-conserving dihedral crease torques, inspired by Origami Simulator).
 *
 * Pre-simulates a deterministic, smooth trajectory along progress ∈ [0, totalSteps]
 * so scrubbing forward/backward or playing at any speed is instant 60 FPS and 100% connected.
 */
export class CreasePatternSolver {
  private readonly spec: CreasePatternSpec
  private readonly numVerts: number
  private readonly edges: SolverEdge[]
  private readonly uvs: Vec2[]
  private readonly frames: SolvedFrame[] = []
  private readonly samplesPerStep: number
  private readonly totalSteps: number

  constructor(spec: CreasePatternSpec, totalSteps: number, samplesPerStep = 14) {
    this.spec = spec
    this.numVerts = spec.vertices.length
    this.totalSteps = totalSteps
    this.samplesPerStep = samplesPerStep

    // Compute paper-space UVs in [0, 1] x [0, 1] from initial flat coordinates
    let minX = Infinity, maxX = -Infinity
    let minZ = Infinity, maxZ = -Infinity
    for (const [x, z] of spec.vertices) {
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (z < minZ) minZ = z
      if (z > maxZ) maxZ = z
    }
    const spanX = Math.max(maxX - minX, 1e-4)
    const spanZ = Math.max(maxZ - minZ, 1e-4)
    this.uvs = spec.vertices.map(([x, z]) => [(x - minX) / spanX, 1 - (z - minZ) / spanZ])

    this.edges = this.buildEdges()
    this.bakeTrajectory()
  }

  private buildEdges(): SolverEdge[] {
    const creaseLookup = new Map<string, CreaseSpec>()
    const edgeKey = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`)
    for (const c of this.spec.creases) {
      creaseLookup.set(edgeKey(c.a, c.b), c)
    }

    // Track directed half-edges from CCW triangles
    // If triangle is (i0, i1, i2), directed edges are i0->i1 (opp i2), i1->i2 (opp i0), i2->i0 (opp i1)
    const halfEdges = new Map<string, { u: number; v: number; opp: number }>()
    const edgeMap = new Map<string, SolverEdge>()

    const registerEdge = (u: number, v: number, opp: number) => {
      const revKey = `${v}_${u}`
      const rev = halfEdges.get(revKey)
      const ek = edgeKey(u, v)

      if (rev) {
        // Pair found! Standardize edge direction as rev.u -> rev.v (opp1 = rev.opp, opp2 = opp)
        const existing = edgeMap.get(ek)
        if (existing) {
          existing.opp2 = opp
          existing.kind = existing.crease ? 'crease' : 'facet'
        }
      } else {
        halfEdges.set(`${u}_${v}`, { u, v, opp })
        const [x1, z1] = this.spec.vertices[u]
        const [x2, z2] = this.spec.vertices[v]
        const restLen = Math.hypot(x2 - x1, z2 - z1)
        const crease = creaseLookup.get(ek)
        edgeMap.set(ek, {
          u,
          v,
          restLen,
          kind: 'border',
          opp1: opp,
          opp2: -1,
          crease,
        })
      }
    }

    for (const [i0, i1, i2] of this.spec.faces) {
      registerEdge(i0, i1, i2)
      registerEdge(i1, i2, i0)
      registerEdge(i2, i0, i1)
    }

    return Array.from(edgeMap.values())
  }

  private bakeTrajectory(): void {
    const N = this.numVerts
    const pos = new Float64Array(N * 3)
    const vel = new Float64Array(N * 3)
    const force = new Float64Array(N * 3)

    // Initialize flat sheet in XZ plane (y = 0)
    for (let i = 0; i < N; i++) {
      pos[i * 3] = this.spec.vertices[i][0]
      pos[i * 3 + 1] = 0
      pos[i * 3 + 2] = this.spec.vertices[i][1]
    }

    // Track continuous unwrapped dihedral angles per interior edge so folds > 90° never flip sign
    const prevAngles = new Float64Array(this.edges.length)

    const totalSamples = this.totalSteps * this.samplesPerStep
    // Adaptive timestep & stiffness so both simple 20-vertex bases and dense 120-vertex .fold models stay unconditionally stable
    const dt = N > 45 ? 0.01 : 0.013
    const kAxial = N > 45 ? 165.0 : 210.0
    const cAxial = 6.0
    const kCrease = 3.8
    const kFacet = 9.0
    const globalDamp = 0.89

    for (let s = 0; s <= totalSamples; s++) {
      const progress = s / this.samplesPerStep

      // Run relaxation substeps to bring sheet into smooth equilibrium at this progress
      const substeps = s === 0 ? 1 : N > 45 ? 75 : 60
      for (let iter = 0; iter < substeps; iter++) {
        force.fill(0)

        // 1. Axial inextensible paper spring forces + velocity damping
        for (let eIdx = 0; eIdx < this.edges.length; eIdx++) {
          const e = this.edges[eIdx]
          const iu = e.u * 3
          const iv = e.v * 3
          const dx = pos[iv] - pos[iu]
          const dy = pos[iv + 1] - pos[iu + 1]
          const dz = pos[iv + 2] - pos[iu + 2]
          const dist = Math.hypot(dx, dy, dz)
          if (dist < 1e-8) continue

          const invD = 1 / dist
          const ux = dx * invD
          const uy = dy * invD
          const uz = dz * invD

          const stretch = dist - e.restLen
          const dvx = vel[iv] - vel[iu]
          const dvy = vel[iv + 1] - vel[iu + 1]
          const dvz = vel[iv + 2] - vel[iu + 2]
          const relVel = dvx * ux + dvy * uy + dvz * uz

          const mag = kAxial * stretch + cAxial * relVel
          const fx = mag * ux
          const fy = mag * uy
          const fz = mag * uz

          force[iu] += fx
          force[iu + 1] += fy
          force[iu + 2] += fz
          force[iv] -= fx
          force[iv + 1] -= fy
          force[iv + 2] -= fz

          // 2. Dihedral crease & facet bending torques (exact momentum-conserving gradient)
          if (e.opp2 === -1) continue

          const target = e.crease ? e.crease.targetAngle(progress) : 0
          const kBend = e.crease ? kCrease : kFacet

          const i1 = e.opp1 * 3
          const i2 = e.opp2 * 3

          // Vectors from u to opp1 (p1) and u to opp2 (p2)
          const p1x = pos[i1] - pos[iu], p1y = pos[i1 + 1] - pos[iu + 1], p1z = pos[i1 + 2] - pos[iu + 2]
          const p2x = pos[i2] - pos[iu], p2y = pos[i2 + 1] - pos[iu + 1], p2z = pos[i2 + 2] - pos[iu + 2]

          // Triangle 1 normal: (v - u) x (opp1 - u) = d x p1 (points +Y when flat!)
          let n1x = dy * p1z - dz * p1y
          let n1y = dz * p1x - dx * p1z
          let n1z = dx * p1y - dy * p1x
          const lenN1 = Math.hypot(n1x, n1y, n1z)

          // Triangle 2 normal: (opp2 - u) x (v - u) = p2 x d (points +Y when flat!)
          let n2x = p2y * dz - p2z * dy
          let n2y = p2z * dx - p2x * dz
          let n2z = p2x * dy - p2y * dx
          const lenN2 = Math.hypot(n2x, n2y, n2z)

          if (lenN1 < 1e-7 || lenN2 < 1e-7) continue

          n1x /= lenN1; n1y /= lenN1; n1z /= lenN1
          n2x /= lenN2; n2y /= lenN2; n2z /= lenN2

          // Signed dihedral angle: positive when both opp1 and opp2 lift UP (+Y, valley fold!)
          // (n2 x n1) . e_hat > 0 for valley folds, matching ∂theta/∂opp1 = +n1/h1 and ∂theta/∂opp2 = +n2/h2
          const cx = n2y * n1z - n2z * n1y
          const cy = n2z * n1x - n2x * n1z
          const cz = n2x * n1y - n2y * n1x
          const sinA = cx * ux + cy * uy + cz * uz
          const cosA = Math.max(-1, Math.min(1, n1x * n2x + n1y * n2y + n1z * n2z))
          let theta = Math.atan2(sinA, cosA)

          // Unwrap angle smoothly near ±PI relative to previous iteration
          const prev = prevAngles[eIdx]
          while (theta - prev > Math.PI) theta -= 2 * Math.PI
          while (theta - prev < -Math.PI) theta += 2 * Math.PI
          prevAngles[eIdx] = theta

          const err = target - theta
          if (Math.abs(err) < 1e-5) continue

          // Heights of opp1 and opp2 perpendicular to edge (u, v)
          const h1 = lenN1 * invD
          const h2 = lenN2 * invD
          if (h1 < 1e-5 || h2 < 1e-5) continue

          // Exact Bridson/Ghassaei gradients of theta w.r.t. opp1, opp2, u, v
          // Moving opp1 along +n1 increases valley angle theta!
          const torque = kBend * err
          const g1 = torque / h1
          const g2 = torque / h2

          const f1x = g1 * n1x, f1y = g1 * n1y, f1z = g1 * n1z
          const f2x = g2 * n2x, f2y = g2 * n2y, f2z = g2 * n2z

          // Projections of p1 and p2 onto edge u->v to distribute reaction forces on u and v
          const proj1 = (p1x * ux + p1y * uy + p1z * uz) * invD
          const proj2 = (p2x * ux + p2y * uy + p2z * uz) * invD

          const fux = -(1 - proj1) * f1x - (1 - proj2) * f2x
          const fuy = -(1 - proj1) * f1y - (1 - proj2) * f2y
          const fuz = -(1 - proj1) * f1z - (1 - proj2) * f2z

          const fvx = -proj1 * f1x - proj2 * f2x
          const fvy = -proj1 * f1y - proj2 * f2y
          const fvz = -proj1 * f1z - proj2 * f2z

          force[i1] += f1x; force[i1 + 1] += f1y; force[i1 + 2] += f1z
          force[i2] += f2x; force[i2 + 1] += f2y; force[i2 + 2] += f2z
          force[iu] += fux; force[iu + 1] += fuy; force[iu + 2] += fuz
          force[iv] += fvx; force[iv + 1] += fvy; force[iv + 2] += fvz
        }

        // 3. Symplectic Euler integration with gentle velocity damping
        for (let i = 0; i < N * 3; i++) {
          vel[i] = (vel[i] + force[i] * dt) * globalDamp
          // Safety velocity clamp
          if (vel[i] > 4.0) vel[i] = 4.0
          else if (vel[i] < -4.0) vel[i] = -4.0
          pos[i] += vel[i] * dt
        }

        // Keep centroid anchored at origin (prevents whole-sheet drift)
        let cx = 0, cy = 0, cz = 0
        for (let i = 0; i < N; i++) {
          cx += pos[i * 3]
          cy += pos[i * 3 + 1]
          cz += pos[i * 3 + 2]
        }
        cx /= N; cy /= N; cz /= N
        for (let i = 0; i < N; i++) {
          pos[i * 3] -= cx
          pos[i * 3 + 1] -= cy
          pos[i * 3 + 2] -= cz
        }
      }

      // Snapshot solved positions & live vertex-anchored crease guides
      const snap = new Float64Array(pos)
      const guides: CreaseGuide[] = []
      for (const e of this.edges) {
        if (!e.crease?.activeGuide) continue
        const gType = e.crease.activeGuide(progress)
        if (!gType) continue
        const iu = e.u * 3
        const iv = e.v * 3
        guides.push({
          from: [snap[iu], snap[iu + 1] + 0.008, snap[iu + 2]],
          to: [snap[iv], snap[iv + 1] + 0.008, snap[iv + 2]],
          type: gType,
        })
      }

      this.frames.push({ positions: snap, guides })
    }
  }

  /** Evaluate the smooth 3D mesh frame at any continuous progress in [0, totalSteps] */
  evaluate(progress: number): OrigamiMeshFrame {
    const clamped = Math.max(0, Math.min(progress, this.totalSteps))
    const exactIdx = clamped * this.samplesPerStep
    const i0 = Math.min(Math.floor(exactIdx), this.frames.length - 1)
    const i1 = Math.min(i0 + 1, this.frames.length - 1)
    const frac = exactIdx - i0

    const f0 = this.frames[i0].positions
    const f1 = this.frames[i1].positions
    const N = this.numVerts

    // Interpolate solved vertex positions & apply optional postTransform
    const verts: Vec3[] = new Array(N)
    const xform = this.spec.postTransform
    for (let i = 0; i < N; i++) {
      const k = i * 3
      const p: Vec3 = [
        f0[k] + (f1[k] - f0[k]) * frac,
        f0[k + 1] + (f1[k + 1] - f0[k + 1]) * frac,
        f0[k + 2] + (f1[k + 2] - f0[k + 2]) * frac,
      ]
      verts[i] = xform ? xform(p, clamped) : p
    }

    // Build non-indexed flat-shaded triangle arrays
    const faces = this.spec.faces
    const positions = new Float32Array(faces.length * 9)
    const uvs = new Float32Array(faces.length * 6)

    let pIdx = 0
    let uIdx = 0
    for (let f = 0; f < faces.length; f++) {
      const [a, b, c] = faces[f]
      const pa = verts[a], pb = verts[b], pc = verts[c]
      const ua = this.uvs[a], ub = this.uvs[b], uc = this.uvs[c]

      positions[pIdx++] = pa[0]; positions[pIdx++] = pa[1]; positions[pIdx++] = pa[2]
      positions[pIdx++] = pb[0]; positions[pIdx++] = pb[1]; positions[pIdx++] = pb[2]
      positions[pIdx++] = pc[0]; positions[pIdx++] = pc[1]; positions[pIdx++] = pc[2]

      uvs[uIdx++] = ua[0]; uvs[uIdx++] = ua[1]
      uvs[uIdx++] = ub[0]; uvs[uIdx++] = ub[1]
      uvs[uIdx++] = uc[0]; uvs[uIdx++] = uc[1]
    }

    // Transform active crease guides cleanly using the exact same postTransform
    const rawGuides = this.frames[i0].guides
    const guides: CreaseGuide[] = xform
      ? rawGuides.map((g) => ({
          ...g,
          from: xform(g.from, clamped),
          to: xform(g.to, clamped),
        }))
      : rawGuides

    return { positions, uvs, guides }
  }
}
