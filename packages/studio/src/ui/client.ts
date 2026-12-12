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
      state.recUrl = state.selectedApp ? '/' + state.selectedApp : '/';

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
    async function runTarget(targetPath, caseIndex, extraOpts) {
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
            if (ev === 'run-event' && data.type === 'step:end') {
              const s = data.step;
              const prefix = data.phase === 'beforeSteps' ? '[BEFORE ' : (data.phase === 'afterSteps' ? '[AFTER ' : '[');
              const capTag = (s.capability || data.capability) ? ' [' + (s.capability || data.capability) + ']' : '';
              state.liveLogs.push({
                status: s.status === 'passed' ? 'pass' : 'fail',
                text: prefix + s.status.toUpperCase() + ']' + capTag + ' ' + data.workerId + ' #' + (s.index + 1) + ' ' + s.action + ' (' + s.durationMs + 'ms)' + (s.error ? '\\n' + s.error : ''),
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

    function getActionMeta(actionId) {
      return state.actions.find(a => a.id === actionId) || null;
    }

    function getActionSchema(actionId) {
      return getActionMeta(actionId)?.jsonSchema || {};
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
        const meta = getActionMeta(step.action);
        const schema = meta?.jsonSchema || {};
        const props = schema.properties || {};
        const missing = getMissingRequiredFields(step);
        const keys = Array.from(new Set([...Object.keys(props), ...Object.keys(step.with || {})]));
        const presetEntries = Object.entries(meta?.presets || {});
        const capChip = meta?.capability ? '<span class="chip">' + escapeHtml(meta.capability) + '</span>' : '';
        const riskChip = (meta?.riskLevel && meta.riskLevel !== 'safe') ? '<span class="chip warn">' + escapeHtml(meta.riskLevel) + '</span>' : '';
        const presetBar = presetEntries.length > 0
          ? '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><span style="font-size:11px;color:var(--muted)">Presets:</span>' +
              presetEntries.map(([pName]) => '<button type="button" class="chip chip-btn" data-preset-phase="' + phase + '" data-preset-step="' + idx + '" data-preset-name="' + escapeHtml(pName) + '">' + escapeHtml(pName) + '</button>').join('') +
            '</div>'
          : '';
        let html = '<div class="step-card ' + (phase === 'afterSteps' ? 'teardown ' : '') + (missing.length ? 'invalid' : '') + '" draggable="true" data-drag-phase="' + phase + '" data-drag-idx="' + idx + '">' +
          '<div class="step-head">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
              '<span class="drag-handle" title="Drag to reorder">⋮⋮</span>' +
              '<span class="step-title">' + phaseTag + '#' + (idx + 1) + ' ' + escapeHtml(step.action) + '</span>' +
              capChip + riskChip +
              (missing.length ? '<span class="chip warn">Missing: ' + escapeHtml(missing.join(', ')) + '</span>' : '<span class="chip pass">valid</span>') +
            '</div>' +
            '<div style="display:flex;gap:4px">' +
              '<button type="button" data-phase="' + phase + '" data-dup="' + idx + '" class="icon-btn" title="Duplicate step" aria-label="Duplicate step">⧉</button>' +
              '<button type="button" data-phase="' + phase + '" data-up="' + idx + '" class="icon-btn" title="Move step up" aria-label="Move step up">↑</button>' +
              '<button type="button" data-phase="' + phase + '" data-down="' + idx + '" class="icon-btn" title="Move step down" aria-label="Move step down">↓</button>' +
              '<button type="button" class="danger icon-btn" data-phase="' + phase + '" data-del="' + idx + '" title="Delete step" aria-label="Delete step">×</button>' +
            '</div>' +
          '</div>' +
          presetBar +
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
              '<span style="display:inline-flex;align-items:center;gap:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + (collapsed ? '▸' : '▾') + ' <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;color:var(--accent)"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg> ' + escapeHtml(node.name) + '</span>' +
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
      const listHtml = renderFolderTree(state.files.tree?.tests || [], { kind: 'test', activePath: state.tcPath });

      let editorHtml = '<div class="empty-state"><h3>No Test Asset Selected</h3><p>Select a YAML file from the folder tree or create a new test asset to start authoring.</p><button id="btn-empty-new-tc" type="button" class="primary">+ Create YAML Test</button></div>';
      if (state.tcAsset) {
        const isMulti = Array.isArray(state.tcAsset.cases);
        const activeCase = getActiveCase();
        const allCaseSteps = [...(activeCase?.beforeSteps || []), ...(activeCase?.steps || []), ...(activeCase?.afterSteps || [])];
        const missingCount = allCaseSteps.reduce((acc, s) => acc + getMissingRequiredFields(s).length, 0);
        const validBadge = '<span id="tc-valid-badge" class="chip ' + (missingCount === 0 ? 'pass' : 'warn') + '">' +
          (missingCount === 0 ? ('Valid · ' + allCaseSteps.length + ' step(s)') : (missingCount + ' missing required')) +
        '</span>';

        const headerBar = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">' +
          '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' +
            '<button id="btn-mode-visual" class="' + (state.tcMode === 'visual' ? 'primary' : '') + '">Visual Builder</button>' +
            '<button id="btn-mode-yaml" class="' + (state.tcMode === 'yaml' ? 'primary' : '') + '">Raw YAML</button>' +
            validBadge +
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
            '<div id="tc-cap-pills" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">' +
              ['all', ...Array.from(new Set(state.actions.map(a => a.capability || 'utility')))].map(cap =>
                '<button type="button" class="chip chip-btn ' + (state.tcCapFilter === cap ? 'app' : '') + '" aria-pressed="' + (state.tcCapFilter === cap ? 'true' : 'false') + '" data-cap-filter="' + escapeHtml(cap) + '">' + escapeHtml(cap === 'all' ? 'All capabilities' : cap) + '</button>'
              ).join('') +
            '</div>' +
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
        if (!(await openConfirmDialog('Delete YAML Asset', 'Permanently delete "' + state.tcPath + '"?', 'Delete', true))) return;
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

      // Inline Scoped Action Suggestions & Capability Filter
      root.querySelectorAll('[data-cap-filter]').forEach(btn => {
        btn.onclick = () => {
          state.tcCapFilter = btn.getAttribute('data-cap-filter') || 'all';
          render();
        };
      });
      const sInput = document.getElementById('action-suggest-input');
      const sList = document.getElementById('action-suggest-list');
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
        });
        sList.innerHTML = matches.slice(0, 25).map(a => {
          const cap = a.capability || 'utility';
          const riskTag = (a.riskLevel && a.riskLevel !== 'safe') ? '<span class="chip warn">' + escapeHtml(a.riskLevel) + '</span>' : '';
          const title = a.label && a.label !== a.id ? (escapeHtml(a.label) + ' <span style="color:var(--muted);font-weight:400">(' + escapeHtml(a.id) + ')</span>') : escapeHtml(a.id);
          return '<div class="suggest-item" data-pick-action="' + escapeHtml(a.id) + '">' +
            '<div><div style="font-family:var(--mono);font-size:12px;font-weight:600">' + title + '</div><div style="font-size:11px;color:var(--muted)">' + escapeHtml(a.description) + '</div></div>' +
            '<div style="display:flex;gap:4px;align-items:center">' + riskTag + '<span class="chip">' + escapeHtml(cap) + '</span><span class="chip ' + (a.scope !== 'global' ? 'app' : '') + '">' + escapeHtml(a.scope) + '</span></div>' +
          '</div>';
        }).join('') || '<div style="padding:10px;font-size:12px;color:var(--muted)">No matching actions</div>';
        sList.style.display = 'block';
        sList.querySelectorAll('[data-pick-action]').forEach(item => {
          item.onmousedown = (e) => {
            e.preventDefault();
            const aid = item.getAttribute('data-pick-action');
            const meta = getActionMeta(aid);
            const initialWith = meta?.defaultWith ? JSON.parse(JSON.stringify(meta.defaultWith)) : {};
            const target = getCasePhaseList(activeCase, state.tcAddPhase);
            target.push({ action: aid, with: initialWith });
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
      const refreshValidationPill = () => {
        const badge = document.getElementById('tc-valid-badge');
        if (!badge || !activeCase) return;
        const allS = [...(activeCase.beforeSteps || []), ...(activeCase.steps || []), ...(activeCase.afterSteps || [])];
        const miss = allS.reduce((acc, s) => acc + getMissingRequiredFields(s).length, 0);
        badge.className = 'chip ' + (miss === 0 ? 'pass' : 'warn');
        badge.textContent = miss === 0 ? ('Valid · ' + allS.length + ' step(s)') : (miss + ' missing required');
      };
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
          refreshValidationPill();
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
      const activeCase = getActiveCase();
      const step = activeCase ? getCasePhaseList(activeCase, phase)[stepIdx] : null;
      const existing = step?.with?.[paramKey];
      const mobileStrats = ['accessibilityId', 'id', 'className', 'androidUiAutomator', 'iosPredicate'];
      const isMob = Boolean(step?.action?.startsWith('mobile.')) || (typeof existing === 'object' && existing !== null && mobileStrats.includes(existing.by));
      document.getElementById('loc-engine').value = isMob ? 'mobile' : 'web';
      document.getElementById('loc-by').value = (typeof existing === 'object' && existing?.by) ? existing.by : (isMob ? 'accessibilityId' : 'role');
      document.getElementById('loc-val').value = (typeof existing === 'object' && existing?.value) ? existing.value : (typeof existing === 'string' ? existing : '');
      document.getElementById('loc-name').value = (typeof existing === 'object' && existing?.name) ? existing.name : '';
      document.getElementById('loc-frame').value = (typeof existing === 'object' && existing?.frame) ? existing.frame : '';
      document.getElementById('loc-frame').disabled = isMob;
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
              '<strong style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-family:var(--mono);color:var(--accent)"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>' + escapeHtml(dir) + ' (' + items.length + ')</strong>' +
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
            '<div class="field"><label for="su-run-tags">run tag filter (optional)</label><input id="su-run-tags" name="su-run-tags" autocomplete="off" placeholder="smoke, regression…" value="' + escapeHtml(state.suiteRunTags || '') + '" /></div>' +
            '<div class="field"><label for="su-run-shard">shard (optional, e.g. 1/2)</label><input id="su-run-shard" name="su-run-shard" autocomplete="off" placeholder="1/2…" value="' + escapeHtml(state.suiteRunShard || '') + '" /></div>' +
          '</div><label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:13px"><input id="su-stop" type="checkbox"' + (s.stopOnFailure ? ' checked' : '') + ' /> stopOnFailure</label></div>' +
          '<div class="card"><strong style="display:block;margin-bottom:8px">Included YAML Test Assets (Grouped by Folder)</strong>' + (checkboxes || '<p style="color:var(--muted);font-size:12px">No YAML files.</p>') + '</div>';
      }

      root.innerHTML = '<div class="split">' +
        '<div class="list-pane"><div class="pane-head"><span>Test Suites</span><div style="display:flex;gap:4px"><button id="btn-suite-folder" style="padding:3px 6px;font-size:11px">+ Folder</button><button id="btn-suite-new" style="padding:3px 8px;font-size:11px">+ Suite</button></div></div>' +
        '<div class="scroll" style="padding:10px">' + listHtml + '</div></div>' +
        '<div class="scroll">' + bodyHtml + '</div></div>';

      const createNewSuite = async (dirPrefix) => {
        const p = await openPromptDialog('New Test Suite', 'Enter the suite path (must end with .suite.json):', (dirPrefix || 'suites') + '/regression.suite.json', 'suites/regression.suite.json');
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
      document.getElementById('su-run-tags').oninput = (e) => { state.suiteRunTags = e.target.value; };
      document.getElementById('su-run-shard').oninput = (e) => { state.suiteRunShard = e.target.value; };
      document.getElementById('su-stop').onchange = (e) => { state.suiteObj.stopOnFailure = e.target.checked; };
      document.getElementById('btn-suite-save').onclick = () => saveSuite().catch(e => showError(e.message));
      document.getElementById('btn-suite-run').onclick = async () => {
        try {
          await saveSuite();
          const tags = (state.suiteRunTags || '').split(',').map(x => x.trim()).filter(Boolean);
          const shard = (state.suiteRunShard || '').trim() || undefined;
          await runTarget(state.suitePath, undefined, { ...(tags.length ? { tags } : {}), ...(shard ? { shard } : {}) });
        } catch (e) { showError(e.message); }
      };
      document.getElementById('btn-suite-del').onclick = async () => {
        if (!(await openConfirmDialog('Delete Test Suite', 'Permanently delete "' + state.suitePath + '"?', 'Delete', true))) return;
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
            render();
          };
        }
        root.querySelectorAll('[data-add-field]').forEach(btn => {
          btn.onclick = async () => {
            const g = btn.getAttribute('data-add-field');
            const f = await openPromptDialog('Add Field', 'Enter a field name inside $data.' + g + ':', 'key', 'email');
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
        if (!(await openConfirmDialog('Delete Data File', 'Permanently delete "' + state.dataPath + '"?', 'Delete', true))) return;
        await api('/api/data?path=' + encodeURIComponent(state.dataPath), { method: 'DELETE' });
        state.dataPath = ''; await refreshFiles(); render();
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
      state.dbTables = res.tables || [];
      state.dbDialect = res.dialect || 'sqlite';
      if (!state.dbSql && state.dbTables[0]) {
        state.dbSql = buildTablePreviewQuery(state.dbTables[0], state.dbDialect);
      }
    }

    function renderDatabaseTab(root) {
      const tableList = state.dbTables.map(t =>
        '<button type="button" class="list-item" style="width:100%;text-align:left" data-db-table="' + escapeHtml(t) + '"><span style="font-family:var(--mono)">' + escapeHtml(t) + '</span><span class="chip">' + escapeHtml(state.dbDialect || 'table') + '</span></button>'
      ).join('');

      let schemaHtml = '';
      if (state.dbColumns && state.dbColumns.length > 0) {
        schemaHtml = '<div class="card"><strong>Columns (' + escapeHtml(state.dbActiveTable || '') + ')</strong><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' +
          state.dbColumns.map(c => '<span class="chip">' + escapeHtml(c.name) + ': ' + escapeHtml(c.type) + '</span>').join('') +
        '</div></div>';
      }

      let resultHtml = '<p style="color:var(--muted);font-size:13px">Run a read-only query to inspect test data.</p>';
      if (state.dbResult) {
        const cols = state.dbResult.columns || [];
        const rows = state.dbResult.rows || [];
        const truncNote = state.dbResult.truncated
          ? ' <span class="chip warn">Truncated at 200 of <span class="num">' + escapeHtml(state.dbResult.totalRows) + '</span> rows</span>'
          : '';
        resultHtml = '<div role="status" aria-live="polite" style="font-size:12px;color:var(--muted);margin-bottom:8px">Returned <span class="num">' + escapeHtml(rows.length) + '</span> row(s)' + truncNote + '</div>' +
          '<div style="overflow-x:auto"><table><thead><tr>' + cols.map(c => '<th>' + escapeHtml(c) + '</th>').join('') + '</tr></thead><tbody>' +
          rows.map(r => '<tr>' + cols.map(c => '<td style="font-family:var(--mono)">' + escapeHtml(typeof r[c] === 'object' && r[c] !== null ? JSON.stringify(r[c]) : r[c]) + '</td>').join('') + '</tr>').join('') +
          '</tbody></table></div>';
      }

      root.innerHTML = '<div class="split">' +
        '<div class="list-pane"><div class="pane-head"><span>Tables (' + escapeHtml(state.selectedApp) + ')</span><span class="chip pass">' + escapeHtml((state.dbDialect || 'ro').toUpperCase()) + '</span></div>' +
        '<div class="scroll" style="padding:10px">' + (tableList || '<div style="font-size:12px;color:var(--muted)">No tables</div>') + '</div></div>' +
        '<div class="scroll">' +
          '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><strong>Read-Only Query (' + escapeHtml(state.dbDialect || 'sql') + ')</strong><button id="btn-db-run" type="button" class="primary">Run Query</button></div><label for="db-sql-input" style="display:block;font-size:11px;color:var(--muted);margin-bottom:4px">SQL / MongoDB Query</label><textarea id="db-sql-input" name="db-sql-input" spellcheck="false" class="code-area" style="min-height:95px"></textarea><div class="field" style="margin-top:8px"><label for="db-params-input">JSON params (optional array, e.g. ["order-1"])</label><input id="db-params-input" name="db-params-input" spellcheck="false" autocomplete="off" placeholder="[…] " value="' + escapeHtml(state.dbParamsRaw || '') + '" /></div></div>' +
          schemaHtml +
          '<div class="card">' + resultHtml + '</div>' +
        '</div></div>';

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
          state.dbResult = await api('/api/db/query', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ appId: state.selectedApp, sql: state.dbSql, params }) });
          render();
        } catch (e) { showError(e.message); }
      };
      document.getElementById('btn-db-run').onclick = runQuery;
      root.querySelectorAll('[data-db-table]').forEach(el => {
        el.onclick = async () => {
          const tbl = el.getAttribute('data-db-table');
          state.dbActiveTable = tbl;
          state.dbSql = buildTablePreviewQuery(tbl, state.dbDialect);
          try {
            const colRes = await api('/api/db/columns?app=' + encodeURIComponent(state.selectedApp) + '&table=' + encodeURIComponent(tbl));
            state.dbColumns = colRes.columns || [];
          } catch { state.dbColumns = []; }
          await runQuery();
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
        '<div class="card"><strong>Target Apps &amp; Domain Packs</strong><table style="margin-top:8px"><thead><tr><th>App ID</th><th>Base URL</th><th>Capabilities</th><th>Domain Packs</th><th>DB</th><th>Actions</th></tr></thead><tbody>' +
          c.apps.map(a => '<tr><td style="font-family:var(--mono)">' + escapeHtml(a.id) + '</td><td style="font-family:var(--mono)">' + escapeHtml(a.baseUrl) + '</td><td>' + escapeHtml(a.capabilities ? a.capabilities.join(', ') : 'all') + '</td><td>' + ((a.domainPacks || []).length ? a.domainPacks.map(p => '<span class="chip app" title="' + escapeHtml(p.description || '') + '">' + escapeHtml(p.domain) + ' (' + p.presetCount + ' presets)</span>').join(' ') : '<span style="color:var(--muted)">none</span>') + '</td><td>' + escapeHtml(a.db ? a.db.type + ' (' + a.db.path + ')' : (a.dbType || 'none')) + '</td><td class="num">' + escapeHtml(a.actionCount) + '</td></tr>').join('') +
        '</tbody></table></div>' +
        '<div class="card"><strong>External Engine &amp; CLI Health</strong><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">' +
          ['k6', 'nuclei', 'appium'].map(tool => {
            const ok = Boolean(c.plugins?.[tool]);
            return '<span class="chip ' + (ok ? 'pass' : '') + '">' + escapeHtml(tool) + ': ' + (ok ? 'available' : 'not installed') + '</span>';
          }).join('') +
        '</div></div>' +
        '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap">' +
            '<strong>Registered Action Catalog (' + escapeHtml(c.actions.length) + ')</strong>' +
            '<div style="display:flex;gap:6px"><button id="btn-scaffold-action">+ New Custom Action</button><input id="cfg-act-filter" name="cfg-act-filter" aria-label="Filter registered actions" autocomplete="off" placeholder="Filter actions…" value="' + escapeHtml(state.configActionFilter) + '" /></div>' +
          '</div>' +
          '<div style="max-height:240px;overflow-y:auto"><table><thead><tr><th>Action ID</th><th>Capability</th><th>Scope</th><th>Risk</th><th>Description</th></tr></thead><tbody>' +
            filteredActions.map(a => '<tr><td style="font-family:var(--mono)">' + escapeHtml(a.id) + '</td><td><span class="chip">' + escapeHtml(a.capability || 'utility') + '</span></td><td><span class="chip ' + (a.scope !== 'global' ? 'app' : '') + '">' + escapeHtml(a.scope) + '</span></td><td>' + escapeHtml(a.riskLevel || 'safe') + '</td><td>' + escapeHtml(a.description) + '</td></tr>').join('') +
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
        const rel = await openPromptDialog('Save Recorded YAML', 'Save recorded steps as a YAML test asset:', 'tests/recorded-flow.yaml', 'tests/recorded-flow.yaml');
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
              '<a href="/api/reports/html?id=' + encodeURIComponent(selected.id) + '" class="chip chip-btn" style="text-decoration:none;padding:5px 9px;font-size:12px;color:var(--text)">Export Offline HTML</a>' +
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
              '<button id="btn-copy-md-summary" type="button" class="icon-btn">Copy Markdown Summary</button>' +
              '<button id="btn-open-allure" class="primary icon-btn">Open Official Allure Report</button>' +
              '<a href="/api/reports/html?id=' + encodeURIComponent(selected.id) + '" class="chip chip-btn" style="text-decoration:none;padding:5px 9px;font-size:12px;color:var(--text)">Export Offline HTML</a>' +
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
                  return '<button type="button" class="trend-bar ' + (r.status === 'passed' ? 'pass' : 'fail') + '" style="height:' + h + '%;border:0;padding:0;cursor:pointer" title="' + escapeHtml(r.name + ' (' + r.status + ', ' + r.durationMs + 'ms)') + '" aria-label="Open report ' + escapeHtml(r.name) + '" data-open-rep="' + escapeHtml(r.id) + '"></button>';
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

          let reportHtml = '';
          if (s.report) {
            const mPills = s.report.metrics
              ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">' +
                  Object.entries(s.report.metrics).map(([k, v]) => '<span class="chip app num">' + escapeHtml(k) + ': ' + escapeHtml(String(v)) + '</span>').join('') +
                '</div>'
              : '';
            const fRows = (s.report.findings && s.report.findings.length > 0)
              ? '<table style="margin-top:6px"><thead><tr><th>Severity</th><th>Rule</th><th>Title</th><th>Target</th></tr></thead><tbody>' +
                  s.report.findings.map(f => '<tr><td><span class="chip ' + (f.severity === 'critical' || f.severity === 'high' ? 'fail' : 'warn') + '">' + escapeHtml(f.severity.toUpperCase()) + '</span></td><td style="font-family:var(--mono)">' + escapeHtml(f.ruleId) + '</td><td>' + escapeHtml(f.title) + '</td><td style="font-family:var(--mono)">' + escapeHtml(f.target) + '</td></tr>').join('') +
                '</tbody></table>'
              : '';
            reportHtml = '<div style="margin-bottom:8px;padding:8px;border:1px solid var(--border);border-radius:6px"><div style="font-weight:600;font-size:12px">' + escapeHtml(s.report.kind.toUpperCase()) + ' — ' + escapeHtml(s.report.summary) + '</div>' + mPills + fRows + '</div>';
          }

          let evidenceHtml = '';
          if (isOpen) {
            evidenceHtml = '<div class="evidence-drawer">' +
              reportHtml +
              (hasInput ? '<div style="color:var(--muted)">Input Parameters (redacted):</div><pre class="evidence-pre">' + escapeHtml(JSON.stringify(s.input, null, 2)) + '</pre>' : '') +
              (hasOutput ? '<div style="color:var(--muted);margin-top:6px">Output / Evidence:</div><pre class="evidence-pre">' + escapeHtml(JSON.stringify(s.output, null, 2)) + '</pre>' : '') +
              (stepShotRel ? '<div style="color:var(--muted);margin-top:6px">Step Screenshot:</div><a href="/api/artifact?path=' + encodeURIComponent(stepShotRel) + '" target="_blank" rel="noopener"><img src="/api/artifact?path=' + encodeURIComponent(stepShotRel) + '" width="480" height="270" loading="lazy" style="max-width:100%;height:auto;max-height:260px;border-radius:6px;border:1px solid var(--border);margin-top:4px" alt="Step screenshot" /></a>' : '') +
              (s.error ? '<div style="color:var(--fail);margin-top:6px">Error' + (s.errorCode ? ' [' + escapeHtml(s.errorCode) + ']' : '') + ':</div><pre class="evidence-pre" style="border-color:var(--fail);color:var(--fail)">' + escapeHtml(s.error) + '</pre>' : '') +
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
              '<a href="/api/artifact?path=' + encodeURIComponent(rel) + '" target="_blank" rel="noopener"><img src="/api/artifact?path=' + encodeURIComponent(rel) + '" width="480" height="270" loading="lazy" style="max-width:100%;height:auto;border-radius:6px;border:1px solid var(--border)" alt="Failure screenshot" /></a></div>';
          }
          const runBadge = tc.runId ? ' <span class="chip" title="Run Correlation ID">run:' + escapeHtml(tc.runId.slice(0, 8)) + '</span>' : '';
          return '<div class="card">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px">' +
              '<div><strong>' + escapeHtml(tc.name) + '</strong> <span class="chip num">' + escapeHtml(tc.app) + ' · ' + escapeHtml(tc.workerId) + ' · ' + escapeHtml(tc.durationMs) + 'ms</span>' + runBadge + '</div>' +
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
    document.getElementById('loc-engine').onchange = (e) => {
      const isMob = e.target.value === 'mobile';
      document.getElementById('loc-frame').disabled = isMob;
      if (isMob) document.getElementById('loc-by').value = 'accessibilityId';
      else document.getElementById('loc-by').value = 'role';
    };
    document.getElementById('loc-apply').onclick = () => {
      const target = state.activeParamTarget;
      if (!target) return;
      const engine = document.getElementById('loc-engine').value;
      const by = document.getElementById('loc-by').value;
      const value = document.getElementById('loc-val').value.trim();
      const name = document.getElementById('loc-name').value.trim();
      const frame = document.getElementById('loc-frame').value.trim();
      const errEl = document.getElementById('loc-error');
      if (!value) {
        if (errEl) { errEl.textContent = 'Locator value is required.'; errEl.style.display = 'block'; }
        document.getElementById('loc-val').focus();
        return;
      }
      if (errEl) { errEl.style.display = 'none'; errEl.textContent = ''; }
      const desc = { by, value, ...(name ? { name } : {}), ...(engine === 'web' && frame ? { frame } : {}) };
      const activeCase = getActiveCase();
      const list = getCasePhaseList(activeCase, target.phase);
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
          saveSuite().catch(err => showError(err.message));
        }
      }
      if (e.key === 'Escape') {
        document.getElementById('cmdk-backdrop').style.display = 'none';
        document.getElementById('loc-backdrop').style.display = 'none';
        document.getElementById('tok-backdrop').style.display = 'none';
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
