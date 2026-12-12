/**
 * Semantic HTML shell for qakit Studio:
 * - Decluttered command bar (Brand + Health pill, Cmd+K, App/Env/Browser, Run Options Popover, Theme)
 * - Grouped icon-led sidebar (crisp inline SVGs, zero emoji icons)
 * - Accessible modals (role="dialog", aria-modal="true") including In-App Prompt/Confirm Dialog
 */
export function renderStudioBody(): string {
  return `
  <header class="topbar">
    <div class="brand">
      <span class="brand-mark" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
      </span>
      <span>qakit Studio</span>
      <button id="btn-health-pill" class="health-pill" type="button" title="Workspace health status">
        <span class="status-dot" id="health-dot"></span>
        <span id="health-label">Checking...</span>
      </button>
    </div>

    <div class="toolbar">
      <button id="btn-cmd-k" type="button" title="Command Palette (Ctrl+K)">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
        <span>Jump</span>
        <span class="kbd">Ctrl K</span>
      </button>

      <div class="ctrl-group">
        <label class="ctrl-label" for="global-app">App</label>
        <select id="global-app" aria-label="Target App"></select>
      </div>

      <div class="ctrl-group">
        <label class="ctrl-label" for="global-env">Env</label>
        <select id="global-env" aria-label="Environment"><option value="">default</option></select>
        <span id="env-base-pill" class="chip" style="display:none;font-family:var(--mono);max-width:210px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="Active baseUrl"></span>
      </div>

      <div class="ctrl-group">
        <label class="ctrl-label" for="global-browser">Browser</label>
        <select id="global-browser" aria-label="Browser Engine">
          <option value="chromium">Chromium</option>
          <option value="firefox">Firefox</option>
          <option value="webkit">WebKit</option>
        </select>
      </div>

      <div class="popover-anchor">
        <button id="btn-run-opts" type="button" aria-expanded="false" aria-controls="run-opts-popover" title="Execution & Trace Options">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line><line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line><line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line><line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line></svg>
          <span id="run-opts-summary">Headless · Trace On</span>
        </button>
        <div id="run-opts-popover" class="popover-panel" role="region" aria-label="Run Options">
          <div class="popover-title">Execution Options</div>
          <div class="popover-row">
            <label for="global-run-mode">Run Mode</label>
            <select id="global-run-mode" aria-label="Run Mode">
              <option value="headless">Headless</option>
              <option value="headed">Headed</option>
              <option value="debug">Debug Slow (400ms)</option>
            </select>
          </div>
          <div class="popover-row">
            <label for="global-trace-mode">Playwright Trace</label>
            <select id="global-trace-mode" aria-label="Trace Mode">
              <option value="on">All Runs</option>
              <option value="retain-on-failure">On Failure</option>
              <option value="off">Off</option>
            </select>
          </div>
          <div class="popover-row">
            <label for="global-shot-mode">Screenshots</label>
            <select id="global-shot-mode" aria-label="Screenshot Mode">
              <option value="failure">On Failure</option>
              <option value="every">Every Step</option>
            </select>
          </div>
        </div>
      </div>

      <select id="theme-select" aria-label="Theme">
        <option value="graphite">Graphite Dark</option>
        <option value="light">Editorial Light</option>
        <option value="tokyo">Tokyo Night</option>
        <option value="dracula">Dracula</option>
      </select>
    </div>
  </header>

  <div class="error-banner" id="error-banner" role="alert">
    <span id="error-banner-text" style="white-space:pre-wrap"></span>
    <button id="btn-dismiss-error" type="button" style="padding:3px 8px;font-size:11px">Dismiss</button>
  </div>

  <div class="shell">
    <nav class="rail" aria-label="Studio Navigation">
      <div class="nav-section">Workspace</div>
      <div class="nav-item active" data-nav="dashboard" tabindex="0" role="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="9"></rect><rect x="14" y="3" width="7" height="5"></rect><rect x="14" y="12" width="7" height="9"></rect><rect x="3" y="16" width="7" height="5"></rect></svg>
        <span>Dashboard</span>
      </div>
      <div class="nav-item" data-nav="testcase" tabindex="0" role="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="9" y1="15" x2="15" y2="15"></line><line x1="9" y1="11" x2="15" y2="11"></line></svg>
        <span>Test Cases</span>
      </div>
      <div class="nav-item" data-nav="suite" tabindex="0" role="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
        <span>Test Suites</span>
      </div>
      <div class="nav-item" data-nav="data" tabindex="0" role="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>
        <span>Test Data</span>
      </div>

      <div class="nav-section">Explore</div>
      <div class="nav-item" data-nav="recording" tabindex="0" role="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><circle cx="12" cy="12" r="3" fill="currentColor"></circle></svg>
        <span>Recording</span>
      </div>
      <div class="nav-item" data-nav="database" tabindex="0" role="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path></svg>
        <span>Database</span>
      </div>

      <div class="nav-section">Insights</div>
      <div class="nav-item" data-nav="report" tabindex="0" role="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>
        <span>Reports</span>
      </div>
      <div class="nav-item" data-nav="config" tabindex="0" role="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
        <span>Config &amp; MCP</span>
      </div>
    </nav>
    <main class="content" id="view-root"></main>
  </div>

  <!-- Accessible In-App Prompt / Confirm Dialog (replaces window.prompt / window.confirm) -->
  <div class="modal-backdrop" id="dialog-backdrop" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
    <div class="modal">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <strong id="dialog-title">Confirm</strong>
        <button id="dialog-close" type="button" class="icon-btn" aria-label="Close dialog">×</button>
      </div>
      <p id="dialog-message" style="margin:0 0 12px;font-size:13px;color:var(--muted);line-height:1.5"></p>
      <div id="dialog-input-wrap" style="display:none;margin-bottom:12px">
        <input id="dialog-input" style="width:100%" autocomplete="off" />
        <div id="dialog-err" class="modal-err"></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button id="dialog-cancel" type="button">Cancel</button>
        <button id="dialog-confirm" type="button" class="primary">Confirm</button>
      </div>
    </div>
  </div>

  <!-- Smart Ctrl+K Command Palette -->
  <div class="modal-backdrop" id="cmdk-backdrop" role="dialog" aria-modal="true" aria-label="Command Palette">
    <div class="modal">
      <input id="cmdk-input" style="width:100%;margin-bottom:10px" placeholder="Jump to tab, open YAML, run suite, or toggle theme..." />
      <div id="cmdk-results" style="max-height:300px;overflow-y:auto"></div>
    </div>
  </div>

  <!-- Smart Locator Helper Modal -->
  <div class="modal-backdrop" id="loc-backdrop" role="dialog" aria-modal="true" aria-label="Unified Locator Builder">
    <div class="modal">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <strong>Unified Locator Builder (Web &amp; Mobile)</strong>
        <button id="loc-close" type="button" class="icon-btn" aria-label="Close">×</button>
      </div>
      <datalist id="aria-roles">
        <option value="button"></option><option value="link"></option><option value="textbox"></option>
        <option value="checkbox"></option><option value="radio"></option><option value="combobox"></option>
        <option value="heading"></option><option value="listitem"></option><option value="menuitem"></option>
        <option value="tab"></option><option value="dialog"></option><option value="alert"></option>
        <option value="row"></option><option value="cell"></option><option value="img"></option>
      </datalist>
      <div class="field-grid">
        <div class="field"><label for="loc-engine">target engine</label>
          <select id="loc-engine">
            <option value="web">Playwright (Web)</option>
            <option value="mobile">Appium 2 (Mobile)</option>
          </select>
        </div>
        <div class="field"><label for="loc-by">strategy (by)</label>
          <select id="loc-by"></select>
        </div>
        <div class="field"><label for="loc-val">value</label>
          <div class="input-with-btn">
            <input id="loc-val" name="loc-val" list="aria-roles" autocomplete="off" placeholder="button / Email / #submit / login-btn" />
            <button id="loc-val-tok" type="button" class="icon-btn" title="Insert variable token">{$}</button>
          </div>
        </div>
        <div class="field"><label for="loc-name">name (for role)</label>
          <div class="input-with-btn">
            <input id="loc-name" name="loc-name" autocomplete="off" placeholder="Sign In" />
            <button id="loc-name-tok" type="button" class="icon-btn" title="Insert variable token">{$}</button>
          </div>
        </div>
        <div class="field"><label for="loc-frame">frame (optional iframe, comma-separated)</label><input id="loc-frame" name="loc-frame" autocomplete="off" placeholder="#child-frame" /></div>
        <div class="field"><label for="loc-nth">nth index (optional)</label><input id="loc-nth" name="loc-nth" type="number" min="0" placeholder="0" /></div>
        <div class="field"><label for="loc-has-text">hasText filter (optional)</label><input id="loc-has-text" name="loc-has-text" autocomplete="off" placeholder="Contains text..." /></div>
        <div class="field"><label for="loc-has-not-text">hasNotText filter (optional)</label><input id="loc-has-not-text" name="loc-has-not-text" autocomplete="off" placeholder="Excludes text..." /></div>
      </div>
      <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;margin-top:8px;cursor:pointer">
        <input id="loc-exact" type="checkbox" /> Exact text/name match (<code>exact: true</code>)
      </label>
      <div id="loc-preserved-note" style="font-size:11px;color:var(--muted);margin-top:6px;display:none"></div>
      <div id="loc-error" role="alert" style="color:var(--fail);font-size:12px;margin-top:8px;display:none"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button id="loc-apply" type="button" class="primary">Apply Locator</button>
      </div>
    </div>
  </div>

  <!-- Import cURL Modal -->
  <div class="modal-backdrop" id="curl-backdrop" role="dialog" aria-modal="true" aria-label="Import cURL">
    <div class="modal">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <strong>Import cURL as <code>api.request</code> Step</strong>
        <button id="curl-close" type="button" class="icon-btn" aria-label="Close">×</button>
      </div>
      <textarea id="curl-input" style="width:100%;min-height:130px;font-family:var(--mono);font-size:12px" placeholder="curl -X POST https://api.example.com/orders -H 'Authorization: Bearer ...' -H 'Content-Type: application/json' -d '{&quot;item&quot;:&quot;sku-1&quot;}'"></textarea>
      <div id="curl-error" role="alert" style="color:var(--fail);font-size:12px;margin-top:6px;display:none"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
        <button id="curl-apply" type="button" class="primary">Import Step</button>
      </div>
    </div>
  </div>

  <!-- Smart Token Picker Modal ($data / $vars / $env) -->
  <div class="modal-backdrop" id="tok-backdrop" role="dialog" aria-modal="true" aria-label="Insert Variable Token">
    <div class="modal">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <strong>Insert Variable ($data / $vars / $env)</strong>
        <button id="tok-close" type="button" class="icon-btn" aria-label="Close">×</button>
      </div>
      <input id="tok-filter" style="width:100%;margin-bottom:8px" placeholder="Filter tokens..." />
      <div id="tok-list" style="max-height:280px;overflow-y:auto"></div>
    </div>
  </div>

  <div class="toast" id="toast" role="status" aria-live="polite"></div>
  `;
}
