export function renderStudioClientScript(): string {
  return `
    const state = {
      tab: 'dashboard',
      meta: null,
      health: null,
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
      tcCapFilter: 'all',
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
      liveTargetPath: '',
      // Modal targets & UX state
      activeParamTarget: null,
      activeRunId: '',
      liveStepStates: {},
      apiResponses: {},
      stepErrors: {},
      collapsedOptional: {},
      insertAt: null,
      suiteDirty: false,
      dataDirty: false,
      envDirty: false,
      treeFilter: '',
      reportCaseFilter: '',
      reportFailedOnly: false,
      compareReportId: '',
      dbHistory: [],
      dbSelectedTable: '',
      dbConfigured: true,
      secSeverityFilter: 'all',
      cmdkIdx: 0,
      tokIdx: 0,
      suggestIdx: 0,
    };

    function stripAnsi(str) {
      return String(str ?? '').replace(new RegExp(String.fromCharCode(27) + '\\\\[[0-9;]*m', 'g'), '');
    }

    function hasAnyDirty() {
      return Boolean(state.tcDirty || state.suiteDirty || state.dataDirty || state.envDirty);
    }

    async function confirmDiscardDirty() {
      if (!hasAnyDirty()) return true;
      const dirtyTabs = [];
      if (state.tcDirty) dirtyTabs.push('Test Case');
      if (state.suiteDirty) dirtyTabs.push('Suite');
      if (state.dataDirty) dirtyTabs.push('Test Data');
      if (state.envDirty) dirtyTabs.push('.env');
      const ok = await openConfirmDialog('Unsaved Changes', 'Discard unsaved edits in ' + dirtyTabs.join(', ') + '?', 'Discard', true);
      if (ok) {
        state.tcDirty = false;
        state.suiteDirty = false;
        state.dataDirty = false;
        state.envDirty = false;
      }
      return ok;
    }

    window.addEventListener('beforeunload', (e) => {
      if (hasAnyDirty()) {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    function updateEnvBasePill() {
      const pill = document.getElementById('env-base-pill');
      if (!pill || !state.meta) return;
      const appCfg = (state.meta.apps || []).find(a => a.id === state.selectedApp) || (state.meta.apps || [])[0];
      const appId = appCfg ? appCfg.id : state.selectedApp;
      const envOverride = state.selectedEnv ? state.meta.envBaseUrls?.[state.selectedEnv]?.[appId] : '';
      const base = envOverride || (appCfg ? appCfg.baseUrl : '');
      if (base) {
        pill.style.display = 'inline-flex';
        pill.textContent = (state.selectedEnv ? state.selectedEnv + ': ' : '') + base;
      } else {
        pill.style.display = 'none';
      }
    }

    function escapeHtml(val) {
      return String(val ?? '')
        .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
    }

    function toRelativeArtifactPath(rawPath) {
      const normalized = String(rawPath || '').replace(/\\\\/g, '/');
      const root = String(state.meta.workspaceRoot || '').replace(/\\\\/g, '/').replace(/\\/+$/, '');
      if (root && normalized.toLowerCase().startsWith(root.toLowerCase() + '/')) {
        return normalized.slice(root.length + 1);
      }
      const qakitIdx = normalized.toLowerCase().indexOf('/.qakit/');
      if (qakitIdx !== -1) {
        return normalized.slice(qakitIdx + 1);
      }
      return normalized.replace(/^\\/+/, '');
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

    function copyToClipboard(text, okMsg) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast(okMsg)).catch(() => fallbackCopy(text, okMsg));
      } else {
        fallbackCopy(text, okMsg);
      }
    }

    function fallbackCopy(text, okMsg) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); showToast(okMsg); } catch { showError('Copy failed. Please copy manually.'); }
      document.body.removeChild(ta);
    }

    function openAppDialog(opts) {
      return new Promise((resolve) => {
        const backdrop = document.getElementById('dialog-backdrop');
        const titleEl = document.getElementById('dialog-title');
        const msgEl = document.getElementById('dialog-message');
        const wrapEl = document.getElementById('dialog-input-wrap');
        const inpEl = document.getElementById('dialog-input');
        const errEl = document.getElementById('dialog-err');
        const confirmBtn = document.getElementById('dialog-confirm');
        const cancelBtn = document.getElementById('dialog-cancel');
        const closeBtn = document.getElementById('dialog-close');

        titleEl.textContent = opts.title || 'Confirm';
        msgEl.textContent = opts.message || '';
        errEl.textContent = '';
        errEl.style.display = 'none';
        confirmBtn.textContent = opts.confirmText || 'Confirm';
        confirmBtn.className = opts.danger ? 'danger' : 'primary';

        if (opts.mode === 'prompt') {
          wrapEl.style.display = 'block';
          inpEl.value = opts.defaultValue ?? '';
          inpEl.placeholder = opts.placeholder || '';
        } else {
          wrapEl.style.display = 'none';
        }

        const onDocKey = (e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            finish(opts.mode === 'prompt' ? null : false);
          }
        };

        const finish = (val) => {
          backdrop.style.display = 'none';
          confirmBtn.onclick = null;
          cancelBtn.onclick = null;
          closeBtn.onclick = null;
          backdrop.onclick = null;
          inpEl.onkeydown = null;
          document.removeEventListener('keydown', onDocKey);
          resolve(val);
        };

        const submit = () => {
          if (opts.mode === 'prompt') {
            const v = inpEl.value.trim();
            if (!v) {
              errEl.textContent = opts.requiredMessage || 'This field is required.';
              errEl.style.display = 'block';
              inpEl.focus();
              return;
            }
            finish(v);
          } else {
            finish(true);
          }
        };

        confirmBtn.onclick = submit;
        cancelBtn.onclick = () => finish(opts.mode === 'prompt' ? null : false);
        closeBtn.onclick = () => finish(opts.mode === 'prompt' ? null : false);
        backdrop.onclick = (e) => { if (e.target === backdrop) finish(opts.mode === 'prompt' ? null : false); };
        inpEl.onkeydown = (e) => {
          if (e.key === 'Enter') { e.preventDefault(); submit(); }
        };
        document.addEventListener('keydown', onDocKey);

        backdrop.style.display = 'flex';
        if (opts.mode === 'prompt') { inpEl.focus(); inpEl.select(); }
        else { confirmBtn.focus(); }
      });
    }

    function openPromptDialog(title, message, defaultValue, placeholder) {
      return openAppDialog({ mode: 'prompt', title, message, defaultValue, placeholder, confirmText: 'Save' });
    }

    function openConfirmDialog(title, message, confirmText, danger) {
      return openAppDialog({ mode: 'confirm', title, message, confirmText: confirmText || 'Confirm', danger: Boolean(danger) });
    }

    function applyTheme(theme) {
      const normalized = theme === 'midnight' ? 'graphite' : (theme || 'graphite');
      document.documentElement.setAttribute('data-theme', normalized);
      localStorage.setItem('qakit-studio-theme', normalized);
      document.getElementById('theme-select').value = normalized;
    }

    function updateRunOptsSummary() {
      const modeLabel = state.runMode === 'debug' ? 'Debug Slow' : (state.runMode === 'headed' ? 'Headed' : 'Headless');
      const traceLabel = state.traceMode === 'on' ? 'Trace On' : (state.traceMode === 'retain-on-failure' ? 'Trace Fail' : 'Trace Off');
      const el = document.getElementById('run-opts-summary');
      if (el) el.textContent = modeLabel + ' · ' + traceLabel;
    }

    async function loadHealth() {
      try {
        state.health = await api('/api/health');
        const pill = document.getElementById('btn-health-pill');
        const dot = document.getElementById('health-dot');
        const lbl = document.getElementById('health-label');
        if (pill && dot && lbl) {
          const ok = state.health.status === 'ok';
          pill.className = 'health-pill ' + (ok ? 'ok' : 'degraded');
          dot.className = 'status-dot ' + (ok ? 'pass' : 'warn');
          lbl.textContent = ok ? 'Playwright Ready' : 'Chromium Missing';
        }
      } catch {
        state.health = null;
      }
    }

    async function loadEnvKeys() {
      try {
        const res = await api('/api/env/keys?env=' + encodeURIComponent(state.selectedEnv));
        state.envKeys = res.keys || [];
      } catch { state.envKeys = []; }
    }

    async function bootstrap() {
      applyTheme(localStorage.getItem('qakit-studio-theme') || 'graphite');
      updateRunOptsSummary();
      state.meta = await api('/api/meta');
      state.files = await api('/api/files');

      const appSel = document.getElementById('global-app');
      appSel.innerHTML = state.meta.apps
        .map(a => '<option value="' + escapeHtml(a.id) + '">' + escapeHtml(a.id) + '</option>')
        .join('');
      state.selectedApp = state.meta.apps[0]?.id || '';
      appSel.value = state.selectedApp;
      state.recUrl = state.meta.apps[0]?.baseUrl || '/';
      updateEnvBasePill();

      const envSel = document.getElementById('global-env');
      envSel.innerHTML = '<option value="">default</option>' +
        state.meta.environments
          .map(e => '<option value="' + escapeHtml(e) + '">' + escapeHtml(e) + '</option>')
          .join('');

      await Promise.all([loadActions(state.selectedApp), loadEnvKeys(), loadHealth()]);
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
      if (tab !== state.tab && !(await confirmDiscardDirty())) return;
      clearError();
      state.tab = tab;
      state.activeTracePath = '';
      if (tab === 'report') state.reportSubTab = 'overview';
      document.querySelectorAll('[data-nav]').forEach(el => {
        el.classList.toggle('active', el.getAttribute('data-nav') === tab);
        if (el.getAttribute('data-nav') !== tab && document.activeElement === el) el.blur();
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
    async function cancelActiveRun() {
      if (!state.liveRunning) return;
      await api('/api/run/cancel', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ runId: state.activeRunId || undefined }),
      }).catch(() => {});
      showToast('Cancelling active run...');
    }

    async function runTarget(targetPath, caseIndex, extraOpts) {
      if (state.liveRunning) {
        showToast('A run is already in progress. Cancel it first.');
        return;
      }
      clearError();
      state.activeTracePath = '';
      state.reportSubTab = 'overview';
      state.liveLogs = [{ status: '', text: 'Running ' + targetPath + (caseIndex !== undefined ? ' (case #' + (caseIndex + 1) + ')' : '') + '...' }];
      state.liveStepStates = {};
      state.liveTargetPath = targetPath;
      state.activeRunId = '';
      state.liveRunning = true;
      const stayInTc = state.tab === 'testcase' && (!extraOpts || extraOpts.stayInTab !== false);
      if (!stayInTc) {
        state.tab = 'report';
        document.querySelectorAll('[data-nav]').forEach(el => {
          el.classList.toggle('active', el.getAttribute('data-nav') === 'report');
        });
      }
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
          ...(extraOpts || {}),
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
      try {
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
            if (ev === 'run-meta' && data.runId) {
              state.activeRunId = data.runId;
            } else if (ev === 'run-event' && data.type === 'step:start') {
              const sk = (data.testName ? data.testName + ':' : '') + (data.phase || 'steps') + ':' + data.stepIndex;
              state.liveStepStates[sk] = { status: 'running', action: data.action };
              state.liveStepStates[(data.phase || 'steps') + ':' + data.stepIndex] = state.liveStepStates[sk];
            } else if (ev === 'run-event' && data.type === 'step:end') {
              const s = data.step;
              const sk = (data.testName ? data.testName + ':' : '') + (data.phase || 'steps') + ':' + s.index;
              const stObj = { status: s.status === 'passed' ? 'pass' : (s.status === 'skipped' ? 'skip' : 'fail'), durationMs: s.durationMs, error: s.error };
              state.liveStepStates[sk] = stObj;
              state.liveStepStates[(data.phase || 'steps') + ':' + s.index] = stObj;
              const prefix = data.phase === 'beforeSteps' ? '[BEFORE ' : (data.phase === 'afterSteps' ? '[AFTER ' : '[');
              const capTag = (s.capability || data.capability) ? ' [' + (s.capability || data.capability) + ']' : '';
              state.liveLogs.push({
                status: stObj.status === 'pass' ? 'pass' : (stObj.status === 'skip' ? '' : 'fail'),
                text: prefix + s.status.toUpperCase() + ']' + capTag + ' ' + data.workerId + ' #' + (s.index + 1) + ' ' + s.action + ' (' + s.durationMs + 'ms)' + (s.error ? '\\n' + stripAnsi(s.error) : ''),
              });
            } else if (ev === 'run-event' && (data.type === 'suite:start' || data.type === 'test:start') && data.runId) {
              const label = data.type === 'suite:start' ? ('SUITE ' + data.suiteName) : ('TEST ' + data.name);
              state.liveLogs.push({
                status: '',
                text: 'RUN ' + data.runId.slice(0, 8) + ' started (' + label + ')',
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
      } finally {
        state.liveRunning = false;
        state.activeRunId = '';
      }
      const repRes = await api('/api/reports');
      state.reports = repRes.reports;
      if (state.reports[0]) state.selectedReportId = state.reports[0].id;
      render();
    }

    // --- Tab 1: Dashboard ---
    function renderDashboard(root) {
      const d = state.dashboard;
      if (!d) { root.innerHTML = '<div class="scroll"><div class="card">Loading workspace dashboard...</div></div>'; return; }
      const h = state.health;
      const rateText = d.overall.passRate === null ? '—' : d.overall.passRate + '%';
      const firstSuite = d.suites[0]?.path || state.files.suites[0] || '';
      const healthBanner = h
        ? '<div class="card" id="dashboard-health-strip" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 16px">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
              '<span class="chip ' + (h.playwrightChromiumInstalled ? 'pass' : 'warn') + '">' + (h.playwrightChromiumInstalled ? 'Chromium Installed' : 'Chromium Missing — run npx playwright install chromium') + '</span>' +
              '<span class="chip">Node ' + escapeHtml(h.nodeVersion) + '</span>' +
              '<span class="chip">' + escapeHtml(h.appsCount) + ' App(s) · ' + escapeHtml(h.dbConfiguredCount) + ' Read-Only DB</span>' +
              '<span class="chip">' + escapeHtml(h.assets.tests) + ' YAML · ' + escapeHtml(h.assets.suites) + ' Suites · ' + escapeHtml(h.assets.dataFiles) + ' Data</span>' +
            '</div>' +
            '<button id="btn-dash-refresh" type="button" style="font-size:12px">Refresh</button>' +
          '</div>'
        : '';

      const quickstartHtml = '<div class="quickstart-grid" id="dashboard-quickstart">' +
        '<div class="qs-card">' +
          '<div><h3>' + (firstSuite ? 'Run Regression Suite' : 'Create First YAML Test') + '</h3><p>' + (firstSuite ? 'Execute ' + escapeHtml(firstSuite) + ' with live step streaming, Allure 3, and Playwright Trace.' : 'Author a declarative Web UI, API, or read-only SQL test in Visual Builder.') + '</p></div>' +
          '<div><button id="btn-qs-primary" type="button" class="primary">' + (firstSuite ? 'Run First Suite' : 'Open Test Cases') + '</button></div>' +
        '</div>' +
        '<div class="qs-card">' +
          '<div><h3>Record Browser Flow</h3><p>Launch Playwright Codegen and transpile interactions directly into YAML + $data.</p></div>' +
          '<div><button id="btn-qs-record" type="button">Open Recorder</button></div>' +
        '</div>' +
        '<div class="qs-card">' +
          '<div><h3>Connect AI Agent (MCP)</h3><p>Copy Stdio or Localhost HTTP config so Cursor, Claude, or Antigravity can author YAML tests.</p></div>' +
          '<div><button id="btn-qs-mcp" type="button">Open MCP Config</button></div>' +
        '</div>' +
      '</div>';

      const suiteRows = d.suites.map(s => {
        const pr = s.passRate === null ? '—' : s.passRate + '%';
        const pct = s.passRate ?? 0;
        const badgeCls = s.lastStatus === 'passed' ? 'pass' : (s.lastStatus === 'failed' ? 'fail' : '');
        return '<tr>' +
          '<td><strong>' + escapeHtml(s.name) + '</strong><div style="font-size:11px;color:var(--muted);font-family:var(--mono)">' + escapeHtml(s.path) + '</div></td>' +
          '<td class="num">' + escapeHtml(s.testCount) + '</td>' +
          '<td class="num">' + escapeHtml(s.totalRuns) + '</td>' +
          '<td class="num"><span style="color:var(--pass)">' + escapeHtml(s.passedCases) + '</span> / <span style="color:var(--fail)">' + escapeHtml(s.failedCases) + '</span></td>' +
          '<td><div style="display:flex;align-items:center;gap:8px"><div class="bar"><div class="bar-fill" style="width:' + pct + '%"></div></div><span class="num">' + escapeHtml(pr) + '</span></div></td>' +
          '<td><span class="chip ' + badgeCls + '">' + escapeHtml(s.lastStatus) + '</span></td>' +
          '<td><button class="primary" data-dash-run="' + escapeHtml(s.path) + '" style="padding:4px 10px;font-size:12px">Run Suite</button></td>' +
        '</tr>';
      }).join('');

      const recentRuns = Array.isArray(d.recentRuns) ? d.recentRuns.slice(0, 12) : [];
      const trendChron = recentRuns.slice().reverse();
      const maxRunMs = trendChron.reduce((m, r) => Math.max(m, Number(r.durationMs) || 1), 1);
      const trendPassCount = recentRuns.filter(r => r.status === 'passed').length;
      const trendFailCount = recentRuns.length - trendPassCount;
      const avgMs = recentRuns.length ? Math.round(recentRuns.reduce((s, r) => s + (Number(r.durationMs) || 0), 0) / recentRuns.length) : 0;
      const trendCardHtml = '<div class="card" id="dashboard-trend-card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:8px">' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
            '<strong>Recent Execution Trend</strong>' +
            (recentRuns.length
              ? '<span class="chip pass num">' + escapeHtml(trendPassCount) + ' passed</span>' +
                '<span class="chip ' + (trendFailCount > 0 ? 'fail' : '') + ' num">' + escapeHtml(trendFailCount) + ' failed</span>' +
                '<span class="chip num">avg ' + escapeHtml(avgMs) + 'ms</span>'
              : '') +
          '</div>' +
          '<span style="font-size:11.5px;color:var(--muted)">Last ' + escapeHtml(recentRuns.length) + ' run(s) · click bar to inspect</span>' +
        '</div>' +
        (trendChron.length
          ? '<div class="trend-bars" style="height:52px">' + trendChron.map(r => {
              const hPct = Math.max(14, Math.min(100, Math.round(((Number(r.durationMs) || 1) / maxRunMs) * 100)));
              const cls = r.status === 'passed' ? 'pass' : 'fail';
              const tip = String(r.name || 'Run') + ' · ' + String(r.status || '') + ' · ' + String(r.durationMs || 0) + 'ms';
              return '<div class="trend-bar ' + cls + '" data-dash-rep="' + escapeHtml(r.id) + '" style="height:' + hPct + '%" title="' + escapeHtml(tip) + '" role="button" tabindex="0" aria-label="' + escapeHtml(tip) + '"></div>';
            }).join('') + '</div>'
          : '<div style="font-size:12.5px;color:var(--muted)">Run a test or suite to populate execution history and regression trends.</div>') +
      '</div>';

      root.innerHTML = '<div class="scroll">' +
        '<h1 style="margin:0 0 14px;font-size:18px;font-weight:700;letter-spacing:-0.01em">Workspace Overview</h1>' +
        healthBanner +
        quickstartHtml +
        '<div class="kpi-grid">' +
          '<div class="card"><div class="kpi-label">Target Apps</div><div class="kpi-value">' + escapeHtml(d.counts.apps) + '</div></div>' +
          '<div class="card"><div class="kpi-label">YAML Assets</div><div class="kpi-value">' + escapeHtml(d.counts.tests) + '</div></div>' +
          '<div class="card"><div class="kpi-label">Test Suites</div><div class="kpi-value">' + escapeHtml(d.counts.suites) + '</div></div>' +
          '<div class="card"><div class="kpi-label">Overall Pass Rate</div><div class="kpi-value" style="color:var(--pass)">' + escapeHtml(rateText) + '</div></div>' +
        '</div>' +
        trendCardHtml +
        '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><strong>Test Suites</strong>' + (!h ? '<button id="btn-dash-refresh" type="button" style="font-size:12px">Refresh</button>' : '') + '</div>' +
          '<table><thead><tr><th>Suite</th><th>YAML Files</th><th>Runs</th><th>Pass / Fail</th><th>Pass Rate</th><th>Last Status</th><th>Action</th></tr></thead>' +
          '<tbody>' + (suiteRows || '<tr><td colspan="7" style="color:var(--muted)">No suites configured yet. Open Test Suites to create one.</td></tr>') + '</tbody></table>' +
        '</div>' +
      '</div>';

      const refBtn = document.getElementById('btn-dash-refresh');
      if (refBtn) refBtn.onclick = () => Promise.all([loadHealth(), switchTab('dashboard')]);
      document.getElementById('btn-qs-primary').onclick = () => {
        if (firstSuite) runTarget(firstSuite).catch(e => showError(e.message));
        else switchTab('testcase').catch(e => showError(e.message));
      };
      document.getElementById('btn-qs-record').onclick = () => switchTab('recording').catch(e => showError(e.message));
      document.getElementById('btn-qs-mcp').onclick = () => switchTab('config').catch(e => showError(e.message));
      root.querySelectorAll('[data-dash-rep]').forEach(bar => {
        const openRep = () => {
          state.selectedReportId = bar.getAttribute('data-dash-rep');
          switchTab('report').catch(e => showError(e.message));
        };
        bar.onclick = openRep;
        bar.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRep(); } };
      });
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
      if (rel !== state.tcPath && !(await confirmDiscardDirty())) return;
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
      state.liveStepStates = {};
      if (!state.liveRunning) {
        state.liveLogs = [];
        state.liveTargetPath = '';
      }
      state.stepErrors = {};
      state.apiResponses = {};
      state.insertAt = null;
      if (state.tcAsset.app && state.tcAsset.app !== state.selectedApp) {
        state.selectedApp = state.tcAsset.app;
        document.getElementById('global-app').value = state.selectedApp;
        updateEnvBasePill();
        await loadActions(state.selectedApp);
      }
    }

    function getActionMeta(actionId) {
      return state.actions.find(a => a.id === actionId) || null;
    }

    function getActionSchema(actionId) {
      return getActionMeta(actionId)?.jsonSchema || {};
    }

    function getStepErrKey(phase, idx, k) {
      return phase + ':' + idx + ':' + k;
    }

    function getMissingRequiredFields(step, phase, idx) {
      const schema = getActionSchema(step.action);
      const req = schema.required || [];
      const missing = req.filter(k => step.with?.[k] === undefined || step.with?.[k] === '');
      if (phase !== undefined && idx !== undefined) {
        const prefix = phase + ':' + idx + ':';
        for (const [ek, ev] of Object.entries(state.stepErrors)) {
          if (ek.startsWith(prefix) && ev) missing.push(ek.slice(prefix.length) + ' (invalid)');
        }
      }
      return missing;
    }

    function getCasePhaseList(activeCase, phase) {
      if (phase === 'beforeSteps') return (activeCase.beforeSteps = activeCase.beforeSteps || []);
      if (phase === 'afterSteps') return (activeCase.afterSteps = activeCase.afterSteps || []);
      return (activeCase.steps = activeCase.steps || []);
    }

    function extractUrlPathParamNames(url) {
      const out = [];
      const str = String(url || '');
      for (const m of str.matchAll(/\\{([a-zA-Z0-9_]+)\\}/g)) {
        if (m[1] && !out.includes(m[1])) out.push(m[1]);
      }
      for (const m of str.matchAll(/(?:^|\\/)\\:([a-zA-Z0-9_]+)(?=\\/|$|\\?)/g)) {
        if (m[1] && !out.includes(m[1])) out.push(m[1]);
      }
      return out;
    }

    function parseCurlCommand(raw) {
      const text = String(raw || '').trim();
      if (!text) throw new Error('Paste a cURL command first.');
      const tokens = [];
      let cur = '';
      let q = '';
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === '\\\\' && text[i + 1] === '\\n') { i++; continue; }
        if (q) {
          if (ch === q && text[i - 1] !== '\\\\') { q = ''; }
          else { cur += ch; }
        } else if (ch === '"' || ch === "'") {
          q = ch;
        } else if (/\\s/.test(ch)) {
          if (cur) { tokens.push(cur); cur = ''; }
        } else {
          cur += ch;
        }
      }
      if (cur) tokens.push(cur);
      let method = '';
      let url = '';
      const headers = {};
      const form = {};
      let bodyVal;
      for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];
        if (t === 'curl') continue;
        if ((t === '-X' || t === '--request') && tokens[i + 1]) {
          method = tokens[++i].toUpperCase();
        } else if ((t === '-H' || t === '--header') && tokens[i + 1]) {
          const h = tokens[++i];
          const sep = h.indexOf(':');
          if (sep > 0) headers[h.slice(0, sep).trim()] = h.slice(sep + 1).trim();
        } else if ((t === '-d' || t === '--data' || t === '--data-raw' || t === '--data-binary') && tokens[i + 1]) {
          const rawBody = tokens[++i];
          try { bodyVal = JSON.parse(rawBody); } catch { bodyVal = rawBody; }
        } else if ((t === '-F' || t === '--form') && tokens[i + 1]) {
          const f = tokens[++i];
          const sep = f.indexOf('=');
          if (sep > 0) form[f.slice(0, sep).trim()] = f.slice(sep + 1);
        } else if ((t === '-u' || t === '--user') && tokens[i + 1]) {
          headers.Authorization = 'Basic ' + btoa(tokens[++i]);
        } else if (t === '--url' && tokens[i + 1]) {
          url = tokens[++i];
        } else if (!t.startsWith('-') && /^https?:\\/\\//i.test(t)) {
          url = t;
        } else if (!t.startsWith('-') && !url && t.startsWith('/')) {
          url = t;
        }
      }
      if (!url) throw new Error('Could not find URL in cURL command.');
      const params = {};
      try {
        const u = new URL(url, 'http://placeholder.local');
        u.searchParams.forEach((v, k) => { params[k] = v; });
        if (url.includes('?')) {
          url = url.startsWith('http') ? (u.origin + u.pathname) : u.pathname;
        }
      } catch {}
      if (!method) method = (bodyVal !== undefined || Object.keys(form).length > 0) ? 'POST' : 'GET';
      const stepWith = { method, url };
      if (Object.keys(params).length) stepWith.params = params;
      if (Object.keys(headers).length) stepWith.headers = headers;
      if (bodyVal !== undefined) stepWith.body = bodyVal;
      if (Object.keys(form).length) stepWith.form = form;
      return { name: method + ' ' + url, action: 'api.request', with: stepWith };
    }

    function renderParamControl(phase, idx, step, k, propSchema, isReq) {
      const val = step.with?.[k];
      const desc = propSchema?.description ? ' title="' + escapeHtml(propSchema.description) + '"' : '';
      const errMsg = state.stepErrors[getStepErrKey(phase, idx, k)] || '';
      const isKvMap =
        step.action === 'api.request' && (k === 'headers' || k === 'params' || k === 'pathParams' || k === 'form' || k === 'multipart')
        || (propSchema?.type === 'object' && propSchema?.additionalProperties && !propSchema?.properties);

      // 1. Key-Value Table for records (headers, params, pathParams, form, multipart)
      if (isKvMap) {
        const obj = (val && typeof val === 'object' && !Array.isArray(val)) ? val : {};
        const entries = Object.entries(obj);
        const pathHintBtn = (step.action === 'api.request' && k === 'pathParams')
          ? '<button type="button" class="icon-btn" data-sync-pathparams="' + phase + ':' + idx + '">Sync :id / {id} from URL</button>'
          : '';
        const rowsHtml = entries.map(([ek, ev], rIdx) =>
          '<div class="kv-row">' +
            '<input type="checkbox" checked disabled title="Active" />' +
            '<input data-kv-key="' + phase + ':' + idx + ':' + escapeHtml(k) + ':' + rIdx + '" value="' + escapeHtml(ek) + '" placeholder="Key" />' +
            '<div class="input-row">' +
              '<input data-kv-val="' + phase + ':' + idx + ':' + escapeHtml(k) + ':' + rIdx + '" value="' + escapeHtml(ev ?? '') + '" placeholder="Value or $data/$vars/$env" />' +
              '<button type="button" class="icon-btn" title="Insert variable" data-tok-kv="' + phase + ':' + idx + ':' + escapeHtml(k) + ':' + escapeHtml(ek) + '">{$}</button>' +
            '</div>' +
            '<button type="button" class="danger icon-btn" data-kv-del="' + phase + ':' + idx + ':' + escapeHtml(k) + ':' + rIdx + '" title="Remove row">×</button>' +
          '</div>'
        ).join('');
        return '<div class="field" style="grid-column:span 2"><label><span>' + escapeHtml(k) + (isReq ? ' *' : '') + '</span>' +
          (propSchema?.description ? '<span style="font-weight:400;color:var(--muted);font-size:10px;margin-left:6px">' + escapeHtml(propSchema.description) + '</span>' : '') +
          '</label>' +
          '<div class="kv-table">' +
            (rowsHtml || '<div style="font-size:11px;color:var(--muted)">No ' + escapeHtml(k) + ' entries.</div>') +
            '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
              '<button type="button" class="icon-btn" data-kv-add="' + phase + ':' + idx + ':' + escapeHtml(k) + '">+ Add ' + escapeHtml(k) + '</button>' +
              pathHintBtn +
            '</div>' +
          '</div></div>';
      }

      // 2. api.request Auth helper
      if (step.action === 'api.request' && k === 'auth') {
        const auth = (val && typeof val === 'object') ? val : { type: 'none' };
        const aType = auth.type || 'none';
        let extraAuth = '';
        if (aType === 'bearer') {
          extraAuth = '<input data-auth-field="' + phase + ':' + idx + ':token" value="' + escapeHtml(auth.token || '') + '" placeholder="Bearer token or $vars.login.body.token" />';
        } else if (aType === 'basic') {
          extraAuth = '<input data-auth-field="' + phase + ':' + idx + ':username" value="' + escapeHtml(auth.username || '') + '" placeholder="Username" />' +
            '<input type="password" data-auth-field="' + phase + ':' + idx + ':password" value="' + escapeHtml(auth.password || '') + '" placeholder="Password or $env.API_PASS" />';
        } else if (aType === 'apikey') {
          extraAuth = '<input data-auth-field="' + phase + ':' + idx + ':headerName" value="' + escapeHtml(auth.headerName || 'X-Api-Key') + '" placeholder="Header (X-Api-Key)" />' +
            '<input data-auth-field="' + phase + ':' + idx + ':value" value="' + escapeHtml(auth.value || '') + '" placeholder="API key or $env.API_KEY" />';
        }
        return '<div class="field" style="grid-column:span 2"><label>auth (auto-injected into Authorization/header)</label>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            '<select data-auth-type="' + phase + ':' + idx + '" style="min-width:130px">' +
              ['none', 'bearer', 'basic', 'apikey'].map(t => '<option value="' + t + '"' + (aType === t ? ' selected' : '') + '>' + t + '</option>').join('') +
            '</select>' + extraAuth +
          '</div></div>';
      }

      // 3. Enum dropdown
      if (Array.isArray(propSchema?.enum) && propSchema.enum.length > 0) {
        const curVal = val ?? '';
        const optsHtml = (isReq ? '' : '<option value="">(unset)</option>') +
          propSchema.enum.map(ev => '<option value="' + escapeHtml(ev) + '"' + (String(curVal) === String(ev) ? ' selected' : '') + '>' + escapeHtml(ev) + '</option>').join('');
        return '<div class="field"' + desc + '><label><span>' + escapeHtml(k) + (isReq ? ' *' : '') + '</span></label>' +
          '<select data-phase="' + phase + '" data-step="' + idx + '" data-param-enum="' + escapeHtml(k) + '">' + optsHtml + '</select></div>';
      }

      // 4. Boolean selector
      if (propSchema?.type === 'boolean') {
        const bStr = val === true ? 'true' : (val === false ? 'false' : '');
        return '<div class="field"' + desc + '><label><span>' + escapeHtml(k) + (isReq ? ' *' : '') + '</span></label>' +
          '<select data-phase="' + phase + '" data-step="' + idx + '" data-param-bool="' + escapeHtml(k) + '">' +
            '<option value=""' + (bStr === '' ? ' selected' : '') + '>(unset)</option>' +
            '<option value="true"' + (bStr === 'true' ? ' selected' : '') + '>true</option>' +
            '<option value="false"' + (bStr === 'false' ? ' selected' : '') + '>false</option>' +
          '</select></div>';
      }

      // 5. Multi-line JSON editor (body, jsonBody, stages, capabilities, or object/array)
      const isJsonField = k === 'body' || k === 'jsonBody' || k === 'stages' || k === 'capabilities' || propSchema?.type === 'array' || (propSchema?.type === 'object' && propSchema?.properties) || (typeof val === 'object' && val !== null && k !== 'selector' && k !== 'source' && k !== 'target');
      if (isJsonField) {
        const jsonStr = typeof val === 'string' ? val : (val !== undefined ? JSON.stringify(val, null, 2) : '');
        return '<div class="field" style="grid-column:span 2"' + desc + '><label><span>' + escapeHtml(k) + (isReq ? ' *' : '') + '</span>' +
          '<span style="display:inline-flex;gap:4px"><button type="button" class="icon-btn" data-json-fmt="' + phase + ':' + idx + ':' + escapeHtml(k) + '">Format JSON</button><button type="button" class="icon-btn" data-tok-phase="' + phase + '" data-tok-step="' + idx + '" data-tok-param="' + escapeHtml(k) + '">{$}</button></span></label>' +
          '<textarea class="param-json" data-phase="' + phase + '" data-step="' + idx + '" data-param-json="' + escapeHtml(k) + '" placeholder="{ ... } or $data.*">' + escapeHtml(jsonStr) + '</textarea>' +
          (errMsg ? '<div class="param-err">' + escapeHtml(errMsg) + '</div>' : '') +
        '</div>';
      }

      // 6. Number / Integer input (still allows $token strings via {$} button)
      if (propSchema?.type === 'number' || propSchema?.type === 'integer') {
        const strVal = val ?? '';
        return '<div class="field"' + desc + '><label><span>' + escapeHtml(k) + (isReq ? ' *' : '') + '</span></label>' +
          '<div class="input-row">' +
            '<input data-phase="' + phase + '" data-step="' + idx + '" data-param-num="' + escapeHtml(k) + '" value="' + escapeHtml(strVal) + '" placeholder="' + escapeHtml(propSchema?.default ?? 'number or $data.*') + '" />' +
            '<button type="button" class="icon-btn" title="Insert $data / $vars / $env" data-tok-phase="' + phase + '" data-tok-step="' + idx + '" data-tok-param="' + escapeHtml(k) + '">{$}</button>' +
          '</div>' + (errMsg ? '<div class="param-err">' + escapeHtml(errMsg) + '</div>' : '') + '</div>';
      }

      // 7. Standard String / Locator input (NEVER auto-coerces "00123" or "true")
      const strVal = typeof val === 'object' && val !== null ? JSON.stringify(val) : (val ?? '');
      const isSel = k === 'selector' || k === 'source' || k === 'target' || /locator|selector/i.test(k);
      return '<div class="field"' + desc + '><label><span>' + escapeHtml(k) + (isReq ? ' *' : '') + '</span></label>' +
        '<div class="input-row">' +
          '<input data-phase="' + phase + '" data-step="' + idx + '" data-param-str="' + escapeHtml(k) + '" value="' + escapeHtml(strVal) + '" placeholder="' + escapeHtml(propSchema?.description || '') + '" />' +
          '<button type="button" class="icon-btn" title="Insert $data / $vars / $env" data-tok-phase="' + phase + '" data-tok-step="' + idx + '" data-tok-param="' + escapeHtml(k) + '">{$}</button>' +
          (isSel ? '<button type="button" class="icon-btn" title="Unified Locator Builder" data-loc-phase="' + phase + '" data-loc-step="' + idx + '" data-loc-param="' + escapeHtml(k) + '">⌖</button>' : '') +
        '</div></div>';
    }

    function renderStepCards(list, phase) {
      const phaseTag = phase === 'beforeSteps' ? '[BEFORE] ' : (phase === 'afterSteps' ? '[AFTER] ' : '');
      return list.map((step, idx) => {
        const meta = getActionMeta(step.action);
        const schema = meta?.jsonSchema || {};
        const props = schema.properties || {};
        const reqList = schema.required || [];
        const missing = getMissingRequiredFields(step, phase, idx);
        const keys = Array.from(new Set([...Object.keys(props), ...Object.keys(step.with || {})]));
        const presetEntries = Object.entries(meta?.presets || {});
        const capChip = meta?.capability ? '<span class="chip">' + escapeHtml(meta.capability) + '</span>' : '';
        const riskChip = (meta?.riskLevel && meta.riskLevel !== 'safe') ? '<span class="chip warn">' + escapeHtml(meta.riskLevel) + '</span>' : '';
        const activeName = getActiveCase()?.name || state.tcAsset?.name || '';
        const liveSt = state.liveTargetPath === state.tcPath
          ? (state.liveStepStates[activeName + ':' + phase + ':' + idx] || state.liveStepStates[phase + ':' + idx])
          : null;
        const liveClass = liveSt ? (liveSt.status === 'running' ? 'running ' : (liveSt.status === 'pass' ? 'step-pass ' : (liveSt.status === 'skip' ? '' : 'step-fail '))) : '';
        const liveChip = liveSt ? '<span class="chip ' + (liveSt.status === 'pass' ? 'pass' : (liveSt.status === 'fail' ? 'fail' : (liveSt.status === 'skip' ? 'warn' : 'app'))) + '">' + escapeHtml(liveSt.status === 'running' ? 'running...' : (liveSt.status + ' · ' + liveSt.durationMs + 'ms')) + '</span>' : '';
        const presetBar = presetEntries.length > 0
          ? '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><span style="font-size:11px;color:var(--muted)">Presets:</span>' +
              presetEntries.map(([pName]) => '<button type="button" class="chip chip-btn" data-preset-phase="' + phase + '" data-preset-step="' + idx + '" data-preset-name="' + escapeHtml(pName) + '">' + escapeHtml(pName) + '</button>').join('') +
            '</div>'
          : '';

        const primaryKeys = [];
        const optionalKeys = [];
        for (const k of keys) {
          const hasVal = step.with && step.with[k] !== undefined && step.with[k] !== '';
          const isAlwaysPrimary = reqList.includes(k) || hasVal || (step.action === 'api.request' && (k === 'params' || k === 'headers' || k === 'body' || k === 'pathParams'));
          if (isAlwaysPrimary) primaryKeys.push(k);
          else optionalKeys.push(k);
        }

        const apiSendBtn = step.action === 'api.request'
          ? '<button type="button" class="primary icon-btn" data-api-send="' + phase + ':' + idx + '" title="Send HTTP request now">Send ▶</button>'
          : '';
        const stepRunBtns = (phase === 'steps')
          ? '<button type="button" class="icon-btn" data-run-step="' + idx + '" title="Run only this step">▶1</button>' +
            '<button type="button" class="icon-btn" data-run-to-step="' + idx + '" title="Run up to this step">▶To</button>'
          : '';
        const disBtn = '<button type="button" class="icon-btn" data-step-disable="' + phase + ':' + idx + '" title="' + (step.disabled ? 'Enable step' : 'Disable/skip step') + '">' + (step.disabled ? 'Enable' : 'Skip') + '</button>';

        let html = '<div class="step-card ' + (step.disabled ? 'teardown ' : '') + liveClass + (phase === 'afterSteps' ? 'teardown ' : '') + (missing.length ? 'invalid' : '') + '" style="' + (step.disabled ? 'opacity:0.58;' : '') + '" draggable="true" data-drag-phase="' + phase + '" data-drag-idx="' + idx + '">' +
          '<div class="step-head">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
              '<span class="drag-handle" title="Drag to reorder">⋮⋮</span>' +
              '<span class="step-title">' + phaseTag + '#' + (idx + 1) + ' ' + escapeHtml(step.action) + '</span>' +
              (step.disabled ? '<span class="chip warn">DISABLED</span>' : '') +
              capChip + riskChip + liveChip +
              (meta?.enabled === false ? '<span class="chip warn" title="Optional plugin: ' + escapeHtml(meta.pluginPackage || '') + '">optional</span>' : '') +
              (missing.length ? '<span class="chip warn">Invalid/Missing: ' + escapeHtml(missing.join(', ')) + '</span>' : (meta?.enabled === false ? '' : '<span class="chip pass">valid</span>')) +
            '</div>' +
            '<div style="display:flex;gap:4px;flex-wrap:wrap">' +
              apiSendBtn + stepRunBtns + disBtn +
              '<button type="button" data-insert-after="' + phase + ':' + idx + '" class="icon-btn" title="Insert step below">+ Below</button>' +
              '<button type="button" data-phase="' + phase + '" data-dup="' + idx + '" class="icon-btn" title="Duplicate step" aria-label="Duplicate step">⧉</button>' +
              '<button type="button" data-phase="' + phase + '" data-up="' + idx + '" class="icon-btn" title="Move step up" aria-label="Move step up">↑</button>' +
              '<button type="button" data-phase="' + phase + '" data-down="' + idx + '" class="icon-btn" title="Move step down" aria-label="Move step down">↓</button>' +
              '<button type="button" class="danger icon-btn" data-phase="' + phase + '" data-del="' + idx + '" title="Delete step" aria-label="Delete step">×</button>' +
            '</div>' +
          '</div>' +
          (meta?.description ? '<div style="font-size:11px;color:var(--muted);margin-bottom:6px">' + escapeHtml(meta.description) + '</div>' : '') +
          presetBar +
          '<div class="field-grid">' +
            '<div class="field"><label>step name</label><input data-phase="' + phase + '" data-step="' + idx + '" data-sname="1" value="' + escapeHtml(step.name || '') + '" /></div>' +
            '<div class="field"><label>saveAs (creates $vars.*)</label><input data-phase="' + phase + '" data-step="' + idx + '" data-saveas="1" value="' + escapeHtml(step.saveAs || '') + '" /></div>';

        for (const k of primaryKeys) {
          html += renderParamControl(phase, idx, step, k, props[k], reqList.includes(k));
        }
        html += '</div>';

        // Optional fields + step-level execution options (timeoutMs, retry, retryDelayMs, continueOnError)
        const hasStepOpts = Boolean(step.timeoutMs || step.retry || step.retryDelayMs || step.continueOnError);
        const optCount = optionalKeys.length + 4;
        html += '<details style="margin-top:8px"' + (hasStepOpts ? ' open' : '') + '>' +
          '<summary style="font-size:11px;color:var(--muted);cursor:pointer;user-select:none">Optional fields &amp; step execution options (' + optCount + ')</summary>' +
          '<div class="field-grid" style="margin-top:8px">' +
            optionalKeys.map(k => renderParamControl(phase, idx, step, k, props[k], false)).join('') +
            '<div class="field"><label>step timeoutMs</label><input type="number" min="1" data-step-opt="' + phase + ':' + idx + ':timeoutMs" value="' + escapeHtml(step.timeoutMs ?? '') + '" placeholder="30000" /></div>' +
            '<div class="field"><label>retry count (0-5)</label><input type="number" min="0" max="5" data-step-opt="' + phase + ':' + idx + ':retry" value="' + escapeHtml(step.retry ?? '') + '" placeholder="0" /></div>' +
            '<div class="field"><label>retryDelayMs</label><input type="number" min="0" data-step-opt="' + phase + ':' + idx + ':retryDelayMs" value="' + escapeHtml(step.retryDelayMs ?? '') + '" placeholder="500" /></div>' +
            '<div class="field"><label>continueOnError</label><select data-step-opt-bool="' + phase + ':' + idx + ':continueOnError"><option value=""' + (!step.continueOnError ? ' selected' : '') + '>false</option><option value="true"' + (step.continueOnError ? ' selected' : '') + '>true</option></select></div>' +
          '</div></details>';

        // Live API Response box if user clicked Send ▶
        const apiResp = state.apiResponses[phase + ':' + idx];
        if (apiResp) {
          const stClass = apiResp.error || (apiResp.status >= 400) ? 'fail' : 'pass';
          const bodyPreview = typeof apiResp.body === 'object' && apiResp.body !== null ? JSON.stringify(apiResp.body, null, 2) : String(apiResp.body ?? '');
          html += '<div class="api-resp-box">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">' +
              '<div style="display:flex;gap:6px;align-items:center">' +
                '<span class="chip ' + stClass + '">' + escapeHtml(apiResp.error ? 'ERROR' : (apiResp.status + ' ' + (apiResp.statusText || ''))) + '</span>' +
                '<span class="chip">' + escapeHtml(apiResp.durationMs || 0) + 'ms</span>' +
              '</div>' +
              (!apiResp.error
                ? '<div style="display:flex;gap:6px"><button type="button" class="icon-btn" data-add-api-assert="' + phase + ':' + idx + ':status">+ Assert Status ' + escapeHtml(apiResp.status) + '</button>' +
                  (typeof apiResp.body === 'object' && apiResp.body !== null ? '<button type="button" class="icon-btn" data-add-api-assert="' + phase + ':' + idx + ':json">+ Assert JSONPath</button>' : '') +
                  '</div>'
                : '') +
            '</div>' +
            (apiResp.error
              ? '<div style="color:var(--fail);font-size:12px">' + escapeHtml(apiResp.error) + '</div>'
              : '<details><summary style="font-size:11px;color:var(--muted);cursor:pointer">Response Headers (' + Object.keys(apiResp.headers || {}).length + ')</summary><pre class="evidence-pre">' + escapeHtml(JSON.stringify(apiResp.headers || {}, null, 2)) + '</pre></details>' +
                '<pre class="evidence-pre" style="margin-top:6px">' + escapeHtml(bodyPreview.slice(0, 6000)) + '</pre>') +
          '</div>';
        }

        html += '</div>';
        return html;
      }).join('');
    }

    // --- Shared Collapsible Folder Tree Component (Test Assets / Suites / Data) ---
    function renderFolderTree(nodes, opts) {
      if (!nodes || nodes.length === 0) {
        return '<div style="font-size:12px;color:var(--muted)">No files or folders yet.</div>';
      }
      const statuses = state.files.statuses || {};
      const fq = (opts.filter || '').trim().toLowerCase();
      return nodes.map(node => {
        if (node.kind === 'folder') {
          const childrenHtml = renderFolderTree(node.children || [], opts);
          if (fq && !childrenHtml) return '';
          const collapsed = fq ? false : Boolean(state.collapsedFolders[node.path]);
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
              '<span style="display:inline-flex;align-items:center;gap:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + (collapsed ? '▸' : '▾') + ' <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;color:var(--accent)"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg> ' + escapeHtml(node.name) + '</span>' +
              '<span class="tree-actions">' + folderActions + '</span>' +
            '</div>' +
            (collapsed ? '' : '<div class="tree-children">' + childrenHtml + '</div>') +
          '</div>';
        }
        if (fq && !node.name.toLowerCase().includes(fq) && !node.path.toLowerCase().includes(fq)) {
          return '';
        }
        const isActive = node.path === opts.activePath;
        const st = opts.kind === 'test' ? statuses[node.path] : undefined;
        const dot = st ? '<span class="status-dot ' + (st === 'passed' ? 'pass' : 'fail') + '" title="Last run: ' + escapeHtml(st) + '"></span>' : '';
        const runFileBtn = (opts.kind === 'test' || opts.kind === 'suite')
          ? '<button class="tree-act" title="Run ' + escapeHtml(node.name) + '" data-tree-run-file="' + escapeHtml(node.path) + '">▶</button>'
          : '';
        return '<div class="list-item ' + (isActive ? 'active' : '') + '" data-tree-open="' + escapeHtml(node.path) + '">' +
          '<span style="display:flex;align-items:center;gap:6px;overflow:hidden"><span style="overflow:hidden;text-overflow:ellipsis">' + dot + ' ' + escapeHtml(node.name) + '</span></span>' +
          '<span class="tree-actions">' +
            runFileBtn +
            (opts.kind === 'test' || opts.kind === 'suite' || opts.kind === 'data' ? '<button class="tree-act" title="Duplicate file" data-tree-dup="' + escapeHtml(node.path) + '">⧉</button>' : '') +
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
          runTarget(btn.getAttribute('data-tree-run-folder'), undefined, { stayInTab: false }).catch(err => showError(err.message));
        };
      });
      root.querySelectorAll('[data-tree-run-file]').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          runTarget(btn.getAttribute('data-tree-run-file'), undefined, { stayInTab: false }).catch(err => showError(err.message));
        };
      });
      root.querySelectorAll('[data-tree-add-suite]').forEach(btn => {
        btn.onclick = async (e) => {
          e.stopPropagation();
          const folder = btn.getAttribute('data-tree-add-suite');
          const defaultSuite = state.files.suites[0] || 'suites/regression.suite.json';
          const suitePath = await openPromptDialog('Add Folder to Suite', 'Add all YAML tests in "' + folder + '" to suite (.suite.json):', defaultSuite, 'suites/regression.suite.json');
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
      root.querySelectorAll('[data-tree-dup]').forEach(btn => {
        btn.onclick = async (e) => {
          e.stopPropagation();
          const from = btn.getAttribute('data-tree-dup');
          const ext = from.endsWith('.suite.json') ? '.suite.json' : (from.endsWith('.data.ts') ? '.data.ts' : (from.endsWith('.data.js') ? '.data.js' : (from.endsWith('.data.mjs') ? '.data.mjs' : (from.endsWith('.yaml') ? '.yaml' : '.yml'))));
          const defTo = from.slice(0, -ext.length) + '.copy' + ext;
          const to = await openPromptDialog('Duplicate File', 'Enter destination path:', defTo, defTo);
          if (!to || !to.trim()) return;
          try {
            await api('/api/assets/duplicate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from, to: to.trim() }) });
            await refreshFiles();
            showToast('Duplicated to ' + to.trim());
            render();
          } catch (err) { showError(err.message); }
        };
      });
      root.querySelectorAll('[data-tree-move]').forEach(btn => {
        btn.onclick = async (e) => {
          e.stopPropagation();
          const from = btn.getAttribute('data-tree-move');
          const to = await openPromptDialog('Rename or Move Asset', 'Enter the new workspace path for "' + from + '":', from, from);
          if (!to || to.trim() === from) return;
          try {
            const res = await api('/api/assets/move', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ from, to: to.trim() }),
            });
            if (state.tcPath === from) state.tcPath = res.to;
            else if (state.tcPath && state.tcPath.startsWith(from + '/')) state.tcPath = res.to + state.tcPath.slice(from.length);
            if (state.suitePath === from) state.suitePath = res.to;
            else if (state.suitePath && state.suitePath.startsWith(from + '/')) state.suitePath = res.to + state.suitePath.slice(from.length);
            if (state.dataPath === from) state.dataPath = res.to;
            else if (state.dataPath && state.dataPath.startsWith(from + '/')) state.dataPath = res.to + state.dataPath.slice(from.length);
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
          if (!(await openConfirmDialog('Delete Asset', 'Permanently delete "' + target + '" from disk?', 'Delete', true))) return;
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
      const p = await openPromptDialog('New Folder', 'Create a new folder inside ' + defaultPrefix + '/:', defaultPrefix + '/feature', defaultPrefix + '/auth');
      if (!p) return;
      try {
        await api('/api/folders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: p.trim() }) });
        await refreshFiles();
        showToast('Created folder ' + p.trim());
        render();
      } catch (err) { showError(err.message); }
    }

    function renderTestCaseTab(root) {
      const listHtml = renderFolderTree(state.files.tree?.tests || [], { kind: 'test', activePath: state.tcPath, filter: state.treeFilter });

      let editorHtml = '<div class="empty-state"><h3>No Test Asset Selected</h3><p>Select a YAML file from the folder tree or create a new test asset to start authoring.</p><button id="btn-empty-new-tc" type="button" class="primary">+ Create YAML Test</button></div>';
      if (state.tcAsset) {
        const isMulti = Array.isArray(state.tcAsset.cases);
        const activeCase = getActiveCase();
        const allCaseSteps = [...(activeCase?.beforeSteps || []), ...(activeCase?.steps || []), ...(activeCase?.afterSteps || [])];
        const missingCount = allCaseSteps.reduce((acc, s, i) => {
          const ph = i < (activeCase?.beforeSteps?.length || 0)
            ? 'beforeSteps'
            : (i < (activeCase?.beforeSteps?.length || 0) + (activeCase?.steps?.length || 0) ? 'steps' : 'afterSteps');
          const localIdx = ph === 'beforeSteps' ? i : (ph === 'steps' ? i - (activeCase?.beforeSteps?.length || 0) : i - (activeCase?.beforeSteps?.length || 0) - (activeCase?.steps?.length || 0));
          return acc + getMissingRequiredFields(s, ph, localIdx).length;
        }, 0);
        const validBadge = '<span id="tc-valid-badge" class="chip ' + (missingCount === 0 ? 'pass' : 'warn') + '">' +
          (missingCount === 0 ? ('Valid · ' + allCaseSteps.length + ' step(s)') : (missingCount + ' missing/invalid')) +
        '</span>';

        const headerBar = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">' +
          '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' +
            '<button id="btn-mode-visual" class="' + (state.tcMode === 'visual' ? 'primary' : '') + '">Visual Builder</button>' +
            '<button id="btn-mode-yaml" class="' + (state.tcMode === 'yaml' ? 'primary' : '') + '">Raw YAML</button>' +
            validBadge +
            '<span style="font-size:12px;color:var(--muted);font-family:var(--mono)">' + escapeHtml(state.tcPath) + (state.tcDirty ? ' *' : '') + '</span>' +
          '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            '<button id="btn-import-curl" type="button" title="Paste cURL as api.request">Import cURL</button>' +
            '<button id="btn-tc-save">Save YAML</button>' +
            '<button id="btn-tc-del" class="danger">Delete</button>' +
            (state.liveRunning
              ? '<button id="btn-tc-cancel" type="button" class="danger">Cancel Run</button>'
              : ((isMulti ? '<button id="btn-tc-run-case">Run This Case</button>' : '') +
                 '<button id="btn-tc-run-all" class="primary">' + (isMulti ? 'Run All Cases' : 'Run Test') + '</button>')) +
          '</div>' +
        '</div>';

        const liveDrawerHtml = (state.liveTargetPath === state.tcPath && (state.liveRunning || state.liveLogs.length > 0))
          ? '<div class="live-drawer"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><strong style="font-size:12px">' + (state.liveRunning ? 'Live Execution...' : 'Last Run Output') + '</strong><div style="display:flex;gap:6px"><button id="btn-tc-open-rep" type="button" class="icon-btn">Open Full Report →</button><button id="btn-tc-clear-live" type="button" class="icon-btn">Clear</button></div></div>' +
            state.liveLogs.slice(-16).map(l => '<div class="log-entry ' + escapeHtml(l.status) + '" style="margin-bottom:4px;padding:6px 8px">' + escapeHtml(l.text) + '</div>').join('') +
            '</div>'
          : '';

        if (state.tcMode === 'yaml') {
          const lineCount = (state.tcRaw || '').split('\\n').length;
          const gutterNums = Array.from({ length: Math.max(1, lineCount) }, (_, i) => i + 1).join('\\n');
          editorHtml = headerBar + liveDrawerHtml +
            '<div style="display:flex;justify-content:flex-end;margin-bottom:6px"><button id="btn-raw-tok" type="button" class="icon-btn">{$} Insert Variable</button></div>' +
            '<div class="code-wrap"><pre id="tc-raw-gutter" class="code-gutter">' + gutterNums + '</pre><textarea id="tc-raw-ta" class="code-area"></textarea></div>';
        } else {
          const dataList = '<datalist id="tc-data-list">' + state.files.dataFiles.map(d => '<option value="' + escapeHtml(d) + '"></option>').join('') + '</datalist>';
          const chips = state.tcDataKeys.length
            ? '<div class="data-chips">' + state.tcDataKeys.map(k => '<span class="data-chip" data-copy="' + escapeHtml(k) + '" title="Click to copy">' + escapeHtml(k) + '</span>').join('') + '</div>'
            : '';
          const appOptions = (state.meta?.apps || []).map(a =>
            '<option value="' + escapeHtml(a.id) + '"' + ((state.tcAsset.app || state.selectedApp) === a.id ? ' selected' : '') + '>' + escapeHtml(a.id) + '</option>'
          ).join('');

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

          const insertBanner = state.insertAt
            ? '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;margin-bottom:6px;background:var(--surface-2);border:1px solid var(--accent);border-radius:var(--radius-sm);font-size:12px">' +
                '<span>Inserting below <strong>' + escapeHtml(state.insertAt.phase) + ' #' + (state.insertAt.idx + 1) + '</strong></span>' +
                '<button id="btn-cancel-insert" type="button" class="icon-btn">Cancel (append to end)</button>' +
              '</div>'
            : '';

          editorHtml = headerBar + liveDrawerHtml + dataList +
            '<div class="card"><div class="field-grid">' +
              '<div class="field"><label>asset name</label><input id="tc-name" value="' + escapeHtml(state.tcAsset.name || '') + '" /></div>' +
              '<div class="field"><label>target app</label><select id="tc-app-select">' + appOptions + '</select></div>' +
              '<div class="field"><label>tags (comma-separated)</label><input id="tc-tags" value="' + escapeHtml((state.tcAsset.tags || []).join(', ')) + '" /></div>' +
              '<div class="field"><label>shared data (.data.ts / .data.js)</label><input id="tc-data" list="tc-data-list" value="' + escapeHtml(state.tcAsset.data || '') + '" placeholder="../data/checkout.data.ts" /></div>' +
            '</div>' + chips + '</div>' +
            caseBarHtml +
            '<div class="card" style="padding:10px 12px"><div class="field-grid">' +
              (isMulti ? '<div class="field"><label>active case name</label><input id="case-name-input" value="' + escapeHtml(activeCase.name || '') + '" /></div>' : '') +
              '<div class="field"><label>data-driven forEach (optional, e.g. $data.users → $row.*)</label><div class="input-row"><input id="case-foreach-input" value="' + escapeHtml(activeCase.forEach || '') + '" placeholder="$data.users" /><button id="btn-foreach-tok" type="button" class="icon-btn">{$}</button></div></div>' +
              '<div class="field"><label>case options</label><label style="display:flex;align-items:center;gap:8px;cursor:pointer;padding:6px 0"><input id="case-skip-chk" type="checkbox"' + ((isMulti ? activeCase.skip : state.tcAsset.skip) ? ' checked' : '') + ' /> Skip this case</label></div>' +
            '</div></div>' +
            '<div id="tc-cap-pills" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">' +
              ['all', ...Array.from(new Set(state.actions.map(a => a.capability || 'utility')))].map(cap =>
                '<button type="button" class="chip chip-btn ' + (state.tcCapFilter === cap ? 'app' : '') + '" aria-pressed="' + (state.tcCapFilter === cap ? 'true' : 'false') + '" data-cap-filter="' + escapeHtml(cap) + '">' + escapeHtml(cap === 'all' ? 'All capabilities' : cap) + '</button>'
              ).join('') +
            '</div>' +
            insertBanner +
            '<div class="suggest-box">' +
              '<div style="display:flex;gap:8px">' +
                '<input id="action-suggest-input" style="flex:1" placeholder="Type to search & insert scoped action for ' + escapeHtml(state.tcAsset.app || state.selectedApp) + ' (↑/↓/Enter)..." autocomplete="off" />' +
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

      const prevEdScroll = root.querySelector('.split > .scroll')?.scrollTop || 0;
      root.innerHTML = '<div class="split">' +
        '<div class="list-pane">' +
          '<div class="pane-head"><span>Test Assets</span><div style="display:flex;gap:4px"><button id="btn-tc-folder" style="padding:3px 6px;font-size:11px">+ Folder</button><button id="btn-tc-new" style="padding:3px 8px;font-size:11px">+ YAML</button></div></div>' +
          '<div style="padding:8px 10px 0"><input id="tc-tree-filter" style="width:100%;padding:5px 8px;font-size:12px" placeholder="Filter tests..." value="' + escapeHtml(state.treeFilter) + '" /></div>' +
          '<div class="scroll" style="padding:10px">' + listHtml + '</div>' +
        '</div>' +
        '<div class="scroll" id="tc-editor-scroll">' + editorHtml + '</div>' +
      '</div>';
      const edScrollEl = document.getElementById('tc-editor-scroll');
      if (edScrollEl && prevEdScroll > 0) edScrollEl.scrollTop = prevEdScroll;

      const treeFilterEl = document.getElementById('tc-tree-filter');
      if (treeFilterEl) {
        treeFilterEl.oninput = (e) => {
          state.treeFilter = e.target.value;
          const pos = e.target.selectionStart;
          render();
          const nf = document.getElementById('tc-tree-filter');
          if (nf) { nf.focus(); nf.setSelectionRange(pos, pos); }
        };
      }

      const createNewTc = async (dirPrefix) => {
        if (!(await confirmDiscardDirty())) return;
        const defaultPath = (dirPrefix || 'tests') + '/feature.yaml';
        const p = await openPromptDialog('New YAML Test Asset', 'Enter the workspace path for the new YAML file:', defaultPath, 'tests/feature.yaml');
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
        state.liveStepStates = {};
        if (!state.liveRunning) {
          state.liveLogs = [];
          state.liveTargetPath = '';
        }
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
      const emptyTcBtn = document.getElementById('btn-empty-new-tc');
      if (emptyTcBtn) emptyTcBtn.onclick = () => createNewTc('tests').catch(e => showError(e.message));

      if (!state.tcAsset) return;

      document.getElementById('btn-mode-visual').onclick = () => toggleTcMode('visual');
      document.getElementById('btn-mode-yaml').onclick = () => toggleTcMode('yaml');
      document.getElementById('btn-tc-save').onclick = () => saveTestCase().then(() => render()).catch(e => showError(e.message));
      document.getElementById('btn-tc-run-all').onclick = async () => {
        try { await saveTestCase(); await runTarget(state.tcPath); } catch (e) { showError(e.message); }
      };
      const runCaseBtn = document.getElementById('btn-tc-run-case');
      if (runCaseBtn) {
        runCaseBtn.onclick = async () => {
          try { await saveTestCase(); await runTarget(state.tcPath, state.tcActiveCaseIdx); } catch (e) { showError(e.message); }
        };
      }
      const cancelRunBtn = document.getElementById('btn-tc-cancel');
      if (cancelRunBtn) cancelRunBtn.onclick = () => cancelActiveRun();
      const openRepBtn = document.getElementById('btn-tc-open-rep');
      if (openRepBtn) openRepBtn.onclick = () => switchTab('report');
      const clearLiveBtn = document.getElementById('btn-tc-clear-live');
      if (clearLiveBtn) clearLiveBtn.onclick = () => { state.liveLogs = []; state.liveStepStates = {}; render(); };
      const importCurlBtn = document.getElementById('btn-import-curl');
      if (importCurlBtn) {
        importCurlBtn.onclick = () => {
          const cb = document.getElementById('curl-backdrop');
          const ci = document.getElementById('curl-input');
          const ce = document.getElementById('curl-error');
          if (ce) { ce.style.display = 'none'; ce.textContent = ''; }
          if (ci) ci.value = '';
          cb.style.display = 'flex';
          ci?.focus();
        };
      }
      document.getElementById('btn-tc-del').onclick = async () => {
        if (!(await openConfirmDialog('Delete YAML Asset', 'Permanently delete "' + state.tcPath + '"?', 'Delete', true))) return;
        await api('/api/test?path=' + encodeURIComponent(state.tcPath), { method: 'DELETE' });
        state.tcPath = ''; state.tcAsset = null; state.tcDirty = false;
        await refreshFiles();
        showToast('Deleted YAML asset');
        render();
      };

      if (state.tcMode === 'yaml') {
        const ta = document.getElementById('tc-raw-ta');
        const gutter = document.getElementById('tc-raw-gutter');
        ta.value = state.tcRaw;
        const syncGutter = () => {
          if (gutter) {
            const cnt = (ta.value || '').split('\\n').length;
            gutter.textContent = Array.from({ length: Math.max(1, cnt) }, (_, i) => i + 1).join('\\n');
            gutter.scrollTop = ta.scrollTop;
          }
        };
        ta.oninput = () => { state.tcRaw = ta.value; state.tcDirty = true; syncGutter(); };
        ta.onscroll = () => { if (gutter) gutter.scrollTop = ta.scrollTop; };
        ta.onkeydown = (e) => {
          if (e.key === 'Tab') {
            e.preventDefault();
            const s = ta.selectionStart;
            const end = ta.selectionEnd;
            ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(end);
            ta.selectionStart = ta.selectionEnd = s + 2;
            state.tcRaw = ta.value;
            state.tcDirty = true;
            syncGutter();
          }
        };
        const rawTokBtn = document.getElementById('btn-raw-tok');
        if (rawTokBtn) rawTokBtn.onclick = () => openTokenModal('raw', 0, 'tc-raw-ta');
        return;
      }

      const activeCase = getActiveCase();

      // Multi-case controls
      root.querySelectorAll('[data-case-idx]').forEach(el => {
        el.onclick = () => {
          state.tcActiveCaseIdx = Number(el.getAttribute('data-case-idx'));
          state.liveStepStates = {};
          render();
        };
      });
      document.getElementById('btn-add-case').onclick = () => {
        state.liveStepStates = {};
        if (!state.liveRunning) {
          state.liveLogs = [];
          state.liveTargetPath = '';
        }
        if (!Array.isArray(state.tcAsset.cases)) {
          const first = {
            name: state.tcAsset.name,
            ...(state.tcAsset.skip ? { skip: state.tcAsset.skip } : {}),
            ...(state.tcAsset.forEach ? { forEach: state.tcAsset.forEach } : {}),
            ...(state.tcAsset.beforeSteps?.length ? { beforeSteps: state.tcAsset.beforeSteps } : {}),
            steps: state.tcAsset.steps || [],
            afterSteps: state.tcAsset.afterSteps || [],
          };
          delete state.tcAsset.skip;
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
        state.liveStepStates = {};
        if (!Array.isArray(state.tcAsset.cases)) {
          const first = {
            name: state.tcAsset.name,
            ...(state.tcAsset.skip ? { skip: state.tcAsset.skip } : {}),
            ...(state.tcAsset.forEach ? { forEach: state.tcAsset.forEach } : {}),
            ...(state.tcAsset.beforeSteps?.length ? { beforeSteps: state.tcAsset.beforeSteps } : {}),
            steps: state.tcAsset.steps || [],
            afterSteps: state.tcAsset.afterSteps || [],
          };
          delete state.tcAsset.skip;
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
          state.liveStepStates = {};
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
      const forEachTokBtn = document.getElementById('btn-foreach-tok');
      if (forEachTokBtn) {
        forEachTokBtn.onclick = () => openTokenModal('input', 0, 'case-foreach-input');
      }
      const skipCaseChk = document.getElementById('case-skip-chk');
      if (skipCaseChk) {
        skipCaseChk.onchange = (e) => {
          const multi = Array.isArray(state.tcAsset?.cases);
          if (multi) activeCase.skip = e.target.checked || undefined;
          else state.tcAsset.skip = e.target.checked || undefined;
          state.tcDirty = true;
        };
      }
      const cancelInsertBtn = document.getElementById('btn-cancel-insert');
      if (cancelInsertBtn) cancelInsertBtn.onclick = () => { state.insertAt = null; render(); };

      // Inline Scoped Action Suggestions & Capability Filter + Arrow-key navigation
      root.querySelectorAll('[data-cap-filter]').forEach(btn => {
        btn.onclick = () => {
          state.tcCapFilter = btn.getAttribute('data-cap-filter') || 'all';
          render();
        };
      });
      const sInput = document.getElementById('action-suggest-input');
      const sList = document.getElementById('action-suggest-list');
      let currentSuggestIds = [];
      const insertActionById = (aid) => {
        const meta = getActionMeta(aid);
        const initialWith = meta?.defaultWith ? JSON.parse(JSON.stringify(meta.defaultWith)) : {};
        const props = meta?.jsonSchema?.properties || {};
        const reqs = Array.isArray(meta?.jsonSchema?.required) ? meta.jsonSchema.required : [];
        Object.keys(props).forEach(k => {
          if (initialWith[k] !== undefined) return;
          const p = props[k];
          if (p && p.default !== undefined) initialWith[k] = p.default;
          else if (reqs.includes(k) && Array.isArray(p?.enum) && p.enum.length > 0) initialWith[k] = p.enum[0];
        });
        const usePhase = state.insertAt ? state.insertAt.phase : state.tcAddPhase;
        const target = getCasePhaseList(activeCase, usePhase);
        if (state.insertAt && state.insertAt.phase === usePhase) {
          target.splice(state.insertAt.idx + 1, 0, { action: aid, with: initialWith });
          state.insertAt = null;
        } else {
          target.push({ action: aid, with: initialWith });
        }
        state.tcDirty = true;
        sList.style.display = 'none';
        render();
        const pickedMeta = getActionMeta(aid);
        if (pickedMeta && pickedMeta.enabled === false) {
          showToast('Inserted ' + aid + ' (optional: enable or install ' + (pickedMeta.pluginPackage || 'plugin') + ' in Config)');
        } else {
          showToast('Inserted ' + aid);
        }
      };
      const renderSuggestions = (query) => {
        const q = (query || '').toLowerCase();
        const matches = state.actions.filter(a => {
          const capOk = state.tcCapFilter === 'all' || (a.capability || 'utility') === state.tcCapFilter;
          if (!capOk) return false;
          if (!q) return true;
          return a.id.toLowerCase().includes(q) ||
            (a.label || '').toLowerCase().includes(q) ||
            a.description.toLowerCase().includes(q) ||
            (a.capability || '').toLowerCase().includes(q);
        }).slice(0, 25);
        currentSuggestIds = matches.map(m => m.id);
        if (state.suggestIdx >= currentSuggestIds.length) state.suggestIdx = 0;
        sList.innerHTML = matches.map((a, idx) => {
          const cap = a.capability || 'utility';
          const riskTag = (a.riskLevel && a.riskLevel !== 'safe') ? '<span class="chip warn">' + escapeHtml(a.riskLevel) + '</span>' : '';
          const optTag = a.enabled === false ? '<span class="chip warn" title="Optional plugin: ' + escapeHtml(a.pluginPackage || '') + '">Optional</span>' : '';
          const title = a.label && a.label !== a.id ? (escapeHtml(a.label) + ' <span style="color:var(--muted);font-weight:400">(' + escapeHtml(a.id) + ')</span>') : escapeHtml(a.id);
          return '<div class="suggest-item ' + (idx === state.suggestIdx ? 'active' : '') + '" data-pick-action="' + escapeHtml(a.id) + '">' +
            '<div><div style="font-family:var(--mono);font-size:12px;font-weight:600">' + title + '</div><div style="font-size:11px;color:var(--muted)">' + escapeHtml(a.description) + '</div></div>' +
            '<div style="display:flex;gap:4px;align-items:center">' + optTag + riskTag + '<span class="chip">' + escapeHtml(cap) + '</span><span class="chip ' + (a.scope !== 'global' ? 'app' : '') + '">' + escapeHtml(a.scope) + '</span></div>' +
          '</div>';
        }).join('') || '<div style="padding:10px;font-size:12px;color:var(--muted)">No matching actions</div>';
        sList.style.display = 'block';
        sList.querySelectorAll('[data-pick-action]').forEach(item => {
          item.onmousedown = (e) => {
            e.preventDefault();
            insertActionById(item.getAttribute('data-pick-action'));
          };
        });
      };
      sInput.onfocus = () => { state.suggestIdx = 0; renderSuggestions(sInput.value); };
      sInput.oninput = () => { state.suggestIdx = 0; renderSuggestions(sInput.value); };
      sInput.onkeydown = (e) => {
        if (sList.style.display !== 'block' || currentSuggestIds.length === 0) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          state.suggestIdx = (state.suggestIdx + 1) % currentSuggestIds.length;
          renderSuggestions(sInput.value);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          state.suggestIdx = (state.suggestIdx - 1 + currentSuggestIds.length) % currentSuggestIds.length;
          renderSuggestions(sInput.value);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const chosen = currentSuggestIds[state.suggestIdx] || currentSuggestIds[0];
          if (chosen) insertActionById(chosen);
        } else if (e.key === 'Escape') {
          sList.style.display = 'none';
        }
      };
      sInput.onblur = () => setTimeout(() => { sList.style.display = 'none'; }, 150);
      document.getElementById('tc-add-phase').onchange = (e) => { state.tcAddPhase = e.target.value; render(); };

      document.getElementById('tc-name').oninput = (e) => { state.tcAsset.name = e.target.value; state.tcDirty = true; };
      const tcAppSel = document.getElementById('tc-app-select');
      if (tcAppSel) {
        tcAppSel.onchange = async (e) => {
          state.tcAsset.app = e.target.value;
          state.tcDirty = true;
          state.selectedApp = e.target.value;
          document.getElementById('global-app').value = state.selectedApp;
          updateEnvBasePill();
          await loadActions(state.selectedApp);
          render();
        };
      }
      document.getElementById('tc-tags').oninput = (e) => { state.tcAsset.tags = e.target.value.split(',').map(s => s.trim()).filter(Boolean); state.tcDirty = true; };
      document.getElementById('tc-data').onchange = async (e) => {
        let val = e.target.value.trim();
        if (val && state.files.dataFiles.includes(val)) {
          val = computeRelativePath(state.tcPath, val);
          e.target.value = val;
        }
        state.tcAsset.data = val || undefined;
        state.tcDirty = true;
        if (state.tcAsset.data) {
          try {
            const r = await api('/api/data-keys?path=' + encodeURIComponent(state.tcAsset.data) + '&relativeTo=' + encodeURIComponent(state.tcPath));
            state.tcDataKeys = r.keys || [];
          } catch { state.tcDataKeys = []; }
        } else {
          state.tcDataKeys = [];
        }
        render();
      };
      root.querySelectorAll('[data-copy]').forEach(el => {
        el.onclick = () => { navigator.clipboard?.writeText(el.getAttribute('data-copy')); showToast('Copied ' + el.getAttribute('data-copy')); };
      });

      const getList = (phase) => getCasePhaseList(activeCase, phase);
      const refreshValidationPill = () => {
        const badge = document.getElementById('tc-valid-badge');
        if (!badge || !activeCase) return;
        const allS = [...(activeCase.beforeSteps || []), ...(activeCase.steps || []), ...(activeCase.afterSteps || [])];
        let miss = 0;
        for (const [ph, arr] of [['beforeSteps', activeCase.beforeSteps || []], ['steps', activeCase.steps || []], ['afterSteps', activeCase.afterSteps || []]]) {
          arr.forEach((s, i) => { miss += getMissingRequiredFields(s, ph, i).length; });
        }
        badge.className = 'chip ' + (miss === 0 ? 'pass' : 'warn');
        badge.textContent = miss === 0 ? ('Valid · ' + allS.length + ' step(s)') : (miss + ' missing/invalid');
      };

      // Schema-aware parameter bindings (no string coercion corruption!)
      root.querySelectorAll('[data-param-str]').forEach(el => {
        el.oninput = (e) => {
          const list = getList(el.getAttribute('data-phase'));
          const idx = Number(el.getAttribute('data-step'));
          const key = el.getAttribute('data-param-str');
          const raw = e.target.value;
          list[idx].with = list[idx].with || {};
          if (raw === '') delete list[idx].with[key];
          else list[idx].with[key] = raw;
          state.tcDirty = true;
          refreshValidationPill();
        };
      });
      root.querySelectorAll('[data-param-enum]').forEach(el => {
        el.onchange = (e) => {
          const list = getList(el.getAttribute('data-phase'));
          const idx = Number(el.getAttribute('data-step'));
          const key = el.getAttribute('data-param-enum');
          list[idx].with = list[idx].with || {};
          if (e.target.value === '') delete list[idx].with[key];
          else list[idx].with[key] = e.target.value;
          state.tcDirty = true;
          refreshValidationPill();
        };
      });
      root.querySelectorAll('[data-param-bool]').forEach(el => {
        el.onchange = (e) => {
          const list = getList(el.getAttribute('data-phase'));
          const idx = Number(el.getAttribute('data-step'));
          const key = el.getAttribute('data-param-bool');
          list[idx].with = list[idx].with || {};
          if (e.target.value === '') delete list[idx].with[key];
          else list[idx].with[key] = e.target.value === 'true';
          state.tcDirty = true;
          refreshValidationPill();
        };
      });
      root.querySelectorAll('[data-param-num]').forEach(el => {
        el.oninput = (e) => {
          const phase = el.getAttribute('data-phase');
          const idx = Number(el.getAttribute('data-step'));
          const key = el.getAttribute('data-param-num');
          const list = getList(phase);
          const raw = e.target.value.trim();
          const ek = getStepErrKey(phase, idx, key);
          list[idx].with = list[idx].with || {};
          if (raw === '') {
            delete list[idx].with[key];
            delete state.stepErrors[ek];
          } else if (/^\\$(?:data|vars|env|row)/.test(raw)) {
            list[idx].with[key] = raw;
            delete state.stepErrors[ek];
          } else if (/^-?\\d+(\\.\\d+)?$/.test(raw)) {
            list[idx].with[key] = Number(raw);
            delete state.stepErrors[ek];
          } else {
            list[idx].with[key] = raw;
            state.stepErrors[ek] = 'Expected a number or $token';
          }
          state.tcDirty = true;
          refreshValidationPill();
        };
      });
      root.querySelectorAll('[data-param-json]').forEach(el => {
        el.oninput = (e) => {
          const phase = el.getAttribute('data-phase');
          const idx = Number(el.getAttribute('data-step'));
          const key = el.getAttribute('data-param-json');
          const list = getList(phase);
          const raw = e.target.value;
          const ek = getStepErrKey(phase, idx, key);
          list[idx].with = list[idx].with || {};
          if (raw.trim() === '') {
            delete list[idx].with[key];
            delete state.stepErrors[ek];
          } else if (/^\\s*\\$(?:data|vars|env|row)/.test(raw)) {
            list[idx].with[key] = raw.trim();
            delete state.stepErrors[ek];
          } else if (raw.trim().startsWith('{') || raw.trim().startsWith('[')) {
            try {
              list[idx].with[key] = JSON.parse(raw);
              delete state.stepErrors[ek];
            } catch (err) {
              list[idx].with[key] = raw;
              state.stepErrors[ek] = 'Invalid JSON: ' + (err.message || 'syntax error');
            }
          } else {
            list[idx].with[key] = raw;
            delete state.stepErrors[ek];
          }
          state.tcDirty = true;
          refreshValidationPill();
        };
      });
      root.querySelectorAll('[data-json-fmt]').forEach(btn => {
        btn.onclick = () => {
          const [phase, idxStr, key] = btn.getAttribute('data-json-fmt').split(':');
          const idx = Number(idxStr);
          const step = getList(phase)[idx];
          const cur = step?.with?.[key];
          try {
            const parsed = typeof cur === 'string' ? JSON.parse(cur) : cur;
            if (parsed !== undefined) {
              step.with[key] = parsed;
              delete state.stepErrors[getStepErrKey(phase, idx, key)];
              state.tcDirty = true;
              render();
            }
          } catch (err) { showError('Cannot format JSON: ' + err.message); }
        };
      });

      // Key-Value Table handlers (headers, params, pathParams, form, multipart)
      const rebuildKvObj = (phase, idx, key, rows) => {
        const step = getList(phase)[idx];
        step.with = step.with || {};
        const next = {};
        for (const [rk, rv] of rows) {
          if (rk !== '') next[rk] = rv;
        }
        if (Object.keys(next).length === 0) delete step.with[key];
        else step.with[key] = next;
        state.tcDirty = true;
        refreshValidationPill();
      };
      root.querySelectorAll('[data-kv-add]').forEach(btn => {
        btn.onclick = () => {
          const [phase, idxStr, key] = btn.getAttribute('data-kv-add').split(':');
          const step = getList(phase)[Number(idxStr)];
          step.with = step.with || {};
          const obj = (step.with[key] && typeof step.with[key] === 'object') ? { ...step.with[key] } : {};
          let n = 1;
          while (Object.hasOwn(obj, 'key' + n)) n++;
          obj['key' + n] = '';
          step.with[key] = obj;
          state.tcDirty = true;
          render();
        };
      });
      root.querySelectorAll('[data-kv-del]').forEach(btn => {
        btn.onclick = () => {
          const [phase, idxStr, key, rIdxStr] = btn.getAttribute('data-kv-del').split(':');
          const step = getList(phase)[Number(idxStr)];
          const entries = Object.entries(step.with?.[key] || {});
          entries.splice(Number(rIdxStr), 1);
          rebuildKvObj(phase, Number(idxStr), key, entries);
          render();
        };
      });
      root.querySelectorAll('[data-kv-key]').forEach(el => {
        el.onchange = (e) => {
          const [phase, idxStr, key, rIdxStr] = el.getAttribute('data-kv-key').split(':');
          const step = getList(phase)[Number(idxStr)];
          const entries = Object.entries(step.with?.[key] || {});
          const rIdx = Number(rIdxStr);
          if (entries[rIdx]) entries[rIdx][0] = e.target.value.trim();
          rebuildKvObj(phase, Number(idxStr), key, entries);
        };
      });
      root.querySelectorAll('[data-kv-val]').forEach(el => {
        el.oninput = (e) => {
          const [phase, idxStr, key, rIdxStr] = el.getAttribute('data-kv-val').split(':');
          const step = getList(phase)[Number(idxStr)];
          const entries = Object.entries(step.with?.[key] || {});
          const rIdx = Number(rIdxStr);
          if (entries[rIdx]) entries[rIdx][1] = e.target.value;
          rebuildKvObj(phase, Number(idxStr), key, entries);
        };
      });
      root.querySelectorAll('[data-tok-kv]').forEach(btn => {
        btn.onclick = () => {
          const [phase, idxStr, key, mapKey] = btn.getAttribute('data-tok-kv').split(':');
          openTokenModal(phase, Number(idxStr), key + '.' + mapKey);
        };
      });
      root.querySelectorAll('[data-sync-pathparams]').forEach(btn => {
        btn.onclick = () => {
          const [phase, idxStr] = btn.getAttribute('data-sync-pathparams').split(':');
          const step = getList(phase)[Number(idxStr)];
          const names = extractUrlPathParamNames(step?.with?.url);
          if (names.length === 0) { showToast('No :param or {param} found in url'); return; }
          step.with = step.with || {};
          const cur = (step.with.pathParams && typeof step.with.pathParams === 'object') ? { ...step.with.pathParams } : {};
          for (const nm of names) { if (!(nm in cur)) cur[nm] = ''; }
          step.with.pathParams = cur;
          state.tcDirty = true;
          render();
        };
      });

      // Auth helper & Step execution options
      root.querySelectorAll('[data-auth-type]').forEach(el => {
        el.onchange = (e) => {
          const [phase, idxStr] = el.getAttribute('data-auth-type').split(':');
          const step = getList(phase)[Number(idxStr)];
          step.with = step.with || {};
          if (e.target.value === 'none') delete step.with.auth;
          else step.with.auth = { ...(step.with.auth || {}), type: e.target.value };
          state.tcDirty = true;
          render();
        };
      });
      root.querySelectorAll('[data-auth-field]').forEach(el => {
        el.oninput = (e) => {
          const [phase, idxStr, field] = el.getAttribute('data-auth-field').split(':');
          const step = getList(phase)[Number(idxStr)];
          step.with = step.with || {};
          step.with.auth = { ...(step.with.auth || { type: 'bearer' }), [field]: e.target.value };
          state.tcDirty = true;
        };
      });
      root.querySelectorAll('[data-step-opt]').forEach(el => {
        el.oninput = (e) => {
          const [phase, idxStr, opt] = el.getAttribute('data-step-opt').split(':');
          const step = getList(phase)[Number(idxStr)];
          const v = e.target.value.trim();
          if (v === '') delete step[opt];
          else step[opt] = Number(v);
          state.tcDirty = true;
        };
      });
      root.querySelectorAll('[data-step-opt-bool]').forEach(el => {
        el.onchange = (e) => {
          const [phase, idxStr, opt] = el.getAttribute('data-step-opt-bool').split(':');
          const step = getList(phase)[Number(idxStr)];
          if (e.target.value === 'true') step[opt] = true;
          else delete step[opt];
          state.tcDirty = true;
        };
      });

      // Ad-hoc API Send ▶ & Assertion generator
      root.querySelectorAll('[data-api-send]').forEach(btn => {
        btn.onclick = async () => {
          const [phase, idxStr] = btn.getAttribute('data-api-send').split(':');
          const idx = Number(idxStr);
          const step = getList(phase)[idx];
          btn.disabled = true;
          btn.textContent = 'Sending...';
          try {
            const resp = await api('/api/api-send', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                appId: state.tcAsset.app || state.selectedApp,
                env: state.selectedEnv || undefined,
                testPath: state.tcPath || undefined,
                ...(step.with || {}),
              }),
            });
            state.apiResponses[phase + ':' + idx] = resp;
          } catch (err) {
            state.apiResponses[phase + ':' + idx] = { error: err.message, durationMs: 0 };
          }
          render();
        };
      });
      root.querySelectorAll('[data-add-api-assert]').forEach(btn => {
        btn.onclick = () => {
          const [phase, idxStr, kind] = btn.getAttribute('data-add-api-assert').split(':');
          const idx = Number(idxStr);
          const resp = state.apiResponses[phase + ':' + idx];
          const list = getList(phase);
          if (!resp) return;
          if (kind === 'status') {
            list.splice(idx + 1, 0, { name: 'Assert HTTP ' + resp.status, action: 'api.assertStatus', with: { expected: resp.status } });
          } else {
            const firstKey = typeof resp.body === 'object' && resp.body !== null ? Object.keys(resp.body)[0] : '';
            list.splice(idx + 1, 0, {
              name: 'Assert JSON response',
              action: 'api.assertJsonPath',
              with: { path: firstKey || 'id', ...(firstKey ? { expected: resp.body[firstKey] } : { match: 'exists' }) },
            });
          }
          state.tcDirty = true;
          render();
        };
      });
      root.querySelectorAll('[data-step-disable]').forEach(btn => {
        btn.onclick = () => {
          const [phase, idxStr] = btn.getAttribute('data-step-disable').split(':');
          const step = getList(phase)[Number(idxStr)];
          if (!step) return;
          if (step.disabled) delete step.disabled;
          else step.disabled = true;
          state.tcDirty = true;
          render();
        };
      });
      root.querySelectorAll('[data-run-step]').forEach(btn => {
        btn.onclick = async () => {
          const sIdx = Number(btn.getAttribute('data-run-step'));
          try { await saveTestCase(); await runTarget(state.tcPath, Array.isArray(state.tcAsset.cases) ? state.tcActiveCaseIdx : undefined, { stepRange: { from: sIdx, to: sIdx } }); } catch (err) { showError(err.message); }
        };
      });
      root.querySelectorAll('[data-run-to-step]').forEach(btn => {
        btn.onclick = async () => {
          const sIdx = Number(btn.getAttribute('data-run-to-step'));
          try { await saveTestCase(); await runTarget(state.tcPath, Array.isArray(state.tcAsset.cases) ? state.tcActiveCaseIdx : undefined, { stepRange: { from: 0, to: sIdx } }); } catch (err) { showError(err.message); }
        };
      });
      root.querySelectorAll('[data-insert-after]').forEach(btn => {
        btn.onclick = () => {
          const [phase, idxStr] = btn.getAttribute('data-insert-after').split(':');
          state.insertAt = { phase, idx: Number(idxStr) };
          render();
          document.getElementById('action-suggest-input')?.focus();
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
      root.querySelectorAll('[data-preset-name]').forEach(el => {
        el.onclick = () => {
          const phase = el.getAttribute('data-preset-phase');
          const sIdx = Number(el.getAttribute('data-preset-step'));
          const pName = el.getAttribute('data-preset-name');
          const l = getList(phase);
          const step = l[sIdx];
          const meta = getActionMeta(step?.action);
          const presetWith = pName ? meta?.presets?.[pName] : null;
          if (!step || !presetWith) return;
          step.with = { ...(step.with || {}), ...presetWith };
          state.tcDirty = true;
          render();
          showToast('Applied preset: ' + pName);
        };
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
          if (!state.dragStep) return;
          e.preventDefault();
          card.classList.add('drag-over');
        };
        card.ondragleave = () => card.classList.remove('drag-over');
        card.ondrop = (e) => {
          e.preventDefault();
          card.classList.remove('drag-over');
          const targetPhase = card.getAttribute('data-drag-phase');
          const targetIdx = Number(card.getAttribute('data-drag-idx'));
          if (!state.dragStep || (state.dragStep.phase === targetPhase && state.dragStep.idx === targetIdx)) return;
          const srcList = getList(state.dragStep.phase);
          const dstList = getList(targetPhase);
          const [moved] = srcList.splice(state.dragStep.idx, 1);
          dstList.splice(targetIdx, 0, moved);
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
            ? { path: state.tcPath, asset: state.tcAsset }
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
      if (!state.tcAsset.app) state.tcAsset.app = state.selectedApp;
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

    // --- Smart Token Picker ($data / $vars / $env / $row) ---
    function openTokenModal(phase, stepIdx, paramKey) {
      state.activeParamTarget = { phase, stepIdx, paramKey };
      const activeCase = getActiveCase();
      const beforeSaveAs = (activeCase?.beforeSteps || []).map(s => s.saveAs).filter(Boolean);
      const stepSaveAs = (activeCase?.steps || []).slice(0, phase === 'steps' ? stepIdx : undefined).map(s => s.saveAs).filter(Boolean);
      const saveAsNames = Array.from(new Set([...beforeSaveAs, ...(phase === 'beforeSteps' ? [] : stepSaveAs)]));
      const vars = [];
      for (const v of saveAsNames) {
        vars.push('$vars.' + v, '$vars.' + v + '.body', '$vars.' + v + '.text', '$vars.' + v + '.value', '$vars.' + v + '.status');
      }
      const rowTokens = activeCase?.forEach
        ? ['$row', '$rowIndex', ...state.tcDataKeys.filter(t => t.startsWith('$row.'))]
        : [];
      const allTokens = [
        ...state.tcDataKeys.filter(t => !t.startsWith('$row.')).map(t => ({ token: t, kind: '$data' })),
        ...Array.from(new Set(rowTokens)).map(t => ({ token: t, kind: '$row' })),
        ...vars.map(t => ({ token: t, kind: '$vars' })),
        ...state.envKeys.map(t => ({ token: t, kind: '$env' })),
      ];
      const backdrop = document.getElementById('tok-backdrop');
      const filterInput = document.getElementById('tok-filter');
      const listEl = document.getElementById('tok-list');
      let curItems = [];
      const applyToken = (tok) => {
        if (phase === 'raw' || phase === 'input') {
          const inp = document.getElementById(paramKey);
          if (inp) {
            const s = inp.selectionStart ?? inp.value.length;
            const end = inp.selectionEnd ?? inp.value.length;
            inp.value = inp.value.slice(0, s) + tok + inp.value.slice(end);
            inp.dispatchEvent(new Event('input'));
          }
        } else if (paramKey.includes('.')) {
          const dotIdx = paramKey.indexOf('.');
          const mapKey = paramKey.slice(0, dotIdx);
          const subKey = paramKey.slice(dotIdx + 1);
          const targetList = getCasePhaseList(activeCase, phase);
          targetList[stepIdx].with = targetList[stepIdx].with || {};
          const mapObj = { ...(targetList[stepIdx].with[mapKey] || {}) };
          const curVal = String(mapObj[subKey] ?? '');
          mapObj[subKey] = curVal ? (curVal + tok) : tok;
          targetList[stepIdx].with[mapKey] = mapObj;
          state.tcDirty = true;
        } else {
          const targetList = getCasePhaseList(activeCase, phase);
          targetList[stepIdx].with = targetList[stepIdx].with || {};
          const curVal = targetList[stepIdx].with[paramKey];
          if (typeof curVal === 'string' && curVal.length > 0 && !curVal.startsWith('$')) {
            targetList[stepIdx].with[paramKey] = curVal + tok;
          } else {
            targetList[stepIdx].with[paramKey] = tok;
          }
          state.tcDirty = true;
        }
        backdrop.style.display = 'none';
        if (phase !== 'raw' && phase !== 'input') render();
      };
      const draw = (q) => {
        const ql = (q || '').toLowerCase();
        curItems = allTokens.filter(x => x.token.toLowerCase().includes(ql));
        if (state.tokIdx >= curItems.length) state.tokIdx = 0;
        listEl.innerHTML = curItems.map((x, idx) =>
          '<div class="suggest-item ' + (idx === state.tokIdx ? 'active' : '') + '" data-use-tok="' + escapeHtml(x.token) + '"><span style="font-family:var(--mono);font-size:12px">' + escapeHtml(x.token) + '</span><span class="chip app">' + escapeHtml(x.kind) + '</span></div>'
        ).join('') || '<p style="font-size:12px;color:var(--muted)">No $data, $vars, or $env tokens found yet.</p>';
        listEl.querySelectorAll('[data-use-tok]').forEach(el => {
          el.onclick = () => applyToken(el.getAttribute('data-use-tok'));
        });
      };
      state.tokIdx = 0;
      filterInput.value = '';
      filterInput.oninput = () => { state.tokIdx = 0; draw(filterInput.value); };
      filterInput.onkeydown = (e) => {
        if (curItems.length === 0) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); state.tokIdx = (state.tokIdx + 1) % curItems.length; draw(filterInput.value); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); state.tokIdx = (state.tokIdx - 1 + curItems.length) % curItems.length; draw(filterInput.value); }
        else if (e.key === 'Enter') { e.preventDefault(); applyToken(curItems[state.tokIdx]?.token || curItems[0].token); }
      };
      draw('');
      backdrop.style.display = 'flex';
      filterInput.focus();
    }

    // --- Smart Visual Locator Builder Modal ---
    const WEB_LOC_STRATS = [
      ['role', 'role (getByRole)'],
      ['label', 'label (getByLabel)'],
      ['placeholder', 'placeholder (getByPlaceholder)'],
      ['testId', 'testId (getByTestId)'],
      ['text', 'text (getByText)'],
      ['altText', 'altText (getByAltText)'],
      ['title', 'title (getByTitle)'],
      ['css', 'css (CSS selector)'],
      ['xpath', 'xpath (XPath)'],
      ['locator', 'locator (Playwright selector)'],
    ];
    const MOBILE_LOC_STRATS = [
      ['accessibilityId', 'accessibilityId (~ Appium)'],
      ['id', 'id (resource-id)'],
      ['xpath', 'xpath (XPath)'],
      ['className', 'className (Mobile UI class)'],
      ['text', 'text (visible text)'],
      ['androidUiAutomator', 'androidUiAutomator (UiSelector)'],
      ['iosPredicate', 'iosPredicate (NSPredicate)'],
    ];
    function populateLocByOptions(engine, selectedBy) {
      const sel = document.getElementById('loc-by');
      if (!sel) return;
      const list = engine === 'mobile' ? MOBILE_LOC_STRATS : WEB_LOC_STRATS;
      sel.innerHTML = list.map(([v, label]) => '<option value="' + v + '">' + label + '</option>').join('');
      sel.value = list.some(([v]) => v === selectedBy) ? selectedBy : list[0][0];
    }

    function openLocatorModal(phase, stepIdx, paramKey) {
      state.activeParamTarget = { phase, stepIdx, paramKey };
      const activeCase = getActiveCase();
      const step = activeCase ? getCasePhaseList(activeCase, phase)[stepIdx] : null;
      const existing = step?.with?.[paramKey];
      const mobileStrats = ['accessibilityId', 'id', 'className', 'androidUiAutomator', 'iosPredicate'];
      const isMob = Boolean(step?.action?.startsWith('mobile.')) || (typeof existing === 'object' && existing !== null && mobileStrats.includes(existing.by));
      const eng = isMob ? 'mobile' : 'web';
      document.getElementById('loc-engine').value = eng;
      populateLocByOptions(eng, (typeof existing === 'object' && existing?.by) ? existing.by : (isMob ? 'accessibilityId' : 'role'));
      document.getElementById('loc-val').value = (typeof existing === 'object' && existing?.value) ? existing.value : (typeof existing === 'string' ? existing : '');
      document.getElementById('loc-name').value = (typeof existing === 'object' && existing?.name) ? existing.name : '';
      const frameVal = typeof existing === 'object' && existing?.frame
        ? (Array.isArray(existing.frame) ? existing.frame.join(', ') : existing.frame)
        : '';
      document.getElementById('loc-frame').value = frameVal;
      document.getElementById('loc-frame').disabled = isMob;
      document.getElementById('loc-exact').checked = Boolean(typeof existing === 'object' && existing?.exact);
      document.getElementById('loc-nth').value = (typeof existing === 'object' && existing?.nth !== undefined) ? existing.nth : '';
      document.getElementById('loc-has-text').value = (typeof existing === 'object' && existing?.hasText) ? existing.hasText : '';
      document.getElementById('loc-has-not-text').value = (typeof existing === 'object' && existing?.hasNotText) ? existing.hasNotText : '';
      const preservedKeys = (typeof existing === 'object' && existing !== null)
        ? Object.keys(existing).filter(k => !['by', 'value', 'name', 'frame', 'exact', 'nth', 'hasText', 'hasNotText'].includes(k))
        : [];
      const noteEl = document.getElementById('loc-preserved-note');
      if (noteEl) {
        noteEl.style.display = preservedKeys.length ? 'block' : 'none';
        noteEl.textContent = preservedKeys.length ? ('Preserving advanced fields: ' + preservedKeys.join(', ')) : '';
      }
      const errEl = document.getElementById('loc-error');
      if (errEl) { errEl.style.display = 'none'; errEl.textContent = ''; }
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
      if (rel !== state.suitePath && !(await confirmDiscardDirty())) return;
      const res = await api('/api/suite?path=' + encodeURIComponent(rel));
      state.suitePath = rel;
      state.suiteObj = res.suite;
      state.suiteDirty = false;
    }

    function renderSuiteTab(root) {
      const listHtml = renderFolderTree(state.files.tree?.suites || [], { kind: 'suite', activePath: state.suitePath });

      let bodyHtml = '<div class="empty-state"><h3>No Test Suite Selected</h3><p>Select a <code>.suite.json</code> file or create a new parallel execution suite.</p><button id="btn-empty-new-suite" type="button" class="primary">+ Create JSON Suite</button></div>';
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
              '<strong style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-family:var(--mono);color:var(--accent)"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>' + escapeHtml(dir) + ' (' + items.length + ')</strong>' +
              '<button class="icon-btn" data-suite-toggle-dir="' + escapeHtml(dir) + '">Toggle Folder</button>' +
            '</div>' +
            items.map(t =>
              '<label style="display:flex;align-items:center;gap:8px;padding:4px 0;font-size:12px;font-family:var(--mono)">' +
              '<input type="checkbox" data-suite-dir="' + escapeHtml(dir) + '" data-suite-test="' + escapeHtml(t) + '"' + (selectedTests.has(t) ? ' checked' : '') + ' /> ' + escapeHtml(t) + '</label>'
            ).join('') +
          '</div>'
        ).join('');

        const setupOpts = '<option value="">(none)</option>' + state.files.tests.map(t => {
          const rel = computeRelativePath(state.suitePath, t);
          return '<option value="' + escapeHtml(rel) + '"' + (s.setup === rel ? ' selected' : '') + '>' + escapeHtml(t) + '</option>';
        }).join('');
        const teardownOpts = '<option value="">(none)</option>' + state.files.tests.map(t => {
          const rel = computeRelativePath(state.suitePath, t);
          return '<option value="' + escapeHtml(rel) + '"' + (s.teardown === rel ? ' selected' : '') + '>' + escapeHtml(t) + '</option>';
        }).join('');

        bodyHtml =
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">' +
            '<strong style="font-family:var(--mono)">' + escapeHtml(state.suitePath) + (state.suiteDirty ? ' *' : '') + '</strong>' +
            '<div style="display:flex;gap:6px"><button id="btn-suite-save">Save Suite</button><button id="btn-suite-del" class="danger">Delete</button><button id="btn-suite-run" class="primary"' + (state.liveRunning ? ' disabled' : '') + '>Run Suite</button></div>' +
          '</div>' +
          '<div class="card"><div class="field-grid">' +
            '<div class="field"><label>name</label><input id="su-name" value="' + escapeHtml(s.name || '') + '" /></div>' +
            '<div class="field"><label>description</label><input id="su-desc" value="' + escapeHtml(s.description || '') + '" /></div>' +
            '<div class="field"><label>suite tags (persisted, comma-separated)</label><input id="su-tags" value="' + escapeHtml((s.tags || []).join(', ')) + '" placeholder="smoke, regression" /></div>' +
            '<div class="field"><label>workers (parallel)</label><input id="su-workers" type="number" min="1" max="32" value="' + escapeHtml(s.workers ?? 1) + '" /></div>' +
            '<div class="field"><label>retries</label><input id="su-retries" type="number" min="0" max="5" value="' + escapeHtml(s.retries ?? 0) + '" /></div>' +
            '<div class="field"><label>suite setup YAML (runs once before workers)</label><select id="su-setup">' + setupOpts + '</select></div>' +
            '<div class="field"><label>suite teardown YAML (runs once after workers)</label><select id="su-teardown">' + teardownOpts + '</select></div>' +
            '<div class="field"><label for="su-run-tags">include tags (optional)</label><input id="su-run-tags" name="su-run-tags" autocomplete="off" placeholder="smoke, regression…" value="' + escapeHtml(state.suiteRunTags || '') + '" /></div>' +
            '<div class="field"><label for="su-run-exclude-tags">exclude tags (optional)</label><input id="su-run-exclude-tags" name="su-run-exclude-tags" autocomplete="off" placeholder="slow, flaky…" value="' + escapeHtml(state.suiteRunExcludeTags || '') + '" /></div>' +
            '<div class="field"><label for="su-run-shard">shard (optional, e.g. 1/2)</label><input id="su-run-shard" name="su-run-shard" autocomplete="off" placeholder="1/2…" value="' + escapeHtml(state.suiteRunShard || '') + '" /></div>' +
          '</div><label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:13px"><input id="su-stop" type="checkbox"' + (s.stopOnFailure ? ' checked' : '') + ' /> stopOnFailure</label></div>' +
          '<div class="card"><strong style="display:block;margin-bottom:8px">Included YAML Test Assets (Grouped by Folder)</strong>' + (checkboxes || '<p style="color:var(--muted);font-size:12px">No YAML files.</p>') + '</div>';
      }

      root.innerHTML = '<div class="split">' +
        '<div class="list-pane"><div class="pane-head"><span>Test Suites</span><div style="display:flex;gap:4px"><button id="btn-suite-folder" style="padding:3px 6px;font-size:11px">+ Folder</button><button id="btn-suite-new" style="padding:3px 8px;font-size:11px">+ Suite</button></div></div>' +
        '<div class="scroll" style="padding:10px">' + listHtml + '</div></div>' +
        '<div class="scroll">' + bodyHtml + '</div></div>';

      const createNewSuite = async (dirPrefix) => {
        if (!state.files.tests || state.files.tests.length === 0) {
          showError('Create at least one YAML test file first before creating a Test Suite.');
          return;
        }
        let suggested = (dirPrefix || 'suites') + '/regression.suite.json';
        let p = null;
        while (true) {
          p = await openPromptDialog('New Test Suite', 'Enter the suite path (must end with .suite.json):', suggested, 'suites/regression.suite.json');
          if (p === null) return;
          const trimmed = p.trim();
          if (trimmed && /\\.suite\\.json$/i.test(trimmed)) { p = trimmed; break; }
          suggested = trimmed || suggested;
          showToast('Suite path must be non-empty and end with ".suite.json".', 'error');
        }
        const prevPath = state.suitePath;
        const prevObj = state.suiteObj;
        state.suitePath = p;
        const initialTests = state.files.tests[0] ? [computeRelativePath(state.suitePath, state.files.tests[0])] : [];
        state.suiteObj = { name: 'New Suite', workers: 2, retries: 0, stopOnFailure: false, tests: initialTests };
        try {
          await saveSuite(initialTests);
          await refreshFiles();
          render();
        } catch (err) {
          state.suitePath = prevPath;
          state.suiteObj = prevObj;
          showError(err instanceof Error ? err.message : String(err));
        }
      };
      bindFolderTreeActions(root, {
        kind: 'suite',
        onOpen: (p) => openSuite(p).then(render).catch(e => showError(e.message)),
        onNewFile: (dir) => createNewSuite(dir).catch(e => showError(e.message)),
      });
      document.getElementById('btn-suite-folder').onclick = () => promptCreateFolder('suites');
      document.getElementById('btn-suite-new').onclick = () => createNewSuite('suites').catch(e => showError(e.message));
      const emptySuBtn = document.getElementById('btn-empty-new-suite');
      if (emptySuBtn) emptySuBtn.onclick = () => createNewSuite('suites').catch(e => showError(e.message));
      if (!state.suiteObj) return;
      root.querySelectorAll('[data-suite-toggle-dir]').forEach(btn => {
        btn.onclick = () => {
          const dir = btn.getAttribute('data-suite-toggle-dir');
          const boxes = Array.from(root.querySelectorAll('[data-suite-dir]')).filter(b => b.getAttribute('data-suite-dir') === dir);
          const allChecked = boxes.every(b => b.checked);
          boxes.forEach(b => { b.checked = !allChecked; });
          state.suiteDirty = true;
        };
      });
      root.querySelectorAll('[data-suite-test]').forEach(cb => { cb.onchange = () => { state.suiteDirty = true; }; });
      document.getElementById('su-name').oninput = (e) => { state.suiteObj.name = e.target.value; state.suiteDirty = true; };
      document.getElementById('su-desc').oninput = (e) => { state.suiteObj.description = e.target.value; state.suiteDirty = true; };
      const suTagsEl = document.getElementById('su-tags');
      if (suTagsEl) suTagsEl.oninput = (e) => { const t = e.target.value.split(',').map(x => x.trim()).filter(Boolean); if (t.length) state.suiteObj.tags = t; else delete state.suiteObj.tags; state.suiteDirty = true; };
      document.getElementById('su-workers').oninput = (e) => { state.suiteObj.workers = Number(e.target.value) || 1; state.suiteDirty = true; };
      document.getElementById('su-retries').oninput = (e) => { state.suiteObj.retries = Number(e.target.value) || 0; state.suiteDirty = true; };
      document.getElementById('su-setup').onchange = (e) => { if (e.target.value) state.suiteObj.setup = e.target.value; else delete state.suiteObj.setup; state.suiteDirty = true; };
      document.getElementById('su-teardown').onchange = (e) => { if (e.target.value) state.suiteObj.teardown = e.target.value; else delete state.suiteObj.teardown; state.suiteDirty = true; };
      document.getElementById('su-run-tags').oninput = (e) => { state.suiteRunTags = e.target.value; };
      document.getElementById('su-run-exclude-tags').oninput = (e) => { state.suiteRunExcludeTags = e.target.value; };
      document.getElementById('su-run-shard').oninput = (e) => { state.suiteRunShard = e.target.value; };
      document.getElementById('su-stop').onchange = (e) => { state.suiteObj.stopOnFailure = e.target.checked; state.suiteDirty = true; };
      document.getElementById('btn-suite-save').onclick = () => saveSuite().then(render).catch(e => showError(e.message));
      document.getElementById('btn-suite-run').onclick = async () => {
        try {
          await saveSuite();
          const tags = (state.suiteRunTags || '').split(',').map(x => x.trim()).filter(Boolean);
          const excludeTags = (state.suiteRunExcludeTags || '').split(',').map(x => x.trim()).filter(Boolean);
          const shard = (state.suiteRunShard || '').trim() || undefined;
          await runTarget(state.suitePath, undefined, { ...(tags.length ? { tags } : {}), ...(excludeTags.length ? { excludeTags } : {}), ...(shard ? { shard } : {}) });
        } catch (e) { showError(e.message); }
      };
      document.getElementById('btn-suite-del').onclick = async () => {
        if (!(await openConfirmDialog('Delete Test Suite', 'Permanently delete "' + state.suitePath + '"?', 'Delete', true))) return;
        await api('/api/suite?path=' + encodeURIComponent(state.suitePath), { method: 'DELETE' });
        state.suitePath = ''; state.suiteObj = null; state.suiteDirty = false;
        await refreshFiles(); render();
      };
    }

    async function saveSuite(overrideTests) {
      if (overrideTests) { state.suiteObj.tests = overrideTests; }
      else {
        const checkedSet = new Set(
          Array.from(document.querySelectorAll('[data-suite-test]:checked'))
            .map(el => computeRelativePath(state.suitePath, el.getAttribute('data-suite-test'))),
        );
        const existingOrdered = (state.suiteObj.tests || []).filter(t => checkedSet.has(t));
        const newlyAdded = Array.from(checkedSet).filter(t => !existingOrdered.includes(t));
        state.suiteObj.tests = [...existingOrdered, ...newlyAdded];
      }
      const saved = await api('/api/suite', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: state.suitePath, suite: state.suiteObj }) });
      state.suiteObj = saved.suite;
      state.suiteDirty = false;
      showToast('Saved ' + state.suitePath);
    }

    // --- Tab 4: Visual Test Data Builder + Themed Code View ---
    async function openDataFile(rel) {
      if (rel !== state.dataPath && !(await confirmDiscardDirty())) return;
      const res = await api('/api/data?path=' + encodeURIComponent(rel));
      state.dataPath = rel;
      state.dataContent = res.content;
      state.dataStructured = res.structured && typeof res.structured === 'object' && !Array.isArray(res.structured) ? res.structured : null;
      state.dataIsDynamic = Boolean(res.isDynamicSource);
      state.dataMode = (state.dataIsDynamic || !state.dataStructured) ? 'code' : 'visual';
      state.dataKeys = res.keys || [];
      state.dataPreview = res.preview;
      state.dataDirty = false;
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
        const p = await openPromptDialog('New Test Data Module', 'Enter the data file path (.data.ts or .data.js):', (dirPrefix || 'data') + '/sample.data.ts', 'data/sample.data.ts');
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

      document.getElementById('btn-dm-visual').onclick = async () => {
        if (state.dataMode === 'visual') return;
        if (state.dataIsDynamic && !(await openConfirmDialog('Switch to Visual Data Builder', 'This file uses dynamic JS/TS code. Switching to Visual Data Builder and saving will replace it with static JSON values. Continue?', 'Switch Anyway', true))) {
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
          addGroupBtn.onclick = async () => {
            const g = await openPromptDialog('Add Data Group', 'Enter a group name (e.g. customer, order):', 'user', 'customer');
            if (!g) return;
            state.dataStructured[g] = { field: 'value' };
            state.dataDirty = true;
            render();
          };
        }
        root.querySelectorAll('[data-add-field]').forEach(btn => {
          btn.onclick = async () => {
            const g = btn.getAttribute('data-add-field');
            const f = await openPromptDialog('Add Field', 'Enter a field name inside $data.' + g + ':', 'key', 'email');
            if (!f) return;
            state.dataStructured[g][f] = '';
            state.dataDirty = true;
            render();
          };
        });
        root.querySelectorAll('[data-del-group]').forEach(btn => {
          btn.onclick = () => { delete state.dataStructured[btn.getAttribute('data-del-group')]; state.dataDirty = true; render(); };
        });
        root.querySelectorAll('[data-ddel]').forEach(btn => {
          btn.onclick = () => { delete state.dataStructured[btn.getAttribute('data-dg')][btn.getAttribute('data-dk')]; state.dataDirty = true; render(); };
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
            state.dataDirty = true;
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
            state.dataDirty = true;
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
            state.dataDirty = true;
          };
        });
        root.querySelectorAll('[data-copy]').forEach(el => {
          el.onclick = () => { navigator.clipboard?.writeText(el.getAttribute('data-copy')); showToast('Copied ' + el.getAttribute('data-copy')); };
        });
      } else {
        const ta = document.getElementById('data-editor');
        ta.value = state.dataContent;
        ta.oninput = () => { state.dataContent = ta.value; state.dataDirty = true; };
        ta.onkeydown = (e) => {
          if (e.key === 'Tab') {
            e.preventDefault();
            const s = ta.selectionStart;
            const end = ta.selectionEnd;
            ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(end);
            ta.selectionStart = ta.selectionEnd = s + 2;
            state.dataContent = ta.value;
            state.dataDirty = true;
          }
        };
      }

      document.getElementById('btn-data-save').onclick = async () => {
        try {
          const body = (state.dataMode === 'visual' && state.dataStructured)
            ? { path: state.dataPath, dataObject: state.dataStructured }
            : { path: state.dataPath, content: state.dataContent };
          await api('/api/data', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
          state.dataDirty = false;
          await openDataFile(state.dataPath);
          showToast('Saved ' + state.dataPath);
          render();
        } catch (e) { showError(e.message); }
      };
      document.getElementById('btn-data-del').onclick = async () => {
        if (!(await openConfirmDialog('Delete Data File', 'Permanently delete "' + state.dataPath + '"?', 'Delete', true))) return;
        await api('/api/data?path=' + encodeURIComponent(state.dataPath), { method: 'DELETE' });
        state.dataPath = ''; state.dataDirty = false; await refreshFiles(); render();
      };
    }

    // --- Tab 5: Read-Only Database Explorer ---
    function quoteSqlIdent(name, dialect) {
      if (dialect === 'mysql' || dialect === 'mariadb') return String.fromCharCode(96) + String(name).replaceAll(String.fromCharCode(96), '') + String.fromCharCode(96);
      if (dialect === 'mssql') return '[' + String(name).replaceAll(']', ']]') + ']';
      return '"' + String(name).replaceAll('"', '""') + '"';
    }

    function buildTablePreviewQuery(table, dialect) {
      if (dialect === 'mongodb') return JSON.stringify({ collection: table, operation: 'find', filter: {}, limit: 50 });
      if (dialect === 'mssql') return 'SELECT TOP 50 * FROM ' + quoteSqlIdent(table, dialect);
      if (dialect === 'oracle') return 'SELECT * FROM ' + quoteSqlIdent(table, dialect) + ' FETCH FIRST 50 ROWS ONLY';
      return 'SELECT * FROM ' + quoteSqlIdent(table, dialect) + ' LIMIT 50';
    }

    async function loadDbTables() {
      const res = await api('/api/db/tables?app=' + encodeURIComponent(state.selectedApp));
      state.dbConfigured = res.configured !== false;
      state.dbTables = res.tables || [];
      state.dbDialect = res.dialect || 'sqlite';
      if (!state.dbSql && state.dbTables[0]) {
        state.dbSql = buildTablePreviewQuery(state.dbTables[0], state.dbDialect);
      }
    }

    function renderDatabaseTab(root) {
      const tableList = state.dbTables.map(t =>
        '<button type="button" class="list-item ' + (state.dbActiveTable === t ? 'active' : '') + '" style="width:100%;text-align:left" data-db-table="' + escapeHtml(t) + '"><span style="font-family:var(--mono)">' + escapeHtml(t) + '</span><span class="chip">' + escapeHtml(state.dbDialect || 'table') + '</span></button>'
      ).join('');

      let schemaHtml = '';
      if (state.dbColumns && state.dbColumns.length > 0) {
        schemaHtml = '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><strong>Columns (' + escapeHtml(state.dbActiveTable || '') + ')</strong><button id="btn-db-preview-top" type="button" class="icon-btn">Query Top 50 ▶</button></div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' +
          state.dbColumns.map(c => '<button type="button" class="chip chip-btn" data-db-ins-col="' + escapeHtml(c.name) + '" title="Click to insert column into SQL">' + escapeHtml(c.name) + ': ' + escapeHtml(c.type) + (c.nullable ? ' (null)' : '') + '</button>').join('') +
        '</div></div>';
      }

      let resultHtml = '<p style="color:var(--muted);font-size:13px">Run a read-only query to inspect test data.</p>';
      if (!state.dbConfigured) {
        resultHtml = '<div class="empty-state"><h3>No Read-Only Database Configured for "' + escapeHtml(state.selectedApp) + '"</h3><p>Add a <code>db</code> or <code>createDbAdapter</code> block in <code>qakit.config.ts</code> (e.g. <code>@qakit-pw/db-postgres</code>, <code>@qakit-pw/db-mysql</code>, or SQLite) to browse tables and generate <code>db.assertRow</code> steps.</p></div>';
      } else if (state.dbResult) {
        const cols = state.dbResult.columns || [];
        const rows = state.dbResult.rows || [];
        const truncNote = state.dbResult.truncated
          ? ' <span class="chip warn">Truncated at 200 of <span class="num">' + escapeHtml(state.dbResult.totalRows) + '</span> rows</span>'
          : '';
        resultHtml = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
          '<div role="status" aria-live="polite" style="font-size:12px;color:var(--muted)">Returned <span class="num">' + escapeHtml(rows.length) + '</span> row(s)' + truncNote + '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            '<button id="btn-db-add-count" type="button" class="icon-btn">+ Add db.assertCount</button>' +
            '<button id="btn-db-exp-csv" type="button" class="icon-btn">Export CSV</button>' +
            '<button id="btn-db-exp-json" type="button" class="icon-btn">Export JSON</button>' +
          '</div>' +
        '</div>' +
          '<div style="overflow-x:auto"><table><thead><tr>' + cols.map(c => '<th>' + escapeHtml(c) + '</th>').join('') + (rows.length ? '<th>Assert</th>' : '') + '</tr></thead><tbody>' +
          rows.map((r, rIdx) => '<tr>' + cols.map(c => {
            const v = r[c];
            if (v === null || v === undefined) return '<td><span class="null-badge">NULL</span></td>';
            const txt = typeof v === 'object' ? JSON.stringify(v) : String(v);
            return '<td style="font-family:var(--mono)">' + escapeHtml(txt) + '</td>';
          }).join('') + '<td><button type="button" class="icon-btn" data-db-assert-row="' + rIdx + '" title="Insert db.assertRow into active YAML test">+ Assert</button></td></tr>').join('') +
          '</tbody></table></div>';
      }

      const historyOpts = state.dbHistory.length
        ? '<select id="db-history-sel" style="max-width:260px"><option value="">Query history (' + state.dbHistory.length + ')...</option>' +
            state.dbHistory.map((h, i) => '<option value="' + i + '">' + escapeHtml(h.slice(0, 60)) + '</option>').join('') + '</select>'
        : '';

      const prevDbScroll = root.querySelector('.split > .scroll')?.scrollTop || 0;
      root.innerHTML = '<div class="split">' +
        '<div class="list-pane"><div class="pane-head"><span>Tables (' + escapeHtml(state.selectedApp) + ')</span><span class="chip pass">' + escapeHtml((state.dbDialect || 'ro').toUpperCase()) + '</span></div>' +
        '<div class="scroll" style="padding:10px">' + (tableList || '<div style="font-size:12px;color:var(--muted)">' + (state.dbConfigured ? 'No tables' : 'Not configured') + '</div>') + '</div></div>' +
        '<div class="scroll" id="db-right-scroll">' +
          '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap"><strong>Read-Only Query (' + escapeHtml(state.dbDialect || 'sql') + ')</strong><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' + historyOpts + '<button id="btn-db-sql-tok" type="button" class="icon-btn">{$}</button>' + (state.dbDialect !== 'mongodb' ? '<button id="btn-db-explain" type="button" class="icon-btn">EXPLAIN</button>' : '') + '<button id="btn-db-run" type="button" class="primary">Run Query (Ctrl+Enter)</button></div></div><label for="db-sql-input" style="display:block;font-size:11px;color:var(--muted);margin-bottom:4px">SQL / MongoDB Query</label><textarea id="db-sql-input" name="db-sql-input" spellcheck="false" class="code-area" style="min-height:95px"></textarea><div class="field" style="margin-top:8px"><label for="db-params-input">JSON params (optional array, e.g. ["order-1"])</label><input id="db-params-input" name="db-params-input" spellcheck="false" autocomplete="off" placeholder="[…] " value="' + escapeHtml(state.dbParamsRaw || '') + '" /></div></div>' +
          schemaHtml +
          '<div class="card">' + resultHtml + '</div>' +
        '</div></div>';
      const dbScrollEl = document.getElementById('db-right-scroll');
      if (dbScrollEl && prevDbScroll > 0) dbScrollEl.scrollTop = prevDbScroll;

      const ta = document.getElementById('db-sql-input');
      ta.value = state.dbSql;
      ta.oninput = () => { state.dbSql = ta.value; };
      document.getElementById('db-params-input').oninput = (e) => { state.dbParamsRaw = e.target.value; };
      const runQuery = async () => {
        clearError();
        try {
          let params = [];
          if ((state.dbParamsRaw || '').trim()) {
            params = JSON.parse(state.dbParamsRaw);
            if (!Array.isArray(params)) throw new Error('JSON params must be an array.');
          }
          if (state.dbSql && !state.dbHistory.includes(state.dbSql)) {
            state.dbHistory = [state.dbSql, ...state.dbHistory].slice(0, 15);
          }
          state.dbResult = await api('/api/db/query', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ appId: state.selectedApp, sql: state.dbSql, params }) });
          render();
        } catch (e) { showError(e.message); }
      };
      ta.onkeydown = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runQuery(); } };
      document.getElementById('btn-db-run').onclick = runQuery;
      document.getElementById('btn-db-sql-tok').onclick = () => openTokenModal('input', 0, 'db-sql-input');
      const histSel = document.getElementById('db-history-sel');
      if (histSel) histSel.onchange = (e) => { if (e.target.value !== '') { state.dbSql = state.dbHistory[Number(e.target.value)]; render(); } };
      const prevBtn = document.getElementById('btn-db-preview-top');
      if (prevBtn) prevBtn.onclick = () => {
        if (state.dbActiveTable) state.dbSql = buildTablePreviewQuery(state.dbActiveTable, state.dbDialect);
        runQuery();
      };
      const explainBtn = document.getElementById('btn-db-explain');
      if (explainBtn) explainBtn.onclick = () => {
        const prefix = state.dbDialect === 'sqlite' ? 'EXPLAIN QUERY PLAN ' : 'EXPLAIN ';
        if (!/^EXPLAIN\\b/i.test(state.dbSql.trim())) state.dbSql = prefix + state.dbSql.trim();
        runQuery();
      };
      root.querySelectorAll('[data-db-ins-col]').forEach(btn => {
        btn.onclick = () => {
          const col = btn.getAttribute('data-db-ins-col');
          const s = ta.selectionStart ?? ta.value.length;
          ta.value = ta.value.slice(0, s) + col + ta.value.slice(ta.selectionEnd ?? s);
          state.dbSql = ta.value;
          ta.focus();
        };
      });
      const addCountBtn = document.getElementById('btn-db-add-count');
      if (addCountBtn && state.dbResult) {
        addCountBtn.onclick = () => {
          const ac = getActiveCase();
          if (!ac) { showError('Open a YAML Test Case first to insert a DB step.'); return; }
          getCasePhaseList(ac, 'steps').push({ name: 'Assert DB row count', action: 'db.assertCount', with: { sql: state.dbSql, exact: state.dbResult.totalRows ?? state.dbResult.rows.length } });
          state.tcDirty = true;
          showToast('Inserted db.assertCount into ' + state.tcPath);
          switchTab('testcase');
        };
      }
      root.querySelectorAll('[data-db-assert-row]').forEach(btn => {
        btn.onclick = () => {
          const ac = getActiveCase();
          if (!ac) { showError('Open a YAML Test Case first to insert a DB step.'); return; }
          const row = state.dbResult?.rows?.[Number(btn.getAttribute('data-db-assert-row'))];
          if (!row) return;
          getCasePhaseList(ac, 'steps').push({ name: 'Assert DB row matches', action: 'db.assertRow', with: { sql: state.dbSql, expected: row } });
          state.tcDirty = true;
          showToast('Inserted db.assertRow into ' + state.tcPath);
          switchTab('testcase');
        };
      });
      const expJsonBtn = document.getElementById('btn-db-exp-json');
      if (expJsonBtn && state.dbResult) {
        expJsonBtn.onclick = () => {
          const blob = new Blob([JSON.stringify(state.dbResult.rows || [], null, 2)], { type: 'application/json' });
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (state.dbActiveTable || 'query') + '.json'; a.click();
        };
      }
      const expCsvBtn = document.getElementById('btn-db-exp-csv');
      if (expCsvBtn && state.dbResult) {
        expCsvBtn.onclick = () => {
          const cols = state.dbResult.columns || [];
          const esc = (v) => '"' + String(v ?? '').replaceAll('"', '""') + '"';
          const lines = [cols.map(esc).join(','), ...(state.dbResult.rows || []).map(r => cols.map(c => esc(typeof r[c] === 'object' && r[c] !== null ? JSON.stringify(r[c]) : r[c])).join(','))];
          const blob = new Blob([lines.join('\\n')], { type: 'text/csv' });
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (state.dbActiveTable || 'query') + '.csv'; a.click();
        };
      }
      root.querySelectorAll('[data-db-table]').forEach(el => {
        el.onclick = async () => {
          const tbl = el.getAttribute('data-db-table');
          state.dbActiveTable = tbl;
          state.dbSql = buildTablePreviewQuery(tbl, state.dbDialect);
          try {
            const colRes = await api('/api/db/columns?app=' + encodeURIComponent(state.selectedApp) + '&table=' + encodeURIComponent(tbl));
            state.dbColumns = colRes.columns || [];
          } catch { state.dbColumns = []; }
          render();
        };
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

      const envEntriesList = Object.entries(c.environments || {});
      const enabledCount = c.enabledActionCount ?? c.actions.filter(a => a.enabled !== false).length;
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
        '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap">' +
            '<strong>Target Apps &amp; Domain Packs (' + c.apps.length + ')</strong>' +
            '<button id="btn-cfg-add-app" type="button" class="primary icon-btn">+ Add App</button>' +
          '</div>' +
          '<table><thead><tr><th>App ID</th><th>Base URL</th><th>Capabilities</th><th>Domain Packs</th><th>DB</th><th>Actions</th><th>Edit</th></tr></thead><tbody>' +
            c.apps.map(a => '<tr><td style="font-family:var(--mono)">' + escapeHtml(a.id) + '</td><td style="font-family:var(--mono)">' + escapeHtml(a.baseUrl) + '</td><td>' + escapeHtml(a.capabilities ? a.capabilities.join(', ') : 'all') + '</td><td>' + ((a.domainPacks || []).length ? a.domainPacks.map(p => '<span class="chip app" title="' + escapeHtml(p.description || '') + '">' + escapeHtml(p.domain) + ' (' + p.presetCount + ' ' + (p.presetCount === 1 ? 'preset' : 'presets') + ')</span>').join(' ') : '<span style="color:var(--muted)">none</span>') + '</td><td>' + escapeHtml(a.db ? a.db.type + ' (' + a.db.path + ')' : (a.dbType || 'none')) + '</td><td class="num">' + escapeHtml(a.actionCount) + '</td>' +
            '<td style="white-space:nowrap"><button type="button" class="icon-btn" data-cfg-edit-app="' + escapeHtml(a.id) + '" data-cfg-edit-url="' + escapeHtml(a.baseUrl) + '">✎</button> <button type="button" class="danger icon-btn" data-cfg-del-app="' + escapeHtml(a.id) + '">×</button></td></tr>').join('') +
          '</tbody></table>' +
        '</div>' +
        '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap">' +
            '<strong>Environments (' + envEntriesList.length + ')</strong>' +
            '<button id="btn-cfg-add-env" type="button" class="icon-btn">+ Add / Edit Environment</button>' +
          '</div>' +
          (envEntriesList.length
            ? '<table><thead><tr><th>Env Name</th><th>App Base URL Overrides</th><th>Actions</th></tr></thead><tbody>' +
                envEntriesList.map(([eName, eVal]) => '<tr><td style="font-family:var(--mono)">' + escapeHtml(eName) + '</td><td style="font-family:var(--mono);font-size:12px">' + escapeHtml(JSON.stringify(eVal?.apps || {})) + '</td><td><button type="button" class="danger icon-btn" data-cfg-del-env="' + escapeHtml(eName) + '">×</button></td></tr>').join('') +
              '</tbody></table>'
            : '<p style="font-size:12px;color:var(--muted);margin:0">No environments configured yet (staging, prod, etc.).</p>') +
        '</div>' +
        '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap"><strong>Plugins &amp; Capabilities</strong><span style="font-size:11px;color:var(--muted)">Enable/disable Mobile, Perf &amp; Security plugins in qakit.config.ts</span></div>' +
          '<table><thead><tr><th>Plugin</th><th>Package</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
            (c.availablePlugins || []).map(p =>
              '<tr><td>' + escapeHtml(p.label) + '</td><td style="font-family:var(--mono);font-size:12px">' + escapeHtml(p.package) + '</td>' +
              '<td>' + (p.enabled ? '<span class="chip pass">Enabled</span>' : p.installed ? '<span class="chip">Installed (Disabled)</span>' : '<span class="chip warn">Not Installed</span>') + '</td>' +
              '<td>' + (p.installed
                ? '<button type="button" class="' + (p.enabled ? 'danger' : 'primary') + ' icon-btn" data-cfg-toggle-plugin="' + escapeHtml(p.package) + '" data-cfg-plugin-next="' + (p.enabled ? '0' : '1') + '">' + (p.enabled ? 'Disable' : 'Enable') + '</button>'
                : '<button type="button" class="icon-btn" data-copy="' + escapeHtml(p.installCmd) + '">Copy: ' + escapeHtml(p.installCmd) + '</button>') + '</td></tr>'
            ).join('') +
          '</tbody></table>' +
        '</div>' +
        '<div class="card"><strong>Effective Safety Limits</strong><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">' +
          '<span class="chip">DB maxRows: ' + escapeHtml(c.limits?.db?.maxRows ?? 500) + '</span>' +
          '<span class="chip">k6 maxVUs: ' + escapeHtml(c.limits?.perf?.k6?.maxVus ?? 50) + '</span>' +
          '<span class="chip">k6 maxDur: ' + escapeHtml(c.limits?.perf?.k6?.maxDurationSec ?? 120) + 's</span>' +
          '<span class="chip">Nuclei maxRL: ' + escapeHtml(c.limits?.security?.nuclei?.maxRateLimit ?? 50) + '/s</span>' +
        '</div></div>' +
        '<div class="card"><strong>External Engine &amp; CLI Health</strong><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">' +
          ['k6', 'nuclei', 'appium'].map(tool => {
            const ok = Boolean(c.plugins?.[tool]);
            return '<span class="chip ' + (ok ? 'pass' : '') + '">' + escapeHtml(tool) + ': ' + (ok ? 'available' : 'not installed') + '</span>';
          }).join('') +
        '</div></div>' +
        '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap">' +
            '<strong>Action Catalog (' + escapeHtml(enabledCount) + ' enabled / ' + escapeHtml(c.actions.length) + ' total)</strong>' +
            '<div style="display:flex;gap:6px"><button id="btn-scaffold-action">+ New Custom Action</button><input id="cfg-act-filter" name="cfg-act-filter" aria-label="Filter registered actions" autocomplete="off" placeholder="Filter actions…" value="' + escapeHtml(state.configActionFilter) + '" /></div>' +
          '</div>' +
          '<div style="max-height:260px;overflow-y:auto"><table><thead><tr><th>Action ID</th><th>Capability</th><th>Scope</th><th>Status</th><th>Description</th></tr></thead><tbody>' +
            filteredActions.map(a => '<tr><td style="font-family:var(--mono)">' + escapeHtml(a.id) + '</td><td><span class="chip">' + escapeHtml(a.capability || 'utility') + '</span></td><td><span class="chip ' + (a.scope !== 'global' ? 'app' : '') + '">' + escapeHtml(a.scope) + '</span></td><td>' + (a.enabled === false ? '<span class="chip warn" title="Wire ' + escapeHtml(a.pluginPackage || '') + ' in qakit.config.ts">Optional (' + escapeHtml(a.pluginPackage || 'plugin') + ')</span>' : '<span class="chip pass">Enabled</span>') + '</td><td>' + escapeHtml(a.description) + '</td></tr>').join('') +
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
        '<details class="card">' +
          '<summary style="cursor:pointer;display:flex;justify-content:space-between;align-items:center"><strong>Advanced: qakit.config.ts (Raw TypeScript)</strong><span style="font-size:11px;color:var(--muted)">Click to expand / edit raw config</span></summary>' +
          '<div style="display:flex;justify-content:flex-end;margin:10px 0 8px"><button id="btn-cfg-save-raw" type="button" class="primary icon-btn">Save &amp; Reload Config</button></div>' +
          '<textarea id="cfg-raw-ta" class="code-area" style="min-height:180px"></textarea>' +
        '</details>' +
      '</div>';

      const cfgRawTa = document.getElementById('cfg-raw-ta');
      if (cfgRawTa) cfgRawTa.value = c.rawConfig || '';
      const reloadAfterCfg = async () => {
        state.meta = await api('/api/meta');
        state.configData = await api('/api/config');
        const appSel = document.getElementById('global-app');
        const envSel = document.getElementById('global-env');
        const appsList = state.meta.apps || [];
        if (appSel) {
          appSel.innerHTML = appsList.map(a => '<option value="' + escapeHtml(a.id) + '">' + escapeHtml(a.id) + '</option>').join('');
          if (!appsList.some(a => a.id === state.selectedApp)) {
            state.selectedApp = appsList[0]?.id || '';
          }
          appSel.value = state.selectedApp;
        }
        if (envSel) {
          const envsList = state.meta.environments || [];
          envSel.innerHTML = ['<option value="">default</option>'].concat(envsList.map(n => '<option value="' + escapeHtml(n) + '">' + escapeHtml(n) + '</option>')).join('');
          if (state.selectedEnv && !envsList.includes(state.selectedEnv)) {
            state.selectedEnv = '';
          }
          envSel.value = state.selectedEnv;
        }
        if (state.selectedApp) await loadActions(state.selectedApp);
        updateEnvBasePill();
        render();
      };
      const saveRawCfgBtn = document.getElementById('btn-cfg-save-raw');
      if (saveRawCfgBtn && cfgRawTa) {
        saveRawCfgBtn.onclick = async () => {
          clearError();
          try {
            await api('/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rawConfig: cfgRawTa.value }) });
            await reloadAfterCfg();
            showToast('Saved & hot-reloaded qakit.config.ts');
          } catch (e) { showError(e.message); }
        };
      }
      root.querySelectorAll('[data-cfg-toggle-plugin]').forEach(btn => {
        btn.onclick = async () => {
          clearError();
          const pkg = btn.getAttribute('data-cfg-toggle-plugin');
          const enable = btn.getAttribute('data-cfg-plugin-next') === '1';
          try {
            let serverUrl;
            if (enable && pkg === '@qakit-pw/mobile') {
              serverUrl = await openPromptDialog('Enable Mobile Plugin', 'Appium 2 Server URL:', 'http://127.0.0.1:4723', 'http://127.0.0.1:4723');
              if (serverUrl === null) return;
            }
            await api('/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ patch: { togglePlugin: { package: pkg, enabled: enable, ...(serverUrl ? { serverUrl } : {}) } } }) });
            await reloadAfterCfg();
            showToast((enable ? 'Enabled ' : 'Disabled ') + pkg);
          } catch (e) { showError(e.message); }
        };
      });
      const addAppBtn = document.getElementById('btn-cfg-add-app');
      if (addAppBtn) {
        addAppBtn.onclick = async () => {
          const id = await openPromptDialog('Add Target App', 'Enter App ID (letters, numbers, -, _):', 'api', 'billing');
          if (!id) return;
          const baseUrl = await openPromptDialog('App Base URL', 'Enter Base URL for "' + id.trim() + '":', 'http://127.0.0.1:3000', 'https://example.com');
          if (!baseUrl) return;
          try {
            await api('/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ patch: { upsertApp: { id: id.trim(), baseUrl: baseUrl.trim() } } }) });
            await reloadAfterCfg();
            showToast('Added app ' + id.trim());
          } catch (e) { showError(e.message); }
        };
      }
      root.querySelectorAll('[data-cfg-edit-app]').forEach(btn => {
        btn.onclick = async () => {
          const id = btn.getAttribute('data-cfg-edit-app');
          const curUrl = btn.getAttribute('data-cfg-edit-url') || '';
          const nextUrl = await openPromptDialog('Edit App Base URL', 'Update Base URL for "' + id + '":', curUrl, curUrl);
          if (!nextUrl) return;
          try {
            await api('/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ patch: { upsertApp: { id, baseUrl: nextUrl.trim() } } }) });
            await reloadAfterCfg();
            showToast('Updated ' + id);
          } catch (e) { showError(e.message); }
        };
      });
      root.querySelectorAll('[data-cfg-del-app]').forEach(btn => {
        btn.onclick = async () => {
          const id = btn.getAttribute('data-cfg-del-app');
          if (!(await openConfirmDialog('Remove App', 'Remove "' + id + '" from qakit.config.ts?', 'Remove', true))) return;
          try {
            await api('/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ patch: { removeApp: id } }) });
            await reloadAfterCfg();
            showToast('Removed app ' + id);
          } catch (e) { showError(e.message); }
        };
      });
      const addEnvBtn = document.getElementById('btn-cfg-add-env');
      if (addEnvBtn) {
        addEnvBtn.onclick = async () => {
          const name = await openPromptDialog('Add / Edit Environment', 'Environment name (e.g. staging, prod):', 'staging', 'staging');
          if (!name) return;
          const appId = state.selectedApp || c.apps[0]?.id || 'web';
          const url = await openPromptDialog('Environment Base URL', 'Base URL for app "' + appId + '" in "' + name.trim() + '":', 'https://staging.example.com', 'https://staging.example.com');
          if (!url) return;
          try {
            await api('/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ patch: { upsertEnv: { name: name.trim(), apps: { [appId]: { baseUrl: url.trim() } } } } }) });
            await reloadAfterCfg();
            showToast('Saved environment ' + name.trim());
          } catch (e) { showError(e.message); }
        };
      }
      root.querySelectorAll('[data-cfg-del-env]').forEach(btn => {
        btn.onclick = async () => {
          const name = btn.getAttribute('data-cfg-del-env');
          if (!(await openConfirmDialog('Remove Environment', 'Remove "' + name + '" from qakit.config.ts?', 'Remove', true))) return;
          try {
            await api('/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ patch: { removeEnv: name } }) });
            await reloadAfterCfg();
            showToast('Removed environment ' + name);
          } catch (e) { showError(e.message); }
        };
      });

      document.getElementById('env-file-sel').onchange = async (e) => {
        if (!(await confirmDiscardDirty())) { e.target.value = state.envFile; return; }
        await loadEnvFile(e.target.value);
        state.envDirty = false;
        render();
      };
      document.getElementById('btn-env-add').onclick = () => { state.envEntries.push({ key: '', value: '', isSecret: false }); state.envDirty = true; render(); };
      document.getElementById('btn-env-save').onclick = async () => {
        clearError();
        try {
          await api('/api/env', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ file: state.envFile, entries: state.envEntries }) });
          state.envDirty = false;
          await loadEnvKeys();
          showToast('Saved ' + state.envFile);
        } catch (e) { showError(e.message); }
      };
      root.querySelectorAll('[data-ek]').forEach(inp => {
        inp.oninput = (e) => {
          const i = Number(inp.getAttribute('data-ek'));
          state.envEntries[i].key = e.target.value;
          state.envEntries[i].isSecret = /(pass(word)?|secret|token|key|auth|cookie|credential)/i.test(e.target.value);
          state.envDirty = true;
        };
      });
      root.querySelectorAll('[data-ev]').forEach(inp => {
        inp.oninput = (e) => { state.envEntries[Number(inp.getAttribute('data-ev'))].value = e.target.value; state.envDirty = true; };
      });
      root.querySelectorAll('[data-erev]').forEach(btn => {
        btn.onclick = () => { const i = Number(btn.getAttribute('data-erev')); state.envReveal[i] = !state.envReveal[i]; render(); };
      });
      root.querySelectorAll('[data-edel]').forEach(btn => {
        btn.onclick = () => {
          const [removed] = state.envEntries.splice(Number(btn.getAttribute('data-edel')), 1);
          state.envReveal = {};
          if (removed && !removed.key && !removed.value && state.envEntries.length === 0) {
            state.envDirty = false;
          } else {
            state.envDirty = true;
          }
          render();
        };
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
        const actionName = await openPromptDialog('Scaffold Custom Action', 'Enter a verb name for app "' + state.selectedApp + '" (e.g. submitOrder):', 'customFlow', 'submitOrder');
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
    function renderRecStepCardsHtml() {
      return state.recSteps.map((s, i) =>
        '<div class="log-entry pass" style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
          '<span style="overflow:hidden;text-overflow:ellipsis">#' + (i + 1) + ' <strong>' + escapeHtml(s.action) + '</strong> ' + escapeHtml(JSON.stringify(s.with)) + '</span>' +
          '<span style="display:flex;gap:3px;flex-shrink:0">' +
            '<button type="button" class="icon-btn" data-rec-up="' + i + '" title="Move up">↑</button>' +
            '<button type="button" class="icon-btn" data-rec-down="' + i + '" title="Move down">↓</button>' +
            '<button type="button" class="danger icon-btn" data-rec-del="' + i + '" title="Delete step">×</button>' +
          '</span>' +
        '</div>'
      ).join('');
    }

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
          if (!snap.recording) {
            stopRecPolling();
            render();
            return;
          }
          // Update only live containers so #rec-url focus & scroll stay intact
          const box = document.getElementById('rec-steps-box');
          const rawEl = document.getElementById('rec-raw-pre');
          const cntEl = document.getElementById('rec-steps-count');
          if (box) box.innerHTML = renderRecStepCardsHtml() || '<p style="font-size:12px;color:var(--muted)">Waiting for interactions...</p>';
          if (rawEl) rawEl.textContent = state.recRawCode || '// Waiting for Playwright Codegen...';
          if (cntEl) cntEl.textContent = String(state.recSteps.length);
        } catch {}
      }, 1500);
    }

    function stopRecPolling() {
      if (state.recTimer) { clearInterval(state.recTimer); state.recTimer = null; }
    }

    function renderRecordingTab(root) {
      const stepCards = renderRecStepCardsHtml();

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
            '<button id="btn-rec-append"' + (state.recSteps.length === 0 || !state.tcAsset ? ' disabled' : '') + ' title="Append steps to currently open Test Case">Append to Open Test</button>' +
            '<button id="btn-rec-save"' + (state.recSteps.length === 0 ? ' disabled' : '') + '>Save as YAML Asset</button>' +
          '</div>' +
          '<label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:12px;color:var(--muted)">' +
            '<input id="rec-extract-data" type="checkbox"' + (state.recExtractData ? ' checked' : '') + ' /> Smart Extract: automatically move hardcoded fill values into a linked <code>.data.ts</code> ($data.*) file' +
          '</label>' +
        '</div>' +
        '<div class="field-grid">' +
          '<div class="card"><strong>Transpiled YAML Steps (<span id="rec-steps-count">' + escapeHtml(state.recSteps.length) + '</span>)</strong><div id="rec-steps-box" style="margin-top:10px">' + (stepCards || '<p style="font-size:12px;color:var(--muted)">Launch Playwright Codegen and interact with your app.</p>') + '</div></div>' +
          '<div class="card"><strong>Playwright Codegen Output</strong><pre id="rec-raw-pre" class="code-area" style="min-height:240px;white-space:pre-wrap;margin-top:10px">' + escapeHtml(state.recRawCode || '// Waiting for Playwright Codegen...') + '</pre></div>' +
        '</div>' +
      '</div>';

      root.querySelectorAll('[data-rec-del]').forEach(btn => {
        btn.onclick = () => { state.recSteps.splice(Number(btn.getAttribute('data-rec-del')), 1); render(); };
      });
      root.querySelectorAll('[data-rec-up]').forEach(btn => {
        btn.onclick = () => { const i = Number(btn.getAttribute('data-rec-up')); if (i > 0) { [state.recSteps[i-1], state.recSteps[i]] = [state.recSteps[i], state.recSteps[i-1]]; render(); } };
      });
      root.querySelectorAll('[data-rec-down]').forEach(btn => {
        btn.onclick = () => { const i = Number(btn.getAttribute('data-rec-down')); if (i < state.recSteps.length - 1) { [state.recSteps[i+1], state.recSteps[i]] = [state.recSteps[i], state.recSteps[i+1]]; render(); } };
      });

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

      const appendBtn = document.getElementById('btn-rec-append');
      if (appendBtn) {
        appendBtn.onclick = async () => {
          const ac = getActiveCase();
          if (!ac) return;
          getCasePhaseList(ac, 'steps').push(...JSON.parse(JSON.stringify(state.recSteps)));
          state.tcDirty = true;
          showToast('Appended ' + state.recSteps.length + ' step(s) to ' + state.tcPath);
          await switchTab('testcase');
        };
      }

      document.getElementById('btn-rec-save').onclick = async () => {
        const rel = await openPromptDialog('Save Recorded YAML', 'Save recorded steps as a YAML test asset:', 'tests/recorded-flow.yaml', 'tests/recorded-flow.yaml');
        if (!rel) return;
        const cleanRel = rel.trim();
        if (state.files.tests.includes(cleanRel)) {
          const ok = await openConfirmDialog('Overwrite Existing File', '"' + cleanRel + '" already exists. Overwrite it?', 'Overwrite', true);
          if (!ok) return;
        }
        try {
          let stepsToSave = JSON.parse(JSON.stringify(state.recSteps));
          let dataField;
          if (state.recExtractData) {
            const extracted = {};
            let idx = 1;
            stepsToSave = stepsToSave.map(s => {
              if (s.action === 'ui.fill' && typeof s.with?.value === 'string' && s.with.value.length > 0) {
                const rawHint = (s.with.selector?.name || s.with.selector?.value || (typeof s.with.selector === 'string' ? s.with.selector : '') || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
                let key = rawHint || ('input' + idx);
                if (Object.hasOwn(extracted, key)) key = key + '_' + idx;
                idx++;
                extracted[key] = s.with.value;
                return { ...s, with: { ...s.with, value: '$data.recorded.' + key } };
              }
              return s;
            });
            if (Object.keys(extracted).length > 0) {
              const parts = cleanRel.replaceAll('\\\\', '/').split('/');
              const baseName = parts.pop().replace(/\\.ya?ml$/i, '');
              const dataRel = 'data/' + baseName + '.data.ts';
              await api('/api/data', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: dataRel, dataObject: { recorded: extracted } }) });
              dataField = computeRelativePath(cleanRel, dataRel);
            }
          }
          await api('/api/test', {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              path: cleanRel,
              asset: {
                name: 'Recorded ' + state.selectedApp + ' Asset',
                app: state.selectedApp,
                ...(dataField ? { data: dataField } : {}),
                tags: ['recorded'],
                cases: [{ name: 'Recorded Flow', steps: stepsToSave }],
              },
            }),
          });
          showToast('Saved ' + cleanRel);
          await refreshFiles();
          await openTestCase(cleanRel);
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
          rel: toRelativeArtifactPath(tc.artifacts.tracePath),
        }));

      const subBar = '<div class="trace-frame-bar">' +
        '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' +
          '<button data-rsub="overview" class="' + (state.reportSubTab === 'overview' ? 'primary' : '') + '">Overview &amp; Evidence</button>' +
          '<button data-rsub="allure" class="' + (state.reportSubTab === 'allure' ? 'primary' : '') + '"' + (!selected ? ' disabled' : '') + '>Allure Report (Official)</button>' +
          '<button data-rsub="trace" class="' + (state.reportSubTab === 'trace' ? 'primary' : '') + '"' + (availableTraces.length === 0 ? ' disabled' : '') + '>Playwright Trace Viewer (' + availableTraces.length + ')</button>' +
        '</div>' +
        (selected
          ? '<div style="display:flex;gap:6px;align-items:center">' +
              '<a href="/api/reports/html?id=' + encodeURIComponent(selected.id) + '" class="chip chip-btn" style="text-decoration:none;padding:5px 9px;font-size:12px;color:var(--text)">Export HTML</a>' +
              '<a href="/api/reports/json?id=' + encodeURIComponent(selected.id) + '" class="chip chip-btn" style="text-decoration:none;padding:5px 9px;font-size:12px;color:var(--text)">JSON</a>' +
              '<a href="/api/reports/junit?id=' + encodeURIComponent(selected.id) + '" class="chip chip-btn" style="text-decoration:none;padding:5px 9px;font-size:12px;color:var(--text)">JUnit</a>' +
              '<a href="/api/reports/sarif?id=' + encodeURIComponent(selected.id) + '" class="chip chip-btn" style="text-decoration:none;padding:5px 9px;font-size:12px;color:var(--text)">Export SARIF</a>' +
              (state.reportSubTab === 'allure' ? '<a href="' + escapeHtml(state.allureReportUrl || '/allure-report/index.html') + '" target="_blank" rel="noopener" class="chip chip-btn" style="text-decoration:none;padding:5px 9px;font-size:12px;color:var(--text)">Open Allure Full Tab</a>' : '') +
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
        const traceApiUrl = window.location.origin + '/api/trace-file?path=' + encodeURIComponent(currentTrace);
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
        detailHtml += '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><strong>' + (state.liveRunning ? 'Live Execution Stream...' : 'Last Live Run') + '</strong>' + (state.liveRunning ? '<button id="btn-rep-cancel" type="button" class="danger icon-btn">Cancel Run</button>' : '') + '</div><div style="margin-top:8px">' +
          state.liveLogs.map(l => '<div class="log-entry ' + escapeHtml(l.status) + '">' + escapeHtml(l.text) + '</div>').join('') +
        '</div></div>';
      }

      if (selected) {
        const passedNum = Number.isFinite(Number(selected.passedCount))
          ? Number(selected.passedCount)
          : (selected.status === 'passed' ? 1 : 0);
        const failedNum = Number.isFinite(Number(selected.failedCount))
          ? Number(selected.failedCount)
          : (selected.status === 'failed' ? 1 : 0);
        const totalCases = passedNum + failedNum;
        const passRate = totalCases > 0 ? Math.round((passedNum / totalCases) * 100) : 0;
        const circ = 2 * Math.PI * 52;
        const passDash = (passRate / 100) * circ;
        const recentTrend = state.reports.slice(0, 12).reverse();
        const maxTrendMs = recentTrend.reduce((m, r) => Math.max(m, r.durationMs || 1), 1);

        detailHtml += '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">' +
            '<div><strong style="font-size:16px">' + escapeHtml(selected.name) + '</strong> <span class="chip ' + (selected.status === 'passed' ? 'pass' : 'fail') + '">' + escapeHtml(selected.status.toUpperCase()) + '</span></div>' +
            '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
              '<button id="btn-copy-md-summary" type="button" class="icon-btn">Copy Markdown Summary</button>' +
              '<button id="btn-open-allure" class="primary icon-btn">Open Official Allure Report</button>' +
              '<a href="/api/reports/html?id=' + encodeURIComponent(selected.id) + '" class="chip chip-btn" style="text-decoration:none;padding:5px 9px;font-size:12px;color:var(--text)">Export HTML</a>' +
              '<a href="/api/reports/json?id=' + encodeURIComponent(selected.id) + '" class="chip chip-btn" style="text-decoration:none;padding:5px 9px;font-size:12px;color:var(--text)">JSON</a>' +
              '<a href="/api/reports/junit?id=' + encodeURIComponent(selected.id) + '" class="chip chip-btn" style="text-decoration:none;padding:5px 9px;font-size:12px;color:var(--text)">JUnit</a>' +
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
                '<div class="card" style="margin:0;padding:10px"><div class="kpi-label">Passed</div><div class="kpi-value" style="font-size:20px;color:var(--pass)">' + escapeHtml(passedNum) + '</div></div>' +
                '<div class="card" style="margin:0;padding:10px"><div class="kpi-label">Failed</div><div class="kpi-value" style="font-size:20px;color:' + (failedNum > 0 ? 'var(--fail)' : 'var(--muted)') + '">' + escapeHtml(failedNum) + '</div></div>' +
                '<div class="card" style="margin:0;padding:10px"><div class="kpi-label">Duration</div><div class="kpi-value" style="font-size:20px">' + escapeHtml(selected.durationMs) + 'ms</div></div>' +
              '</div>' +
              '<div style="font-size:11px;color:var(--muted)">Recent Runs Trend (' + recentTrend.length + ' runs)</div>' +
              '<div class="trend-bars">' +
                recentTrend.map(r => {
                  const h = Math.max(18, Math.round(((r.durationMs || 1) / maxTrendMs) * 100));
                  return '<button type="button" class="trend-bar ' + (r.status === 'passed' ? 'pass' : 'fail') + '" style="height:' + h + '%;border:0;padding:0;cursor:pointer" title="' + escapeHtml(r.name + ' (' + r.status + ', ' + r.durationMs + 'ms)') + '" aria-label="Open report ' + escapeHtml(r.name) + '" data-open-rep="' + escapeHtml(r.id) + '"></button>';
                }).join('') +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';

        const renderStepTimeline = (tcIdx, steps, phaseTag, maxMs) => (steps || []).map(s => {
          const pct = maxMs > 0 ? Math.max(4, Math.round((s.durationMs / maxMs) * 100)) : 4;
          const st = s.status === 'passed' ? 'pass' : (s.status === 'skipped' ? 'warn' : 'fail');
          const key = selected.id + ':' + tcIdx + ':' + phaseTag + ':' + s.index;
          const isOpen = state.expandedSteps[key] !== undefined ? state.expandedSteps[key] : (s.status === 'failed');
          const hasInput = s.input && Object.keys(s.input).length > 0;
          const hasOutput = s.output !== undefined;
          const stepShotRel = s.screenshotPath ? toRelativeArtifactPath(s.screenshotPath) : '';

          let reportHtml = '';
          if (s.report) {
            const mPills = s.report.metrics
              ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">' +
                  Object.entries(s.report.metrics).map(([k, v]) => {
                    const isSlaFail = /fail|breach|violation/i.test(k) && Number(v) > 0;
                    const isSlaOk = /pass|score/i.test(k) && Number(v) >= 80;
                    return '<span class="chip ' + (isSlaFail ? 'fail' : (isSlaOk ? 'pass' : 'app')) + ' num">' + escapeHtml(k) + ': ' + escapeHtml(String(v)) + '</span>';
                  }).join('') +
                '</div>'
              : '';
            const allFindings = s.report.findings || [];
            const filteredFindings = allFindings.filter(f =>
              state.secSeverityFilter === 'all' ||
              (state.secSeverityFilter === 'high' && (f.severity === 'critical' || f.severity === 'high')) ||
              (state.secSeverityFilter === 'low' && (f.severity === 'medium' || f.severity === 'low' || f.severity === 'info'))
            );
            const fRows = allFindings.length > 0
              ? '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0"><span style="font-size:11px;color:var(--muted)">Findings (' + filteredFindings.length + '/' + allFindings.length + '):</span>' +
                  '<button type="button" class="chip chip-btn ' + (state.secSeverityFilter === 'all' ? 'app' : '') + '" data-sec-sev="all">All</button>' +
                  '<button type="button" class="chip chip-btn ' + (state.secSeverityFilter === 'high' ? 'fail' : '') + '" data-sec-sev="high">Critical/High</button>' +
                  '<button type="button" class="chip chip-btn ' + (state.secSeverityFilter === 'low' ? 'warn' : '') + '" data-sec-sev="low">Medium/Low</button></div>' +
                '<table style="margin-top:6px"><thead><tr><th>Severity</th><th>Rule</th><th>Title</th><th>Target</th><th>Remediation</th></tr></thead><tbody>' +
                  filteredFindings.map(f => '<tr><td><span class="chip ' + (f.severity === 'critical' || f.severity === 'high' ? 'fail' : 'warn') + '">' + escapeHtml(f.severity.toUpperCase()) + '</span></td><td style="font-family:var(--mono)">' + escapeHtml(f.ruleId) + '</td><td>' + escapeHtml(f.title) + '</td><td style="font-family:var(--mono)">' + escapeHtml(f.target) + '</td><td style="font-size:11px;color:var(--muted)">' + escapeHtml(f.remediation || f.description || '—') + '</td></tr>').join('') +
                '</tbody></table>'
              : '';
            reportHtml = '<div style="margin-bottom:8px;padding:8px;border:1px solid var(--border);border-radius:6px"><div style="font-weight:600;font-size:12px">' + escapeHtml(s.report.kind.toUpperCase()) + ' — ' + escapeHtml(s.report.summary) + '</div>' + mPills + fRows + '</div>';
          }

          let evidenceHtml = '';
          if (isOpen) {
            evidenceHtml = '<div class="evidence-drawer">' +
              reportHtml +
              (hasInput ? '<div style="color:var(--muted)">Input Parameters (redacted):</div><pre class="evidence-pre">' + escapeHtml(JSON.stringify(s.input, null, 2)) + '</pre>' : '') +
              (hasOutput ? '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px"><span style="color:var(--muted)">Output / Evidence:</span><button type="button" class="icon-btn" data-copy-step-out="' + escapeHtml(JSON.stringify(s.output)) + '">Copy Output JSON</button></div><pre class="evidence-pre">' + escapeHtml(JSON.stringify(s.output, null, 2)) + '</pre>' : '') +
              (stepShotRel ? '<div style="color:var(--muted);margin-top:6px">Step Screenshot:</div><a href="/api/artifact?path=' + encodeURIComponent(stepShotRel) + '" target="_blank" rel="noopener"><img src="/api/artifact?path=' + encodeURIComponent(stepShotRel) + '" width="480" height="270" loading="lazy" style="max-width:100%;height:auto;max-height:260px;border-radius:6px;border:1px solid var(--border);margin-top:4px" alt="Step screenshot" /></a>' : '') +
              (s.error ? '<div style="color:var(--fail);margin-top:6px">Error' + (s.errorCode ? ' [' + escapeHtml(s.errorCode) + ']' : '') + ':</div><pre class="evidence-pre" style="border-color:var(--fail);color:var(--fail);white-space:pre-wrap;word-break:break-word">' + escapeHtml(stripAnsi(s.error)) + '</pre>' : '') +
              (!reportHtml && !hasInput && !hasOutput && !stepShotRel && !s.error ? '<div style="color:var(--muted)">No additional step payload.</div>' : '') +
            '</div>';
          }

          const capPill = s.capability ? ' <span class="chip">' + escapeHtml(s.capability) + '</span>' : '';
          return '<div class="log-entry ' + st + '" style="cursor:pointer" role="button" tabindex="0" aria-expanded="' + (isOpen ? 'true' : 'false') + '" data-toggle-step="' + escapeHtml(key) + '">' +
            '<div style="display:flex;justify-content:space-between;gap:8px">' +
              '<span>' + (isOpen ? '▾ ' : '▸ ') + '[' + escapeHtml(phaseTag) + escapeHtml(s.status.toUpperCase()) + '] #' + (s.index + 1) + ' ' + escapeHtml(s.action) + (s.name ? ' — ' + escapeHtml(s.name) + '' : '') + capPill + '</span>' +
              '<span style="color:var(--muted)">' + escapeHtml(s.durationMs) + 'ms</span>' +
            '</div>' +
            '<div class="step-timeline-bar"><div class="step-timeline-fill ' + st + '" style="width:' + pct + '%"></div></div>' +
            evidenceHtml +
          '</div>';
        }).join('');

        const compareCandidates = state.reports.filter(r => r.id !== selected.id);
        const cmpRep = state.compareReportId ? state.reports.find(r => r.id === state.compareReportId) : null;
        let cmpBanner = '';
        if (cmpRep) {
          const cmpTests = cmpRep.kind === 'suite' ? (cmpRep.result.results || []) : [cmpRep.result];
          const prevMap = new Map(cmpTests.map(t => [t.name, t]));
          const newlyFailed = tests.filter(t => t.status === 'failed' && prevMap.get(t.name)?.status === 'passed').map(t => t.name);
          const newlyPassed = tests.filter(t => t.status === 'passed' && prevMap.get(t.name)?.status === 'failed').map(t => t.name);
          const durDelta = selected.durationMs - cmpRep.durationMs;
          cmpBanner = '<div class="card" style="padding:10px 12px;margin-bottom:10px">' +
            '<strong>Run Comparison vs ' + escapeHtml(cmpRep.name) + ' (' + escapeHtml(new Date(cmpRep.timestamp).toLocaleTimeString()) + ')</strong>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">' +
              '<span class="chip ' + (newlyFailed.length ? 'fail' : 'pass') + '">Regressions: ' + newlyFailed.length + (newlyFailed.length ? ' (' + escapeHtml(newlyFailed.join(', ')) + ')' : '') + '</span>' +
              '<span class="chip pass">Fixed: ' + newlyPassed.length + '</span>' +
              '<span class="chip num">Duration delta: ' + (durDelta >= 0 ? '+' : '') + durDelta + 'ms</span>' +
            '</div></div>';
        }

        const repControlsBar = '<div class="card" style="padding:10px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
          '<input id="rep-case-filter" style="flex:1;min-width:160px;padding:5px 8px;font-size:12px" placeholder="Filter test cases..." value="' + escapeHtml(state.reportCaseFilter) + '" />' +
          '<label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;cursor:pointer"><input id="rep-failed-only" type="checkbox"' + (state.reportFailedOnly ? ' checked' : '') + ' /> Failed only</label>' +
          '<button id="btn-rep-expand-all" type="button" class="icon-btn">Expand All</button>' +
          '<button id="btn-rep-collapse-all" type="button" class="icon-btn">Collapse All</button>' +
          (compareCandidates.length ? '<select id="rep-compare-sel" style="max-width:220px"><option value="">Compare with run...</option>' + compareCandidates.map(c => '<option value="' + escapeHtml(c.id) + '"' + (state.compareReportId === c.id ? ' selected' : '') + '>' + escapeHtml(c.name + ' (' + new Date(c.timestamp).toLocaleTimeString() + ')') + '</option>').join('') + '</select>' : '') +
        '</div>';

        const visibleTests = tests
          .map((tc, tcIdx) => ({ tc, tcIdx }))
          .filter(({ tc }) => {
            if (state.reportFailedOnly && tc.status !== 'failed') return false;
            if (state.reportCaseFilter && !String(tc.name || '').toLowerCase().includes(state.reportCaseFilter.toLowerCase())) return false;
            return true;
          });

        detailHtml += cmpBanner + repControlsBar + visibleTests.map(({ tc, tcIdx }) => {
          const allSteps = [...(tc.beforeSteps || []), ...(tc.steps || []), ...(tc.afterSteps || [])];
          const maxMs = allSteps.reduce((m, s) => Math.max(m, s.durationMs || 0), 1);
          const beforeHtml = renderStepTimeline(tcIdx, tc.beforeSteps, 'BEFORE ', maxMs);
          const stepsHtml = renderStepTimeline(tcIdx, tc.steps, '', maxMs);
          const afterHtml = renderStepTimeline(tcIdx, tc.afterSteps, 'AFTER ', maxMs);
          let artHtml = '';
          if (tc.artifacts?.tracePath) {
            const relTrace = toRelativeArtifactPath(tc.artifacts.tracePath);
            artHtml += '<div class="log-entry" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
              '<span>Playwright Trace Evidence: <strong style="font-family:var(--mono)">' + escapeHtml(relTrace) + '</strong></span>' +
              '<div style="display:flex;gap:6px">' +
                '<button class="primary icon-btn" data-embed-trace="' + escapeHtml(relTrace) + '">Inspect Trace in Studio</button>' +
                '<button class="icon-btn" data-open-trace="' + escapeHtml(relTrace) + '">External Window</button>' +
              '</div>' +
            '</div>';
          }
          if (tc.artifacts?.screenshotPath) {
            const rel = toRelativeArtifactPath(tc.artifacts.screenshotPath);
            artHtml += '<div style="margin-top:8px"><div style="font-size:11px;color:var(--muted);margin-bottom:4px">Failure Screenshot Evidence:</div>' +
              '<a href="/api/artifact?path=' + encodeURIComponent(rel) + '" target="_blank" rel="noopener"><img src="/api/artifact?path=' + encodeURIComponent(rel) + '" width="480" height="270" loading="lazy" style="max-width:100%;height:auto;border-radius:6px;border:1px solid var(--border)" alt="Failure screenshot" /></a></div>';
          }
          const runBadge = tc.runId ? ' <span class="chip" title="Run Correlation ID">run:' + escapeHtml(tc.runId.slice(0, 8)) + '</span>' : '';
          return '<div class="card">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px">' +
              '<div><strong>' + escapeHtml(tc.name) + '</strong> <span class="chip num">' + escapeHtml(tc.app) + ' · ' + escapeHtml(tc.workerId) + ' · ' + escapeHtml(tc.durationMs) + 'ms</span>' + runBadge + '</div>' +
              '<span class="chip ' + (tc.status === 'passed' ? 'pass' : (tc.status === 'skipped' ? 'warn' : 'fail')) + '">' + escapeHtml(tc.status.toUpperCase()) + '</span>' +
            '</div>' +
            beforeHtml + stepsHtml + afterHtml + artHtml +
          '</div>';
        }).join('');
      } else if (!detailHtml) {
        detailHtml = '<div class="empty-state"><h3>No Run Reports Yet</h3><p>Run any YAML test or JSON suite to inspect Official Allure 3 Reports, step evidence, and Playwright Trace Viewer.</p><button id="btn-empty-go-tc" type="button" class="primary">Go to Test Cases</button></div>';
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

      const repCancelBtn = document.getElementById('btn-rep-cancel');
      if (repCancelBtn) repCancelBtn.onclick = () => cancelActiveRun();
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
        const toggle = () => {
          const k = el.getAttribute('data-toggle-step');
          const cur = state.expandedSteps[k];
          state.expandedSteps[k] = cur === undefined ? !el.classList.contains('fail') : !cur;
          render();
        };
        el.onclick = (e) => {
          if (e.target.closest('.evidence-drawer')) return;
          toggle();
        };
        el.onkeydown = (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggle();
          }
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
      const copyMdBtn = document.getElementById('btn-copy-md-summary');
      if (copyMdBtn && selected) {
        copyMdBtn.onclick = () => {
          const runTests = selected.kind === 'suite' ? (selected.result?.results || []) : (selected.result ? [selected.result] : []);
          const lines = [
            '### qakit Test Run: ' + selected.name,
            '- **Status:** ' + String(selected.status).toUpperCase(),
            '- **Duration:** ' + selected.durationMs + 'ms',
            '- **Cases:** ' + selected.passedCount + ' passed, ' + selected.failedCount + ' failed',
          ];
          const failures = [];
          for (const tc of runTests) {
            const allS = [...(tc.beforeSteps || []), ...(tc.steps || []), ...(tc.afterSteps || [])];
            for (const s of allS) {
              if (s.status === 'failed') {
                const bt = String.fromCharCode(96);
                failures.push('- **' + tc.name + '** → Step #' + (s.index + 1) + ' ' + bt + s.action + bt + ': ' + (s.error || 'Failed'));
              }
            }
          }
          if (failures.length) {
            lines.push('', '#### Failed Steps', ...failures);
          }
          copyToClipboard(lines.join('\\n'), 'Copied Markdown summary to clipboard');
        };
      }
      const repCaseFilterEl = document.getElementById('rep-case-filter');
      if (repCaseFilterEl) {
        repCaseFilterEl.oninput = (e) => {
          state.reportCaseFilter = e.target.value;
          const pos = e.target.selectionStart;
          render();
          const nf = document.getElementById('rep-case-filter');
          if (nf) { nf.focus(); nf.setSelectionRange(pos, pos); }
        };
      }
      const repFailOnlyEl = document.getElementById('rep-failed-only');
      if (repFailOnlyEl) repFailOnlyEl.onchange = (e) => { state.reportFailedOnly = e.target.checked; render(); };
      const cmpSel = document.getElementById('rep-compare-sel');
      if (cmpSel) cmpSel.onchange = (e) => { state.compareReportId = e.target.value; render(); };
      const expAllBtn = document.getElementById('btn-rep-expand-all');
      if (expAllBtn && selected) {
        expAllBtn.onclick = () => {
          tests.forEach((tc, tcIdx) => {
            for (const [ph, arr] of [['BEFORE ', tc.beforeSteps], ['', tc.steps], ['AFTER ', tc.afterSteps]]) {
              (arr || []).forEach(s => { state.expandedSteps[selected.id + ':' + tcIdx + ':' + ph + ':' + s.index] = true; });
            }
          });
          render();
        };
      }
      const colAllBtn = document.getElementById('btn-rep-collapse-all');
      if (colAllBtn && selected) {
        colAllBtn.onclick = () => {
          tests.forEach((tc, tcIdx) => {
            for (const [ph, arr] of [['BEFORE ', tc.beforeSteps], ['', tc.steps], ['AFTER ', tc.afterSteps]]) {
              (arr || []).forEach(s => { state.expandedSteps[selected.id + ':' + tcIdx + ':' + ph + ':' + s.index] = false; });
            }
          });
          render();
        };
      }
      root.querySelectorAll('[data-sec-sev]').forEach(btn => {
        btn.onclick = (e) => { e.stopPropagation(); state.secSeverityFilter = btn.getAttribute('data-sec-sev') || 'all'; render(); };
      });
      root.querySelectorAll('[data-copy-step-out]').forEach(btn => {
        btn.onclick = (e) => { e.stopPropagation(); copyToClipboard(btn.getAttribute('data-copy-step-out'), 'Copied step output JSON'); };
      });
      const emptyGoTc = document.getElementById('btn-empty-go-tc');
      if (emptyGoTc) emptyGoTc.onclick = () => switchTab('testcase');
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
        { label: 'Go to Test Cases', kind: 'tab', run: () => switchTab('testcase') },
        { label: 'Go to Test Suites', kind: 'tab', run: () => switchTab('suite') },
        { label: 'Go to Test Data', kind: 'tab', run: () => switchTab('data') },
        { label: 'Go to Recording (Playwright Codegen)', kind: 'tab', run: () => switchTab('recording') },
        { label: 'Go to Database Explorer', kind: 'tab', run: () => switchTab('database') },
        { label: 'Go to Reports', kind: 'tab', run: () => switchTab('report') },
        { label: 'Go to Config & MCP', kind: 'tab', run: () => switchTab('config') },
        { label: 'Switch Theme: Graphite Dark', kind: 'theme', run: () => applyTheme('graphite') },
        { label: 'Switch Theme: Editorial Light', kind: 'theme', run: () => applyTheme('light') },
        { label: 'Switch Theme: Tokyo Night', kind: 'theme', run: () => applyTheme('tokyo') },
        { label: 'Switch Theme: Dracula', kind: 'theme', run: () => applyTheme('dracula') },
        ...state.files.tests.map(t => ({ label: 'Open YAML: ' + t, kind: 'yaml', run: async () => { await openTestCase(t); await switchTab('testcase'); } })),
        ...state.files.suites.map(s => ({ label: 'Open Suite: ' + s, kind: 'suite', run: async () => { await openSuite(s); await switchTab('suite'); } })),
        ...state.files.dataFiles.map(d => ({ label: 'Open Data: ' + d, kind: 'data', run: async () => { await openDataFile(d); await switchTab('data'); } })),
        ...state.files.suites.map(s => ({ label: 'Run Suite: ' + s, kind: 'run', run: () => runTarget(s) })),
      ];
      let curCmdList = [];
      const draw = (q) => {
        const ql = (q || '').toLowerCase();
        curCmdList = commands.filter(c => c.label.toLowerCase().includes(ql));
        if (state.cmdkIdx >= curCmdList.length) state.cmdkIdx = 0;
        resEl.innerHTML = curCmdList.map((c, i) =>
          '<div class="suggest-item ' + (i === state.cmdkIdx ? 'active' : '') + '" data-cmdk-idx="' + i + '"><span>' + escapeHtml(c.label) + '</span><span class="chip app">' + escapeHtml(c.kind) + '</span></div>'
        ).join('');
        resEl.querySelectorAll('[data-cmdk-idx]').forEach(el => {
          el.onclick = () => { backdrop.style.display = 'none'; curCmdList[Number(el.getAttribute('data-cmdk-idx'))].run(); };
        });
      };
      state.cmdkIdx = 0;
      inp.value = '';
      inp.oninput = () => { state.cmdkIdx = 0; draw(inp.value); };
      inp.onkeydown = (e) => {
        if (curCmdList.length === 0) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); state.cmdkIdx = (state.cmdkIdx + 1) % curCmdList.length; draw(inp.value); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); state.cmdkIdx = (state.cmdkIdx - 1 + curCmdList.length) % curCmdList.length; draw(inp.value); }
        else if (e.key === 'Enter') { e.preventDefault(); backdrop.style.display = 'none'; (curCmdList[state.cmdkIdx] || curCmdList[0]).run(); }
      };
      draw('');
      backdrop.style.display = 'flex';
      inp.focus();
    }

    // Wire modals & global listeners
    document.getElementById('btn-cmd-k').onclick = openCmdK;
    document.getElementById('cmdk-backdrop').onclick = (e) => { if (e.target.id === 'cmdk-backdrop') e.target.style.display = 'none'; };
    document.getElementById('tok-close').onclick = () => { document.getElementById('tok-backdrop').style.display = 'none'; };
    document.getElementById('loc-close').onclick = () => { document.getElementById('loc-backdrop').style.display = 'none'; };
    document.getElementById('loc-val-tok').onclick = () => openTokenModal('input', 0, 'loc-val');
    document.getElementById('loc-name-tok').onclick = () => openTokenModal('input', 0, 'loc-name');
    document.getElementById('curl-close').onclick = () => { document.getElementById('curl-backdrop').style.display = 'none'; };
    document.getElementById('curl-apply').onclick = () => {
      const errEl = document.getElementById('curl-error');
      try {
        const step = parseCurlCommand(document.getElementById('curl-input').value);
        const ac = getActiveCase();
        if (!ac) throw new Error('Open a YAML Test Case first.');
        getCasePhaseList(ac, state.tcAddPhase).push(step);
        state.tcDirty = true;
        document.getElementById('curl-backdrop').style.display = 'none';
        render();
        showToast('Imported cURL as api.request');
      } catch (err) {
        if (errEl) { errEl.textContent = err.message; errEl.style.display = 'block'; }
      }
    };
    document.getElementById('loc-engine').onchange = (e) => {
      const eng = e.target.value;
      const isMob = eng === 'mobile';
      document.getElementById('loc-frame').disabled = isMob;
      populateLocByOptions(eng);
    };
    document.getElementById('loc-apply').onclick = () => {
      const target = state.activeParamTarget;
      if (!target) return;
      const engine = document.getElementById('loc-engine').value;
      const by = document.getElementById('loc-by').value;
      const value = document.getElementById('loc-val').value.trim();
      const name = document.getElementById('loc-name').value.trim();
      const rawFrame = document.getElementById('loc-frame').value.trim();
      const exact = document.getElementById('loc-exact').checked;
      const rawNth = document.getElementById('loc-nth').value.trim();
      const hasText = document.getElementById('loc-has-text').value.trim();
      const hasNotText = document.getElementById('loc-has-not-text').value.trim();
      const errEl = document.getElementById('loc-error');
      if (!value) {
        if (errEl) { errEl.textContent = 'Locator value is required.'; errEl.style.display = 'block'; }
        document.getElementById('loc-val').focus();
        return;
      }
      if (errEl) { errEl.style.display = 'none'; errEl.textContent = ''; }
      const activeCase = getActiveCase();
      const list = getCasePhaseList(activeCase, target.phase);
      const prev = list[target.stepIdx].with?.[target.paramKey];
      const baseObj = (typeof prev === 'object' && prev !== null) ? { ...prev } : {};
      for (const k of ['by', 'value', 'name', 'frame', 'exact', 'nth', 'hasText', 'hasNotText']) delete baseObj[k];
      const frameParts = rawFrame ? rawFrame.split(',').map(s => s.trim()).filter(Boolean) : [];
      const desc = {
        ...baseObj,
        by,
        value,
        ...(name ? { name } : {}),
        ...(engine === 'web' && frameParts.length === 1 ? { frame: frameParts[0] } : {}),
        ...(engine === 'web' && frameParts.length > 1 ? { frame: frameParts } : {}),
        ...(exact ? { exact: true } : {}),
        ...(rawNth !== '' && Number.isFinite(Number(rawNth)) ? { nth: Number(rawNth) } : {}),
        ...(hasText ? { hasText } : {}),
        ...(hasNotText ? { hasNotText } : {}),
      };
      list[target.stepIdx].with = list[target.stepIdx].with || {};
      list[target.stepIdx].with[target.paramKey] = desc;
      state.tcDirty = true;
      document.getElementById('loc-backdrop').style.display = 'none';
      render();
    };
    // Wire Run Options popover & Health pill
    const runOptsBtn = document.getElementById('btn-run-opts');
    const runOptsPop = document.getElementById('run-opts-popover');
    const closeRunOpts = () => {
      if (runOptsPop) runOptsPop.classList.remove('open');
      if (runOptsBtn) runOptsBtn.setAttribute('aria-expanded', 'false');
    };
    if (runOptsBtn && runOptsPop) {
      runOptsBtn.onclick = (e) => {
        e.stopPropagation();
        const isOpen = runOptsPop.classList.toggle('open');
        runOptsBtn.setAttribute('aria-expanded', String(isOpen));
      };
      document.addEventListener('click', (e) => {
        if (!runOptsPop.contains(e.target) && e.target !== runOptsBtn) closeRunOpts();
      });
    }
    const healthPillBtn = document.getElementById('btn-health-pill');
    if (healthPillBtn) {
      healthPillBtn.onclick = () => switchTab('dashboard').catch(e => showError(e.message));
    }

    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmdK(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (state.tab === 'testcase' && state.tcAsset) {
          e.preventDefault();
          saveTestCase().then(render).catch(err => showError(err.message));
        } else if (state.tab === 'suite' && state.suiteObj) {
          e.preventDefault();
          saveSuite().then(render).catch(err => showError(err.message));
        } else if (state.tab === 'data' && state.dataPath) {
          e.preventDefault();
          document.getElementById('btn-data-save')?.click();
        } else if (state.tab === 'config') {
          e.preventDefault();
          document.getElementById('btn-env-save')?.click();
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (state.tab === 'testcase' && state.tcAsset && !state.liveRunning) {
          e.preventDefault();
          saveTestCase().then(() => runTarget(state.tcPath)).catch(err => showError(err.message));
        } else if (state.tab === 'suite' && state.suiteObj && !state.liveRunning) {
          e.preventDefault();
          document.getElementById('btn-suite-run')?.click();
        }
      }
      if (e.key === 'Escape') {
        document.getElementById('cmdk-backdrop').style.display = 'none';
        document.getElementById('loc-backdrop').style.display = 'none';
        document.getElementById('tok-backdrop').style.display = 'none';
        document.getElementById('curl-backdrop').style.display = 'none';
        closeRunOpts();
      }
    });

    document.getElementById('theme-select').onchange = (e) => applyTheme(e.target.value);
    document.getElementById('btn-dismiss-error').onclick = clearError;
    document.querySelectorAll('[data-nav]').forEach(el => {
      const go = () => switchTab(el.getAttribute('data-nav')).catch(e => showError(e.message));
      el.onclick = go;
      el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
    document.getElementById('global-app').onchange = async (e) => {
      state.selectedApp = e.target.value;
      const appCfg = (state.meta?.apps || []).find(a => a.id === state.selectedApp);
      state.recUrl = appCfg?.baseUrl || '/';
      state.dbColumns = [];
      state.dbResult = null;
      state.dbActiveTable = '';
      updateEnvBasePill();
      await loadActions(state.selectedApp);
      if (state.tab === 'database') await loadDbTables();
      render();
    };
    document.getElementById('global-env').onchange = async (e) => {
      state.selectedEnv = e.target.value;
      updateEnvBasePill();
      await loadEnvKeys();
      render();
    };
    document.getElementById('global-browser').onchange = (e) => {
      state.browserType = e.target.value;
      showToast('Browser engine: ' + state.browserType);
    };
    document.getElementById('global-run-mode').onchange = (e) => {
      state.runMode = e.target.value;
      updateRunOptsSummary();
      showToast('Run mode: ' + state.runMode);
    };
    document.getElementById('global-trace-mode').onchange = (e) => {
      state.traceMode = e.target.value;
      updateRunOptsSummary();
      showToast('Trace mode: ' + state.traceMode);
    };
    document.getElementById('global-shot-mode').onchange = (e) => {
      state.screenshotEveryStep = e.target.value === 'every';
      showToast('Screenshots: ' + (state.screenshotEveryStep ? 'Every Step' : 'On Failure'));
    };

    bootstrap().catch(e => showError(e.message));
  `;
}
