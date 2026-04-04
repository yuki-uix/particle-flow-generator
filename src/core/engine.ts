import type { FlowConfig, Particle, Portal, SpaceConfig } from './types';
import { buildSpaceConfig } from './space';
import { spawnParticle, updateParticle } from './particle';
import { buildFlowField, type FlowField } from './flowField';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Called after each logical tick with the current particle snapshot. */
export type TickCallback = (
  particles: ReadonlyArray<Particle>,
  space: SpaceConfig,
) => void;

// ─── Engine ───────────────────────────────────────────────────────────────────

/**
 * Manages the particle pool, RAF loop, and spawn pacing.
 *
 * **Frame-step strategy**: one logical frame per RAF callback — no
 * delta-time compensation.  Visual motion speed may vary slightly on
 * high-refresh-rate monitors, but behaviour is simple and deterministic.
 * Post-MVP: replace with a fixed-timestep accumulator if needed.
 *
 * **Decoupling**: Engine has zero knowledge of Canvas or React.
 * The caller supplies a `TickCallback` in `start()` to receive the
 * particle snapshot each frame and drive rendering.
 */
export class Engine {
  private cfg: FlowConfig;
  private space: SpaceConfig;
  private particles: Particle[];
  private flowField: FlowField;

  /**
   * Countdown to next spawn.  Initialised to 1 so the first particle
   * appears on frame 1 rather than after the first full interval.
   */
  private spawnCounter: number;

  private running: boolean;
  private rafId: number | null;
  private onTick: TickCallback | null;

  constructor(cfg: FlowConfig) {
    this.cfg = cfg;
    this.space = buildSpaceConfig(cfg);
    this.flowField = this._buildField(cfg, this.space);
    this.particles = [];
    this.spawnCounter = 1;
    this.running = false;
    this.rafId = null;
    this.onTick = null;
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /**
   * Start the RAF loop.  Idempotent — safe to call while already running.
   * Optionally register (or replace) the tick callback.
   */
  start(onTick?: TickCallback): void {
    if (onTick !== undefined) this.onTick = onTick;
    if (this.running) return;
    this.running = true;
    this._loop();
  }

  /**
   * Pause the loop.  Particle state is preserved; call `start()` to resume.
   */
  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /**
   * Clear all particles and the spawn counter, then restart if the loop
   * was already running.
   */
  reset(): void {
    const wasRunning = this.running;
    this.stop();
    this.particles = [];
    this.spawnCounter = 1;
    if (wasRunning) this.start();
  }

  /**
   * Apply a new FlowConfig.  Takes effect from the very next tick.
   *
   * If `numParticles` decreased, the pool is trimmed immediately.
   * If it increased, new particles are spawned gradually via `spawnInterval`.
   *
   * Note: calling `reset()` after `updateConfig` gives a clean restart
   * with the new parameters.
   */
  updateConfig(cfg: FlowConfig): void {
    this.cfg = cfg;
    this.space = buildSpaceConfig(cfg);
    this.flowField = this._buildField(cfg, this.space);
    if (this.particles.length > cfg.numParticles) {
      this.particles = this.particles.slice(0, cfg.numParticles);
    }
  }

  /**
   * Advance one logical frame.
   *
   * Exposed as a public method so test harnesses can drive the engine
   * without a browser RAF environment.
   */
  tick(): void {
    const { cfg, space } = this;

    // ── Spawn ────────────────────────────────────────────────────────────────
    if (this.particles.length < cfg.numParticles) {
      this.spawnCounter--;
      if (this.spawnCounter <= 0) {
        const portal = this._pickEntryPortal();
        if (portal) {
          this.particles.push(spawnParticle(portal, cfg, space));
        }
        this.spawnCounter = cfg.spawnInterval;
      }
    }

    // ── Update ───────────────────────────────────────────────────────────────
    this.particles = this.particles.map((p) => updateParticle(p, cfg, space, this.flowField));

    // ── Notify ───────────────────────────────────────────────────────────────
    this.onTick?.(this.particles, space);
  }

  // ─── Accessors ──────────────────────────────────────────────────────────────

  getParticles(): ReadonlyArray<Particle> {
    return this.particles;
  }

  getSpace(): SpaceConfig {
    return this.space;
  }

  getConfig(): FlowConfig {
    return this.cfg;
  }

  getFlowField(): FlowField {
    return this.flowField;
  }

  get isRunning(): boolean {
    return this.running;
  }

  // ─── Private ────────────────────────────────────────────────────────────────

  private _loop(): void {
    if (!this.running) return;
    this.tick();
    this.rafId = requestAnimationFrame(() => this._loop());
  }

  /** Build (or rebuild) the flow field from the current config and space. */
  private _buildField(cfg: FlowConfig, space: SpaceConfig): FlowField {
    const res = cfg.fieldResolution ?? 20;
    const exits = cfg.entryAllowsExit
      ? [...space.exits, ...space.entries]
      : space.exits;
    return buildFlowField(
      res,
      res,
      cfg.spaceWidth,
      cfg.spaceHeight,
      exits,
      space.walls,
      cfg.fieldNoiseStrength ?? 0.62,
      cfg.particleRadius + cfg.wallMargin,
    );
  }

  /**
   * Pick a random entry portal from the current space config.
   * Returns null when the entries list is empty (defensive guard).
   */
  private _pickEntryPortal(): Portal | null {
    const { entries } = this.space;
    if (entries.length === 0) return null;
    return entries[Math.floor(Math.random() * entries.length)];
  }
}
