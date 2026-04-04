import { useState, useMemo, useCallback, useEffect, useRef } from 'react';

import { DEFAULT_FLOW_CONFIG, mergeFlowConfig } from '../core/config';
import type { FlowConfig, FlowControls } from '../core/types';
import { ParticleFlow } from './ParticleFlow';

// ─── Section wrapper ──────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-[var(--border)] pb-3 mb-3 last:border-b-0 last:mb-0">
      <h3 className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text)] mb-2 px-3">
        {title}
      </h3>
      <div className="px-3 space-y-2">{children}</div>
    </div>
  );
}

// ─── Field components ─────────────────────────────────────────────────────────

function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex flex-col gap-0.5 cursor-pointer">
      <span className="text-[11px] text-[var(--text)] flex justify-between">
        <span>{label}</span>
        <span className="font-mono tabular-nums">{value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        className="w-full accent-[var(--accent)]"
      />
    </label>
  );
}

function BoolField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 cursor-pointer">
      <span className="text-[11px] text-[var(--text)]">{label}</span>
      <input
        type="checkbox"
        checked={value}
        onChange={e => onChange(e.target.checked)}
        className="accent-[var(--accent)] w-3.5 h-3.5"
      />
    </label>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 cursor-pointer">
      <span className="text-[11px] text-[var(--text)]">{label}</span>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={value}
          onChange={e => onChange(e.target.value)}
          className="w-5 h-5 rounded cursor-pointer border border-[var(--border)] bg-transparent"
        />
        <span className="text-[11px] font-mono text-[var(--text)]">{value}</span>
      </div>
    </label>
  );
}

function JsonArrayField({
  label,
  text,
  error,
  onChange,
}: {
  label: string;
  text: string;
  error: string;
  onChange: (text: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] text-[var(--text)]">{label}</span>
      <textarea
        value={text}
        onChange={e => onChange(e.target.value)}
        rows={4}
        spellCheck={false}
        className="w-full text-[11px] font-mono bg-[var(--code-bg)] text-[var(--text-h)] border border-[var(--border)] rounded p-1.5 resize-y leading-relaxed"
      />
      {error && <span className="text-[10px] text-red-500 break-all">{error}</span>}
    </div>
  );
}

// ─── Playground ───────────────────────────────────────────────────────────────

type ExportState = 'idle' | 'capturing' | 'encoding';

