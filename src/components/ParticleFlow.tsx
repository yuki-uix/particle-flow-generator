import { useEffect, useRef } from 'react';

import { mergeFlowConfig } from '../core/config';
import { Engine } from '../core/engine';
import type { FlowConfig, FlowControls } from '../core/types';
import { exportGif } from '../export/gifExporter';
import { drawFlowField, drawParticles, drawSpace } from '../renderer/canvas';

// ─── Props ────────────────────────────────────────────────────────────────────

export interface ParticleFlowProps {
  /** Logical pixel width of the canvas element. Default: 680 */
  width?: number;
  /** Logical pixel height of the canvas element. Default: 480 */
  height?: number;
  /**
   * Partial FlowConfig merged on top of DEFAULT_FLOW_CONFIG.
   * Pass a stable reference (e.g. via `useMemo`) to avoid unnecessary resets.
   */
  config?: Partial<FlowConfig>;
  /**
   * Called once the engine is live, providing pause / resume / reset / exportGif.
   *
   * In React Strict Mode this fires twice (once per mount cycle); only the
   * second call corresponds to the live engine instance.
   *
   * `exportGif` returns a rejected Promise until T4.2 is implemented.
   */
  onReady?: (controls: FlowControls) => void;
  /** Applied directly to the `<canvas>` element. */
  className?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

/**
 * Drop-in embeddable particle-flow canvas component.
 *
 * ## Config update strategy
 * When the `config` prop reference changes, `engine.updateConfig` is called
 * and the simulation resets, giving a clean restart with new parameters.
 *
 * ## DPR scaling
 * The canvas backing store is scaled by `window.devicePixelRatio`; the CSS
 * size stays at the logical `width`/`height` so the element fits its container.
 *
 * ## SSR
 * Requires a browser environment. Use a dynamic import with `ssr: false` in
 * Next.js or equivalent when server-side rendering.
 */
export function ParticleFlow({
  width = 680,
  height = 480,
  config: configProp,
  onReady,
  className,
}: ParticleFlowProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // configRef holds the live merged config so the RAF callback always reads
  // the latest value without becoming a stale closure.
  const configRef = useRef<FlowConfig>(mergeFlowConfig(configProp ?? {}));

  const engineRef = useRef<Engine | null>(null);

  // Keep draw functions in refs so HMR module updates are picked up
  // by the running RAF loop without re-creating the engine.
  const drawRef = useRef({ drawSpace, drawFlowField, drawParticles });
  drawRef.current = { drawSpace, drawFlowField, drawParticles };

  // Keep onReady in a ref so the engine-setup effect never re-runs just
  // because the caller re-renders with a new callback reference.
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  // ── Config sync ──────────────────────────────────────────────────────────────
  // Runs whenever the configProp reference changes.  On initial mount the
  // engine does not exist yet, so only the ref is updated; the engine picks
  // up configRef.current when it is created in the effect below.
  useEffect(() => {
    const merged = mergeFlowConfig(configProp ?? {});
    configRef.current = merged;
    const engine = engineRef.current;
    if (engine) {
      engine.updateConfig(merged);
      engine.reset();
    }
  }, [configProp]);

  // ── Engine + renderer lifecycle ──────────────────────────────────────────────
  // Re-runs when logical dimensions change so the backing-store pixel counts
  // stay in sync with the new CSS size.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const engine = new Engine(configRef.current);
    engineRef.current = engine;

    engine.start((particles, space) => {
      const cfg = configRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawRef.current.drawSpace(ctx, space, cfg);
      drawRef.current.drawFlowField(ctx, engineRef.current!.getFlowField(), space, cfg);
      drawRef.current.drawParticles(ctx, particles, cfg);
    });

    const controls: FlowControls = {
      pause: () => engine.stop(),
      resume: () => engine.start(),
      reset: () => engine.reset(),
      exportGif: () => {
        const cvs = canvasRef.current;
        if (!cvs) return Promise.reject(new Error('Canvas not available'));
        const cfg = configRef.current;
        return exportGif(cvs, { fps: cfg.fps, duration: cfg.loopDuration });
      },
    };
    onReadyRef.current?.(controls);

    return () => {
      engine.stop();
      engineRef.current = null;
    };
  }, [width, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width, height, display: 'block' }}
      className={className}
    />
  );
}
