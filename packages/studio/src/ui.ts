/**
 * Renders the Smart 8-Tab Local Studio Web App:
 * - Multi-Case YAML Assets (`cases: [...]` + backward-compatible single-case)
 * - Visual Test Data Builder + Themed Code Editor (Midnight, Tokyo Night, Dracula, Clean Light)
 * - .env Manager in Config tab (masked secrets + live $env.* autocomplete)
 * - Smart UX: inline {$} Token Picker ($data/$vars/$env), Visual Locator Helper,
 *   Live Zod Required-Field Validation, Ctrl+K Command Palette, Playwright Codegen -> YAML + $data extraction.
 */
export function renderStudioHtml(): string {
  return `<!doctype html>
<html lang="en" data-theme="midnight">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>qakit studio</title>
  <style>
    :root, [data-theme="midnight"] {
      --bg: #0b0f19; --surface: #111827; --surface-2: #182234; --border: #243047;
      --text: #e5e7eb; --muted: #94a3b8; --accent: #6366f1; --accent-hover: #4f46e5;
      --pass: #10b981; --fail: #ef4444; --warn: #f59e0b;
      --code-bg: #070b14; --code-fg: #c7d2fe; --code-gutter: #1e293b;
    }
    [data-theme="tokyo"] {
      --bg: #1a1b26; --surface: #24283b; --surface-2: #2f3549; --border: #3b4261;
      --text: #c0caf5; --muted: #7aa2f7; --accent: #7aa2f7; --accent-hover: #5d87e8;
      --pass: #9ece6a; --fail: #f7768e; --warn: #e0af68;
      --code-bg: #16161e; --code-fg: #bb9af7; --code-gutter: #24283b;
    }
    [data-theme="dracula"] {
      --bg: #21222c; --surface: #282a36; --surface-2: #343746; --border: #44475a;
      --text: #f8f8f2; --muted: #bd93f9; --accent: #ff79c6; --accent-hover: #e561af;
      --pass: #50fa7b; --fail: #ff5555; --warn: #f1fa8c;
      --code-bg: #191a21; --code-fg: #8be9fd; --code-gutter: #282a36;
    }
    [data-theme="light"] {
      --bg: #f8fafc; --surface: #ffffff; --surface-2: #f1f5f9; --border: #cbd5e1;
      --text: #0f172a; --muted: #475569; --accent: #4f46e5; --accent-hover: #4338ca;
      --pass: #059669; --fail: #dc2626; --warn: #d97706;
      --code-bg: #0f172a; --code-fg: #e2e8f0; --code-gutter: #1e293b;
    }
    :root {
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0; font-family: var(--sans); background: var(--bg); color: var(--text);
      height: 100vh; display: flex; flex-direction: column; overflow: hidden;
    }
    header {
      height: 54px; background: var(--surface); border-bottom: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between; padding: 0 18px; gap: 12px;
    }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 15px; }
    .badge {
      background: rgba(99,102,241,.18); color: var(--accent); border: 1px solid var(--accent);
      font-size: 11px; padding: 2px 7px; border-radius: 999px; font-weight: 600;
    }
    .toolbar { display: flex; align-items: center; gap: 8px; }
    select, input, textarea {
      background: var(--bg); color: var(--text); border: 1px solid var(--border);
      border-radius: 6px; padding: 7px 10px; font-size: 13px; font-family: inherit;
    }
    select:focus, input:focus, textarea:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
    button {
      background: var(--surface-2); color: var(--text); border: 1px solid var(--border);
      border-radius: 6px; padding: 7px 12px; font-size: 13px; font-weight: 500; cursor: pointer;
    }
    button:hover { border-color: var(--accent); }
    button.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    button.primary:hover { background: var(--accent-hover); }
    button.danger { background: rgba(239,68,68,.14); border-color: rgba(239,68,68,.4); color: var(--fail); }
    button.recording { background: rgba(239,68,68,.26); border-color: var(--fail); color: #fecaca; }
    button.icon-btn { padding: 4px 7px; font-size: 11px; font-family: var(--mono); }
    .error-banner {
      display: none; background: rgba(239,68,68,.16); border-bottom: 1px solid rgba(239,68,68,.45);
      color: var(--fail); padding: 8px 18px; font-size: 12px; font-family: var(--mono);
      align-items: center; justify-content: space-between; gap: 12px;
    }
    .shell { flex: 1; display: grid; grid-template-columns: 205px 1fr; min-height: 0; }
    nav.rail {
      background: var(--surface); border-right: 1px solid var(--border);
      padding: 12px 10px; display: flex; flex-direction: column; gap: 4px; overflow-y: auto;
    }
    .nav-item {
      display: flex; align-items: center; justify-content: space-between;
      padding: 9px 12px; border-radius: 7px; font-size: 13px; font-weight: 500;
      color: var(--muted); cursor: pointer; border: 1px solid transparent;
    }
    .nav-item:hover { background: var(--surface-2); color: var(--text); }
    .nav-item.active {
      background: rgba(99,102,241,.18); border-color: var(--accent); color: var(--text); font-weight: 600;
    }
    .content { min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
    .scroll { flex: 1; overflow-y: auto; padding: 20px; }
    .split { flex: 1; display: grid; grid-template-columns: 260px 1fr; min-height: 0; }
    .list-pane {
      background: var(--surface); border-right: 1px solid var(--border);
      display: flex; flex-direction: column; min-height: 0;
    }
    .pane-head {
      padding: 11px 14px; border-bottom: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between;
      font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: .5px; color: var(--muted);
    }
    .list-item {
      padding: 8px 10px; border-radius: 6px; cursor: pointer; font-size: 13px;
      display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px;
    }
    .list-item:hover { background: var(--surface-2); }
    .list-item.active { background: rgba(99,102,241,.18); border: 1px solid var(--accent); color: var(--text); font-weight: 600; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 20px; }
    .card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 16px;
      margin-bottom: 14px;
    }
    .kpi-label { font-size: 12px; color: var(--muted); }
    .kpi-value { font-size: 26px; font-weight: 700; margin-top: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid var(--border); }
    th { font-size: 11px; text-transform: uppercase; letter-spacing: .5px; color: var(--muted); }
    .bar { height: 8px; background: var(--surface-2); border-radius: 999px; overflow: hidden; min-width: 90px; }
    .bar-fill { height: 100%; background: var(--pass); }
    .chip {
      font-size: 11px; padding: 2px 7px; border-radius: 4px; font-family: var(--mono);
      background: var(--surface-2); color: var(--muted); border: 1px solid var(--border);
    }
    .chip.pass { background: rgba(16,185,129,.16); color: var(--pass); border-color: var(--pass); }
    .chip.fail { background: rgba(239,68,68,.16); color: var(--fail); border-color: var(--fail); }
    .chip.warn { background: rgba(245,158,11,.16); color: var(--warn); border-color: var(--warn); }
    .chip.app { background: rgba(99,102,241,.18); color: var(--accent); border-color: var(--accent); }
    .field-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .field { display: flex; flex-direction: column; gap: 4px; position: relative; }
    .field label { font-size: 11px; color: var(--muted); font-family: var(--mono); display: flex; justify-content: space-between; }
    .input-row { display: flex; gap: 4px; align-items: center; }
    .input-row input { flex: 1; min-width: 0; }
    .case-bar {
      display: flex; gap: 6px; align-items: center; flex-wrap: wrap;
      padding: 10px 12px; background: var(--surface); border: 1px solid var(--border);
      border-radius: 8px; margin-bottom: 12px;
    }
    .case-pill {
      padding: 5px 10px; border-radius: 6px; font-size: 12px; cursor: pointer;
      background: var(--surface-2); border: 1px solid var(--border); color: var(--muted);
    }
    .case-pill.active { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; }
    .step-card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 8px;
      padding: 12px; margin-bottom: 10px;
    }
    .step-card.teardown { border-style: dashed; border-color: var(--warn); }
    .step-card.invalid { border-color: var(--warn); }
    .step-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
    .step-title { font-family: var(--mono); font-size: 13px; font-weight: 600; color: var(--accent); }
    .suggest-box { position: relative; margin-bottom: 14px; }
    .suggest-list {
      position: absolute; top: 100%; left: 0; right: 0; max-height: 260px; overflow-y: auto;
      background: var(--surface); border: 1px solid var(--accent); border-radius: 8px;
      margin-top: 4px; z-index: 30; box-shadow: 0 12px 28px rgba(0,0,0,.45); display: none;
    }
    .suggest-item {
      padding: 8px 12px; border-bottom: 1px solid var(--border); cursor: pointer;
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
    }
    .suggest-item:hover { background: var(--surface-2); }
    .code-area {
      width: 100%; min-height: 360px; font-family: var(--mono); font-size: 13px; line-height: 1.55;
      background: var(--code-bg); color: var(--code-fg); border: 1px solid var(--border);
      border-radius: 8px; padding: 12px 14px; tab-size: 2;
    }
    .log-entry {
      font-family: var(--mono); font-size: 12px; padding: 8px 10px; border-radius: 6px;
      background: var(--code-bg); color: var(--code-fg); border: 1px solid var(--border);
      margin-bottom: 6px; white-space: pre-wrap;
    }
    .log-entry.pass { border-left: 3px solid var(--pass); }
    .log-entry.fail { border-left: 3px solid var(--fail); }
    .toast {
      position: fixed; bottom: 16px; right: 16px; background: var(--surface-2);
      border: 1px solid var(--accent); color: var(--text); padding: 10px 14px;
      border-radius: 8px; font-size: 13px; display: none; z-index: 99;
    }
    .data-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
    .data-chip {
      font-family: var(--mono); font-size: 11px; padding: 2px 7px; border-radius: 4px;
      background: rgba(99,102,241,.16); color: var(--accent); cursor: pointer; border: 1px solid var(--accent);
    }
    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(0,0,0,.55); display: none;
      align-items: flex-start; justify-content: center; padding-top: 90px; z-index: 80;
    }
    .modal {
      width: 560px; max-width: 92vw; background: var(--surface); border: 1px solid var(--accent);
      border-radius: 12px; padding: 16px; box-shadow: 0 20px 50px rgba(0,0,0,.55);
    }
    .group-card {
      background: var(--bg); border: 1px solid var(--border); border-radius: 8px;
      padding: 12px; margin-bottom: 10px;
    }
    .step-card.drag-over { border-color: var(--accent); box-shadow: 0 0 0 2px rgba(99,102,241,.35); }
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
    .tree-folder { display: flex; align-items: center; justify-content: space-between; gap: 4px; padding: 5px 6px; border-radius: 6px; cursor: pointer; font-size: 12px; font-weight: 600; color: var(--text); }
    .tree-folder:hover { background: var(--surface-2); }
    .tree-children { margin-left: 12px; padding-left: 6px; border-left: 1px solid var(--border); }
    .tree-actions { display: flex; gap: 2px; opacity: 0.7; }
    .tree-folder:hover .tree-actions, .list-item:hover .tree-actions { opacity: 1; }
    .tree-act { padding: 1px 5px; font-size: 10px; border-radius: 4px; }
    .status-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
    .status-dot.pass { background: var(--pass); }
    .status-dot.fail { background: var(--fail); }
  </style>
</head>
<body>
  <header>
    <div class="brand">
      <span>qakit studio</span>
      <span class="badge">SMART STUDIO</span>
    </div>
    <div class="toolbar">
      <button id="btn-cmd-k" class="icon-btn" title="Command Palette (Ctrl+K)">⌘K Search</button>
      <label style="font-size:12px;color:var(--muted)">App:</label>
      <select id="global-app" aria-label="Target App"></select>
      <label style="font-size:12px;color:var(--muted)">Env:</label>
      <select id="global-env" aria-label="Environment"><option value="">default</option></select>
      <label style="font-size:12px;color:var(--muted)">Browser:</label>
      <select id="global-browser" aria-label="Browser Engine">
        <option value="chromium">Chromium</option>
        <option value="firefox">Firefox</option>
        <option value="webkit">WebKit</option>
      </select>
      <label style="font-size:12px;color:var(--muted)">Run:</label>
      <select id="global-run-mode" aria-label="Run Mode">
        <option value="headless">Headless</option>
        <option value="headed">Headed</option>
        <option value="debug">Debug Slow (400ms)</option>
      </select>
      <label style="font-size:12px;color:var(--muted)">Trace:</label>
      <select id="global-trace-mode" aria-label="Trace Mode">
        <option value="on">All Runs</option>
        <option value="retain-on-failure">On Failure</option>
        <option value="off">Off</option>
      </select>
      <label style="font-size:12px;color:var(--muted)">Shots:</label>
      <select id="global-shot-mode" aria-label="Screenshot Mode">
        <option value="failure">On Failure</option>
        <option value="every">Every Step</option>
      </select>
      <label style="font-size:12px;color:var(--muted)">Theme:</label>
      <select id="theme-select" aria-label="Theme">
        <option value="midnight">Midnight</option>
        <option value="tokyo">Tokyo Night</option>
        <option value="dracula">Dracula</option>
        <option value="light">Clean Light</option>
      </select>
    </div>
  </header>

  <div class="error-banner" id="error-banner">
    <span id="error-banner-text" style="white-space:pre-wrap"></span>
    <button id="btn-dismiss-error" style="padding:3px 8px;font-size:11px">Dismiss</button>
  </div>

  <div class="shell">
    <nav class="rail" aria-label="Studio Navigation">
      <div class="nav-item active" data-nav="dashboard">1. Dashboard</div>
      <div class="nav-item" data-nav="testcase">2. Test Case</div>
      <div class="nav-item" data-nav="suite">3. Test Suite</div>
      <div class="nav-item" data-nav="data">4. Test Data</div>
      <div class="nav-item" data-nav="database">5. Database</div>
      <div class="nav-item" data-nav="config">6. Config & .env</div>
      <div class="nav-item" data-nav="recording">7. Recording</div>
      <div class="nav-item" data-nav="report">8. Report</div>
    </nav>
    <main class="content" id="view-root"></main>
  </div>

  <!-- Smart Ctrl+K Command Palette -->
  <div class="modal-backdrop" id="cmdk-backdrop">
    <div class="modal">
      <input id="cmdk-input" style="width:100%;margin-bottom:10px" placeholder="Jump to tab, test case, suite, or run suite..." />
      <div id="cmdk-results" style="max-height:300px;overflow-y:auto"></div>
    </div>
  </div>

  <!-- Smart Locator Helper Modal -->
  <div class="modal-backdrop" id="loc-backdrop">
    <div class="modal">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <strong>Smart Playwright Locator Builder</strong>
        <button id="loc-close" class="icon-btn">×</button>
      </div>
      <div class="field-grid">
        <div class="field"><label>strategy (by)</label>
          <select id="loc-by">
            <option value="role">role (getByRole)</option>
            <option value="label">label (getByLabel)</option>
            <option value="placeholder">placeholder (getByPlaceholder)</option>
            <option value="testId">testId (getByTestId)</option>
            <option value="text">text (getByText)</option>
            <option value="css">css (CSS selector)</option>
            <option value="xpath">xpath (XPath)</option>
          </select>
        </div>
        <div class="field"><label>value</label><input id="loc-val" placeholder="button / Email / #submit" /></div>
        <div class="field"><label>name (for role)</label><input id="loc-name" placeholder="Sign In" /></div>
        <div class="field"><label>frame (optional iframe)</label><input id="loc-frame" placeholder="#child-frame" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button id="loc-apply" class="primary">Apply Locator</button>
      </div>
    </div>
  </div>

  <!-- Smart Token Picker Modal ($data / $vars / $env) -->
  <div class="modal-backdrop" id="tok-backdrop">
    <div class="modal">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <strong>Insert Smart Variable ($data / $vars / $env)</strong>
        <button id="tok-close" class="icon-btn">×</button>
      </div>
      <input id="tok-filter" style="width:100%;margin-bottom:8px" placeholder="Filter tokens..." />
      <div id="tok-list" style="max-height:280px;overflow-y:auto"></div>
    </div>
  </div>

  <div class="toast" id="toast"></div>

  <script>
    const state = {
      tab: 'dashboard',
      meta: null,
      files: { tests: [], suites: [], dataFiles: [], folders: [], tree: { tests: [], suites: [], dataFiles: [] }, statuses: {} },
      collapsedFolders: {},
      selectedApp: '',
      selectedEnv: '',
      browserType: 'chromium',
      runMode: 'headless',
      traceMode: 'on',
      screenshotEveryStep: false,
      dragStep: null,
      actions: [],
      envKeys: [],
      dashboard: null,
      // Test Case (supports Multi-Case YAML assets!)
      tcPath: '',
      tcAsset: null,
      tcActiveCaseIdx: 0,
      tcRaw: '',
      tcMode: 'visual',
      tcDataKeys: [],
      tcDirty: false,
      tcAddPhase: 'steps',
      // Suite
      suitePath: '',
      suiteObj: null,
      // Data (Visual + Code)
      dataPath: '',
      dataContent: '',
      dataStructured: null,
      dataIsDynamic: false,
      dataMode: 'visual',
      dataKeys: [],
      dataPreview: null,
      // Database
      dbTables: [],
      dbSql: '',
      dbResult: null,
      // Config & .env
      configData: null,
      configActionFilter: '',
      envFile: '.env',
      envEntries: [],
      envReveal: {},
      // Recording
      recording: false,
      recUrl: '/storefront',
      recBrowser: 'chromium',
      recSteps: [],
      recRawCode: '',
      recExtractData: true,
      recTimer: null,
      // Report, Official Allure 3 & Embedded Trace Viewer
      reports: [],
      reportFilter: 'all',
      reportSubTab: 'overview',
      selectedReportId: '',
      activeTracePath: '',
      allureReportUrl: '',
      allureReportForId: '',
      allureLoading: false,
      expandedSteps: {},
      liveLogs: [],
      liveRunning: false,
      // Modal targets
      activeParamTarget: null,
    };

    function escapeHtml(val) {
      return String(val ?? '')
        .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
    }

    function showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.style.display = 'block';
      setTimeout(() => { el.style.display = 'none'; }, 2800);
    }

    function showError(msg) {
      document.getElementById('error-banner-text').textContent = msg;
      document.getElementById('error-banner').style.display = 'flex';
    }

    function clearError() {
      document.getElementById('error-banner').style.display = 'none';
    }

    async function api(url, opts) {
      const res = await fetch(url, opts);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');
      return data;
    }

    function applyTheme(theme) {
      document.documentElement.setAttribute('data-theme', theme);
      localStorage.setItem('qakit-studio-theme', theme);
      document.getElementById('theme-select').value = theme;
    }

    async function loadEnvKeys() {
      try {
        const res = await api('/api/env/keys?env=' + encodeURIComponent(state.selectedEnv));
        state.envKeys = res.keys || [];
      } catch { state.envKeys = []; }
    }

    async function bootstrap() {
      applyTheme(localStorage.getItem('qakit-studio-theme') || 'midnight');
      state.meta = await api('/api/meta');
      state.files = await api('/api/files');

      const appSel = document.getElementById('global-app');
      appSel.innerHTML = state.meta.apps
        .map(a => '<option value="' + escapeHtml(a.id) + '">' + escapeHtml(a.id) + '</option>')
        .join('');
      state.selectedApp = state.meta.apps[0]?.id || '';
      appSel.value = state.selectedApp;
      state.recUrl = state.selectedApp ? '/' + state.selectedApp : '/';

      const envSel = document.getElementById('global-env');
      envSel.innerHTML = '<option value="">default</option>' +
        state.meta.environments
          .map(e => '<option value="' + escapeHtml(e) + '">' + escapeHtml(e) + '</option>')
          .join('');

      await Promise.all([loadActions(state.selectedApp), loadEnvKeys()]);
      await switchTab('dashboard');
    }

    async function loadActions(appId) {
      if (!appId) return;
      const res = await api('/api/actions?app=' + encodeURIComponent(appId));
      state.actions = res.actions;
    }

    async function refreshFiles() {
      state.files = await api('/api/files');
    }

    async function switchTab(tab) {
      clearError();
      state.tab = tab;
      state.activeTracePath = '';
      if (tab === 'report') state.reportSubTab = 'overview';
      document.querySelectorAll('[data-nav]').forEach(el => {
        el.classList.toggle('active', el.getAttribute('data-nav') === tab);
      });

      if (tab === 'dashboard') {
        state.dashboard = await api('/api/dashboard');
      } else if (tab === 'testcase') {
        await Promise.all([refreshFiles(), loadEnvKeys()]);
        if (!state.tcPath && state.files.tests[0]) {
          await openTestCase(state.files.tests[0]);
        }
      } else if (tab === 'suite') {
        await refreshFiles();
        if (!state.suitePath && state.files.suites[0]) {
          await openSuite(state.files.suites[0]);
        }
      } else if (tab === 'data') {
        await refreshFiles();
        if (!state.dataPath && state.files.dataFiles[0]) {
          await openDataFile(state.files.dataFiles[0]);
        }
      } else if (tab === 'database') {
        await loadDbTables();
      } else if (tab === 'config') {
        state.configData = await api('/api/config');
        await loadEnvFile(state.envFile);
      } else if (tab === 'recording') {
        const snap = await api('/api/recorder/steps');
        state.recording = snap.recording;
        if (snap.steps?.length) state.recSteps = snap.steps;
        if (snap.rawCode) state.recRawCode = snap.rawCode;
      } else if (tab === 'report') {
        const res = await api('/api/reports');
        state.reports = res.reports;
        if (!state.selectedReportId && state.reports[0]) {
          state.selectedReportId = state.reports[0].id;
        }
      }
      render();
    }

    // --- Live Run ---
    async function runTarget(targetPath, caseIndex) {
      clearError();
      state.activeTracePath = '';
      state.reportSubTab = 'overview';
      state.liveLogs = [{ status: '', text: 'Running ' + targetPath + (caseIndex !== undefined ? ' (case #' + (caseIndex + 1) + ')' : '') + '...' }];
      state.liveRunning = true;
      state.tab = 'report';
      document.querySelectorAll('[data-nav]').forEach(el => {
        el.classList.toggle('active', el.getAttribute('data-nav') === 'report');
      });
      render();

      const runOpts = state.runMode === 'debug'
        ? { headed: true, slowMo: 400 }
        : state.runMode === 'headed'
          ? { headed: true }
          : { headed: false };
      const res = await fetch('/api/run/stream', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          path: targetPath,
          caseIndex,
          env: state.selectedEnv || undefined,
          browserType: state.browserType,
          trace: state.traceMode,
          screenshotEveryStep: state.screenshotEveryStep,
          ...runOpts,
        }),
      });

      if (!res.ok || !res.body) {
        let msg = 'Run request failed (' + res.status + ')';
        try {
          const errData = await res.json();
          if (errData && errData.error) msg = errData.error;
        } catch {}
        showError(msg);
        state.liveRunning = false;
        render();
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const chunks = buf.split('\\n\\n');
        buf = chunks.pop() || '';
        for (const chunk of chunks) {
          const evMatch = /event: (.*)/.exec(chunk);
          const dataMatch = /data: (.*)/.exec(chunk);
          if (!dataMatch) continue;
          const ev = evMatch?.[1]?.trim();
          const data = JSON.parse(dataMatch[1]);
          if (ev === 'run-event' && data.type === 'step:end') {
            const s = data.step;
            const prefix = data.phase === 'beforeSteps' ? '[BEFORE ' : (data.phase === 'afterSteps' ? '[AFTER ' : '[');
            state.liveLogs.push({
              status: s.status === 'passed' ? 'pass' : 'fail',
              text: prefix + s.status.toUpperCase() + '] ' + data.workerId + ' #' + (s.index + 1) + ' ' + s.action + ' (' + s.durationMs + 'ms)' + (s.error ? '\\n' + s.error : ''),
            });
          } else if (ev === 'complete') {
            state.liveLogs.push({
              status: data.status === 'passed' ? 'pass' : 'fail',
              text: 'DONE: ' + data.name + ' [' + data.status.toUpperCase() + '] (' + data.durationMs + 'ms)',
            });
          } else if (ev === 'run-error') {
            state.liveLogs.push({ status: 'fail', text: 'ERROR: ' + data.error });
          }
          render();
        }
      }
      state.liveRunning = false;
      const repRes = await api('/api/reports');
      state.reports = repRes.reports;
      if (state.reports[0]) state.selectedReportId = state.reports[0].id;
      render();
    }

    // --- Tab 1: Dashboard ---
    function renderDashboard(root) {
      const d = state.dashboard;
      if (!d) { root.innerHTML = '<div class="scroll">Loading...</div>'; return; }
      const rateText = d.overall.passRate === null ? '—' : d.overall.passRate + '%';
      const suiteRows = d.suites.map(s => {
        const pr = s.passRate === null ? '—' : s.passRate + '%';
        const pct = s.passRate ?? 0;
        const badgeCls = s.lastStatus === 'passed' ? 'pass' : (s.lastStatus === 'failed' ? 'fail' : '');
        return '<tr>' +
          '<td><strong>' + escapeHtml(s.name) + '</strong><div style="font-size:11px;color:var(--muted);font-family:var(--mono)">' + escapeHtml(s.path) + '</div></td>' +
          '<td>' + escapeHtml(s.testCount) + '</td>' +
          '<td>' + escapeHtml(s.totalRuns) + '</td>' +
          '<td><span style="color:var(--pass)">' + escapeHtml(s.passedCases) + '</span> / <span style="color:var(--fail)">' + escapeHtml(s.failedCases) + '</span></td>' +
          '<td><div style="display:flex;align-items:center;gap:8px"><div class="bar"><div class="bar-fill" style="width:' + pct + '%"></div></div><span>' + escapeHtml(pr) + '</span></div></td>' +
          '<td><span class="chip ' + badgeCls + '">' + escapeHtml(s.lastStatus) + '</span></td>' +
          '<td><button class="primary" data-dash-run="' + escapeHtml(s.path) + '" style="padding:4px 10px;font-size:12px">Run Suite</button></td>' +
        '</tr>';
      }).join('');

      root.innerHTML = '<div class="scroll">' +
        '<h2 style="margin:0 0 16px;font-size:18px">Dashboard — Suites & Pass/Fail Overview</h2>' +
        '<div class="kpi-grid">' +
          '<div class="card"><div class="kpi-label">Target Apps</div><div class="kpi-value">' + escapeHtml(d.counts.apps) + '</div></div>' +
          '<div class="card"><div class="kpi-label">YAML Assets</div><div class="kpi-value">' + escapeHtml(d.counts.tests) + '</div></div>' +
          '<div class="card"><div class="kpi-label">Test Suites</div><div class="kpi-value">' + escapeHtml(d.counts.suites) + '</div></div>' +
          '<div class="card"><div class="kpi-label">Overall Pass Rate</div><div class="kpi-value" style="color:var(--pass)">' + escapeHtml(rateText) + '</div></div>' +
        '</div>' +
        '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><strong>Test Suites</strong><button id="btn-dash-refresh" style="font-size:12px">Refresh</button></div>' +
          '<table><thead><tr><th>Suite</th><th>YAML Files</th><th>Runs</th><th>Pass / Fail</th><th>Pass Rate</th><th>Last Status</th><th>Action</th></tr></thead>' +
          '<tbody>' + (suiteRows || '<tr><td colspan="7" style="color:var(--muted)">No suites yet.</td></tr>') + '</tbody></table>' +
        '</div>' +
      '</div>';

      document.getElementById('btn-dash-refresh').onclick = () => switchTab('dashboard');
      root.querySelectorAll('[data-dash-run]').forEach(btn => {
        btn.onclick = () => runTarget(btn.getAttribute('data-dash-run')).catch(e => showError(e.message));
      });
    }

    // --- Tab 2: Multi-Case YAML Asset Editor ---
    function getActiveCase() {
      if (!state.tcAsset) return null;
      if (Array.isArray(state.tcAsset.cases)) {
        return state.tcAsset.cases[state.tcActiveCaseIdx] || state.tcAsset.cases[0];
      }
      return state.tcAsset;
    }

    async function openTestCase(rel) {
      const res = await api('/api/test?path=' + encodeURIComponent(rel));
      state.tcPath = rel;
      state.tcAsset = res.asset || res.testCase;
      state.tcActiveCaseIdx = 0;
      if (Array.isArray(state.tcAsset.cases)) {
        state.tcAsset.cases.forEach(c => { c.afterSteps = c.afterSteps || []; });
      } else {
        state.tcAsset.afterSteps = state.tcAsset.afterSteps || [];
      }
      state.tcRaw = res.rawYaml;
      state.tcDataKeys = res.dataKeys || [];
      state.tcDirty = false;
      if (state.tcAsset.app && state.tcAsset.app !== state.selectedApp) {
        state.selectedApp = state.tcAsset.app;
        document.getElementById('global-app').value = state.selectedApp;
        await loadActions(state.selectedApp);
      }
    }

    function getActionSchema(actionId) {
      return state.actions.find(a => a.id === actionId)?.jsonSchema || {};
    }

    function getMissingRequiredFields(step) {
      const schema = getActionSchema(step.action);
      const req = schema.required || [];
      return req.filter(k => step.with?.[k] === undefined || step.with?.[k] === '');
    }

    function getCasePhaseList(activeCase, phase) {
      if (phase === 'beforeSteps') return (activeCase.beforeSteps = activeCase.beforeSteps || []);
      if (phase === 'afterSteps') return (activeCase.afterSteps = activeCase.afterSteps || []);
      return (activeCase.steps = activeCase.steps || []);
    }

    function renderStepCards(list, phase) {
      const phaseTag = phase === 'beforeSteps' ? '[BEFORE] ' : (phase === 'afterSteps' ? '[AFTER] ' : '');
      return list.map((step, idx) => {
        const schema = getActionSchema(step.action);
        const props = schema.properties || {};
        const missing = getMissingRequiredFields(step);
        const keys = Array.from(new Set([...Object.keys(props), ...Object.keys(step.with || {})]));
        let html = '<div class="step-card ' + (phase === 'afterSteps' ? 'teardown ' : '') + (missing.length ? 'invalid' : '') + '" draggable="true" data-drag-phase="' + phase + '" data-drag-idx="' + idx + '">' +
          '<div class="step-head">' +
            '<div style="display:flex;align-items:center;gap:8px">' +
              '<span class="drag-handle" title="Drag to reorder">⋮⋮</span>' +
              '<span class="step-title">' + phaseTag + '#' + (idx + 1) + ' ' + escapeHtml(step.action) + '</span>' +
              (missing.length ? '<span class="chip warn">Missing: ' + escapeHtml(missing.join(', ')) + '</span>' : '<span class="chip pass">valid</span>') +
            '</div>' +
            '<div style="display:flex;gap:4px">' +
              '<button data-phase="' + phase + '" data-dup="' + idx + '" class="icon-btn" title="Duplicate step">⧉</button>' +
              '<button data-phase="' + phase + '" data-up="' + idx + '" class="icon-btn">↑</button>' +
              '<button data-phase="' + phase + '" data-down="' + idx + '" class="icon-btn">↓</button>' +
              '<button class="danger icon-btn" data-phase="' + phase + '" data-del="' + idx + '">×</button>' +
            '</div>' +
          '</div>' +
          '<div class="field-grid">' +
            '<div class="field"><label>step name</label><input data-phase="' + phase + '" data-step="' + idx + '" data-sname="1" value="' + escapeHtml(step.name || '') + '" /></div>' +
            '<div class="field"><label>saveAs (creates $vars.*)</label><input data-phase="' + phase + '" data-step="' + idx + '" data-saveas="1" value="' + escapeHtml(step.saveAs || '') + '" /></div>';
        for (const k of keys) {
          const val = step.with?.[k];
          const strVal = typeof val === 'object' && val !== null ? JSON.stringify(val) : (val ?? '');
          const isReq = (schema.required || []).includes(k);
          const isSel = k === 'selector' || k === 'source' || k === 'target';
          html += '<div class="field"><label><span>' + escapeHtml(k) + (isReq ? ' *' : '') + '</span></label>' +
            '<div class="input-row">' +
              '<input data-phase="' + phase + '" data-step="' + idx + '" data-param="' + escapeHtml(k) + '" value="' + escapeHtml(strVal) + '" />' +
              '<button class="icon-btn" title="Insert $data / $vars / $env" data-tok-phase="' + phase + '" data-tok-step="' + idx + '" data-tok-param="' + escapeHtml(k) + '">{$}</button>' +
              (isSel ? '<button class="icon-btn" title="Smart Playwright Locator Helper" data-loc-phase="' + phase + '" data-loc-step="' + idx + '" data-loc-param="' + escapeHtml(k) + '">⌖</button>' : '') +
            '</div></div>';
        }
        html += '</div></div>';
        return html;
      }).join('');
    }

    // --- Shared Collapsible Folder Tree Component (Test Assets / Suites / Data) ---
    function renderFolderTree(nodes, opts) {
      if (!nodes || nodes.length === 0) {
        return '<div style="font-size:12px;color:var(--muted)">No files or folders yet.</div>';
      }
      const statuses = state.files.statuses || {};
      return nodes.map(node => {
        if (node.kind === 'folder') {
          const collapsed = Boolean(state.collapsedFolders[node.path]);
          const folderActions =
            (opts.kind === 'test'
              ? '<button class="tree-act" title="Run all tests in folder" data-tree-run-folder="' + escapeHtml(node.path) + '">▶</button>' +
                '<button class="tree-act" title="Add folder to suite" data-tree-add-suite="' + escapeHtml(node.path) + '">+S</button>'
              : '') +
            '<button class="tree-act" title="New file in folder" data-tree-new-in="' + escapeHtml(node.path) + '">+</button>' +
            '<button class="tree-act" title="Rename / Move folder" data-tree-move="' + escapeHtml(node.path) + '">✎</button>' +
            '<button class="tree-act danger" title="Delete folder" data-tree-del="' + escapeHtml(node.path) + '">×</button>';
          return '<div>' +
            '<div class="tree-folder" data-tree-toggle="' + escapeHtml(node.path) + '">' +
              '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + (collapsed ? '▸ 📁 ' : '▾ 📂 ') + escapeHtml(node.name) + '</span>' +
              '<span class="tree-actions">' + folderActions + '</span>' +
            '</div>' +
            (collapsed ? '' : '<div class="tree-children">' + renderFolderTree(node.children || [], opts) + '</div>') +
          '</div>';
        }
        const isActive = node.path === opts.activePath;
        const st = opts.kind === 'test' ? statuses[node.path] : undefined;
        const dot = st ? '<span class="status-dot ' + (st === 'passed' ? 'pass' : 'fail') + '" title="Last run: ' + escapeHtml(st) + '"></span>' : '';
        return '<div class="list-item ' + (isActive ? 'active' : '') + '" data-tree-open="' + escapeHtml(node.path) + '">' +
          '<span style="display:flex;align-items:center;gap:6px;overflow:hidden"><span style="overflow:hidden;text-overflow:ellipsis">' + dot + ' ' + escapeHtml(node.name) + '</span></span>' +
          '<span class="tree-actions">' +
            '<button class="tree-act" title="Rename / Move file" data-tree-move="' + escapeHtml(node.path) + '">✎</button>' +
            '<button class="tree-act danger" title="Delete file" data-tree-del="' + escapeHtml(node.path) + '">×</button>' +
          '</span>' +
        '</div>';
      }).join('');
    }

    function bindFolderTreeActions(root, opts) {
      root.querySelectorAll('[data-tree-toggle]').forEach(el => {
        el.onclick = (e) => {
          if (e.target.closest('.tree-actions')) return;
          const p = el.getAttribute('data-tree-toggle');
          state.collapsedFolders[p] = !state.collapsedFolders[p];
          render();
        };
      });
      root.querySelectorAll('[data-tree-open]').forEach(el => {
        el.onclick = (e) => {
          if (e.target.closest('.tree-actions')) return;
          opts.onOpen(el.getAttribute('data-tree-open'));
        };
      });
      root.querySelectorAll('[data-tree-new-in]').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          opts.onNewFile(btn.getAttribute('data-tree-new-in'));
        };
      });
      root.querySelectorAll('[data-tree-run-folder]').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          runTarget(btn.getAttribute('data-tree-run-folder')).catch(err => showError(err.message));
        };
      });
      root.querySelectorAll('[data-tree-add-suite]').forEach(btn => {
        btn.onclick = async (e) => {
          e.stopPropagation();
          const folder = btn.getAttribute('data-tree-add-suite');
          const defaultSuite = state.files.suites[0] || 'suites/regression.suite.json';
          const suitePath = prompt('Add all YAML tests in "' + folder + '" to suite (.suite.json):', defaultSuite);
          if (!suitePath) return;
          try {
            const res = await api('/api/suite/add-folder', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ suitePath: suitePath.trim(), folder }),
            });
            await refreshFiles();
            showToast('Added ' + res.addedCount + ' test(s) to ' + res.suitePath + ' (total ' + res.totalTests + ')');
            render();
          } catch (err) { showError(err.message); }
        };
      });
      root.querySelectorAll('[data-tree-move]').forEach(btn => {
        btn.onclick = async (e) => {
          e.stopPropagation();
          const from = btn.getAttribute('data-tree-move');
          const to = prompt('Rename or move "' + from + '" to:', from);
          if (!to || to.trim() === from) return;
          try {
            const res = await api('/api/assets/move', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ from, to: to.trim() }),
            });
            if (state.tcPath === from) state.tcPath = res.to;
            if (state.suitePath === from) state.suitePath = res.to;
            if (state.dataPath === from) state.dataPath = res.to;
            await refreshFiles();
            const refNotes = [];
            if (res.updatedSuites.length) refNotes.push(res.updatedSuites.length + ' suite(s)');
            if (res.updatedYamlFiles.length) refNotes.push(res.updatedYamlFiles.length + ' yaml(s)');
            showToast('Moved to ' + res.to + (refNotes.length ? ' (auto-updated ' + refNotes.join(', ') + ')' : ''));
            render();
          } catch (err) { showError(err.message); }
        };
      });
      root.querySelectorAll('[data-tree-del]').forEach(btn => {
        btn.onclick = async (e) => {
          e.stopPropagation();
          const target = btn.getAttribute('data-tree-del');
          if (!confirm('Delete "' + target + '"?')) return;
          try {
            await api('/api/assets?path=' + encodeURIComponent(target), { method: 'DELETE' });
            if (state.tcPath === target || state.tcPath.startsWith(target + '/')) { state.tcPath = ''; state.tcAsset = null; }
            if (state.suitePath === target || state.suitePath.startsWith(target + '/')) { state.suitePath = ''; state.suiteObj = null; }
            if (state.dataPath === target || state.dataPath.startsWith(target + '/')) { state.dataPath = ''; state.dataStructured = null; }
            await refreshFiles();
            showToast('Deleted ' + target);
            render();
          } catch (err) { showError(err.message); }
        };
      });
    }

    async function promptCreateFolder(defaultPrefix) {
      const p = prompt('New folder path (e.g. ' + defaultPrefix + '/auth):', defaultPrefix + '/feature');
      if (!p) return;
      try {
        await api('/api/folders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: p.trim() }) });
        await refreshFiles();
        showToast('Created folder ' + p.trim());
        render();
      } catch (err) { showError(err.message); }
    }

    function renderTestCaseTab(root) {
      const listHtml = renderFolderTree(state.files.tree?.tests || [], { kind: 'test', activePath: state.tcPath });

      let editorHtml = '<p style="color:var(--muted)">Select or create a YAML test asset.</p>';
      if (state.tcAsset) {
        const isMulti = Array.isArray(state.tcAsset.cases);
        const activeCase = getActiveCase();

        const headerBar = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">' +
          '<div style="display:flex;gap:6px;align-items:center">' +
            '<button id="btn-mode-visual" class="' + (state.tcMode === 'visual' ? 'primary' : '') + '">Visual Builder</button>' +
            '<button id="btn-mode-yaml" class="' + (state.tcMode === 'yaml' ? 'primary' : '') + '">Raw YAML</button>' +
            '<span style="font-size:12px;color:var(--muted);font-family:var(--mono)">' + escapeHtml(state.tcPath) + (state.tcDirty ? ' *' : '') + '</span>' +
          '</div>' +
          '<div style="display:flex;gap:6px">' +
            '<button id="btn-tc-save">Save YAML</button>' +
            '<button id="btn-tc-del" class="danger">Delete</button>' +
            (isMulti ? '<button id="btn-tc-run-case">Run This Case</button>' : '') +
            '<button id="btn-tc-run-all" class="primary">' + (isMulti ? 'Run All Cases' : 'Run Test') + '</button>' +
          '</div>' +
        '</div>';

        if (state.tcMode === 'yaml') {
          editorHtml = headerBar + '<textarea id="tc-raw-ta" class="code-area"></textarea>';
        } else {
          const dataList = '<datalist id="tc-data-list">' + state.files.dataFiles.map(d => '<option value="' + escapeHtml(d) + '"></option>').join('') + '</datalist>';
          const chips = state.tcDataKeys.length
            ? '<div class="data-chips">' + state.tcDataKeys.slice(0, 14).map(k => '<span class="data-chip" data-copy="' + escapeHtml(k) + '">' + escapeHtml(k) + '</span>').join('') + '</div>'
            : '';

          // Multi-Case bar inside YAML asset
          const casePills = isMulti
            ? state.tcAsset.cases.map((c, idx) =>
                '<span class="case-pill ' + (idx === state.tcActiveCaseIdx ? 'active' : '') + '" data-case-idx="' + idx + '">' + (idx + 1) + '. ' + escapeHtml(c.name) + '</span>'
              ).join('')
            : '<span class="case-pill active">1. ' + escapeHtml(state.tcAsset.name) + '</span>';

          const caseBarHtml = '<div class="case-bar">' +
            '<span style="font-size:11px;color:var(--muted);font-weight:600;margin-right:4px">CASES IN YAML:</span>' +
            casePills +
            '<button id="btn-add-case" class="icon-btn">+ Add Case</button>' +
            '<button id="btn-dup-case" class="icon-btn">Duplicate</button>' +
            (isMulti && state.tcAsset.cases.length > 1 ? '<button id="btn-del-case" class="danger icon-btn">Remove Case</button>' : '') +
          '</div>';

          editorHtml = headerBar + dataList +
            '<div class="card"><div class="field-grid">' +
              '<div class="field"><label>asset name</label><input id="tc-name" value="' + escapeHtml(state.tcAsset.name || '') + '" /></div>' +
              '<div class="field"><label>tags (comma-separated)</label><input id="tc-tags" value="' + escapeHtml((state.tcAsset.tags || []).join(', ')) + '" /></div>' +
              '<div class="field" style="grid-column:span 2"><label>shared data (.data.ts / .data.js)</label><input id="tc-data" list="tc-data-list" value="' + escapeHtml(state.tcAsset.data || '') + '" placeholder="../data/checkout.data.ts" /></div>' +
            '</div>' + chips + '</div>' +
            caseBarHtml +
            '<div class="card" style="padding:10px 12px"><div class="field-grid">' +
              (isMulti ? '<div class="field"><label>active case name</label><input id="case-name-input" value="' + escapeHtml(activeCase.name || '') + '" /></div>' : '') +
              '<div class="field"><label>data-driven forEach (optional, e.g. $data.users → $row.*)</label><input id="case-foreach-input" value="' + escapeHtml(activeCase.forEach || '') + '" placeholder="$data.users" /></div>' +
            '</div></div>' +
            '<div class="suggest-box">' +
              '<div style="display:flex;gap:8px">' +
                '<input id="action-suggest-input" style="flex:1" placeholder="Type to search & insert scoped action for ' + escapeHtml(state.selectedApp) + ' (App + Global)..." autocomplete="off" />' +
                '<select id="tc-add-phase">' +
                  '<option value="beforeSteps"' + (state.tcAddPhase === 'beforeSteps' ? ' selected' : '') + '>Add to beforeSteps</option>' +
                  '<option value="steps"' + (state.tcAddPhase === 'steps' ? ' selected' : '') + '>Add to steps</option>' +
                  '<option value="afterSteps"' + (state.tcAddPhase === 'afterSteps' ? ' selected' : '') + '>Add to afterSteps</option>' +
                '</select>' +
              '</div>' +
              '<div class="suggest-list" id="action-suggest-list"></div>' +
            '</div>' +
            ((activeCase.beforeSteps && activeCase.beforeSteps.length > 0) || state.tcAddPhase === 'beforeSteps'
              ? '<div style="font-size:11px;color:var(--muted);margin:8px 0 6px;font-weight:600">BEFORE STEPS / SETUP (' + (activeCase.beforeSteps?.length || 0) + ')</div>' +
                (renderStepCards(activeCase.beforeSteps || [], 'beforeSteps') || '<p style="font-size:12px;color:var(--muted)">No setup steps.</p>')
              : '') +
            '<div style="font-size:11px;color:var(--muted);margin:8px 0 6px;font-weight:600">STEPS (' + (activeCase.steps?.length || 0) + ')</div>' +
            renderStepCards(activeCase.steps || [], 'steps') +
            '<div style="font-size:11px;color:var(--muted);margin:14px 0 6px;font-weight:600">AFTER STEPS / TEARDOWN (' + (activeCase.afterSteps?.length || 0) + ')</div>' +
            (renderStepCards(activeCase.afterSteps || [], 'afterSteps') || '<p style="font-size:12px;color:var(--muted)">No teardown steps.</p>');
        }
      }

      root.innerHTML = '<div class="split">' +
        '<div class="list-pane">' +
          '<div class="pane-head"><span>Test Assets</span><div style="display:flex;gap:4px"><button id="btn-tc-folder" style="padding:3px 6px;font-size:11px">+ Folder</button><button id="btn-tc-new" style="padding:3px 8px;font-size:11px">+ YAML</button></div></div>' +
          '<div class="scroll" style="padding:10px">' + listHtml + '</div>' +
        '</div>' +
        '<div class="scroll">' + editorHtml + '</div>' +
      '</div>';

      const createNewTc = async (dirPrefix) => {
        const defaultPath = (dirPrefix || 'tests') + '/feature.yaml';
        const p = prompt('New YAML test asset path:', defaultPath);
        if (!p) return;
        state.tcPath = p.trim();
        state.tcAsset = {
          name: 'Feature Test Asset',
          app: state.selectedApp,
          tags: ['smoke'],
          cases: [{ name: 'Happy Path', steps: [{ action: 'ui.goto', with: { url: '/' } }], afterSteps: [] }],
        };
        state.tcActiveCaseIdx = 0;
        state.tcMode = 'visual';
        await saveTestCase();
        await refreshFiles();
        render();
      };
      bindFolderTreeActions(root, {
        kind: 'test',
        onOpen: (p) => openTestCase(p).then(render).catch(e => showError(e.message)),
        onNewFile: (dir) => createNewTc(dir).catch(e => showError(e.message)),
      });
      document.getElementById('btn-tc-folder').onclick = () => promptCreateFolder('tests');
      document.getElementById('btn-tc-new').onclick = () => createNewTc('tests').catch(e => showError(e.message));

      if (!state.tcAsset) return;

      document.getElementById('btn-mode-visual').onclick = () => toggleTcMode('visual');
      document.getElementById('btn-mode-yaml').onclick = () => toggleTcMode('yaml');
      document.getElementById('btn-tc-save').onclick = () => saveTestCase().then(render).catch(e => showError(e.message));
      document.getElementById('btn-tc-run-all').onclick = async () => {
        try { await saveTestCase(); await runTarget(state.tcPath); } catch (e) { showError(e.message); }
      };
      const runCaseBtn = document.getElementById('btn-tc-run-case');
      if (runCaseBtn) {
        runCaseBtn.onclick = async () => {
          try { await saveTestCase(); await runTarget(state.tcPath, state.tcActiveCaseIdx); } catch (e) { showError(e.message); }
        };
      }
      document.getElementById('btn-tc-del').onclick = async () => {
        if (!confirm('Delete "' + state.tcPath + '"?')) return;
        await api('/api/test?path=' + encodeURIComponent(state.tcPath), { method: 'DELETE' });
        state.tcPath = ''; state.tcAsset = null;
        await refreshFiles();
        showToast('Deleted YAML asset');
        render();
      };

      if (state.tcMode === 'yaml') {
        const ta = document.getElementById('tc-raw-ta');
        ta.value = state.tcRaw;
        ta.oninput = () => { state.tcRaw = ta.value; state.tcDirty = true; };
        return;
      }

      const activeCase = getActiveCase();

      // Multi-case controls
      root.querySelectorAll('[data-case-idx]').forEach(el => {
        el.onclick = () => { state.tcActiveCaseIdx = Number(el.getAttribute('data-case-idx')); render(); };
      });
      document.getElementById('btn-add-case').onclick = () => {
        if (!Array.isArray(state.tcAsset.cases)) {
          const first = {
            name: state.tcAsset.name,
            ...(state.tcAsset.forEach ? { forEach: state.tcAsset.forEach } : {}),
            ...(state.tcAsset.beforeSteps?.length ? { beforeSteps: state.tcAsset.beforeSteps } : {}),
            steps: state.tcAsset.steps || [],
            afterSteps: state.tcAsset.afterSteps || [],
          };
          delete state.tcAsset.forEach;
          delete state.tcAsset.beforeSteps;
          delete state.tcAsset.steps;
          delete state.tcAsset.afterSteps;
          state.tcAsset.cases = [first];
        }
        state.tcAsset.cases.push({ name: 'Case ' + (state.tcAsset.cases.length + 1), steps: [{ action: 'ui.goto', with: { url: '/' } }], afterSteps: [] });
        state.tcActiveCaseIdx = state.tcAsset.cases.length - 1;
        state.tcDirty = true;
        render();
      };
      document.getElementById('btn-dup-case').onclick = () => {
        if (!Array.isArray(state.tcAsset.cases)) {
          const first = {
            name: state.tcAsset.name,
            ...(state.tcAsset.forEach ? { forEach: state.tcAsset.forEach } : {}),
            ...(state.tcAsset.beforeSteps?.length ? { beforeSteps: state.tcAsset.beforeSteps } : {}),
            steps: state.tcAsset.steps || [],
            afterSteps: state.tcAsset.afterSteps || [],
          };
          delete state.tcAsset.forEach;
          delete state.tcAsset.beforeSteps;
          delete state.tcAsset.steps;
          delete state.tcAsset.afterSteps;
          state.tcAsset.cases = [first];
        }
        const clone = JSON.parse(JSON.stringify(state.tcAsset.cases[state.tcActiveCaseIdx]));
        clone.name = clone.name + ' (Copy)';
        state.tcAsset.cases.push(clone);
        state.tcActiveCaseIdx = state.tcAsset.cases.length - 1;
        state.tcDirty = true;
        render();
      };
      const delCaseBtn = document.getElementById('btn-del-case');
      if (delCaseBtn) {
        delCaseBtn.onclick = () => {
          state.tcAsset.cases.splice(state.tcActiveCaseIdx, 1);
          state.tcActiveCaseIdx = Math.max(0, state.tcActiveCaseIdx - 1);
          state.tcDirty = true;
          render();
        };
      }
      const caseNameInput = document.getElementById('case-name-input');
      if (caseNameInput) {
        caseNameInput.oninput = (e) => { activeCase.name = e.target.value; state.tcDirty = true; };
      }
      const forEachInput = document.getElementById('case-foreach-input');
      if (forEachInput) {
        forEachInput.oninput = (e) => { activeCase.forEach = e.target.value.trim() || undefined; state.tcDirty = true; };
      }

      // Inline Scoped Action Suggestions
      const sInput = document.getElementById('action-suggest-input');
      const sList = document.getElementById('action-suggest-list');
      const renderSuggestions = (query) => {
        const q = (query || '').toLowerCase();
        const matches = state.actions.filter(a => a.id.toLowerCase().includes(q) || a.description.toLowerCase().includes(q));
        sList.innerHTML = matches.slice(0, 25).map(a =>
          '<div class="suggest-item" data-pick-action="' + escapeHtml(a.id) + '">' +
            '<div><div style="font-family:var(--mono);font-size:12px;font-weight:600">' + escapeHtml(a.id) + '</div><div style="font-size:11px;color:var(--muted)">' + escapeHtml(a.description) + '</div></div>' +
            '<span class="chip ' + (a.scope !== 'global' ? 'app' : '') + '">' + escapeHtml(a.scope) + '</span>' +
          '</div>'
        ).join('') || '<div style="padding:10px;font-size:12px;color:var(--muted)">No matching actions</div>';
        sList.style.display = 'block';
        sList.querySelectorAll('[data-pick-action]').forEach(item => {
          item.onmousedown = (e) => {
            e.preventDefault();
            const aid = item.getAttribute('data-pick-action');
            const target = getCasePhaseList(activeCase, state.tcAddPhase);
            target.push({ action: aid, with: {} });
            state.tcDirty = true;
            sList.style.display = 'none';
            render();
            showToast('Inserted ' + aid);
          };
        });
      };
      sInput.onfocus = () => renderSuggestions(sInput.value);
      sInput.oninput = () => renderSuggestions(sInput.value);
      sInput.onblur = () => setTimeout(() => { sList.style.display = 'none'; }, 150);
      document.getElementById('tc-add-phase').onchange = (e) => { state.tcAddPhase = e.target.value; render(); };

      document.getElementById('tc-name').oninput = (e) => { state.tcAsset.name = e.target.value; state.tcDirty = true; };
      document.getElementById('tc-tags').oninput = (e) => { state.tcAsset.tags = e.target.value.split(',').map(s => s.trim()).filter(Boolean); state.tcDirty = true; };
      document.getElementById('tc-data').onchange = async (e) => {
        state.tcAsset.data = e.target.value.trim() || undefined;
        state.tcDirty = true;
        if (state.tcAsset.data) {
          try {
            const r = await api('/api/data-keys?path=' + encodeURIComponent(state.tcAsset.data) + '&relativeTo=' + encodeURIComponent(state.tcPath));
            state.tcDataKeys = r.keys || [];
          } catch { state.tcDataKeys = []; }
          render();
        }
      };
      root.querySelectorAll('[data-copy]').forEach(el => {
        el.onclick = () => { navigator.clipboard?.writeText(el.getAttribute('data-copy')); showToast('Copied ' + el.getAttribute('data-copy')); };
      });

      const getList = (phase) => getCasePhaseList(activeCase, phase);
      root.querySelectorAll('[data-param]').forEach(el => {
        el.oninput = (e) => {
          const list = getList(el.getAttribute('data-phase'));
          const idx = Number(el.getAttribute('data-step'));
          const key = el.getAttribute('data-param');
          const raw = e.target.value;
          list[idx].with = list[idx].with || {};
          if (raw === '') { delete list[idx].with[key]; }
          else {
            try {
              list[idx].with[key] = (raw.startsWith('{') || raw.startsWith('[') || raw === 'true' || raw === 'false' || /^-?\\d+(\\.\\d+)?$/.test(raw)) ? JSON.parse(raw) : raw;
            } catch { list[idx].with[key] = raw; }
          }
          state.tcDirty = true;
        };
      });
      root.querySelectorAll('[data-tok-param]').forEach(btn => {
        btn.onclick = () => openTokenModal(btn.getAttribute('data-tok-phase'), Number(btn.getAttribute('data-tok-step')), btn.getAttribute('data-tok-param'));
      });
      root.querySelectorAll('[data-loc-param]').forEach(btn => {
        btn.onclick = () => openLocatorModal(btn.getAttribute('data-loc-phase'), Number(btn.getAttribute('data-loc-step')), btn.getAttribute('data-loc-param'));
      });
      root.querySelectorAll('[data-sname]').forEach(el => {
        el.oninput = (e) => { getList(el.getAttribute('data-phase'))[Number(el.getAttribute('data-step'))].name = e.target.value || undefined; state.tcDirty = true; };
      });
      root.querySelectorAll('[data-saveas]').forEach(el => {
        el.oninput = (e) => { getList(el.getAttribute('data-phase'))[Number(el.getAttribute('data-step'))].saveAs = e.target.value || undefined; state.tcDirty = true; };
      });
      root.querySelectorAll('[data-dup]').forEach(el => {
        el.onclick = () => {
          const l = getList(el.getAttribute('data-phase'));
          const i = Number(el.getAttribute('data-dup'));
          l.splice(i + 1, 0, JSON.parse(JSON.stringify(l[i])));
          state.tcDirty = true;
          render();
          showToast('Duplicated step #' + (i + 1));
        };
      });
      root.querySelectorAll('[data-del]').forEach(el => {
        el.onclick = () => { getList(el.getAttribute('data-phase')).splice(Number(el.getAttribute('data-del')), 1); state.tcDirty = true; render(); };
      });
      root.querySelectorAll('[data-up]').forEach(el => {
        el.onclick = () => { const l = getList(el.getAttribute('data-phase')); const i = Number(el.getAttribute('data-up')); if (i > 0) { [l[i-1], l[i]] = [l[i], l[i-1]]; state.tcDirty = true; render(); } };
      });
      root.querySelectorAll('[data-down]').forEach(el => {
        el.onclick = () => { const l = getList(el.getAttribute('data-phase')); const i = Number(el.getAttribute('data-down')); if (i < l.length - 1) { [l[i+1], l[i]] = [l[i], l[i+1]]; state.tcDirty = true; render(); } };
      });
      root.querySelectorAll('[data-drag-phase]').forEach(card => {
        card.ondragstart = (e) => {
          state.dragStep = { phase: card.getAttribute('data-drag-phase'), idx: Number(card.getAttribute('data-drag-idx')) };
          e.dataTransfer.effectAllowed = 'move';
        };
        card.ondragover = (e) => {
          if (!state.dragStep || state.dragStep.phase !== card.getAttribute('data-drag-phase')) return;
          e.preventDefault();
          card.classList.add('drag-over');
        };
        card.ondragleave = () => card.classList.remove('drag-over');
        card.ondrop = (e) => {
          e.preventDefault();
          card.classList.remove('drag-over');
          const targetPhase = card.getAttribute('data-drag-phase');
          const targetIdx = Number(card.getAttribute('data-drag-idx'));
          if (!state.dragStep || state.dragStep.phase !== targetPhase || state.dragStep.idx === targetIdx) return;
          const list = getList(targetPhase);
          const [moved] = list.splice(state.dragStep.idx, 1);
          list.splice(targetIdx, 0, moved);
          state.dragStep = null;
          state.tcDirty = true;
          render();
        };
      });
    }

    async function toggleTcMode(nextMode) {
      if (nextMode === state.tcMode || !state.tcAsset) return;
      clearError();
      try {
        const res = await api('/api/test/convert', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(nextMode === 'yaml'
            ? { path: state.tcPath, asset: { ...state.tcAsset, app: state.selectedApp } }
            : { path: state.tcPath, rawYaml: state.tcRaw }),
        });
        state.tcAsset = res.asset;
        state.tcRaw = res.rawYaml;
        state.tcActiveCaseIdx = Array.isArray(state.tcAsset.cases)
          ? Math.min(state.tcActiveCaseIdx, Math.max(0, state.tcAsset.cases.length - 1))
          : 0;
        state.tcMode = nextMode;
        render();
      } catch (e) { showError(e.message); }
    }

    async function saveTestCase() {
      if (!state.tcPath || !state.tcAsset) return;
      state.tcAsset.app = state.selectedApp;
      const saved = await api('/api/test', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(state.tcMode === 'yaml' ? { path: state.tcPath, rawYaml: state.tcRaw } : { path: state.tcPath, asset: state.tcAsset }),
      });
      state.tcAsset = saved.asset;
      state.tcRaw = saved.rawYaml;
      state.tcActiveCaseIdx = Array.isArray(state.tcAsset.cases)
        ? Math.min(state.tcActiveCaseIdx, Math.max(0, state.tcAsset.cases.length - 1))
        : 0;
      state.tcDirty = false;
      showToast('Saved ' + state.tcPath);
    }

    // --- Smart Token Picker ($data / $vars / $env) ---
    function openTokenModal(phase, stepIdx, paramKey) {
      state.activeParamTarget = { phase, stepIdx, paramKey };
      const activeCase = getActiveCase();
      const beforeVars = (activeCase?.beforeSteps || []).map(s => s.saveAs).filter(Boolean).map(v => '$vars.' + v);
      const stepVars = (activeCase?.steps || []).slice(0, phase === 'steps' ? stepIdx : undefined).map(s => s.saveAs).filter(Boolean).map(v => '$vars.' + v);
      const vars = Array.from(new Set([...beforeVars, ...(phase === 'beforeSteps' ? [] : stepVars)]));
      const allTokens = [
        ...state.tcDataKeys.map(t => ({ token: t, kind: '$data' })),
        ...(activeCase?.forEach ? [{ token: '$row', kind: '$row' }, { token: '$rowIndex', kind: '$row' }] : []),
        ...vars.map(t => ({ token: t, kind: '$vars' })),
        ...state.envKeys.map(t => ({ token: t, kind: '$env' })),
      ];
      const backdrop = document.getElementById('tok-backdrop');
      const filterInput = document.getElementById('tok-filter');
      const listEl = document.getElementById('tok-list');
      const draw = (q) => {
        const ql = (q || '').toLowerCase();
        const items = allTokens.filter(x => x.token.toLowerCase().includes(ql));
        listEl.innerHTML = items.map(x =>
          '<div class="suggest-item" data-use-tok="' + escapeHtml(x.token) + '"><span style="font-family:var(--mono);font-size:12px">' + escapeHtml(x.token) + '</span><span class="chip app">' + escapeHtml(x.kind) + '</span></div>'
        ).join('') || '<p style="font-size:12px;color:var(--muted)">No $data, $vars, or $env tokens found yet.</p>';
        listEl.querySelectorAll('[data-use-tok]').forEach(el => {
          el.onclick = () => {
            const tok = el.getAttribute('data-use-tok');
            const targetList = getCasePhaseList(activeCase, phase);
            targetList[stepIdx].with = targetList[stepIdx].with || {};
            targetList[stepIdx].with[paramKey] = tok;
            state.tcDirty = true;
            backdrop.style.display = 'none';
            render();
          };
        });
      };
      filterInput.value = '';
      filterInput.oninput = () => draw(filterInput.value);
      draw('');
      backdrop.style.display = 'flex';
      filterInput.focus();
    }

    // --- Smart Visual Locator Builder Modal ---
    function openLocatorModal(phase, stepIdx, paramKey) {
      state.activeParamTarget = { phase, stepIdx, paramKey };
      document.getElementById('loc-by').value = 'role';
      document.getElementById('loc-val').value = '';
      document.getElementById('loc-name').value = '';
      document.getElementById('loc-frame').value = '';
      document.getElementById('loc-backdrop').style.display = 'flex';
      document.getElementById('loc-val').focus();
    }

    // --- Tab 3: Test Suite CRUD ---
    function computeRelativePath(fromFile, toFile) {
      const fromParts = fromFile.replaceAll('\\\\', '/').split('/').slice(0, -1).filter(Boolean);
      const toParts = toFile.replaceAll('\\\\', '/').split('/').filter(Boolean);
      let common = 0;
      while (common < fromParts.length && common < toParts.length && fromParts[common] === toParts[common]) common++;
      const rel = [...Array(fromParts.length - common).fill('..'), ...toParts.slice(common)].join('/');
      return rel.startsWith('.') ? rel : './' + rel;
    }

    function normalizeSuiteTestPath(suiteFile, testRef) {
      const stack = suiteFile.replaceAll('\\\\', '/').split('/').slice(0, -1).filter(Boolean);
      for (const p of testRef.replaceAll('\\\\', '/').split('/').filter(Boolean)) {
        if (p === '.') continue;
        if (p === '..') stack.pop();
        else stack.push(p);
      }
      return stack.join('/');
    }

    async function openSuite(rel) {
      const res = await api('/api/suite?path=' + encodeURIComponent(rel));
      state.suitePath = rel;
      state.suiteObj = res.suite;
    }

    function renderSuiteTab(root) {
      const listHtml = renderFolderTree(state.files.tree?.suites || [], { kind: 'suite', activePath: state.suitePath });

      let bodyHtml = '<p style="color:var(--muted)">Select or create a JSON test suite.</p>';
      if (state.suiteObj) {
        const s = state.suiteObj;
        const selectedTests = new Set((s.tests || []).map(t => normalizeSuiteTestPath(state.suitePath, t)));
        const folderGroups = {};
        for (const t of state.files.tests) {
          const parts = t.split('/');
          const dir = parts.length > 1 ? parts.slice(0, -1).join('/') : '(root)';
          (folderGroups[dir] = folderGroups[dir] || []).push(t);
        }
        const checkboxes = Object.entries(folderGroups).map(([dir, items]) =>
          '<div class="group-card" style="padding:10px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">' +
              '<strong style="font-size:12px;font-family:var(--mono);color:var(--accent)">📂 ' + escapeHtml(dir) + ' (' + items.length + ')</strong>' +
              '<button class="icon-btn" data-suite-toggle-dir="' + escapeHtml(dir) + '">Toggle Folder</button>' +
            '</div>' +
            items.map(t =>
              '<label style="display:flex;align-items:center;gap:8px;padding:4px 0;font-size:12px;font-family:var(--mono)">' +
              '<input type="checkbox" data-suite-dir="' + escapeHtml(dir) + '" data-suite-test="' + escapeHtml(t) + '"' + (selectedTests.has(t) ? ' checked' : '') + ' /> ' + escapeHtml(t) + '</label>'
            ).join('') +
          '</div>'
        ).join('');

        bodyHtml =
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">' +
            '<strong style="font-family:var(--mono)">' + escapeHtml(state.suitePath) + '</strong>' +
            '<div style="display:flex;gap:6px"><button id="btn-suite-save">Save Suite</button><button id="btn-suite-del" class="danger">Delete</button><button id="btn-suite-run" class="primary">Run Suite</button></div>' +
          '</div>' +
          '<div class="card"><div class="field-grid">' +
            '<div class="field"><label>name</label><input id="su-name" value="' + escapeHtml(s.name || '') + '" /></div>' +
            '<div class="field"><label>description</label><input id="su-desc" value="' + escapeHtml(s.description || '') + '" /></div>' +
            '<div class="field"><label>workers (parallel)</label><input id="su-workers" type="number" min="1" max="32" value="' + escapeHtml(s.workers ?? 1) + '" /></div>' +
            '<div class="field"><label>retries</label><input id="su-retries" type="number" min="0" max="5" value="' + escapeHtml(s.retries ?? 0) + '" /></div>' +
          '</div><label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:13px"><input id="su-stop" type="checkbox"' + (s.stopOnFailure ? ' checked' : '') + ' /> stopOnFailure</label></div>' +
          '<div class="card"><strong style="display:block;margin-bottom:8px">Included YAML Test Assets (Grouped by Folder)</strong>' + (checkboxes || '<p style="color:var(--muted);font-size:12px">No YAML files.</p>') + '</div>';
      }

      root.innerHTML = '<div class="split">' +
        '<div class="list-pane"><div class="pane-head"><span>Test Suites</span><div style="display:flex;gap:4px"><button id="btn-suite-folder" style="padding:3px 6px;font-size:11px">+ Folder</button><button id="btn-suite-new" style="padding:3px 8px;font-size:11px">+ Suite</button></div></div>' +
        '<div class="scroll" style="padding:10px">' + listHtml + '</div></div>' +
        '<div class="scroll">' + bodyHtml + '</div></div>';

      const createNewSuite = async (dirPrefix) => {
        const p = prompt('New suite path (must end with .suite.json):', (dirPrefix || 'suites') + '/regression.suite.json');
        if (!p) return;
        state.suitePath = p.trim();
        const initialTests = state.files.tests[0] ? [computeRelativePath(state.suitePath, state.files.tests[0])] : [];
        state.suiteObj = { name: 'New Suite', workers: 2, retries: 0, stopOnFailure: false, tests: initialTests };
        await saveSuite(initialTests);
        await refreshFiles();
        render();
      };
      bindFolderTreeActions(root, {
        kind: 'suite',
        onOpen: (p) => openSuite(p).then(render).catch(e => showError(e.message)),
        onNewFile: (dir) => createNewSuite(dir).catch(e => showError(e.message)),
      });
      document.getElementById('btn-suite-folder').onclick = () => promptCreateFolder('suites');
      document.getElementById('btn-suite-new').onclick = () => createNewSuite('suites').catch(e => showError(e.message));
      if (!state.suiteObj) return;
      root.querySelectorAll('[data-suite-toggle-dir]').forEach(btn => {
        btn.onclick = () => {
          const dir = btn.getAttribute('data-suite-toggle-dir');
          const boxes = Array.from(root.querySelectorAll('[data-suite-dir]')).filter(b => b.getAttribute('data-suite-dir') === dir);
          const allChecked = boxes.every(b => b.checked);
          boxes.forEach(b => { b.checked = !allChecked; });
        };
      });
      document.getElementById('su-name').oninput = (e) => { state.suiteObj.name = e.target.value; };
      document.getElementById('su-desc').oninput = (e) => { state.suiteObj.description = e.target.value; };
      document.getElementById('su-workers').oninput = (e) => { state.suiteObj.workers = Number(e.target.value) || 1; };
      document.getElementById('su-retries').oninput = (e) => { state.suiteObj.retries = Number(e.target.value) || 0; };
      document.getElementById('su-stop').onchange = (e) => { state.suiteObj.stopOnFailure = e.target.checked; };
      document.getElementById('btn-suite-save').onclick = () => saveSuite().catch(e => showError(e.message));
      document.getElementById('btn-suite-run').onclick = async () => { try { await saveSuite(); await runTarget(state.suitePath); } catch (e) { showError(e.message); } };
      document.getElementById('btn-suite-del').onclick = async () => {
        if (!confirm('Delete "' + state.suitePath + '"?')) return;
        await api('/api/suite?path=' + encodeURIComponent(state.suitePath), { method: 'DELETE' });
        state.suitePath = ''; state.suiteObj = null;
        await refreshFiles(); render();
      };
    }

    async function saveSuite(overrideTests) {
      if (overrideTests) { state.suiteObj.tests = overrideTests; }
      else {
        const checked = Array.from(document.querySelectorAll('[data-suite-test]:checked'))
          .map(el => computeRelativePath(state.suitePath, el.getAttribute('data-suite-test')));
        if (checked.length > 0) state.suiteObj.tests = checked;
      }
      const saved = await api('/api/suite', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: state.suitePath, suite: state.suiteObj }) });
      state.suiteObj = saved.suite;
      showToast('Saved ' + state.suitePath);
    }

    // --- Tab 4: Visual Test Data Builder + Themed Code View ---
    async function openDataFile(rel) {
      const res = await api('/api/data?path=' + encodeURIComponent(rel));
      state.dataPath = rel;
      state.dataContent = res.content;
      state.dataStructured = res.structured && typeof res.structured === 'object' && !Array.isArray(res.structured) ? res.structured : null;
      state.dataIsDynamic = Boolean(res.isDynamicSource);
      state.dataMode = (state.dataIsDynamic || !state.dataStructured) ? 'code' : 'visual';
      state.dataKeys = res.keys || [];
      state.dataPreview = res.preview;
    }

    function renderVisualDataGroups(obj) {
      const entries = Object.entries(obj || {});
      if (entries.length === 0) {
        return '<p style="font-size:12px;color:var(--muted)">Empty data object. Click "+ Add Group" or "+ Add Field".</p>';
      }
      return entries.map(([gKey, gVal]) => {
        if (gVal && typeof gVal === 'object' && !Array.isArray(gVal)) {
          const rows = Object.entries(gVal).map(([k, v]) => {
            const isComplex = typeof v === 'object' && v !== null;
            const type = isComplex ? 'json' : (typeof v === 'number' ? 'number' : (typeof v === 'boolean' ? 'boolean' : 'string'));
            const displayVal = isComplex ? JSON.stringify(v) : String(v ?? '');
            const isSec = !isComplex && /(pass(word)?|secret|token|key)/i.test(k);
            return '<tr>' +
              '<td style="font-family:var(--mono)">' + escapeHtml(k) + '</td>' +
              '<td><select data-dg="' + escapeHtml(gKey) + '" data-dk="' + escapeHtml(k) + '" data-dtype="1">' +
                '<option value="string"' + (type === 'string' ? ' selected' : '') + '>string</option>' +
                '<option value="number"' + (type === 'number' ? ' selected' : '') + '>number</option>' +
                '<option value="boolean"' + (type === 'boolean' ? ' selected' : '') + '>boolean</option>' +
                '<option value="json"' + (type === 'json' ? ' selected' : '') + '>json</option>' +
              '</select></td>' +
              '<td><input type="' + (isSec ? 'password' : 'text') + '" style="width:100%;font-family:var(--mono)" data-dg="' + escapeHtml(gKey) + '" data-dk="' + escapeHtml(k) + '" data-dval="1" value="' + escapeHtml(displayVal) + '" /></td>' +
              '<td><button class="icon-btn" data-copy="$data.' + escapeHtml(gKey + '.' + k) + '">Copy</button> <button class="danger icon-btn" data-dg="' + escapeHtml(gKey) + '" data-dk="' + escapeHtml(k) + '" data-ddel="1">×</button></td>' +
            '</tr>';
          }).join('');
          return '<div class="group-card">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">' +
              '<strong style="font-family:var(--mono);color:var(--accent)">$data.' + escapeHtml(gKey) + '</strong>' +
              '<div style="display:flex;gap:4px"><button class="icon-btn" data-add-field="' + escapeHtml(gKey) + '">+ Field</button><button class="danger icon-btn" data-del-group="' + escapeHtml(gKey) + '">Delete Group</button></div>' +
            '</div>' +
            '<table><thead><tr><th>Field</th><th>Type</th><th>Value</th><th>Actions</th></tr></thead><tbody>' + rows + '</tbody></table>' +
          '</div>';
        }
        const topComplex = typeof gVal === 'object' && gVal !== null;
        const topDisplay = topComplex ? JSON.stringify(gVal) : String(gVal ?? '');
        return '<div class="group-card" style="display:flex;align-items:center;gap:8px">' +
          '<strong style="font-family:var(--mono);min-width:140px">$data.' + escapeHtml(gKey) + '</strong>' +
          '<input style="flex:1;font-family:var(--mono)" data-top-key="' + escapeHtml(gKey) + '" value="' + escapeHtml(topDisplay) + '" />' +
          '<button class="icon-btn" data-copy="$data.' + escapeHtml(gKey) + '">Copy</button>' +
          '<button class="danger icon-btn" data-del-group="' + escapeHtml(gKey) + '">×</button>' +
        '</div>';
      }).join('');
    }

    function renderDataTab(root) {
      const listHtml = renderFolderTree(state.files.tree?.dataFiles || [], { kind: 'data', activePath: state.dataPath });

      let bodyHtml = '<p style="color:var(--muted)">Select or create a *.data.ts / *.data.js file.</p>';
      if (state.dataPath) {
        const modeBar = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">' +
          '<div style="display:flex;gap:6px;align-items:center">' +
            '<button id="btn-dm-visual" class="' + (state.dataMode === 'visual' ? 'primary' : '') + '">Visual Data Builder</button>' +
            '<button id="btn-dm-code" class="' + (state.dataMode === 'code' ? 'primary' : '') + '">Code View</button>' +
            '<span style="font-family:var(--mono);font-size:12px;color:var(--muted)">' + escapeHtml(state.dataPath) + '</span>' +
          '</div>' +
          '<div style="display:flex;gap:6px">' +
            (state.dataMode === 'visual' ? '<button id="btn-add-group">+ Add Group</button>' : '') +
            '<button id="btn-data-save" class="primary">Save Data</button>' +
            '<button id="btn-data-del" class="danger">Delete</button>' +
          '</div>' +
        '</div>';

        const dynNotice = state.dataIsDynamic
          ? '<div class="card" style="border-color:var(--warn);color:var(--warn);font-size:12px;padding:10px 12px">Dynamic JS/TS module detected (contains expressions, helpers, or imports). Code View is selected by default so your dynamic logic is preserved.</div>'
          : '';

        if (state.dataMode === 'visual' && state.dataStructured) {
          bodyHtml = modeBar + dynNotice + renderVisualDataGroups(state.dataStructured);
        } else {
          bodyHtml = modeBar + dynNotice + '<textarea id="data-editor" class="code-area"></textarea>';
        }
      }

      root.innerHTML = '<div class="split">' +
        '<div class="list-pane"><div class="pane-head"><span>Test Data</span><div style="display:flex;gap:4px"><button id="btn-data-folder" style="padding:3px 6px;font-size:11px">+ Folder</button><button id="btn-data-new" style="padding:3px 8px;font-size:11px">+ Data</button></div></div>' +
        '<div class="scroll" style="padding:10px">' + listHtml + '</div></div>' +
        '<div class="scroll">' + bodyHtml + '</div></div>';

      const createNewData = async (dirPrefix) => {
        const p = prompt('New data file path (must end with .data.ts or .data.js):', (dirPrefix || 'data') + '/sample.data.ts');
        if (!p) return;
        await api('/api/data', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: p.trim(), dataObject: { customer: { email: 'qa@example.com' } } }) });
        await refreshFiles(); await openDataFile(p.trim()); render();
      };
      bindFolderTreeActions(root, {
        kind: 'data',
        onOpen: (p) => openDataFile(p).then(render).catch(e => showError(e.message)),
        onNewFile: (dir) => createNewData(dir).catch(e => showError(e.message)),
      });
      document.getElementById('btn-data-folder').onclick = () => promptCreateFolder('data');
      document.getElementById('btn-data-new').onclick = () => createNewData('data').catch(e => showError(e.message));
      if (!state.dataPath) return;

      document.getElementById('btn-dm-visual').onclick = () => {
        if (state.dataMode === 'visual') return;
        if (state.dataIsDynamic && !confirm('This file uses dynamic JS/TS code. Switching to Visual Data Builder and saving will replace it with static JSON values. Continue?')) {
          return;
        }
        const trimmed = (state.dataContent || '').trim();
        const m = /^export\\s+default\\s+\\(\\s*\\)\\s*=>\\s*\\(([\\s\\S]*)\\)\\s*;?$/.exec(trimmed)
          || /^export\\s+default\\s+(\\{[\\s\\S]*\\})\\s*;?$/.exec(trimmed);
        if (m && m[1]) {
          try {
            const parsed = JSON.parse(m[1]);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              state.dataStructured = parsed;
            }
          } catch {}
        }
        if (!state.dataStructured) {
          showError('Cannot open Visual Data Builder: module did not resolve to a plain object.');
          return;
        }
        state.dataMode = 'visual';
        render();
      };
      document.getElementById('btn-dm-code').onclick = () => {
        if (state.dataMode === 'code') return;
        if (state.dataStructured && !state.dataIsDynamic) {
          state.dataContent = 'export default () => (' + JSON.stringify(state.dataStructured, null, 2) + ');\\n';
        }
        state.dataMode = 'code';
        render();
      };

      if (state.dataMode === 'visual' && state.dataStructured) {
        const addGroupBtn = document.getElementById('btn-add-group');
        if (addGroupBtn) {
          addGroupBtn.onclick = () => {
            const g = prompt('New group name (e.g. customer, order):', 'user');
            if (!g) return;
            state.dataStructured[g] = { field: 'value' };
            render();
          };
        }
        root.querySelectorAll('[data-add-field]').forEach(btn => {
          btn.onclick = () => {
            const g = btn.getAttribute('data-add-field');
            const f = prompt('New field name in ' + g + ':', 'key');
            if (!f) return;
            state.dataStructured[g][f] = '';
            render();
          };
        });
        root.querySelectorAll('[data-del-group]').forEach(btn => {
          btn.onclick = () => { delete state.dataStructured[btn.getAttribute('data-del-group')]; render(); };
        });
        root.querySelectorAll('[data-ddel]').forEach(btn => {
          btn.onclick = () => { delete state.dataStructured[btn.getAttribute('data-dg')][btn.getAttribute('data-dk')]; render(); };
        });
        root.querySelectorAll('[data-dval]').forEach(inp => {
          inp.oninput = (e) => {
            const g = inp.getAttribute('data-dg'); const k = inp.getAttribute('data-dk');
            const cur = state.dataStructured[g][k];
            const raw = e.target.value;
            if (typeof cur === 'object' && cur !== null) {
              try { state.dataStructured[g][k] = JSON.parse(raw); } catch {}
            } else if (typeof cur === 'number') state.dataStructured[g][k] = Number(raw);
            else if (typeof cur === 'boolean') state.dataStructured[g][k] = raw === 'true';
            else state.dataStructured[g][k] = raw;
          };
        });
        root.querySelectorAll('[data-dtype]').forEach(sel => {
          sel.onchange = (e) => {
            const g = sel.getAttribute('data-dg'); const k = sel.getAttribute('data-dk');
            const t = e.target.value;
            const cur = state.dataStructured[g][k];
            if (t === 'number') state.dataStructured[g][k] = Number(cur) || 0;
            else if (t === 'boolean') state.dataStructured[g][k] = Boolean(cur);
            else if (t === 'json') state.dataStructured[g][k] = (typeof cur === 'object' && cur !== null) ? cur : {};
            else state.dataStructured[g][k] = (typeof cur === 'object' && cur !== null) ? JSON.stringify(cur) : String(cur ?? '');
            render();
          };
        });
        root.querySelectorAll('[data-top-key]').forEach(inp => {
          inp.oninput = (e) => {
            const k = inp.getAttribute('data-top-key');
            const cur = state.dataStructured[k];
            const raw = e.target.value;
            if (typeof cur === 'object' && cur !== null) {
              try { state.dataStructured[k] = JSON.parse(raw); } catch {}
            } else if (typeof cur === 'number') state.dataStructured[k] = Number(raw);
            else if (typeof cur === 'boolean') state.dataStructured[k] = raw === 'true';
            else state.dataStructured[k] = raw;
          };
        });
        root.querySelectorAll('[data-copy]').forEach(el => {
          el.onclick = () => { navigator.clipboard?.writeText(el.getAttribute('data-copy')); showToast('Copied ' + el.getAttribute('data-copy')); };
        });
      } else {
        const ta = document.getElementById('data-editor');
        ta.value = state.dataContent;
        ta.oninput = () => { state.dataContent = ta.value; };
      }

      document.getElementById('btn-data-save').onclick = async () => {
        try {
          const body = (state.dataMode === 'visual' && state.dataStructured)
            ? { path: state.dataPath, dataObject: state.dataStructured }
            : { path: state.dataPath, content: state.dataContent };
          await api('/api/data', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
          await openDataFile(state.dataPath);
          showToast('Saved ' + state.dataPath);
          render();
        } catch (e) { showError(e.message); }
      };
      document.getElementById('btn-data-del').onclick = async () => {
        if (!confirm('Delete "' + state.dataPath + '"?')) return;
        await api('/api/data?path=' + encodeURIComponent(state.dataPath), { method: 'DELETE' });
        state.dataPath = ''; await refreshFiles(); render();
      };
    }

    // --- Tab 5: Read-Only Database Explorer ---
    function quoteSqlIdent(name) {
      return '"' + String(name).replaceAll('"', '""') + '"';
    }

    async function loadDbTables() {
      const res = await api('/api/db/tables?app=' + encodeURIComponent(state.selectedApp));
      state.dbTables = res.tables || [];
      if (!state.dbSql && state.dbTables[0]) {
        state.dbSql = 'SELECT * FROM ' + quoteSqlIdent(state.dbTables[0]) + ' LIMIT 50';
      }
    }

    function renderDatabaseTab(root) {
      const tableList = state.dbTables.map(t =>
        '<div class="list-item" data-db-table="' + escapeHtml(t) + '"><span style="font-family:var(--mono)">' + escapeHtml(t) + '</span><span class="chip">table</span></div>'
      ).join('');

      let resultHtml = '<p style="color:var(--muted);font-size:13px">Run a read-only SELECT query to inspect test data.</p>';
      if (state.dbResult) {
        const cols = state.dbResult.columns || [];
        const rows = state.dbResult.rows || [];
        resultHtml = '<div style="font-size:12px;color:var(--muted);margin-bottom:8px">Returned ' + escapeHtml(rows.length) + ' row(s)</div>' +
          '<div style="overflow-x:auto"><table><thead><tr>' + cols.map(c => '<th>' + escapeHtml(c) + '</th>').join('') + '</tr></thead><tbody>' +
          rows.map(r => '<tr>' + cols.map(c => '<td style="font-family:var(--mono)">' + escapeHtml(r[c]) + '</td>').join('') + '</tr>').join('') +
          '</tbody></table></div>';
      }

      root.innerHTML = '<div class="split">' +
        '<div class="list-pane"><div class="pane-head"><span>Tables (' + escapeHtml(state.selectedApp) + ')</span><span class="chip pass">RO</span></div>' +
        '<div class="scroll" style="padding:10px">' + (tableList || '<div style="font-size:12px;color:var(--muted)">No tables</div>') + '</div></div>' +
        '<div class="scroll">' +
          '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><strong>Read-Only SQL Query</strong><button id="btn-db-run" class="primary">Run SELECT</button></div><textarea id="db-sql-input" class="code-area" style="min-height:95px"></textarea></div>' +
          '<div class="card">' + resultHtml + '</div>' +
        '</div></div>';

      const ta = document.getElementById('db-sql-input');
      ta.value = state.dbSql;
      ta.oninput = () => { state.dbSql = ta.value; };
      const runQuery = async () => {
        clearError();
        try {
          state.dbResult = await api('/api/db/query', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ appId: state.selectedApp, sql: state.dbSql }) });
          render();
        } catch (e) { showError(e.message); }
      };
      document.getElementById('btn-db-run').onclick = runQuery;
      root.querySelectorAll('[data-db-table]').forEach(el => {
        el.onclick = () => { state.dbSql = 'SELECT * FROM ' + quoteSqlIdent(el.getAttribute('data-db-table')) + ' LIMIT 50'; runQuery(); };
      });
    }

    // --- Tab 6: Config & .env Manager ---
    async function loadEnvFile(fileName) {
      const res = await api('/api/env?file=' + encodeURIComponent(fileName));
      state.envFile = res.file;
      state.envEntries = res.entries || [];
    }

    function renderConfigTab(root) {
      const c = state.configData;
      if (!c) { root.innerHTML = '<div class="scroll">Loading...</div>'; return; }
      const q = state.configActionFilter.toLowerCase();
      const filteredActions = c.actions.filter(a => a.id.toLowerCase().includes(q) || a.scope.toLowerCase().includes(q) || a.description.toLowerCase().includes(q));

      const envRows = state.envEntries.map((e, i) => {
        const revealed = Boolean(state.envReveal[i]);
        const inputType = e.isSecret && !revealed ? 'password' : 'text';
        return '<tr>' +
          '<td><input style="width:100%;font-family:var(--mono)" data-ek="' + i + '" value="' + escapeHtml(e.key) + '" placeholder="API_KEY" /></td>' +
          '<td><div class="input-row"><input type="' + inputType + '" style="flex:1;font-family:var(--mono)" data-ev="' + i + '" value="' + escapeHtml(e.value) + '" />' +
          (e.isSecret ? '<button class="icon-btn" data-erev="' + i + '">' + (revealed ? 'Hide' : 'Show') + '</button>' : '') + '</div></td>' +
          '<td><button class="icon-btn" data-copy="$env.' + escapeHtml(e.key) + '">Copy</button> <button class="danger icon-btn" data-edel="' + i + '">×</button></td>' +
        '</tr>';
      }).join('');

      const envFileOptions = Array.from(new Set([
        '.env',
        '.env.local',
        ...(state.meta.environments || []).map(e => '.env.' + e),
        state.envFile,
      ]));

      root.innerHTML = '<div class="scroll">' +
        '<h2 style="margin:0 0 14px;font-size:18px">Workspace Configuration & .env Manager</h2>' +
        '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">' +
            '<div style="display:flex;gap:8px;align-items:center"><strong>.env Variables</strong>' +
              '<select id="env-file-sel">' + envFileOptions.map(f => '<option value="' + escapeHtml(f) + '"' + (state.envFile === f ? ' selected' : '') + '>' + escapeHtml(f) + '</option>').join('') + '</select>' +
            '</div>' +
            '<div style="display:flex;gap:6px"><button id="btn-env-add">+ Add Variable</button><button id="btn-env-save" class="primary">Save ' + escapeHtml(state.envFile) + '</button></div>' +
          '</div>' +
          '<table><thead><tr><th>Key (use as $env.KEY)</th><th>Value</th><th>Actions</th></tr></thead><tbody>' +
            (envRows || '<tr><td colspan="3" style="color:var(--muted)">No variables in ' + escapeHtml(state.envFile) + '. Click "+ Add Variable".</td></tr>') +
          '</tbody></table>' +
        '</div>' +
        '<div class="card"><strong>Target Apps</strong><table style="margin-top:8px"><thead><tr><th>App ID</th><th>Base URL</th><th>DB</th><th>Actions</th></tr></thead><tbody>' +
          c.apps.map(a => '<tr><td style="font-family:var(--mono)">' + escapeHtml(a.id) + '</td><td style="font-family:var(--mono)">' + escapeHtml(a.baseUrl) + '</td><td>' + escapeHtml(a.db ? a.db.type + ' (' + a.db.path + ')' : 'none') + '</td><td>' + escapeHtml(a.actionCount) + '</td></tr>').join('') +
        '</tbody></table></div>' +
        '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap">' +
            '<strong>Registered Action Catalog (' + escapeHtml(c.actions.length) + ')</strong>' +
            '<div style="display:flex;gap:6px"><button id="btn-scaffold-action">+ New Custom Action</button><input id="cfg-act-filter" placeholder="Filter actions..." value="' + escapeHtml(state.configActionFilter) + '" /></div>' +
          '</div>' +
          '<div style="max-height:240px;overflow-y:auto"><table><thead><tr><th>Action ID</th><th>Scope</th><th>Description</th></tr></thead><tbody>' +
            filteredActions.map(a => '<tr><td style="font-family:var(--mono)">' + escapeHtml(a.id) + '</td><td><span class="chip ' + (a.scope !== 'global' ? 'app' : '') + '">' + escapeHtml(a.scope) + '</span></td><td>' + escapeHtml(a.description) + '</td></tr>').join('') +
          '</tbody></table></div>' +
        '</div>' +
        '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px">' +
            '<strong>MCP &amp; External Agent Integration (Offline Stdio + Localhost HTTP)</strong>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
              '<button id="btn-copy-mcp-stdio" class="primary icon-btn">Copy Stdio Config</button>' +
              '<button id="btn-copy-mcp-http" class="icon-btn">Copy HTTP Server Cmd</button>' +
              '<button id="btn-copy-agent-prompt" class="icon-btn">Copy Agent Workflow Prompt</button>' +
            '</div>' +
          '</div>' +
          '<p style="font-size:12px;color:var(--muted);margin:0 0 8px">Connect any external AI agent (Cursor, Claude Code, Antigravity, or custom workflow agent from another repo) 100% offline/locally. Includes 21 tools (DOM snapshot, live recording, folder/YAML/$data/suite CRUD, read-only DB, run/Allure) + <code>requirement_to_regression</code> prompt.</p>' +
          '<pre class="code-area" style="min-height:110px;overflow-x:auto">' + escapeHtml(JSON.stringify({
            mcpServers: {
              qakit: {
                command: 'npx',
                args: ['qakit', 'mcp', '--config', state.meta.configPath],
              },
            },
          }, null, 2)) + '</pre>' +
        '</div>' +
        '<div class="card"><strong>qakit.config.ts</strong><pre class="code-area" style="min-height:140px;overflow-x:auto;margin-top:8px">' + escapeHtml(c.rawConfig) + '</pre></div>' +
      '</div>';

      document.getElementById('env-file-sel').onchange = async (e) => { await loadEnvFile(e.target.value); render(); };
      document.getElementById('btn-env-add').onclick = () => { state.envEntries.push({ key: '', value: '', isSecret: false }); render(); };
      document.getElementById('btn-env-save').onclick = async () => {
        clearError();
        try {
          await api('/api/env', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ file: state.envFile, entries: state.envEntries }) });
          await loadEnvKeys();
          showToast('Saved ' + state.envFile);
        } catch (e) { showError(e.message); }
      };
      root.querySelectorAll('[data-ek]').forEach(inp => {
        inp.oninput = (e) => {
          const i = Number(inp.getAttribute('data-ek'));
          state.envEntries[i].key = e.target.value;
          state.envEntries[i].isSecret = /(pass(word)?|secret|token|key|auth|cookie|credential)/i.test(e.target.value);
        };
      });
      root.querySelectorAll('[data-ev]').forEach(inp => {
        inp.oninput = (e) => { state.envEntries[Number(inp.getAttribute('data-ev'))].value = e.target.value; };
      });
      root.querySelectorAll('[data-erev]').forEach(btn => {
        btn.onclick = () => { const i = Number(btn.getAttribute('data-erev')); state.envReveal[i] = !state.envReveal[i]; render(); };
      });
      root.querySelectorAll('[data-edel]').forEach(btn => {
        btn.onclick = () => { state.envEntries.splice(Number(btn.getAttribute('data-edel')), 1); state.envReveal = {}; render(); };
      });
      root.querySelectorAll('[data-copy]').forEach(el => {
        el.onclick = () => { navigator.clipboard?.writeText(el.getAttribute('data-copy')); showToast('Copied ' + el.getAttribute('data-copy')); };
      });
      document.getElementById('cfg-act-filter').oninput = (e) => { state.configActionFilter = e.target.value; render(); document.getElementById('cfg-act-filter').focus(); };
      document.getElementById('btn-copy-mcp-stdio').onclick = () => {
        const cfg = JSON.stringify({ mcpServers: { qakit: { command: 'npx', args: ['qakit', 'mcp', '--config', state.meta.configPath] } } }, null, 2);
        navigator.clipboard?.writeText(cfg);
        showToast('Copied Stdio MCP config JSON');
      };
      document.getElementById('btn-copy-mcp-http').onclick = () => {
        const cmd = 'npx qakit mcp --http --port 4330 --config "' + state.meta.configPath + '" # Endpoint: http://127.0.0.1:4330/mcp';
        navigator.clipboard?.writeText(cmd);
        showToast('Copied Offline HTTP MCP command');
      };
      document.getElementById('btn-copy-agent-prompt').onclick = () => {
        const p = 'Use the connected qakit MCP server (read qakit://guide and call list_apps, list_actions, list_assets). Analyze our feature requirement, create folders under tests/, record verified flows via session_start -> session_snapshot -> session_exec -> session_save_yaml (or author offline via save_data_file + save_test_asset), register them via add_tests_to_suite, and verify with run_test.';
        navigator.clipboard?.writeText(p);
        showToast('Copied External Agent Workflow Prompt');
      };
      document.getElementById('btn-scaffold-action').onclick = async () => {
        const actionName = prompt('New custom action verb for app "' + state.selectedApp + '" (e.g. submitOrder):', 'customFlow');
        if (!actionName) return;
        clearError();
        try {
          const res = await api('/api/actions/scaffold', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ appId: state.selectedApp, actionName: actionName.trim() }),
          });
          showToast('Created ' + res.created + ' — ' + res.hint);
        } catch (e) { showError(e.message); }
      };
    }

    // --- Tab 7: Recording (Playwright Codegen + Smart $data Extraction) ---
    function startRecPolling() {
      stopRecPolling();
      state.recTimer = setInterval(async () => {
        if (state.tab !== 'recording') return;
        try {
          const snap = await api('/api/recorder/steps');
          state.recording = snap.recording;
          state.recSteps = snap.steps || [];
          state.recRawCode = snap.rawCode || '';
          if (snap.error) showError(snap.error);
          if (!snap.recording) stopRecPolling();
          render();
        } catch {}
      }, 1500);
    }

    function stopRecPolling() {
      if (state.recTimer) { clearInterval(state.recTimer); state.recTimer = null; }
    }

    function renderRecordingTab(root) {
      const stepCards = state.recSteps.map((s, i) =>
        '<div class="log-entry pass">#' + (i + 1) + ' ' + escapeHtml(s.action) + ' ' + escapeHtml(JSON.stringify(s.with)) + '</div>'
      ).join('');

      root.innerHTML = '<div class="scroll">' +
        '<h2 style="margin:0 0 12px;font-size:18px">Playwright Native Recorder (Codegen → YAML)</h2>' +
        '<div class="card">' +
          '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
            '<label style="font-size:12px;color:var(--muted)">Start Path:</label>' +
            '<input id="rec-url" value="' + escapeHtml(state.recUrl) + '" style="flex:1;min-width:180px" />' +
            '<select id="rec-browser" aria-label="Recorder Browser">' +
              '<option value="chromium"' + (state.recBrowser === 'chromium' ? ' selected' : '') + '>Chromium (Playwright)</option>' +
              '<option value="chrome"' + (state.recBrowser === 'chrome' ? ' selected' : '') + '>Google Chrome</option>' +
              '<option value="msedge"' + (state.recBrowser === 'msedge' ? ' selected' : '') + '>Microsoft Edge</option>' +
              '<option value="firefox"' + (state.recBrowser === 'firefox' ? ' selected' : '') + '>Firefox</option>' +
              '<option value="webkit"' + (state.recBrowser === 'webkit' ? ' selected' : '') + '>WebKit</option>' +
            '</select>' +
            '<button id="btn-rec-toggle" class="' + (state.recording ? 'recording' : 'primary') + '">' + (state.recording ? 'Stop Playwright Codegen' : 'Launch Playwright Codegen') + '</button>' +
            '<button id="btn-rec-save"' + (state.recSteps.length === 0 ? ' disabled' : '') + '>Save as YAML Asset</button>' +
          '</div>' +
          '<label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:12px;color:var(--muted)">' +
            '<input id="rec-extract-data" type="checkbox"' + (state.recExtractData ? ' checked' : '') + ' /> Smart Extract: automatically move hardcoded fill values into a linked <code>.data.ts</code> ($data.*) file' +
          '</label>' +
        '</div>' +
        '<div class="field-grid">' +
          '<div class="card"><strong>Transpiled YAML Steps (' + escapeHtml(state.recSteps.length) + ')</strong><div style="margin-top:10px">' + (stepCards || '<p style="font-size:12px;color:var(--muted)">Launch Playwright Codegen and interact with your app.</p>') + '</div></div>' +
          '<div class="card"><strong>Playwright Codegen Output</strong><pre class="code-area" style="min-height:240px;white-space:pre-wrap;margin-top:10px">' + escapeHtml(state.recRawCode || '// Waiting for Playwright Codegen...') + '</pre></div>' +
        '</div>' +
      '</div>';

      document.getElementById('rec-url').oninput = (e) => { state.recUrl = e.target.value; };
      document.getElementById('rec-browser').onchange = (e) => { state.recBrowser = e.target.value; };
      document.getElementById('rec-extract-data').onchange = (e) => { state.recExtractData = e.target.checked; };
      document.getElementById('btn-rec-toggle').onclick = async () => {
        clearError();
        try {
          if (!state.recording) {
            state.recSteps = []; state.recRawCode = '';
            await api('/api/recorder/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ appId: state.selectedApp, url: state.recUrl, browser: state.recBrowser, env: state.selectedEnv || undefined }) });
            state.recording = true; startRecPolling(); showToast('Launched Playwright Codegen'); render();
          } else {
            stopRecPolling();
            const res = await api('/api/recorder/stop', { method: 'POST' });
            state.recording = false; state.recSteps = res.steps || []; state.recRawCode = res.rawCode || '';
            showToast('Captured ' + state.recSteps.length + ' YAML step(s)'); render();
          }
        } catch (e) { showError(e.message); }
      };

      document.getElementById('btn-rec-save').onclick = async () => {
        const rel = prompt('Save recorded YAML asset to:', 'tests/recorded-flow.yaml');
        if (!rel) return;
        try {
          let stepsToSave = JSON.parse(JSON.stringify(state.recSteps));
          let dataField;
          if (state.recExtractData) {
            const extracted = {};
            let idx = 1;
            stepsToSave = stepsToSave.map(s => {
              if (s.action === 'ui.fill' && typeof s.with?.value === 'string' && s.with.value.length > 0) {
                const key = 'input' + idx++;
                extracted[key] = s.with.value;
                return { ...s, with: { ...s.with, value: '$data.recorded.' + key } };
              }
              return s;
            });
            if (Object.keys(extracted).length > 0) {
              const baseName = rel.replaceAll('\\\\', '/').split('/').pop().replace(/\\.ya?ml$/i, '');
              const dataRel = 'data/' + baseName + '.data.ts';
              await api('/api/data', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: dataRel, dataObject: { recorded: extracted } }) });
              dataField = computeRelativePath(rel, dataRel);
            }
          }
          await api('/api/test', {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              path: rel,
              asset: {
                name: 'Recorded ' + state.selectedApp + ' Asset',
                app: state.selectedApp,
                ...(dataField ? { data: dataField } : {}),
                tags: ['recorded'],
                cases: [{ name: 'Recorded Flow', steps: stepsToSave }],
              },
            }),
          });
          showToast('Saved ' + rel);
          await openTestCase(rel);
          await switchTab('testcase');
        } catch (e) { showError(e.message); }
      };
    }

    // --- Tab 8: Official Allure 3 Report + Evidence + Embedded Playwright Trace Viewer ---
    async function loadOfficialAllureReport(reportId) {
      if (!reportId) return;
      state.allureLoading = true;
      state.reportSubTab = 'allure';
      render();
      try {
        const res = await api('/api/reports/allure', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: reportId, generateHtml: true }),
        });
        state.allureReportUrl = res.reportUrl || '/allure-report/index.html';
        state.allureReportForId = reportId;
        showToast('Official Allure 3 Report ready (' + res.resultCount + ' cases, ' + res.attachmentCount + ' attachments)');
      } catch (err) {
        showError(err.message);
      } finally {
        state.allureLoading = false;
        render();
      }
    }

    function renderReportTab(root) {
      const filtered = state.reports.filter(r => state.reportFilter === 'all' || r.status === state.reportFilter);
      const selected = filtered.find(r => r.id === state.selectedReportId) || filtered[0];
      const tests = selected ? (selected.kind === 'suite' ? (selected.result.results || []) : [selected.result]) : [];
      const availableTraces = tests
        .filter(tc => tc.artifacts?.tracePath)
        .map(tc => ({
          name: tc.name,
          rel: tc.artifacts.tracePath.replace(state.meta.workspaceRoot, '').replace(/^[\\\\/]+/, ''),
        }));

      const subBar = '<div class="trace-frame-bar">' +
        '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' +
          '<button data-rsub="overview" class="' + (state.reportSubTab === 'overview' ? 'primary' : '') + '">Overview &amp; Evidence</button>' +
          '<button data-rsub="allure" class="' + (state.reportSubTab === 'allure' ? 'primary' : '') + '"' + (!selected ? ' disabled' : '') + '>Allure Report (Official)</button>' +
          '<button data-rsub="trace" class="' + (state.reportSubTab === 'trace' ? 'primary' : '') + '"' + (availableTraces.length === 0 ? ' disabled' : '') + '>Playwright Trace Viewer (' + availableTraces.length + ')</button>' +
        '</div>' +
        (selected
          ? '<div style="display:flex;gap:6px;align-items:center">' +
              '<a href="/api/reports/html?id=' + encodeURIComponent(selected.id) + '" style="text-decoration:none"><button class="icon-btn">Export Offline HTML</button></a>' +
              (state.reportSubTab === 'allure' ? '<a href="' + escapeHtml(state.allureReportUrl || '/allure-report/index.html') + '" target="_blank" rel="noopener" style="text-decoration:none"><button class="icon-btn">Open Allure Full Tab</button></a>' : '') +
            '</div>'
          : '') +
      '</div>';

      // Sub-view: Official Allure 3 Embedded Report
      if (state.reportSubTab === 'allure' && selected) {
        const body = state.allureLoading
          ? '<div style="padding:40px;text-align:center;color:var(--muted)">Generating Official Allure 3 Report (via <code>allure awesome</code>)...</div>'
          : (state.allureReportUrl && state.allureReportForId === selected.id
              ? '<iframe class="trace-iframe" src="' + escapeHtml(state.allureReportUrl) + '" title="Official Allure 3 Report"></iframe>'
              : '<div style="padding:40px;text-align:center"><button id="btn-gen-allure-now" class="primary">Generate Official Allure 3 Report</button></div>');
        root.innerHTML = '<div class="trace-frame-wrap">' + subBar + body + '</div>';
        root.querySelectorAll('[data-rsub]').forEach(btn => {
          btn.onclick = () => {
            const next = btn.getAttribute('data-rsub');
            state.reportSubTab = next;
            if (next === 'trace' && !state.activeTracePath && availableTraces[0]) state.activeTracePath = availableTraces[0].rel;
            render();
          };
        });
        const genBtn = document.getElementById('btn-gen-allure-now');
        if (genBtn) genBtn.onclick = () => loadOfficialAllureReport(selected.id);
        return;
      }

      // Sub-view: Embedded Playwright Trace Viewer Screen
      if (state.reportSubTab === 'trace' && (state.activeTracePath || availableTraces[0])) {
        const currentTrace = state.activeTracePath || availableTraces[0].rel;
        state.activeTracePath = currentTrace;
        const traceApiUrl = '/api/trace-file?path=' + encodeURIComponent(currentTrace);
        const iframeSrc = '/trace-viewer/index.html?trace=' + encodeURIComponent(traceApiUrl);
        const traceSelect = '<select id="sel-trace-pick">' +
          availableTraces.map(t => '<option value="' + escapeHtml(t.rel) + '"' + (t.rel === currentTrace ? ' selected' : '') + '>' + escapeHtml(t.name) + '</option>').join('') +
        '</select>';
        root.innerHTML = '<div class="trace-frame-wrap">' + subBar +
          '<div class="trace-frame-bar" style="padding:6px 14px;background:var(--bg)">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
              '<span style="font-size:12px;color:var(--muted)">Trace:</span>' + traceSelect +
              '<span class="chip app" style="font-family:var(--mono)">' + escapeHtml(currentTrace) + '</span>' +
            '</div>' +
            '<button id="btn-trace-ext" class="icon-btn">Open External Window</button>' +
          '</div>' +
          '<iframe class="trace-iframe" src="' + escapeHtml(iframeSrc) + '" title="Playwright Trace Viewer"></iframe>' +
        '</div>';
        root.querySelectorAll('[data-rsub]').forEach(btn => {
          btn.onclick = () => {
            const next = btn.getAttribute('data-rsub');
            if (next === 'allure' && selected) {
              if (state.allureReportForId !== selected.id) { loadOfficialAllureReport(selected.id); return; }
            }
            state.reportSubTab = next;
            render();
          };
        });
        document.getElementById('sel-trace-pick').onchange = (e) => { state.activeTracePath = e.target.value; render(); };
        document.getElementById('btn-trace-ext').onclick = async () => {
          try {
            await api('/api/reports/trace', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: currentTrace }) });
            showToast('Launched external Playwright Trace Viewer');
          } catch (e) { showError(e.message); }
        };
        return;
      }

      const listHtml = filtered.map(r =>
        '<div class="list-item ' + (selected && r.id === selected.id ? 'active' : '') + '" data-open-rep="' + escapeHtml(r.id) + '">' +
          '<div style="overflow:hidden"><div style="text-overflow:ellipsis;overflow:hidden;white-space:nowrap">' + escapeHtml(r.name) + '</div><div style="font-size:11px;color:var(--muted)">' + escapeHtml(new Date(r.timestamp).toLocaleTimeString()) + ' · ' + escapeHtml(r.durationMs) + 'ms</div></div>' +
          '<span class="chip ' + (r.status === 'passed' ? 'pass' : 'fail') + '">' + escapeHtml(r.status) + '</span>' +
        '</div>'
      ).join('');

      let detailHtml = '';
      if (state.liveRunning || state.liveLogs.length > 0) {
        detailHtml += '<div class="card"><strong>' + (state.liveRunning ? 'Live Execution Stream...' : 'Last Live Run') + '</strong><div style="margin-top:8px">' +
          state.liveLogs.map(l => '<div class="log-entry ' + escapeHtml(l.status) + '">' + escapeHtml(l.text) + '</div>').join('') +
        '</div></div>';
      }

      if (selected) {
        const totalCases = selected.passedCount + selected.failedCount;
        const passRate = totalCases > 0 ? Math.round((selected.passedCount / totalCases) * 100) : 0;
        const circ = 2 * Math.PI * 52;
        const passDash = (passRate / 100) * circ;
        const recentTrend = state.reports.slice(0, 12).reverse();
        const maxTrendMs = recentTrend.reduce((m, r) => Math.max(m, r.durationMs || 1), 1);

        detailHtml += '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">' +
            '<div><strong style="font-size:16px">' + escapeHtml(selected.name) + '</strong> <span class="chip ' + (selected.status === 'passed' ? 'pass' : 'fail') + '">' + escapeHtml(selected.status.toUpperCase()) + '</span></div>' +
            '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
              '<button id="btn-open-allure" class="primary icon-btn">Open Official Allure Report</button>' +
              '<a href="/api/reports/html?id=' + encodeURIComponent(selected.id) + '" style="text-decoration:none"><button class="icon-btn">Export Offline HTML</button></a>' +
            '</div>' +
          '</div>' +
          '<div class="allure-dash">' +
            '<div style="text-align:center">' +
              '<svg width="130" height="130" viewBox="0 0 130 130">' +
                '<circle cx="65" cy="65" r="52" fill="none" stroke="var(--fail)" stroke-width="12" opacity="0.35" />' +
                '<circle cx="65" cy="65" r="52" fill="none" stroke="var(--pass)" stroke-width="12" stroke-dasharray="' + passDash.toFixed(1) + ' ' + circ.toFixed(1) + '" transform="rotate(-90 65 65)" stroke-linecap="round" />' +
                '<text x="65" y="64" text-anchor="middle" fill="var(--text)" font-size="22" font-weight="700">' + passRate + '%</text>' +
                '<text x="65" y="82" text-anchor="middle" fill="var(--muted)" font-size="11">PASS RATE</text>' +
              '</svg>' +
            '</div>' +
            '<div>' +
              '<div class="kpi-grid" style="margin-bottom:8px">' +
                '<div class="card" style="margin:0;padding:10px"><div class="kpi-label">Total</div><div class="kpi-value" style="font-size:20px">' + escapeHtml(totalCases) + '</div></div>' +
                '<div class="card" style="margin:0;padding:10px"><div class="kpi-label">Passed</div><div class="kpi-value" style="font-size:20px;color:var(--pass)">' + escapeHtml(selected.passedCount) + '</div></div>' +
                '<div class="card" style="margin:0;padding:10px"><div class="kpi-label">Failed</div><div class="kpi-value" style="font-size:20px;color:' + (selected.failedCount > 0 ? 'var(--fail)' : 'var(--muted)') + '">' + escapeHtml(selected.failedCount) + '</div></div>' +
                '<div class="card" style="margin:0;padding:10px"><div class="kpi-label">Duration</div><div class="kpi-value" style="font-size:20px">' + escapeHtml(selected.durationMs) + 'ms</div></div>' +
              '</div>' +
              '<div style="font-size:11px;color:var(--muted)">Recent Runs Trend (' + recentTrend.length + ' runs)</div>' +
              '<div class="trend-bars">' +
                recentTrend.map(r => {
                  const h = Math.max(18, Math.round(((r.durationMs || 1) / maxTrendMs) * 100));
                  return '<div class="trend-bar ' + (r.status === 'passed' ? 'pass' : 'fail') + '" style="height:' + h + '%" title="' + escapeHtml(r.name + ' (' + r.status + ', ' + r.durationMs + 'ms)') + '" data-open-rep="' + escapeHtml(r.id) + '"></div>';
                }).join('') +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';

        const renderStepTimeline = (tcIdx, steps, phaseTag, maxMs) => (steps || []).map(s => {
          const pct = maxMs > 0 ? Math.max(4, Math.round((s.durationMs / maxMs) * 100)) : 4;
          const st = s.status === 'passed' ? 'pass' : 'fail';
          const key = selected.id + ':' + tcIdx + ':' + phaseTag + ':' + s.index;
          const isOpen = state.expandedSteps[key] !== undefined ? state.expandedSteps[key] : (s.status === 'failed');
          const hasInput = s.input && Object.keys(s.input).length > 0;
          const hasOutput = s.output !== undefined;
          const stepShotRel = s.screenshotPath ? s.screenshotPath.replace(state.meta.workspaceRoot, '').replace(/^[\\\\/]+/, '') : '';

          let evidenceHtml = '';
          if (isOpen) {
            evidenceHtml = '<div class="evidence-drawer">' +
              (hasInput ? '<div style="color:var(--muted)">Input Parameters (redacted):</div><pre class="evidence-pre">' + escapeHtml(JSON.stringify(s.input, null, 2)) + '</pre>' : '') +
              (hasOutput ? '<div style="color:var(--muted);margin-top:6px">Output / Evidence:</div><pre class="evidence-pre">' + escapeHtml(JSON.stringify(s.output, null, 2)) + '</pre>' : '') +
              (stepShotRel ? '<div style="color:var(--muted);margin-top:6px">Step Screenshot:</div><a href="/api/artifact?path=' + encodeURIComponent(stepShotRel) + '" target="_blank" rel="noopener"><img src="/api/artifact?path=' + encodeURIComponent(stepShotRel) + '" style="max-width:100%;max-height:260px;border-radius:6px;border:1px solid var(--border);margin-top:4px" alt="Step screenshot" /></a>' : '') +
              (s.error ? '<div style="color:var(--fail);margin-top:6px">Error' + (s.errorCode ? ' [' + escapeHtml(s.errorCode) + ']' : '') + ':</div><pre class="evidence-pre" style="border-color:var(--fail);color:var(--fail)">' + escapeHtml(s.error) + '</pre>' : '') +
              (!hasInput && !hasOutput && !stepShotRel && !s.error ? '<div style="color:var(--muted)">No additional step payload.</div>' : '') +
            '</div>';
          }

          return '<div class="log-entry ' + st + '" style="cursor:pointer" data-toggle-step="' + escapeHtml(key) + '">' +
            '<div style="display:flex;justify-content:space-between;gap:8px">' +
              '<span>' + (isOpen ? '▾ ' : '▸ ') + '[' + escapeHtml(phaseTag) + escapeHtml(s.status.toUpperCase()) + '] #' + (s.index + 1) + ' ' + escapeHtml(s.action) + (s.name ? ' — ' + escapeHtml(s.name) : '') + '</span>' +
              '<span style="color:var(--muted)">' + escapeHtml(s.durationMs) + 'ms</span>' +
            '</div>' +
            '<div class="step-timeline-bar"><div class="step-timeline-fill ' + st + '" style="width:' + pct + '%"></div></div>' +
            evidenceHtml +
          '</div>';
        }).join('');

        detailHtml += tests.map((tc, tcIdx) => {
          const allSteps = [...(tc.beforeSteps || []), ...(tc.steps || []), ...(tc.afterSteps || [])];
          const maxMs = allSteps.reduce((m, s) => Math.max(m, s.durationMs || 0), 1);
          const beforeHtml = renderStepTimeline(tcIdx, tc.beforeSteps, 'BEFORE ', maxMs);
          const stepsHtml = renderStepTimeline(tcIdx, tc.steps, '', maxMs);
          const afterHtml = renderStepTimeline(tcIdx, tc.afterSteps, 'AFTER ', maxMs);
          let artHtml = '';
          if (tc.artifacts?.tracePath) {
            const relTrace = tc.artifacts.tracePath.replace(state.meta.workspaceRoot, '').replace(/^[\\\\/]+/, '');
            artHtml += '<div class="log-entry" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
              '<span>Playwright Trace Evidence: <strong style="font-family:var(--mono)">' + escapeHtml(relTrace) + '</strong></span>' +
              '<div style="display:flex;gap:6px">' +
                '<button class="primary icon-btn" data-embed-trace="' + escapeHtml(relTrace) + '">Inspect Trace in Studio</button>' +
                '<button class="icon-btn" data-open-trace="' + escapeHtml(relTrace) + '">External Window</button>' +
              '</div>' +
            '</div>';
          }
          if (tc.artifacts?.screenshotPath) {
            const rel = tc.artifacts.screenshotPath.replace(state.meta.workspaceRoot, '').replace(/^[\\\\/]+/, '');
            artHtml += '<div style="margin-top:8px"><div style="font-size:11px;color:var(--muted);margin-bottom:4px">Failure Screenshot Evidence:</div>' +
              '<a href="/api/artifact?path=' + encodeURIComponent(rel) + '" target="_blank" rel="noopener"><img src="/api/artifact?path=' + encodeURIComponent(rel) + '" style="max-width:100%;border-radius:6px;border:1px solid var(--border)" alt="Failure screenshot" /></a></div>';
          }
          return '<div class="card">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px">' +
              '<div><strong>' + escapeHtml(tc.name) + '</strong> <span class="chip">' + escapeHtml(tc.app) + ' · ' + escapeHtml(tc.workerId) + ' · ' + escapeHtml(tc.durationMs) + 'ms</span></div>' +
              '<span class="chip ' + (tc.status === 'passed' ? 'pass' : 'fail') + '">' + escapeHtml(tc.status.toUpperCase()) + '</span>' +
            '</div>' +
            beforeHtml + stepsHtml + afterHtml + artHtml +
          '</div>';
        }).join('');
      } else if (!detailHtml) {
        detailHtml = '<p style="color:var(--muted)">No run reports yet. Run a test or suite to see the Official Allure 3 Report, step evidence, and Playwright Trace Viewer.</p>';
      }

      root.innerHTML = '<div class="trace-frame-wrap">' + subBar +
        '<div class="split" style="flex:1;min-height:0">' +
          '<div class="list-pane"><div class="pane-head"><span>Reports</span><button id="btn-rep-clear" class="danger" style="padding:2px 7px;font-size:11px">Clear</button></div>' +
          '<div style="padding:8px 10px;border-bottom:1px solid var(--border);display:flex;gap:4px">' +
            '<button data-rf="all" class="' + (state.reportFilter === 'all' ? 'primary' : '') + '" style="flex:1;padding:4px">All</button>' +
            '<button data-rf="passed" class="' + (state.reportFilter === 'passed' ? 'primary' : '') + '" style="flex:1;padding:4px">Pass</button>' +
            '<button data-rf="failed" class="' + (state.reportFilter === 'failed' ? 'primary' : '') + '" style="flex:1;padding:4px">Fail</button>' +
          '</div><div class="scroll" style="padding:10px">' + (listHtml || '<div style="font-size:12px;color:var(--muted)">No runs</div>') + '</div></div>' +
          '<div class="scroll">' + detailHtml + '</div>' +
        '</div>' +
      '</div>';

      root.querySelectorAll('[data-rsub]').forEach(btn => {
        btn.onclick = () => {
          const next = btn.getAttribute('data-rsub');
          if (next === 'allure' && selected) {
            if (state.allureReportForId !== selected.id) { loadOfficialAllureReport(selected.id); return; }
          }
          if (next === 'trace' && !state.activeTracePath && availableTraces[0]) {
            state.activeTracePath = availableTraces[0].rel;
          }
          state.reportSubTab = next;
          render();
        };
      });
      root.querySelectorAll('[data-open-rep]').forEach(el => { el.onclick = () => { state.selectedReportId = el.getAttribute('data-open-rep'); state.activeTracePath = ''; render(); }; });
      root.querySelectorAll('[data-rf]').forEach(el => { el.onclick = () => { state.reportFilter = el.getAttribute('data-rf'); render(); }; });
      root.querySelectorAll('[data-toggle-step]').forEach(el => {
        el.onclick = (e) => {
          if (e.target.closest('.evidence-drawer')) return;
          const k = el.getAttribute('data-toggle-step');
          const cur = state.expandedSteps[k];
          state.expandedSteps[k] = cur === undefined ? !el.classList.contains('fail') : !cur;
          render();
        };
      });
      root.querySelectorAll('[data-embed-trace]').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          state.activeTracePath = btn.getAttribute('data-embed-trace');
          state.reportSubTab = 'trace';
          render();
        };
      });
      root.querySelectorAll('[data-open-trace]').forEach(btn => {
        btn.onclick = async (e) => {
          e.stopPropagation();
          clearError();
          try {
            await api('/api/reports/trace', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ path: btn.getAttribute('data-open-trace') }),
            });
            showToast('Launched external Playwright Trace Viewer');
          } catch (err) { showError(err.message); }
        };
      });
      const allureBtn = document.getElementById('btn-open-allure');
      if (allureBtn && selected) {
        allureBtn.onclick = () => loadOfficialAllureReport(selected.id);
      }
      document.getElementById('btn-rep-clear').onclick = async () => { await api('/api/reports', { method: 'DELETE' }); state.reports = []; state.selectedReportId = ''; state.activeTracePath = ''; state.allureReportUrl = ''; state.allureReportForId = ''; state.liveLogs = []; render(); };
    }

    function render() {
      const root = document.getElementById('view-root');
      if (state.tab === 'dashboard') renderDashboard(root);
      else if (state.tab === 'testcase') renderTestCaseTab(root);
      else if (state.tab === 'suite') renderSuiteTab(root);
      else if (state.tab === 'data') renderDataTab(root);
      else if (state.tab === 'database') renderDatabaseTab(root);
      else if (state.tab === 'config') renderConfigTab(root);
      else if (state.tab === 'recording') renderRecordingTab(root);
      else if (state.tab === 'report') renderReportTab(root);
    }

    // --- Smart Command Palette (Ctrl+K) ---
    function openCmdK() {
      const backdrop = document.getElementById('cmdk-backdrop');
      const inp = document.getElementById('cmdk-input');
      const resEl = document.getElementById('cmdk-results');
      const commands = [
        { label: 'Go to Dashboard', kind: 'tab', run: () => switchTab('dashboard') },
        { label: 'Go to Test Case', kind: 'tab', run: () => switchTab('testcase') },
        { label: 'Go to Test Suite', kind: 'tab', run: () => switchTab('suite') },
        { label: 'Go to Test Data', kind: 'tab', run: () => switchTab('data') },
        { label: 'Go to Database Explorer', kind: 'tab', run: () => switchTab('database') },
        { label: 'Go to Config & .env', kind: 'tab', run: () => switchTab('config') },
        { label: 'Go to Playwright Recording', kind: 'tab', run: () => switchTab('recording') },
        { label: 'Go to Report', kind: 'tab', run: () => switchTab('report') },
        ...state.files.tests.map(t => ({ label: 'Open YAML: ' + t, kind: 'yaml', run: async () => { await openTestCase(t); await switchTab('testcase'); } })),
        ...state.files.suites.map(s => ({ label: 'Run Suite: ' + s, kind: 'run', run: () => runTarget(s) })),
      ];
      const draw = (q) => {
        const ql = (q || '').toLowerCase();
        const list = commands.filter(c => c.label.toLowerCase().includes(ql));
        resEl.innerHTML = list.map((c, i) =>
          '<div class="suggest-item" data-cmdk-idx="' + i + '"><span>' + escapeHtml(c.label) + '</span><span class="chip app">' + escapeHtml(c.kind) + '</span></div>'
        ).join('');
        resEl.querySelectorAll('[data-cmdk-idx]').forEach(el => {
          el.onclick = () => { backdrop.style.display = 'none'; list[Number(el.getAttribute('data-cmdk-idx'))].run(); };
        });
      };
      inp.value = '';
      inp.oninput = () => draw(inp.value);
      draw('');
      backdrop.style.display = 'flex';
      inp.focus();
    }

    // Wire modals & global listeners
    document.getElementById('btn-cmd-k').onclick = openCmdK;
    document.getElementById('cmdk-backdrop').onclick = (e) => { if (e.target.id === 'cmdk-backdrop') e.target.style.display = 'none'; };
    document.getElementById('tok-close').onclick = () => { document.getElementById('tok-backdrop').style.display = 'none'; };
    document.getElementById('loc-close').onclick = () => { document.getElementById('loc-backdrop').style.display = 'none'; };
    document.getElementById('loc-apply').onclick = () => {
      const target = state.activeParamTarget;
      if (!target) return;
      const by = document.getElementById('loc-by').value;
      const value = document.getElementById('loc-val').value.trim();
      const name = document.getElementById('loc-name').value.trim();
      const frame = document.getElementById('loc-frame').value.trim();
      if (!value) return showError('Locator value is required.');
      const desc = { by, value, ...(name ? { name } : {}), ...(frame ? { frame } : {}) };
      const activeCase = getActiveCase();
      const list = getCasePhaseList(activeCase, target.phase);
      list[target.stepIdx].with = list[target.stepIdx].with || {};
      list[target.stepIdx].with[target.paramKey] = desc;
      state.tcDirty = true;
      document.getElementById('loc-backdrop').style.display = 'none';
      render();
    };
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmdK(); }
      if (e.key === 'Escape') {
        document.getElementById('cmdk-backdrop').style.display = 'none';
        document.getElementById('loc-backdrop').style.display = 'none';
        document.getElementById('tok-backdrop').style.display = 'none';
      }
    });

    document.getElementById('theme-select').onchange = (e) => applyTheme(e.target.value);
    document.getElementById('btn-dismiss-error').onclick = clearError;
    document.querySelectorAll('[data-nav]').forEach(el => {
      el.onclick = () => switchTab(el.getAttribute('data-nav')).catch(e => showError(e.message));
    });
    document.getElementById('global-app').onchange = async (e) => {
      state.selectedApp = e.target.value;
      state.recUrl = '/' + state.selectedApp;
      await loadActions(state.selectedApp);
      if (state.tab === 'database') await loadDbTables();
      render();
    };
    document.getElementById('global-env').onchange = async (e) => {
      state.selectedEnv = e.target.value;
      await loadEnvKeys();
    };
    document.getElementById('global-browser').onchange = (e) => {
      state.browserType = e.target.value;
      showToast('Browser engine: ' + state.browserType);
    };
    document.getElementById('global-run-mode').onchange = (e) => {
      state.runMode = e.target.value;
      showToast('Run mode: ' + state.runMode);
    };
    document.getElementById('global-trace-mode').onchange = (e) => {
      state.traceMode = e.target.value;
      showToast('Trace mode: ' + state.traceMode);
    };
    document.getElementById('global-shot-mode').onchange = (e) => {
      state.screenshotEveryStep = e.target.value === 'every';
      showToast('Screenshots: ' + (state.screenshotEveryStep ? 'Every Step' : 'On Failure'));
    };

    bootstrap().catch(e => showError(e.message));
  </script>
</body>
</html>`;
}
