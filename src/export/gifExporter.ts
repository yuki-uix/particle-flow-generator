import GIF from 'gif.js';

// ─── Public types ─────────────────────────────────────────────────────────────

export interface ExportOptions {
  /** Frames per second for the output GIF (e.g. 15). */
  fps: number;
  /** Recording duration in seconds (e.g. 4). */
  duration: number;
  /**
   * Output scale relative to the canvas's CSS (logical) pixel size.
   * 0.5 halves both dimensions, reducing file size. Default: 1.
   */
  scale?: number;
  /** Optional progress callbacks for display in UI. */
  onCaptureProgress?: (captured: number, total: number) => void;
  onEncodeProgress?: (fraction: number) => void;
}

// ─── Core function ────────────────────────────────────────────────────────────

/**
 * Captures frames from a live canvas at `fps` intervals over `duration` seconds,
 * then encodes them into an animated GIF Blob using gif.js web workers.
 *
 * The canvas continues to be drawn to normally during capture — the function
 * samples whatever is on the canvas at each interval using an offscreen copy.
 *
 * Worker path: `/gif.worker.js` must be available at the origin root.
 * Copy `node_modules/gif.js/dist/gif.worker.js` to the `public/` directory.
 */
export function exportGif(
  canvas: HTMLCanvasElement,
  { fps, duration, scale = 1, onCaptureProgress, onEncodeProgress }: ExportOptions,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const frameDelay = Math.max(10, Math.round(1000 / fps));
    const frameCount = Math.max(1, Math.round(fps * duration));

    // Use CSS (logical) pixel dimensions so HiDPI canvases don't produce
    // enormous GIFs. drawImage scales from the backing store automatically.
    const gifWidth = Math.max(1, Math.round(canvas.clientWidth * scale));
    const gifHeight = Math.max(1, Math.round(canvas.clientHeight * scale));

    // Reuse a single offscreen canvas across all frames for efficiency.
    const offscreen = document.createElement('canvas');
    offscreen.width = gifWidth;
    offscreen.height = gifHeight;
    const offCtx = offscreen.getContext('2d');
    if (!offCtx) {
      reject(new Error('Could not get 2D context for offscreen canvas'));
      return;
    }

    const gif = new GIF({
      workers: 2,
      quality: 10,
      workerScript: '/gif.worker.js',
      width: gifWidth,
      height: gifHeight,
    });

    gif.on('finished', (blob) => resolve(blob));
    gif.on('progress', (percent) => onEncodeProgress?.(percent));
    // gif.js may emit 'error' even though it's not in the typed overloads.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (gif as any).on('error', (err: unknown) =>
      reject(err instanceof Error ? err : new Error(String(err))),
    );

    let framesAdded = 0;

    const captureFrame = () => {
      if (framesAdded >= frameCount) {
        // All frames captured — start the encoding worker(s).
        gif.render();
        return;
      }

      offCtx.clearRect(0, 0, gifWidth, gifHeight);
      offCtx.drawImage(canvas, 0, 0, gifWidth, gifHeight);
      gif.addFrame(offscreen, { delay: frameDelay, copy: true });

      framesAdded++;
      onCaptureProgress?.(framesAdded, frameCount);

      setTimeout(captureFrame, frameDelay);
    };

    captureFrame();
  });
}
