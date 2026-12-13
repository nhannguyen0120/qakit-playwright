/**
 * Revamped qakit Studio Design System (uiux-orchestrator):
 * - Playwright Emerald (#10b981 / #047857) + Graphite Dark (default) & Editorial Light
 * - Legacy developer themes (Tokyo Night, Dracula) preserved
 * - Tabular numbers, concentric radii, hairline borders, responsive layout, reduced motion
 */
export function renderStudioStyles(): string {
  return `
    :root, [data-theme="graphite"] {
      color-scheme: dark;
      --bg: #0d1117;
      --surface: #161b22;
      --surface-2: #1f2630;
      --border: #2b3340;
      --text: #f0f3f6;
      --muted: #8b949e;
      --accent: #10b981;
      --accent-hover: #059669;
      --accent-soft: rgba(16, 185, 129, 0.14);
      --accent-ink: #042f2e;
      --pass: #22c55e;
      --pass-soft: rgba(34, 197, 94, 0.14);
      --fail: #f87171;
      --fail-soft: rgba(248, 113, 113, 0.14);
      --warn: #fbbf24;
      --warn-soft: rgba(251, 191, 36, 0.14);
      --code-bg: #0a0d12;
      --code-fg: #e2e8f0;
      --code-gutter: #1e293b;
      --shadow-pop: 0 12px 32px rgba(0, 0, 0, 0.45);
    }
    [data-theme="light"] {
      color-scheme: light;
      --bg: #fafaf9;
      --surface: #ffffff;
      --surface-2: #f4f4f5;
      --border: #e4e4e7;
      --text: #18181b;
      --muted: #52525b;
      --accent: #047857;
      --accent-hover: #065f46;
      --accent-soft: rgba(4, 120, 87, 0.10);
      --accent-ink: #ffffff;
      --pass: #15803d;
      --pass-soft: rgba(21, 128, 61, 0.10);
      --fail: #dc2626;
      --fail-soft: rgba(220, 38, 38, 0.10);
      --warn: #b45309;
      --warn-soft: rgba(180, 83, 9, 0.10);
      --code-bg: #18181b;
      --code-fg: #f4f4f5;
      --code-gutter: #27272a;
      --shadow-pop: 0 12px 32px rgba(24, 24, 27, 0.12);
    }
    [data-theme="tokyo"] {
      color-scheme: dark;
      --bg: #1a1b26;
      --surface: #24283b;
      --surface-2: #2f3549;
      --border: #3b4261;
      --text: #c0caf5;
      --muted: #8fa3d8;
      --accent: #7aa2f7;
      --accent-hover: #5d87e8;
      --accent-soft: rgba(122, 162, 247, 0.16);
      --accent-ink: #1a1b26;
      --pass: #9ece6a;
      --pass-soft: rgba(158, 206, 106, 0.15);
      --fail: #f7768e;
      --fail-soft: rgba(247, 118, 142, 0.15);
      --warn: #e0af68;
      --warn-soft: rgba(224, 175, 104, 0.15);
      --code-bg: #16161e;
      --code-fg: #c0caf5;
      --code-gutter: #24283b;
      --shadow-pop: 0 12px 32px rgba(0, 0, 0, 0.5);
    }
    [data-theme="dracula"] {
      color-scheme: dark;
      --bg: #21222c;
      --surface: #282a36;
      --surface-2: #343746;
      --border: #44475a;
      --text: #f8f8f2;
      --muted: #b8b2d6;
      --accent: #50fa7b;
      --accent-hover: #3ae368;
      --accent-soft: rgba(80, 250, 123, 0.14);
      --accent-ink: #191a21;
      --pass: #50fa7b;
      --pass-soft: rgba(80, 250, 123, 0.14);
      --fail: #ff5555;
      --fail-soft: rgba(255, 85, 85, 0.16);
      --warn: #f1fa8c;
      --warn-soft: rgba(241, 250, 140, 0.14);
      --code-bg: #191a21;
      --code-fg: #8be9fd;
      --code-gutter: #282a36;
      --shadow-pop: 0 12px 32px rgba(0, 0, 0, 0.5);
    }
    :root {
      --mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      --radius-lg: 10px;
      --radius-md: 7px;
      --radius-sm: 5px;
      --ease: 140ms ease-out;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: var(--sans);
      background: var(--bg);
      color: var(--text);
      height: 100vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      -webkit-font-smoothing: antialiased;
    }
    .num { font-variant-numeric: tabular-nums; }
    header.topbar {
      height: 52px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 16px;
      gap: 12px;
      flex-shrink: 0;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      font-size: 14px;
      letter-spacing: -0.01em;
      white-space: nowrap;
    }
    .brand-mark {
      width: 24px;
      height: 24px;
      border-radius: 6px;
      background: var(--accent);
      color: var(--accent-ink);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .health-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-weight: 600;
      padding: 3px 9px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--surface-2);
      color: var(--muted);
      cursor: pointer;
      transition: border-color var(--ease), color var(--ease);
    }
    .health-pill:hover { border-color: var(--accent); color: var(--text); }
    .health-pill.ok { border-color: var(--pass); background: var(--pass-soft); color: var(--pass); }
    .health-pill.degraded { border-color: var(--warn); background: var(--warn-soft); color: var(--warn); }
    .toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: nowrap;
      min-width: 0;
    }
    .ctrl-group {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 8px;
      border-radius: var(--radius-md);
      background: var(--bg);
      border: 1px solid var(--border);
    }
    .ctrl-label {
      font-size: 11px;
      font-weight: 600;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .ctrl-group select {
      border: 0;
      background-color: var(--surface);
      border-radius: 4px;
      padding: 3px 4px;
      font-size: 12px;
      font-weight: 500;
      color: var(--text);
    }
    .ctrl-group select:focus { outline: none; }
    .ctrl-group:focus-within { border-color: var(--accent); }
    .popover-anchor { position: relative; }
    .popover-panel {
      display: none;
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      width: 280px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      padding: 14px;
      box-shadow: var(--shadow-pop);
      z-index: 60;
    }
    .popover-panel.open { display: block; }
    .popover-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      margin-bottom: 10px;
    }
    .popover-row {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 10px;
    }
    .popover-row:last-child { margin-bottom: 0; }
    .popover-row label { font-size: 11px; color: var(--muted); font-weight: 500; }
    select, input, textarea {
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 7px 10px;
      font-size: 13px;
      font-family: inherit;
      transition: border-color var(--ease);
    }
    select:focus-visible, input:focus-visible, textarea:focus-visible, button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }
    button {
      background: var(--surface-2);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 6px 11px;
      font-size: 12.5px;
      font-weight: 500;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: border-color var(--ease), background var(--ease), color var(--ease);
      white-space: nowrap;
    }
    button:hover:not(:disabled) { border-color: var(--accent); }
    button:disabled, input:disabled, select:disabled { opacity: 0.5; cursor: not-allowed; }
    .chip-btn { cursor: pointer; }
    .chip-btn:hover:not(:disabled) { border-color: var(--accent); color: var(--text); }
    button.primary {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--accent-ink);
      font-weight: 600;
    }
    button.primary:hover:not(:disabled) { background: var(--accent-hover); border-color: var(--accent-hover); }
    button.danger {
      background: var(--fail-soft);
      border-color: rgba(248, 113, 113, 0.4);
      color: var(--fail);
    }
    button.danger:hover:not(:disabled) { border-color: var(--fail); }
    button.recording {
      background: rgba(239, 68, 68, 0.24);
      border-color: var(--fail);
      color: var(--fail);
    }
    button.icon-btn { padding: 4px 8px; font-size: 11.5px; font-family: var(--mono); }
    .kbd {
      font-family: var(--mono);
      font-size: 10.5px;
      padding: 1px 5px;
      border-radius: 4px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--muted);
    }
    .error-banner {
      display: none;
      background: var(--fail-soft);
      border-bottom: 1px solid var(--fail);
      color: var(--fail);
      padding: 8px 16px;
      font-size: 12px;
      font-family: var(--mono);
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .shell {
      flex: 1;
      display: grid;
      grid-template-columns: 218px 1fr;
      min-height: 0;
    }
    nav.rail {
      background: var(--surface);
      border-right: 1px solid var(--border);
      padding: 12px 10px;
      display: flex;
      flex-direction: column;
      gap: 2px;
      overflow-y: auto;
    }
    .nav-section {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
      padding: 10px 10px 5px;
    }
    .nav-section:first-child { padding-top: 2px; }
    .nav-item {
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 8px 10px;
      border-radius: var(--radius-md);
      font-size: 13px;
      font-weight: 500;
      color: var(--muted);
      cursor: pointer;
      border: 1px solid transparent;
      transition: background var(--ease), color var(--ease), border-color var(--ease);
    }
    .nav-item svg { width: 16px; height: 16px; flex-shrink: 0; }
    .nav-item:hover { background: var(--surface-2); color: var(--text); }
    .nav-item.active {
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--text);
      font-weight: 600;
    }
    .nav-item.active svg { color: var(--accent); }
    .content { min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
    .scroll { flex: 1; overflow-y: auto; padding: 20px; }
    .split { flex: 1; display: grid; grid-template-columns: 272px 1fr; min-height: 0; }
    .list-pane {
      background: var(--surface);
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    .pane-head {
      padding: 10px 12px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      gap: 6px;
    }
    .list-item {
      padding: 7px 9px;
      border-radius: var(--radius-md);
      cursor: pointer;
      font-size: 12.5px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-bottom: 3px;
      border: 1px solid transparent;
    }
    .list-item:hover { background: var(--surface-2); }
    .list-item.active {
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--text);
      font-weight: 600;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .quickstart-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }
    .qs-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 10px;
    }
    .qs-card h3 { margin: 0; font-size: 13.5px; font-weight: 600; }
    .qs-card p { margin: 4px 0 0; font-size: 12px; color: var(--muted); line-height: 1.45; }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      padding: 16px;
      margin-bottom: 14px;
    }
    .empty-state {
      background: var(--surface);
      border: 1px dashed var(--border);
      border-radius: var(--radius-lg);
      padding: 28px 20px;
      text-align: center;
      color: var(--muted);
    }
    .empty-state h3 { margin: 0 0 6px; font-size: 14px; color: var(--text); }
    .empty-state p { margin: 0 0 14px; font-size: 12.5px; }
    .kpi-label { font-size: 11.5px; color: var(--muted); font-weight: 500; }
    .kpi-value { font-size: 26px; font-weight: 700; margin-top: 6px; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid var(--border); }
    th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); font-weight: 600; }
    .bar { height: 7px; background: var(--surface-2); border-radius: 999px; overflow: hidden; min-width: 90px; }
    .bar-fill { height: 100%; background: var(--pass); }
    .chip {
      font-size: 11px;
      padding: 2px 7px;
      border-radius: var(--radius-sm);
      font-family: var(--mono);
      background: var(--surface-2);
      color: var(--muted);
      border: 1px solid var(--border);
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .chip.pass { background: var(--pass-soft); color: var(--pass); border-color: var(--pass); }
    .chip.fail { background: var(--fail-soft); color: var(--fail); border-color: var(--fail); }
    .chip.warn { background: var(--warn-soft); color: var(--warn); border-color: var(--warn); }
    .chip.app { background: var(--accent-soft); color: var(--accent); border-color: var(--accent); }
    .field-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .field { display: flex; flex-direction: column; gap: 4px; position: relative; }
    .field label { font-size: 11px; color: var(--muted); font-family: var(--mono); display: flex; justify-content: space-between; }
    .input-row { display: flex; gap: 4px; align-items: center; }
    .input-row input { flex: 1; min-width: 0; }
    .case-bar {
      display: flex;
      gap: 6px;
      align-items: center;
      flex-wrap: wrap;
      padding: 10px 12px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      margin-bottom: 12px;
    }
    .case-pill {
      padding: 5px 10px;
      border-radius: var(--radius-sm);
      font-size: 12px;
      cursor: pointer;
      background: var(--surface-2);
      border: 1px solid var(--border);
      color: var(--muted);
    }
    .case-pill.active { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
    .step-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 12px;
      margin-bottom: 10px;
    }
    .step-card.teardown { border-style: dashed; border-color: var(--warn); }
    .step-card.invalid { border-color: var(--warn); }
    .step-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
    .step-title { font-family: var(--mono); font-size: 13px; font-weight: 600; color: var(--accent); }
    .suggest-box { position: relative; margin-bottom: 14px; }
    .suggest-list {
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      max-height: 260px;
      overflow-y: auto;
      background: var(--surface);
      border: 1px solid var(--accent);
      border-radius: var(--radius-md);
      margin-top: 4px;
      z-index: 30;
      box-shadow: var(--shadow-pop);
      display: none;
    }
    .suggest-item {
      padding: 8px 12px;
      border-bottom: 1px solid var(--border);
      cursor: pointer;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      font-size: 13px;
    }
    .suggest-item:hover { background: var(--surface-2); }
    .code-area {
      width: 100%;
      min-height: 360px;
      font-family: var(--mono);
      font-size: 13px;
      line-height: 1.55;
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 12px 14px;
      tab-size: 2;
    }
    .log-entry {
      font-family: var(--mono);
      font-size: 12px;
      padding: 8px 10px;
      border-radius: var(--radius-sm);
      background: var(--code-bg);
      color: var(--code-fg);
      border: 1px solid var(--border);
      margin-bottom: 6px;
      white-space: pre-wrap;
    }
    .log-entry.pass { border-left: 3px solid var(--pass); }
    .log-entry.fail { border-left: 3px solid var(--fail); }
    .toast {
      position: fixed;
      bottom: 16px;
      right: 16px;
      background: var(--surface);
      border: 1px solid var(--accent);
      color: var(--text);
      padding: 10px 14px;
      border-radius: var(--radius-md);
      font-size: 13px;
      font-weight: 500;
      box-shadow: var(--shadow-pop);
      display: none;
      z-index: 99;
    }
    .data-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
    .data-chip {
      font-family: var(--mono);
      font-size: 11px;
      padding: 2px 7px;
      border-radius: var(--radius-sm);
      background: var(--accent-soft);
      color: var(--accent);
      cursor: pointer;
      border: 1px solid var(--accent);
    }
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.58);
      display: none;
      align-items: flex-start;
      justify-content: center;
      padding-top: 88px;
      z-index: 80;
      overscroll-behavior: contain;
    }
    .modal {
      width: 540px;
      max-width: 92vw;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      padding: 18px;
      box-shadow: var(--shadow-pop);
    }
    .modal-err {
      margin-top: 6px;
      font-size: 12px;
      color: var(--fail);
      display: none;
    }
    .group-card {
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 12px;
      margin-bottom: 10px;
    }
    .step-card.drag-over { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }
    .drag-handle { cursor: grab; color: var(--muted); font-weight: 700; user-select: none; padding: 0 4px; }
    .step-timeline-bar { height: 4px; background: var(--surface-2); border-radius: 99px; margin-top: 6px; overflow: hidden; }
    .step-timeline-fill.pass { height: 100%; background: var(--pass); }
    .step-timeline-fill.fail { height: 100%; background: var(--fail); }
    .allure-dash { display: grid; grid-template-columns: 150px 1fr; gap: 16px; align-items: center; }
    .trend-bars { display: flex; align-items: flex-end; gap: 4px; height: 44px; margin-top: 8px; }
    .trend-bar { flex: 1; min-width: 8px; max-width: 22px; border-radius: 3px 3px 0 0; cursor: pointer; }
    .trend-bar.pass { background: var(--pass); }
    .trend-bar.fail { background: var(--fail); }
    .evidence-drawer { margin-top: 8px; padding-top: 8px; border-top: 1px dashed var(--border); font-size: 11px; }
    .evidence-pre { margin: 4px 0 0; padding: 8px; background: var(--bg); border: 1px solid var(--border); border-radius: 6px; overflow-x: auto; max-height: 220px; }
    .trace-frame-wrap { display: flex; flex-direction: column; height: 100%; width: 100%; }
    .trace-frame-bar { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; background: var(--surface); border-bottom: 1px solid var(--border); gap: 8px; flex-wrap: wrap; }
    .trace-iframe { flex: 1; width: 100%; border: 0; background: #1e1e1e; }
    .tree-folder { display: flex; align-items: center; justify-content: space-between; gap: 4px; padding: 5px 6px; border-radius: var(--radius-sm); cursor: pointer; font-size: 12px; font-weight: 600; color: var(--text); }
    .tree-folder:hover { background: var(--surface-2); }
    .tree-children { margin-left: 12px; padding-left: 6px; border-left: 1px solid var(--border); }
    .tree-actions { display: flex; gap: 2px; opacity: 0.72; }
    .tree-folder:hover .tree-actions, .list-item:hover .tree-actions { opacity: 1; }
    .tree-act { padding: 2px 5px; font-size: 10px; border-radius: 4px; }
    .status-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
    .status-dot.pass { background: var(--pass); }
    .status-dot.fail { background: var(--fail); }
    .status-dot.warn { background: var(--warn); }
    select, select option { background-color: var(--surface); color: var(--text); }
    .kv-table { display: flex; flex-direction: column; gap: 6px; padding: 8px; background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); }
    .kv-row { display: grid; grid-template-columns: 20px 1fr 1fr auto; gap: 6px; align-items: center; }
    .kv-row input[type="text"], .kv-row input:not([type]) { padding: 5px 8px; font-size: 12px; font-family: var(--mono); }
    .param-json { width: 100%; min-height: 76px; font-family: var(--mono); font-size: 12px; padding: 7px 9px; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--bg); color: var(--text); resize: vertical; }
    .param-err { font-size: 11px; color: var(--fail); margin-top: 3px; }
    .api-resp-box { margin-top: 10px; padding: 10px; background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); }
    .null-badge { display: inline-block; padding: 1px 5px; border-radius: 4px; background: var(--surface-2); color: var(--muted); font-family: var(--mono); font-size: 10px; font-style: italic; }
    .suggest-item.active, .list-item.kbd-active { background: var(--surface-2); outline: 1px solid var(--accent); }
    .step-card.running { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
    .step-card.step-pass { border-left: 3px solid var(--pass); }
    .step-card.step-fail { border-left: 3px solid var(--fail); }
    .live-drawer { margin-top: 10px; padding: 10px; background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); max-height: 220px; overflow-y: auto; }
    .code-wrap { display: grid; grid-template-columns: 42px 1fr; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg); overflow: hidden; }
    .code-gutter { padding: 10px 6px; background: var(--surface); color: var(--muted); font-family: var(--mono); font-size: 12px; line-height: 1.5; text-align: right; user-select: none; border-right: 1px solid var(--border); overflow: hidden; }
    .code-wrap textarea.code-area { border: 0; border-radius: 0; line-height: 1.5; padding: 10px; }
    @media (max-width: 960px) {
      .shell { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
      nav.rail { flex-direction: row; border-right: 0; border-bottom: 1px solid var(--border); padding: 8px; overflow-x: auto; }
      .nav-section { display: none; }
      .split { grid-template-columns: 1fr; }
      .list-pane { border-right: 0; border-bottom: 1px solid var(--border); max-height: 240px; }
      .toolbar { gap: 4px; }
      .ctrl-label { display: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      * { transition: none !important; animation: none !important; }
    }
  `;
}
