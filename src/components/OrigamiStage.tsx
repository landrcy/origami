import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { buildThickPaperData } from '../origami/thickPaper'
import type { OrigamiModel } from '../origami/types'

interface OrigamiStageProps {
  model: OrigamiModel
  progress: number
  paperColor: string
  showGuides: boolean
  resetCameraTrigger: number
  onFirstInteract?: () => void
}

/** Generate a subtle procedural kami paper fiber bump texture */
function createPaperGrainTexture(): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, size, size)

  const imgData = ctx.getImageData(0, 0, size, size)
  const data = imgData.data
  let seed = 1337
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }

  for (let i = 0; i < data.length; i += 4) {
    const n = 128 + (rand() - 0.5) * 24
    data[i] = n
    data[i + 1] = n
    data[i + 2] = n
    data[i + 3] = 255
  }
  ctx.putImageData(imgData, 0, 0)

  ctx.lineWidth = 0.7
  for (let i = 0; i < 140; i++) {
    const x = rand() * size
    const y = rand() * size
    const len = 8 + rand() * 18
    const ang = rand() * Math.PI * 2
    const shade = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(40,35,30,0.06)'
    ctx.strokeStyle = shade
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len)
    ctx.stroke()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2.5, 2.5)
  return tex
}

const DEFAULT_CAM_POS = new THREE.Vector3(0.0, 3.05, 3.65)
const DEFAULT_CAM_TARGET = new THREE.Vector3(0.0, 0.0, 0.18)

