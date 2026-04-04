// ─── Geometry ────────────────────────────────────────────────────────────────

export interface Wall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * A portal (entry or exit) on the boundary of the space.
 *
 * `nx` / `ny` is the **outward** normal — the direction pointing
 * *outside* the bounded space from this portal.
 *
 * Consequences:
 *   - Entry spawn velocity = (-nx, -ny) * speed  (inward direction)
 *   - Exit detection: particle crosses the portal plane in the (+nx, +ny) direction
 */
export interface Portal {
  x: number;
  y: number;
  width: number;
  nx: number;
  ny: number;
  label?: string;
}

// ─── Particle ─────────────────────────────────────────────────────────────────

export type ParticlePhase = 'enter' | 'wander' | 'exit' | 'done';

export interface TrailPoint {
  x: number;
  y: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: ParticlePhase;

  /** Frames elapsed in the wander phase */
  wanderFrames: number;
  /** Target wander duration in frames */
  wanderTarget: number;

  /** Frames until next random direction change */
  turnFrames: number;

  /** Portal this particle was spawned from */
  entryPortal: Portal;
  /** Chosen exit portal (assigned on transition to exit phase) */
  exitPortal: Portal | null;

  /** Recent positions, capped at FlowConfig.trailLength */
  trail: TrailPoint[];

  /** Countdown frames before respawning after done phase */
  resetTimer: number;

  /** Consecutive frames the particle stayed near its anchor position */
  stuckFrames: number;
  /** Reference position for stuck detection — updated when the particle moves far enough */
  anchorX: number;
  anchorY: number;
}

// ─── Config ───────────────────────────────────────────────────────────────────

/**
 * Derived spatial config — passed to space.ts and renderer.
 * Built from FlowConfig by `buildSpaceConfig` in space.ts.
 */
export interface SpaceConfig {
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  walls: Wall[];
  entries: Portal[];
  exits: Portal[];
}

/** Full configuration contract for the particle flow simulation. */
export interface FlowConfig {
  // ── Space ────────────────────────────────────────────────────────────────
  spaceWidth: number;
  spaceHeight: number;
  /** Left margin from canvas edge to space origin */
  offsetX: number;
  /** Top margin from canvas edge to space origin */
  offsetY: number;
  /** Internal wall segments (line segments in space coordinates) */
  walls: Wall[];
  entries: Portal[];
  exits: Portal[];

  // ── Particles ────────────────────────────────────────────────────────────
  numParticles: number;
  speedMin: number;
  speedMax: number;
  particleRadius: number;

  // ── Wander phase ─────────────────────────────────────────────────────────
  /** Minimum wander duration in seconds (converted to frames at 60 fps) */
  wanderMin: number;
  /** Maximum wander duration in seconds */
  wanderMax: number;
  /** Minimum frames between random direction changes */
  turnIntervalMin: number;
  /** Maximum frames between random direction changes */
  turnIntervalMax: number;

  // ── Trail ────────────────────────────────────────────────────────────────
  trailLength: number;
  showTrail: boolean;
  trailOpacity: number;

  // ── Spawn / lifecycle ────────────────────────────────────────────────────
  /** Frames between spawning successive particles */
  spawnInterval: number;
  /** Frames a particle waits in the done phase before respawning */
  resetDelay: number;

  // ── Rendering ────────────────────────────────────────────────────────────
  backgroundColor: string;
  strokeColor: string;
  particleColor: string;
  showLabels: boolean;

  // ── Export ───────────────────────────────────────────────────────────────
  fps: number;
  /** GIF loop duration in seconds */
  loopDuration: number;

  // ── Behaviour ────────────────────────────────────────────────────────────
  /** Whether entry portals can also serve as exits */
  entryAllowsExit: boolean;
  /** Extra clearance (px) around internal walls — particles bounce at this distance */
  wallMargin: number;
  /**
   * How strongly wander-phase direction changes are biased toward exit portals.
   * 0 = fully random (Brownian), 1 = always toward exit. Recommended: 0.3–0.5.
   */
  flowBias: number;

  // ── Flow field ────────────────────────────────────────────────────────────
  /** Flow field grid resolution (cells per row/column). Lower = smoother. Default 20. */
  fieldResolution?: number;
  /** Angular noise added to each cell's base direction (radians). 0 = straight to exit, 1.2 = strong curve. Default 0.62. */
  fieldNoiseStrength?: number;
  /** Per-particle random perturbation: each frame, a random offset up to this fraction of speed (uniform in a disk). Default 0.14. */
  particleNoiseStrength?: number;
  /** When true, draw a semi-transparent arrow per grid cell showing the flow direction. Default false. */
  showFlowField?: boolean;
}

// ─── Public controls ──────────────────────────────────────────────────────────

export interface FlowControls {
  pause(): void;
  resume(): void;
  reset(): void;
  exportGif(): Promise<Blob>;
}
