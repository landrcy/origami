import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Compass,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Upload,
} from 'lucide-react'
import { OrigamiStage } from './components/OrigamiStage'
import { parseFoldFile, STARTER_MODELS } from './origami/models'
import { KAMI_SWATCHES } from './origami/types'
import type { OrigamiModel } from './origami/types'

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2, 3] as const
type PlayMode = 'continuous' | 'step'

export default function App() {
  const [models, setModels] = useState<OrigamiModel[]>(STARTER_MODELS)
  const [activeModelId, setActiveModelId] = useState<string>(STARTER_MODELS[0].id)
  const [paperColor, setPaperColor] = useState<string>(STARTER_MODELS[0].defaultColor)
  const [showGuides, setShowGuides] = useState<boolean>(true)
  const [menuOpen, setMenuOpen] = useState<boolean>(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [hasInteracted, setHasInteracted] = useState<boolean>(false)
  const [resetCamTrigger, setResetCamTrigger] = useState<number>(0)

  // Playback state
  const [progress, setProgress] = useState<number>(0)
  const [isPlaying, setIsPlaying] = useState<boolean>(false)
  const [playMode, setPlayMode] = useState<PlayMode>('continuous')
  const [speedIndex, setSpeedIndex] = useState<number>(2) // 1x default
  const speed = SPEED_OPTIONS[speedIndex]

  // Target progress for smooth single-step transitions (Prev / Next / Step mode)
  const targetProgressRef = useRef<number | null>(null)
  const progressRef = useRef<number>(0)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  const model = models.find((m) => m.id === activeModelId) ?? models[0]
  const totalSteps = model.steps.length

  // Keep ref in sync with state
  progressRef.current = progress

  // Close model menu on outside click
  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [menuOpen])

  // Switch active model cleanly
  const handleSelectModel = useCallback((next: OrigamiModel) => {
    setActiveModelId(next.id)
    setPaperColor(next.defaultColor)
    setProgress(0)
    progressRef.current = 0
    targetProgressRef.current = null
    setIsPlaying(false)
    setMenuOpen(false)
    setImportError(null)
    setResetCamTrigger((n) => n + 1)
  }, [])

  // Handle .fold file upload
  const handleFoldUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return
      try {
        const text = await file.text()
        const imported = parseFoldFile(text, file.name)
        setModels((prev) => [...prev, imported])
        handleSelectModel(imported)
      } catch (err) {
        setImportError(err instanceof Error ? err.message : 'Could not parse .fold file.')
      } finally {
        e.target.value = ''
      }
    },
    [handleSelectModel],
  )

  // Animation loop for continuous play and smooth step-by-step transitions
  useEffect(() => {
    if (!isPlaying && targetProgressRef.current === null) return

    let rafId = 0
    let lastTime = performance.now()
    // Base speed: ~0.72 steps per second at 1x so each fold feels unhurried and crisp
    const baseRate = 0.72

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05)
      lastTime = now
      const stepDelta = dt * baseRate * speed

      if (targetProgressRef.current !== null) {
        const target = targetProgressRef.current
        const curr = progressRef.current
        const diff = target - curr
        if (Math.abs(diff) <= stepDelta) {
          progressRef.current = target
          setProgress(target)
          targetProgressRef.current = null
          setIsPlaying(false)
          return
        } else {
          const next = curr + Math.sign(diff) * stepDelta
          progressRef.current = next
          setProgress(next)
        }
      } else if (isPlaying) {
        const next = progressRef.current + stepDelta
        if (next >= totalSteps) {
          progressRef.current = totalSteps
          setProgress(totalSteps)
          setIsPlaying(false)
          return
        }
        progressRef.current = next
        setProgress(next)
      }

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [isPlaying, speed, totalSteps])

  // Actions
  const handlePlayPause = useCallback(() => {
    if (isPlaying) {
      setIsPlaying(false)
      targetProgressRef.current = null
      return
    }
    if (playMode === 'step') {
      const curr = progressRef.current
      if (curr >= totalSteps - 0.001) {
        progressRef.current = 0
        setProgress(0)
        targetProgressRef.current = 1
      } else {
        targetProgressRef.current = Math.min(Math.floor(curr + 0.001) + 1, totalSteps)
      }
      setIsPlaying(true)
    } else {
      if (progressRef.current >= totalSteps - 0.001) {
        progressRef.current = 0
        setProgress(0)
      }
      targetProgressRef.current = null
      setIsPlaying(true)
    }
  }, [isPlaying, playMode, totalSteps])

  const handleStepNext = useCallback(() => {
    const curr = progressRef.current
    if (curr >= totalSteps - 0.001) return
    const nextStep = Math.min(Math.floor(curr + 0.001) + 1, totalSteps)
    targetProgressRef.current = nextStep
    setIsPlaying(true)
  }, [totalSteps])

  const handleStepPrev = useCallback(() => {
    const curr = progressRef.current
    if (curr <= 0.001) return
    const prevStep = Math.max(Math.ceil(curr - 0.001) - 1, 0)
    targetProgressRef.current = prevStep
    setIsPlaying(true)
  }, [])

  const handleResetFold = useCallback(() => {
    setIsPlaying(false)
    targetProgressRef.current = null
    progressRef.current = 0
    setProgress(0)
  }, [])

  const handleScrub = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value)
    setIsPlaying(false)
    targetProgressRef.current = null
    progressRef.current = val
    setProgress(val)
  }, [])

  const handleCycleSpeed = useCallback(() => {
    setSpeedIndex((i) => (i + 1) % SPEED_OPTIONS.length)
  }, [])

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.code === 'Space') {
        e.preventDefault()
        handlePlayPause()
      } else if (e.code === 'ArrowRight') {
        e.preventDefault()
        handleStepNext()
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault()
        handleStepPrev()
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetFold()
      } else if (e.key === 'g' || e.key === 'G') {
        setShowGuides((v) => !v)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handlePlayPause, handleStepNext, handleStepPrev, handleResetFold])

  // Determine current step caption
  const isComplete = progress >= totalSteps - 0.005
  const isFlat = progress <= 0.005
  const currentStepIdx = Math.min(Math.floor(progress), totalSteps - 1)
  const currentStep = model.steps[currentStepIdx]
  const displayStepNum = isComplete ? totalSteps : currentStepIdx + 1

  const scrubberPercent = totalSteps > 0 ? (progress / totalSteps) * 100 : 0

  return (
    <main className="studio-shell">
      {/* Full-bleed interactive 3D studio */}
      <OrigamiStage
        model={model}
        progress={progress}
        paperColor={paperColor}
        showGuides={showGuides}
        resetCameraTrigger={resetCamTrigger}
        onFirstInteract={() => setHasInteracted(true)}
      />

      {/* Top HUD */}
      <header className="top-bar">
        <div className="brand-cluster" ref={menuRef}>
          <div className="brand-header">
            <h1 className="brand-title">ORIGAMI</h1>
            <span className="brand-jp">折り紙</span>
          </div>

          <button
            id="model-selector-btn"
            type="button"
            className="model-trigger"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-haspopup="listbox"
          >
            <span
              className="model-swatch-dot"
              style={{ backgroundColor: paperColor }}
            />
            <span className="model-trigger-text">
              <span className="model-trigger-name">{model.name}</span>
              <span className="model-trigger-meta">
                {model.japaneseName} · {totalSteps} steps
              </span>
            </span>
            <ChevronDown size={16} className={`chevron ${menuOpen ? 'open' : ''}`} />
          </button>

          {menuOpen && (
            <div className="model-menu" role="listbox" aria-label="Choose an origami model">
              {models.map((m) => (
                <button
                  key={m.id}
                  id={`model-option-${m.id}`}
                  type="button"
                  role="option"
                  aria-selected={m.id === model.id}
                  className={`model-option ${m.id === model.id ? 'active' : ''}`}
                  onClick={() => handleSelectModel(m)}
                >
                  <span className="model-option-left">
                    <span
                      className="model-swatch-dot"
                      style={{ backgroundColor: m.defaultColor }}
                    />
                    <span>
                      <div className="model-option-title">{m.name}</div>
                      <div className="model-option-jp">{m.japaneseName}</div>
                    </span>
                  </span>
                  <span className="model-option-badge">{m.steps.length} steps</span>
                </button>
              ))}

              <div className="menu-divider" />

              <button
                id="import-fold-btn"
                type="button"
                className="import-fold-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} />
                <span>Import .fold / .svg</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".fold,.svg,.json"
                onChange={handleFoldUpload}
                style={{ display: 'none' }}
              />
              {importError && <p className="import-error">{importError}</p>}
            </div>
          )}
        </div>

        {/* Right utility controls: Kami paper color picker, Guides toggle, Reset Camera */}
        <div className="utility-cluster">
          <div className="pill-surface" aria-label="Kami paper color">
            {KAMI_SWATCHES.map((swatch) => (
              <button
                key={swatch.hex}
                id={`swatch-${swatch.name.toLowerCase()}`}
                type="button"
                title={`${swatch.name} (${swatch.japanese})`}
                aria-label={`${swatch.name} paper`}
                className={`swatch-btn ${paperColor.toLowerCase() === swatch.hex.toLowerCase() ? 'active' : ''}`}
                style={{ backgroundColor: swatch.hex }}
                onClick={() => setPaperColor(swatch.hex)}
              />
            ))}
            <label className="custom-color-wrap" title="Custom kami paper color">
              <input
                id="custom-color-picker"
                type="color"
                className="custom-color-input"
                value={paperColor}
                onChange={(e) => setPaperColor(e.target.value)}
                aria-label="Pick custom paper color"
              />
            </label>
          </div>

          <button
            id="toggle-guides-btn"
            type="button"
            className={`icon-pill-btn ${showGuides ? 'active' : ''}`}
            onClick={() => setShowGuides((v) => !v)}
            title="Toggle crease guides and captions (G)"
          >
            {showGuides ? <Eye size={15} /> : <EyeOff size={15} />}
            <span>Guides</span>
          </button>

          <button
            id="reset-camera-btn"
            type="button"
            className="icon-pill-btn"
            onClick={() => setResetCamTrigger((n) => n + 1)}
            title="Reset camera angle"
          >
            <Compass size={15} />
            <span>Reset View</span>
          </button>
        </div>
      </header>

      {/* Subtle camera interaction hint */}
      <div className={`orbit-hint ${hasInteracted ? 'hidden' : ''}`}>
        Drag to orbit · Right-drag to pan · Scroll to zoom
      </div>

      {/* Bottom floating dock: Step caption + Scrubber + Playback controls */}
      <section className="bottom-dock" aria-label="Folding playback controls">
        {showGuides && (
          <div className="step-caption" aria-live="polite">
            <div className="step-caption-eyebrow">
              <span className="step-counter">
                {isFlat
                  ? `0 / ${totalSteps}`
                  : isComplete
                    ? `${totalSteps} / ${totalSteps}`
                    : `${displayStepNum} / ${totalSteps}`}
              </span>
              <span>·</span>
              <span className="step-title-inline">
                {isFlat
                  ? 'Flat Kami Sheet'
                  : isComplete
                    ? `${model.name} Complete`
                    : currentStep.title}
              </span>
            </div>
            <p className="step-caption-text">
              {isFlat
                ? model.description
                : isComplete
                  ? 'Orbit around to inspect the folded creases, or press play to fold again.'
                  : currentStep.caption}
            </p>
          </div>
        )}

        <div className="control-bar">
          {/* Interactive timeline scrubber with step tick marks */}
          <div className="scrubber-wrap">
            <div className="scrubber-track-container">
              <div className="scrubber-ticks" aria-hidden="true">
                {Array.from({ length: totalSteps + 1 }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`scrubber-tick ${progress >= idx - 0.02 ? 'passed' : ''}`}
                  />
                ))}
              </div>
              <input
                id="fold-scrubber"
                type="range"
                min={0}
                max={totalSteps}
                step={0.005}
                value={progress}
                onChange={handleScrub}
                className="scrubber-range"
                aria-label="Fold progress timeline"
                style={{
                  background: `linear-gradient(to right, rgba(36,31,26,0.58) 0%, rgba(36,31,26,0.58) ${scrubberPercent}%, rgba(36,31,26,0.12) ${scrubberPercent}%, rgba(36,31,26,0.12) 100%)`,
                }}
              />
            </div>
          </div>

          <div className="controls-row">
            {/* Continuous vs Step-by-step mode */}
            <div className="mode-toggle" role="group" aria-label="Animation mode">
              <button
                id="mode-continuous-btn"
                type="button"
                className={`mode-btn ${playMode === 'continuous' ? 'active' : ''}`}
                onClick={() => setPlayMode('continuous')}
              >
                All at once
              </button>
              <button
                id="mode-step-btn"
                type="button"
                className={`mode-btn ${playMode === 'step' ? 'active' : ''}`}
                onClick={() => setPlayMode('step')}
              >
                Step by step
              </button>
            </div>

            {/* Playback transport */}
            <div className="transport-group">
              <button
                id="reset-fold-btn"
                type="button"
                className="ctrl-btn"
                onClick={handleResetFold}
                disabled={progress <= 0.001}
                title="Unfold to flat sheet (R)"
                aria-label="Reset to flat sheet"
              >
                <RotateCcw size={16} />
              </button>

              <button
                id="prev-step-btn"
                type="button"
                className="ctrl-btn"
                onClick={handleStepPrev}
                disabled={progress <= 0.001}
                title="Previous step (Left Arrow)"
                aria-label="Previous step"
              >
                <SkipBack size={17} />
              </button>

              <button
                id="play-pause-btn"
                type="button"
                className="play-btn"
                onClick={handlePlayPause}
                title={isPlaying ? 'Pause (Space)' : 'Play fold animation (Space)'}
                aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
              >
                {isPlaying ? (
                  <Pause size={18} fill="currentColor" />
                ) : (
                  <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />
                )}
              </button>

              <button
                id="next-step-btn"
                type="button"
                className="ctrl-btn"
                onClick={handleStepNext}
                disabled={progress >= totalSteps - 0.001}
                title="Next step (Right Arrow)"
                aria-label="Next step"
              >
                <SkipForward size={17} />
              </button>
            </div>

            {/* Speed control */}
            <div className="speed-group">
              <span className="speed-label">Speed</span>
              <button
                id="speed-cycle-btn"
                type="button"
                className="speed-btn"
                onClick={handleCycleSpeed}
                title="Click to adjust fold animation speed"
                aria-label={`Animation speed ${speed}x`}
              >
                {speed}×
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