export function OrigamiStage({
  model,
  progress,
  paperColor,
  showGuides,
  resetCameraTrigger,
  onFirstInteract,
}: OrigamiStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const sceneRefs = useRef<{
    frontGeo: THREE.BufferGeometry
    backGeo: THREE.BufferGeometry
    sideGeo: THREE.BufferGeometry
    outlineGeo: THREE.BufferGeometry
    frontMat: THREE.MeshStandardMaterial
    guidesGroup: THREE.Group
    camera: THREE.PerspectiveCamera
    controls: OrbitControls
    resetAnim: { active: boolean; startPos: THREE.Vector3; startTarget: THREE.Vector3; t: number }
  } | null>(null)
  const interactedRef = useRef(false)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const scene = new THREE.Scene()

    const camera = new THREE.PerspectiveCamera(
      36,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      50,
    )
    camera.position.copy(DEFAULT_CAM_POS)

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(container.clientWidth, container.clientHeight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.04
    container.appendChild(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(DEFAULT_CAM_TARGET)
    controls.enableDamping = true
    controls.dampingFactor = 0.065
    controls.enablePan = true
    controls.screenSpacePanning = true
    controls.minDistance = 1.35
    controls.maxDistance = 7.2
    controls.maxPolarAngle = Math.PI * 0.88
    controls.rotateSpeed = 0.78
    controls.zoomSpeed = 0.85
    controls.panSpeed = 0.75

    const handleControlStart = () => {
      if (!interactedRef.current) {
        interactedRef.current = true
        onFirstInteract?.()
      }
      if (sceneRefs.current) {
        sceneRefs.current.resetAnim.active = false
      }
    }
    controls.addEventListener('start', handleControlStart)

    // Warm gallery studio lighting
    const hemi = new THREE.HemisphereLight('#FFFDF8', '#DDD2BE', 1.08)
    scene.add(hemi)

    const keyLight = new THREE.DirectionalLight('#FFFBF0', 1.38)
    keyLight.position.set(3.2, 5.8, 3.6)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.width = 2048
    keyLight.shadow.mapSize.height = 2048
    keyLight.shadow.camera.near = 1
    keyLight.shadow.camera.far = 16
    const d = 2.6
    keyLight.shadow.camera.left = -d
    keyLight.shadow.camera.right = d
    keyLight.shadow.camera.top = d
    keyLight.shadow.camera.bottom = -d
    keyLight.shadow.bias = -0.0005
    keyLight.shadow.radius = 4.5
    scene.add(keyLight)

    const fillLight = new THREE.DirectionalLight('#F3ECE0', 0.5)
    fillLight.position.set(-4.0, 2.8, -2.5)
    scene.add(fillLight)

    const rimLight = new THREE.DirectionalLight('#FFFFFF', 0.32)
    rimLight.position.set(0.2, 2.2, -4.8)
    scene.add(rimLight)

    // Soft studio shadow floor
    const shadowFloorGeo = new THREE.PlaneGeometry(14, 14)
    const shadowFloorMat = new THREE.ShadowMaterial({
      color: new THREE.Color('#4B3D2E'),
      opacity: 0.13,
    })
    const shadowFloor = new THREE.Mesh(shadowFloorGeo, shadowFloorMat)
    shadowFloor.rotation.x = -Math.PI / 2
    shadowFloor.position.y = -0.38
    shadowFloor.receiveShadow = true
    scene.add(shadowFloor)

    const paperGrain = createPaperGrainTexture()

    // Separate solid-thickness geometries: colored front, off-white back, paper-pulp rim, minimalist outline
    const frontGeo = new THREE.BufferGeometry()
    const backGeo = new THREE.BufferGeometry()
    const sideGeo = new THREE.BufferGeometry()
    const outlineGeo = new THREE.BufferGeometry()

    const frontMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(paperColor),
      roughness: 0.78,
      metalness: 0.01,
      side: THREE.FrontSide,
      flatShading: true,
      bumpMap: paperGrain,
      bumpScale: 0.006,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    })

    const backMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FAF6EE'),
      roughness: 0.85,
      metalness: 0.0,
      side: THREE.FrontSide, // backGeo is already wound outward!
      flatShading: true,
      bumpMap: paperGrain,
      bumpScale: 0.005,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    })

    const sideMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#EDE6D8'),
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
      flatShading: true,
    })

    // Minimalist warm charcoal-ink paper outline
    const outlineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#2B251F'),
      transparent: true,
      opacity: 0.36,
    })

    const frontMesh = new THREE.Mesh(frontGeo, frontMat)
    frontMesh.castShadow = true
    frontMesh.receiveShadow = true

    const backMesh = new THREE.Mesh(backGeo, backMat)
    backMesh.castShadow = true
    backMesh.receiveShadow = true

    const sideMesh = new THREE.Mesh(sideGeo, sideMat)
    sideMesh.castShadow = false
    sideMesh.receiveShadow = true

    const outlineLines = new THREE.LineSegments(outlineGeo, outlineMat)

    const paperGroup = new THREE.Group()
    paperGroup.add(frontMesh, backMesh, sideMesh, outlineLines)
    scene.add(paperGroup)

    const guidesGroup = new THREE.Group()
    scene.add(guidesGroup)

    const resetAnim = {
      active: false,
      startPos: new THREE.Vector3(),
      startTarget: new THREE.Vector3(),
      t: 0,
    }

    sceneRefs.current = {
      frontGeo,
      backGeo,
      sideGeo,
      outlineGeo,
      frontMat,
      guidesGroup,
      camera,
      controls,
      resetAnim,
    }

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return
      const w = container.clientWidth
      const h = Math.max(container.clientHeight, 1)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    })
    resizeObserver.observe(container)

    let rafId = 0
    const clock = new THREE.Clock()

    const animate = () => {
      rafId = requestAnimationFrame(animate)
      const dt = Math.min(clock.getDelta(), 0.05)

      if (resetAnim.active) {
        resetAnim.t = Math.min(resetAnim.t + dt * 2.8, 1)
        const ease = 1 - Math.pow(1 - resetAnim.t, 3)
        camera.position.lerpVectors(resetAnim.startPos, DEFAULT_CAM_POS, ease)
        controls.target.lerpVectors(resetAnim.startTarget, DEFAULT_CAM_TARGET, ease)
        if (resetAnim.t >= 1) resetAnim.active = false
      }

      controls.update()
      renderer.render(scene, camera)
    }
    animate()

    return () => {
      cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      controls.removeEventListener('start', handleControlStart)
      controls.dispose()
      frontGeo.dispose()
      backGeo.dispose()
      sideGeo.dispose()
      outlineGeo.dispose()
      frontMat.dispose()
      backMat.dispose()
      sideMat.dispose()
      outlineMat.dispose()
      paperGrain.dispose()
      shadowFloorGeo.dispose()
      shadowFloorMat.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
      sceneRefs.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (sceneRefs.current) {
      sceneRefs.current.frontMat.color.set(paperColor)
    }
  }, [paperColor])

  useEffect(() => {
    if (resetCameraTrigger === 0 || !sceneRefs.current) return
    const { camera, controls, resetAnim } = sceneRefs.current
    resetAnim.startPos.copy(camera.position)
    resetAnim.startTarget.copy(controls.target)
    resetAnim.t = 0
    resetAnim.active = true
  }, [resetCameraTrigger])

  useEffect(() => {
    const refs = sceneRefs.current
    if (!refs) return

    const frame = model.evaluate(progress)
    const thick = buildThickPaperData(frame, 0.003)
    const { frontGeo, backGeo, sideGeo, outlineGeo, guidesGroup } = refs

    frontGeo.setAttribute('position', new THREE.BufferAttribute(thick.frontPositions, 3))
    frontGeo.setAttribute('uv', new THREE.BufferAttribute(thick.frontUvs, 2))
    frontGeo.computeVertexNormals()
    frontGeo.computeBoundingSphere()

    backGeo.setAttribute('position', new THREE.BufferAttribute(thick.backPositions, 3))
    backGeo.setAttribute('uv', new THREE.BufferAttribute(thick.backUvs, 2))
    backGeo.computeVertexNormals()
    backGeo.computeBoundingSphere()

    sideGeo.setAttribute('position', new THREE.BufferAttribute(thick.sidePositions, 3))
    sideGeo.computeVertexNormals()
    sideGeo.computeBoundingSphere()

    outlineGeo.setAttribute('position', new THREE.BufferAttribute(thick.outlinePositions, 3))
    outlineGeo.computeBoundingSphere()

    while (guidesGroup.children.length > 0) {
      const child = guidesGroup.children[0] as THREE.Line
      guidesGroup.remove(child)
      child.geometry.dispose()
      ;(child.material as THREE.Material).dispose()
    }

    if (showGuides && frame.guides.length > 0) {
      for (const guide of frame.guides) {
        const pts = [
          new THREE.Vector3(guide.from[0], guide.from[1], guide.from[2]),
          new THREE.Vector3(guide.to[0], guide.to[1], guide.to[2]),
        ]
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts)
        const lineMat = new THREE.LineDashedMaterial({
          color: guide.type === 'valley' ? '#2A4B7C' : '#3E362E',
          dashSize: guide.type === 'valley' ? 0.055 : 0.11,
          gapSize: guide.type === 'valley' ? 0.038 : 0.045,
          transparent: true,
          opacity: 0.72,
          depthTest: true,
        })
        const line = new THREE.Line(lineGeo, lineMat)
        line.computeLineDistances()
        guidesGroup.add(line)
      }
    }
  }, [model, progress, showGuides])

  return (
    <div
      ref={containerRef}
      id="origami-stage"
      className="origami-stage"
      aria-label={`Interactive 3D origami canvas showing ${model.name}`}
    />
  )
}