export function Playground() {
  const [overrides, setOverrides] = useState<Partial<FlowConfig>>({});

  // Merged config — source of truth for the JSON panel (updates immediately)
  const config = useMemo(() => mergeFlowConfig(overrides), [overrides]);

  // Debounced config passed to ParticleFlow so slider drags don't reset the
  // simulation on every animation frame.
  const [liveConfig, setLiveConfig] = useState<FlowConfig>(config);
  useEffect(() => {
    const id = setTimeout(() => setLiveConfig(config), 300);
    return () => clearTimeout(id);
  }, [config]);

  const controlsRef = useRef<FlowControls | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  // ── Export state ───────────────────────────────────────────────────────────
  const [exportState, setExportState] = useState<ExportState>('idle');

  const handleExportGif = () => {
    if (!controlsRef.current || exportState !== 'idle') return;
    setExportState('capturing');
    controlsRef.current
      .exportGif()
      .then(blob => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `particle-flow-${Date.now()}.gif`;
        anchor.click();
        URL.revokeObjectURL(url);
      })
      .catch(err => {
        console.error('GIF export failed:', err);
        alert(`GIF export failed: ${err instanceof Error ? err.message : String(err)}`);
      })
      .finally(() => setExportState('idle'));
  };

  // JSON textarea text + parse-error state for array fields
  const [wallsJson, setWallsJson] = useState(() =>
    JSON.stringify(DEFAULT_FLOW_CONFIG.walls, null, 2),
  );
  const [entriesJson, setEntriesJson] = useState(() =>
    JSON.stringify(DEFAULT_FLOW_CONFIG.entries, null, 2),
  );
  const [exitsJson, setExitsJson] = useState(() =>
    JSON.stringify(DEFAULT_FLOW_CONFIG.exits, null, 2),
  );
  const [wallsError, setWallsError] = useState('');
  const [entriesError, setEntriesError] = useState('');
  const [exitsError, setExitsError] = useState('');

  const set = useCallback(<K extends keyof FlowConfig>(key: K, value: FlowConfig[K]) => {
    setOverrides(prev => ({ ...prev, [key]: value }));
  }, []);

  function handleJsonChange(
    text: string,
    setText: (t: string) => void,
    setError: (e: string) => void,
    onValid: (parsed: unknown) => void,
  ) {
    setText(text);
    try {
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) throw new Error('Value must be a JSON array');
      setError('');
      onValid(parsed);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const handleCopy = () => {
    navigator.clipboard
      .writeText(JSON.stringify(config, null, 2))
      .then(() => {
        setCopyStatus('copied');
        setTimeout(() => setCopyStatus('idle'), 2000);
      })
      .catch(() => {
        setCopyStatus('error');
        setTimeout(() => setCopyStatus('idle'), 2000);
      });
  };

  // Canvas dimensions derived from space config so the canvas exactly contains
  // the simulation space with its configured margins.
  const canvasWidth = liveConfig.spaceWidth + liveConfig.offsetX * 2;
  const canvasHeight = liveConfig.spaceHeight + liveConfig.offsetY * 2;

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-[var(--bg)]">
      {/* ── Main three-column area ────────────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">
        {/* ── Left: parameter controls ──────────────────────────────────── */}
        <aside
          className="flex-none overflow-y-auto border-r border-[var(--border)]"
          style={{ width: '18rem' }}
        >
          <div className="py-3">
            {/* Space */}
            <Section title="Space">
              <NumberField
                label="Width"
                value={config.spaceWidth}
                min={100}
                max={1200}
                onChange={v => set('spaceWidth', v)}
              />
              <NumberField
                label="Height"
                value={config.spaceHeight}
                min={100}
                max={800}
                onChange={v => set('spaceHeight', v)}
              />
              <NumberField
                label="Offset X"
                value={config.offsetX}
                min={0}
                max={200}
                onChange={v => set('offsetX', v)}
              />
              <NumberField
                label="Offset Y"
                value={config.offsetY}
                min={0}
                max={200}
                onChange={v => set('offsetY', v)}
              />
              <JsonArrayField
                label="Entries (JSON)"
                text={entriesJson}
                error={entriesError}
                onChange={text =>
                  handleJsonChange(text, setEntriesJson, setEntriesError, parsed =>
                    set('entries', parsed as FlowConfig['entries']),
                  )
                }
              />
              <JsonArrayField
                label="Exits (JSON)"
                text={exitsJson}
                error={exitsError}
                onChange={text =>
                  handleJsonChange(text, setExitsJson, setExitsError, parsed =>
                    set('exits', parsed as FlowConfig['exits']),
                  )
                }
              />
              <JsonArrayField
                label="Walls (JSON)"
                text={wallsJson}
                error={wallsError}
                onChange={text =>
                  handleJsonChange(text, setWallsJson, setWallsError, parsed =>
                    set('walls', parsed as FlowConfig['walls']),
                  )
                }
              />
            </Section>

            {/* Particles */}
            <Section title="Particles">
              <NumberField
                label="Count"
                value={config.numParticles}
                min={1}
                max={100}
                onChange={v => set('numParticles', v)}
              />
              <NumberField
                label="Speed Min"
                value={config.speedMin}
                min={0.1}
                max={10}
                step={0.1}
                onChange={v => set('speedMin', v)}
              />
              <NumberField
                label="Speed Max"
                value={config.speedMax}
                min={0.1}
                max={10}
                step={0.1}
                onChange={v => set('speedMax', v)}
              />
              <NumberField
                label="Radius"
                value={config.particleRadius}
                min={1}
                max={20}
                onChange={v => set('particleRadius', v)}
              />
            </Section>

            {/* Wander */}
            <Section title="Wander">
              <NumberField
                label="Wander Min (s)"
                value={config.wanderMin}
                min={0.1}
                max={120}
                step={0.1}
                onChange={v => set('wanderMin', v)}
              />
              <NumberField
                label="Wander Max (s)"
                value={config.wanderMax}
                min={0.1}
                max={300}
                step={0.1}
                onChange={v => set('wanderMax', v)}
              />
              <NumberField
                label="Turn Min (frames)"
                value={config.turnIntervalMin}
                min={1}
                max={120}
                onChange={v => set('turnIntervalMin', v)}
              />
              <NumberField
                label="Turn Max (frames)"
                value={config.turnIntervalMax}
                min={1}
                max={240}
                onChange={v => set('turnIntervalMax', v)}
              />
            </Section>

            {/* Trail */}
            <Section title="Trail">
              <BoolField
                label="Show Trail"
                value={config.showTrail}
                onChange={v => set('showTrail', v)}
              />
              <NumberField
                label="Length"
                value={config.trailLength}
                min={0}
                max={500}
                onChange={v => set('trailLength', v)}
              />
              <NumberField
                label="Opacity"
                value={config.trailOpacity}
                min={0}
                max={1}
                step={0.01}
                onChange={v => set('trailOpacity', v)}
              />
            </Section>

            {/* Spawn */}
            <Section title="Spawn">
              <NumberField
                label="Interval (frames)"
                value={config.spawnInterval}
                min={1}
                max={120}
                onChange={v => set('spawnInterval', v)}
              />
              <NumberField
                label="Reset Delay (frames)"
                value={config.resetDelay}
                min={0}
                max={300}
                onChange={v => set('resetDelay', v)}
              />
            </Section>

            {/* Rendering */}
            <Section title="Rendering">
              <ColorField
                label="Background"
                value={config.backgroundColor}
                onChange={v => set('backgroundColor', v)}
              />
              <ColorField
                label="Stroke"
                value={config.strokeColor}
                onChange={v => set('strokeColor', v)}
              />
              <ColorField
                label="Particle"
                value={config.particleColor}
                onChange={v => set('particleColor', v)}
              />
              <BoolField
                label="Show Labels"
                value={config.showLabels}
                onChange={v => set('showLabels', v)}
              />
            </Section>

            {/* Export */}
            <Section title="Export">
              <NumberField
                label="FPS"
                value={config.fps}
                min={1}
                max={60}
                onChange={v => set('fps', v)}
              />
              <NumberField
                label="Loop Duration (s)"
                value={config.loopDuration}
                min={1}
                max={30}
                onChange={v => set('loopDuration', v)}
              />
            </Section>

            {/* Behaviour */}
            <Section title="Behaviour">
              <BoolField
                label="Entry Allows Exit"
                value={config.entryAllowsExit}
                onChange={v => set('entryAllowsExit', v)}
              />
              <NumberField
                label="Wall Margin (px)"
                value={config.wallMargin}
                min={0}
                max={60}
                onChange={v => set('wallMargin', v)}
              />
            </Section>

            {/* Flow Field */}
            <Section title="Flow Field">
              <NumberField
                label="Field Resolution"
                value={config.fieldResolution ?? 20}
                min={10}
                max={40}
                step={5}
                onChange={v => set('fieldResolution', v)}
              />
              <NumberField
                label="Field Noise"
                value={config.fieldNoiseStrength ?? 0.62}
                min={0}
                max={1.2}
                step={0.05}
                onChange={v => set('fieldNoiseStrength', v)}
              />
              <NumberField
                label="Particle Noise"
                value={config.particleNoiseStrength ?? 0.14}
                min={0}
                max={0.3}
                step={0.01}
                onChange={v => set('particleNoiseStrength', v)}
              />
              <BoolField
                label="Show Flow Field"
                value={config.showFlowField ?? false}
                onChange={v => set('showFlowField', v)}
              />
            </Section>
          </div>
        </aside>

        {/* ── Middle: canvas ───────────────────────────────────────────── */}
        <main className="flex-1 min-w-0 overflow-auto flex items-center justify-center bg-[var(--code-bg)]">
          <ParticleFlow
            width={canvasWidth}
            height={canvasHeight}
            config={liveConfig}
            onReady={controls => {
              controlsRef.current = controls;
            }}
          />
        </main>

        {/* ── Right: JSON panel ─────────────────────────────────────────── */}
        <aside
          className="flex-none flex flex-col border-l border-[var(--border)]"
          style={{ width: '18rem' }}
        >
          <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border)] flex-none">
            <span className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text)]">
              FlowConfig JSON
            </span>
            <button
              onClick={handleCopy}
              className="text-[11px] px-2 py-1 rounded border border-[var(--border)] hover:bg-[var(--accent-bg)] hover:border-[var(--accent-border)] transition-colors cursor-pointer"
            >
              {copyStatus === 'copied' ? '✓ Copied' : copyStatus === 'error' ? '✗ Failed' : 'Copy'}
            </button>
          </div>
          <pre className="flex-1 overflow-auto text-[11px] font-mono text-[var(--text-h)] p-3 leading-relaxed m-0">
            {JSON.stringify(config, null, 2)}
          </pre>
        </aside>
      </div>

      {/* ── Bottom action bar ────────────────────────────────────────────── */}
      <footer className="flex-none flex items-center gap-3 px-4 py-2.5 border-t border-[var(--border)] bg-[var(--bg)]">
        <button
          onClick={() => controlsRef.current?.reset()}
          className="text-[13px] px-3 py-1.5 rounded border border-[var(--border)] hover:bg-[var(--accent-bg)] hover:border-[var(--accent-border)] transition-colors cursor-pointer"
        >
          Reset Trails
        </button>
        <button
          onClick={handleExportGif}
          disabled={exportState !== 'idle'}
          className={[
            'text-[13px] px-3 py-1.5 rounded border transition-colors',
            exportState !== 'idle'
              ? 'border-[var(--border)] opacity-40 cursor-not-allowed'
              : 'border-[var(--border)] hover:bg-[var(--accent-bg)] hover:border-[var(--accent-border)] cursor-pointer',
          ].join(' ')}
        >
          {exportState === 'capturing'
            ? '录制中…'
            : exportState === 'encoding'
              ? '编码中…'
              : 'Export GIF'}
        </button>
        <span className="ml-auto text-[11px] text-[var(--text)]">
          Particle Flow Generator · Playground
        </span>
      </footer>
    </div>
  );
}
