import { useState, useEffect, useCallback, useRef } from 'react';
import { beautify } from '../engine/format';
import { minify } from '../engine/minify';
import type { FormatOptions, MinifyOptions } from '../types';

type Mode = 'beautify' | 'minify';

type LastUsed = {
  mode: Mode;
  format: FormatOptions;
  minify: MinifyOptions;
};

const STORAGE_KEY = 'markupmill:last-used';
const THEME_KEY = 'markupmill:theme';
const LARGE_INPUT_BYTES = 2 * 1024 * 1024; // 2 MB

function loadLastUsed(): LastUsed {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as LastUsed;
  } catch { /* ignore */ }
  return {
    mode: 'beautify',
    format: { indent: '2', lineWrap: false, maxLength: 80 },
    minify: {
      collapseWhitespace: true,
      removeComments: true,
      shortenQuotes: false,
      trimVoidSlashes: false,
    },
  };
}

function loadTheme(): 'light' | 'dark' {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === 'dark' || t === 'light') return t;
  } catch { /* ignore */ }
  return 'light';
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function App() {
  const initial = loadLastUsed();
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [formatOpts, setFormatOpts] = useState<FormatOptions>(initial.format);
  const [minifyOpts, setMinifyOpts] = useState<MinifyOptions>(initial.minify);
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(loadTheme);
  const [stats, setStats] = useState<{ inputBytes: number; outputBytes: number; diffPct: number }>({
    inputBytes: 0,
    outputBytes: 0,
    diffPct: 0,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Persist options
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode, format: formatOpts, minify: minifyOpts }));
    } catch { /* ignore */ }
  }, [mode, formatOpts, minifyOpts]);

  // Persist theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* ignore */ }
  }, [theme]);

  // Toast auto-dismiss
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  const run = useCallback(() => {
    if (!input.trim()) {
      setOutput('');
      setWarnings([]);
      setStats({ inputBytes: input.length, outputBytes: 0, diffPct: 0 });
      return;
    }
    if (mode === 'beautify') {
      const r = beautify(input, formatOpts);
      setOutput(r.output);
      setWarnings(r.warnings);
      const ib = new Blob([input]).size;
      const ob = new Blob([r.output]).size;
      const diff = ib > 0 ? ((ob - ib) / ib) * 100 : 0;
      setStats({ inputBytes: ib, outputBytes: ob, diffPct: diff });
    } else {
      const r = minify(input, minifyOpts);
      setOutput(r.output);
      setWarnings(r.warnings);
      const ib = new Blob([input]).size;
      const ob = new Blob([r.output]).size;
      const diff = ib > 0 ? ((ob - ib) / ib) * 100 : 0;
      setStats({ inputBytes: ib, outputBytes: ob, diffPct: diff });
    }
  }, [input, mode, formatOpts, minifyOpts]);

  // Ctrl+Enter
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        run();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [run]);

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => setInput(String(reader.result ?? ''));
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  };

  const copy = async () => {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      setToast('Copied!');
    } catch {
      setToast('Copy failed');
    }
  };

  const download = () => {
    if (!output) return;
    const name = mode === 'beautify' ? 'markupmill-beautified.html' : 'markupmill-minified.html';
    const blob = new Blob([output], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const clear = () => {
    setInput('');
    setOutput('');
    setWarnings([]);
    setStats({ inputBytes: 0, outputBytes: 0, diffPct: 0 });
  };

  const largeWarning = input.length > LARGE_INPUT_BYTES;

  return (
    <div className="app">
      <header className="header">
        <h1>Markupmill</h1>
        <div className="header-actions">
          <button
            className="btn"
            onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            aria-label="Toggle theme"
          >
            {theme === 'light' ? '🌙 Dark' : '☀️ Light'}
          </button>
        </div>
      </header>

      <div className="options">
        <div className="option-group">
          <label className="option-label">Mode</label>
          <select className="select" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="beautify">Beautify</option>
            <option value="minify">Minify</option>
          </select>
        </div>

        {mode === 'beautify' && (
          <>
            <div className="option-group">
              <label className="option-label">Indent</label>
              <select
                className="select"
                value={formatOpts.indent}
                onChange={(e) => setFormatOpts({ ...formatOpts, indent: e.target.value as '2' | '4' | 'tab' })}
              >
                <option value="2">2 spaces</option>
                <option value="4">4 spaces</option>
                <option value="tab">Tab</option>
              </select>
            </div>
            <div className="option-group">
              <label className="option-label">Line Wrap</label>
              <div className="checkbox-group">
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={formatOpts.lineWrap}
                    onChange={(e) => setFormatOpts({ ...formatOpts, lineWrap: e.target.checked })}
                  />
                  Enable
                </label>
                {formatOpts.lineWrap && (
                  <input
                    className="input"
                    type="number"
                    min={20}
                    max={200}
                    value={formatOpts.maxLength}
                    onChange={(e) => setFormatOpts({ ...formatOpts, maxLength: Number(e.target.value) })}
                    style={{ width: '5rem' }}
                  />
                )}
              </div>
            </div>
          </>
        )}

        {mode === 'minify' && (
          <div className="option-group">
            <label className="option-label">Options</label>
            <div className="checkbox-group">
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={minifyOpts.collapseWhitespace}
                  onChange={(e) => setMinifyOpts({ ...minifyOpts, collapseWhitespace: e.target.checked })}
                />
                Collapse whitespace
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={minifyOpts.removeComments}
                  onChange={(e) => setMinifyOpts({ ...minifyOpts, removeComments: e.target.checked })}
                />
                Remove comments
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={minifyOpts.shortenQuotes}
                  onChange={(e) => setMinifyOpts({ ...minifyOpts, shortenQuotes: e.target.checked })}
                />
                Shorten quotes
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={minifyOpts.trimVoidSlashes}
                  onChange={(e) => setMinifyOpts({ ...minifyOpts, trimVoidSlashes: e.target.checked })}
                />
                Trim void slashes
              </label>
            </div>
          </div>
        )}
      </div>

      {largeWarning && (
        <div className="warning-banner">
          <span>⚠️ Large input (&gt;2 MB) — processing may be slow.</span>
        </div>
      )}

      <div className="main">
        <section className="pane">
          <div className="pane-header">
            <span className="pane-title">Input</span>
            <div className="header-actions">
              <button className="btn" onClick={() => fileInputRef.current?.click()}>
                📁 Load File
              </button>
              <button className="btn" onClick={clear}>
                🗑 Clear
              </button>
            </div>
          </div>
          <textarea
            ref={textareaRef}
            className="textarea"
            placeholder="Paste HTML here or drag a file..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept=".html,.htm,text/html"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
        </section>

        <section className="pane">
          <div className="pane-header">
            <span className="pane-title">Output</span>
          </div>
          <textarea
            className="textarea"
            placeholder="Output appears here..."
            value={output}
            readOnly
          />
          {warnings.length > 0 && (
            <div className="warning-banner error-banner">
              <span>⚠️ {warnings[0]}</span>
            </div>
          )}
          <div className="output-actions">
            <button className="btn btn-primary" onClick={copy} disabled={!output}>
              📋 Copy
            </button>
            <button className="btn" onClick={download} disabled={!output}>
              💾 Download
            </button>
            <button className="btn" onClick={run}>
              ▶ Run
            </button>
          </div>
          <div className="stats-bar">
            <div className="stat">
              <span>Input:</span>
              <span className="stat-value">{formatBytes(stats.inputBytes)}</span>
            </div>
            <div className="stat">
              <span>Output:</span>
              <span className="stat-value">{formatBytes(stats.outputBytes)}</span>
            </div>
            <div className="stat">
              <span>Diff:</span>
              <span className="stat-value">{stats.diffPct >= 0 ? '+' : ''}{stats.diffPct.toFixed(1)}%</span>
            </div>
          </div>
        </section>
      </div>

      {toast && <div className="success-toast">{toast}</div>}
    </div>
  );
}