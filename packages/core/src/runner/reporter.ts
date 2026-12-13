import fs from "node:fs";
import { redactSecrets } from "../security/secret-redactor.js";
import type { SuiteRunResult } from "./suite-runner.js";
import type { TestRunResult } from "./test-runner.js";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function formatConsoleReport(result: TestRunResult | SuiteRunResult): string {
  const lines: string[] = [];
  if ("results" in result) {
    lines.push(
      `Suite: ${result.name} [${result.status.toUpperCase()}] (workers=${result.workers}, ${result.passedCount} passed, ${result.failedCount} failed, ${result.durationMs}ms)`,
    );
    for (const tc of result.results) {
      lines.push(formatConsoleReport(tc));
    }
    return lines.join("\n");
  }

  lines.push(
    `  Test: ${result.name} (app=${result.app}, ${result.workerId}) [${result.status.toUpperCase()}] (${result.durationMs}ms)`,
  );
  if (result.beforeSteps && result.beforeSteps.length > 0) {
    for (const step of result.beforeSteps) {
      const icon = step.status === "passed" ? "PASS" : "FAIL";
      lines.push(`    [BEFORE ${icon}] #${step.index + 1} ${step.action} (${step.durationMs}ms)`);
      if (step.error) {
        lines.push(`      Error: ${step.error}`);
      }
    }
  }
  for (const step of result.steps) {
    const icon = step.status === "passed" ? "PASS" : "FAIL";
    lines.push(`    [${icon}] #${step.index + 1} ${step.action} (${step.durationMs}ms)`);
    if (step.error) {
      lines.push(`      Error: ${step.error}`);
    }
  }
  if (result.afterSteps && result.afterSteps.length > 0) {
    for (const step of result.afterSteps) {
      const icon = step.status === "passed" ? "PASS" : "FAIL";
      lines.push(`    [AFTER ${icon}] #${step.index + 1} ${step.action} (${step.durationMs}ms)`);
      if (step.error) {
        lines.push(`      Error: ${step.error}`);
      }
    }
  }
  if (result.artifacts?.screenshotPath) {
    lines.push(`    Screenshot: ${result.artifacts.screenshotPath}`);
  }
  if (result.artifacts?.tracePath) {
    lines.push(
      `    Trace: ${result.artifacts.tracePath} (view: npx playwright show-trace "${result.artifacts.tracePath}")`,
    );
  }
  return lines.join("\n");
}

export function formatJsonReport(result: TestRunResult | SuiteRunResult): string {
  return JSON.stringify(result, null, 2);
}

/**
 * Exports all Security findings from a test/suite run in SARIF 2.1.0 format
 * (for GitHub Code Scanning / DevSecOps CI pipelines).
 */
export function formatSarifReport(result: TestRunResult | SuiteRunResult): string {
  const tests = "results" in result ? result.results : [result];
  const rulesMap = new Map<string, { id: string; name: string; defaultSeverity: string }>();
  const results: Array<Record<string, unknown>> = [];

  const toSarifLevel = (sev: string): "error" | "warning" | "note" => {
    if (sev === "critical" || sev === "high") return "error";
    if (sev === "medium") return "warning";
    return "note";
  };

  for (const tc of tests) {
    const allSteps = [...(tc.beforeSteps ?? []), ...tc.steps, ...(tc.afterSteps ?? [])];
    for (const s of allSteps) {
      for (const f of s.report?.findings ?? []) {
        if (!rulesMap.has(f.ruleId)) {
          rulesMap.set(f.ruleId, {
            id: f.ruleId,
            name: f.title,
            defaultSeverity: toSarifLevel(f.severity),
          });
        }
        results.push({
          ruleId: f.ruleId,
          level: toSarifLevel(f.severity),
          message: {
            text: `${f.title}${f.detail ? `: ${f.detail}` : ""} (${f.target})`,
          },
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri: tc.filePath.replaceAll("\\", "/") },
              },
              logicalLocations: [
                {
                  name: `${tc.name} :: #${s.index + 1} ${s.action}`,
                  fullyQualifiedName: f.target,
                },
              ],
            },
          ],
          properties: {
            severity: f.severity,
            app: tc.app,
            action: s.action,
          },
        });
      }
    }
  }

  const sarif = redactSecrets({
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "qakit-security",
            informationUri: "https://github.com/nhannguyen0120/qakit-playwright",
            rules: Array.from(rulesMap.values()).map((r) => ({
              id: r.id,
              name: r.name,
              defaultConfiguration: { level: r.defaultSeverity },
            })),
          },
        },
        results,
      },
    ],
  });
  return JSON.stringify(sarif, null, 2);
}

export function formatJunitXmlReport(result: TestRunResult | SuiteRunResult): string {
  const tests = "results" in result ? result.results : [result];
  const suiteName = result.name;
  const failures = tests.filter((t) => t.status === "failed").length;
  const timeSec = (result.durationMs / 1000).toFixed(3);

  const testCasesXml = tests
    .map((tc) => {
      const tcTime = (tc.durationMs / 1000).toFixed(3);
      const failedStep =
        tc.beforeSteps?.find((s) => s.status === "failed") ??
        tc.steps.find((s) => s.status === "failed") ??
        tc.afterSteps?.find((s) => s.status === "failed");
      if (!failedStep) {
        return `    <testcase classname="${escapeXml(tc.app)}" name="${escapeXml(tc.name)}" time="${tcTime}" />`;
      }
      return [
        `    <testcase classname="${escapeXml(tc.app)}" name="${escapeXml(tc.name)}" time="${tcTime}">`,
        `      <failure message="${escapeXml(failedStep.error ?? "Step failed")}">${escapeXml(failedStep.error ?? "")}</failure>`,
        `    </testcase>`,
      ].join("\n");
    })
    .join("\n");

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<testsuite name="${escapeXml(suiteName)}" tests="${tests.length}" failures="${failures}" time="${timeSec}">`,
    testCasesXml,
    `  </testsuite>`.trim(),
  ].join("\n");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function readInlineScreenshotDataUri(filePath?: string): string | undefined {
  if (!filePath) return undefined;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size > 4 * 1024 * 1024) return undefined;
    const ext =
      filePath.toLowerCase().endsWith(".jpg") || filePath.toLowerCase().endsWith(".jpeg")
        ? "image/jpeg"
        : "image/png";
    const b64 = fs.readFileSync(filePath).toString("base64");
    return `data:${ext};base64,${b64}`;
  } catch {
    return undefined;
  }
}

function classifyFailureCategory(errorText: string): string {
  if (/(Timeout|waiting for locator|strict mode violation)/i.test(errorText)) {
    return "Locator & Timeout Defects";
  }
  if (/(expect|status|assert|API_ACTION_ERROR)/i.test(errorText)) {
    return "API & Assertion Defects";
  }
  if (/(VALIDATION_ERROR|CONFIG_ERROR|Missing \$)/i.test(errorText)) {
    return "Validation & Config Errors";
  }
  return "Other Product / Runtime Defects";
}

/**
 * Generates a zero-dependency, self-contained Allure-grade HTML report with 4 interactive views
 * (Overview + Donut, Suites & Cases + Evidence Drawers + base64 Screenshots, Timeline Gantt,
 * and Failure Categories) suitable for CI/CD artifacts and offline Slack/Email sharing.
 */
export function formatHtmlReport(result: TestRunResult | SuiteRunResult): string {
  const isSuite = "results" in result;
  const tests = isSuite ? result.results : [result];
  const passed = tests.filter((t) => t.status === "passed").length;
  const failed = tests.filter((t) => t.status === "failed").length;
  const nonSkipped = passed + failed;
  const passRate = nonSkipped > 0 ? Math.round((passed / nonSkipped) * 100) : 100;
  const circ = 2 * Math.PI * 52;
  const passDash = ((passRate / 100) * circ).toFixed(1);

  const appStats = new Map<string, { passed: number; failed: number; durationMs: number }>();
  for (const tc of tests) {
    const cur = appStats.get(tc.app) ?? { passed: 0, failed: 0, durationMs: 0 };
    if (tc.status === "passed") cur.passed++;
    else if (tc.status === "failed") cur.failed++;
    cur.durationMs += tc.durationMs;
    appStats.set(tc.app, cur);
  }
  const appRowsHtml = Array.from(appStats.entries())
    .map(([app, s]) => {
      const total = s.passed + s.failed;
      const rate = total > 0 ? Math.round((s.passed / total) * 100) : 0;
      return `<tr><td><code>${escapeHtml(app)}</code></td><td>${total}</td><td class="c-pass">${s.passed}</td><td class="c-fail">${s.failed}</td><td>${rate}%</td><td>${s.durationMs}ms</td></tr>`;
    })
    .join("");

  const catMap = new Map<string, Array<{ tc: TestRunResult; error: string }>>();
  for (const tc of tests) {
    if (tc.status !== "failed") continue;
    const failedStep =
      tc.beforeSteps?.find((s) => s.status === "failed") ??
      tc.steps.find((s) => s.status === "failed") ??
      tc.afterSteps?.find((s) => s.status === "failed");
    const err = failedStep?.error ?? "Test failed";
    const cat = classifyFailureCategory(err);
    const list = catMap.get(cat) ?? [];
    list.push({ tc, error: err });
    catMap.set(cat, list);
  }
  const categoriesHtml =
    catMap.size === 0
      ? `<div class="empty">No failures — 0 defect categories!</div>`
      : Array.from(catMap.entries())
          .map(
            ([cat, items]) =>
              `<div class="cat-card"><div class="cat-head"><strong>${escapeHtml(cat)}</strong><span class="badge fail">${items.length}</span></div>${items
                .map(
                  (it) =>
                    `<div class="cat-item"><div><strong>${escapeHtml(it.tc.name)}</strong> <span class="meta">${escapeHtml(it.tc.app)} · ${escapeHtml(it.tc.workerId)}</span></div><pre class="err">${escapeHtml(it.error)}</pre></div>`,
                )
                .join("")}</div>`,
          )
          .join("");

  const workerGroups = new Map<string, TestRunResult[]>();
  for (const tc of tests) {
    const arr = workerGroups.get(tc.workerId) ?? [];
    arr.push(tc);
    workerGroups.set(tc.workerId, arr);
  }
  const minStart = tests.reduce(
    (m, t) => (t.startedAt !== undefined ? Math.min(m, t.startedAt) : m),
    Number.POSITIVE_INFINITY,
  );
  const maxEnd = tests.reduce(
    (m, t) => (t.startedAt !== undefined ? Math.max(m, t.startedAt + t.durationMs) : m),
    0,
  );
  const hasRealClock = Number.isFinite(minStart) && maxEnd > minStart;
  const totalSpan = hasRealClock ? Math.max(1, maxEnd - minStart) : Math.max(1, result.durationMs);

  const ganttHtml = Array.from(workerGroups.entries())
    .map(([workerId, items]) => {
      let seqOffset = 0;
      const bars = items
        .map((tc) => {
          const startOffset =
            hasRealClock && tc.startedAt !== undefined ? tc.startedAt - minStart : seqOffset;
          seqOffset += tc.durationMs;
          const leftPct = Math.min(96, Math.max(0, (startOffset / totalSpan) * 100));
          const widthPct = Math.min(
            100 - leftPct,
            Math.max(3, (Math.max(1, tc.durationMs) / totalSpan) * 100),
          );
          return `<div class="gantt-bar ${tc.status === "passed" ? "pass" : tc.status === "skipped" ? "warn" : "fail"}" style="left:${leftPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%" title="${escapeHtml(`${tc.name} (${tc.status}, ${tc.durationMs}ms)`)}">${escapeHtml(tc.name)} (${tc.durationMs}ms)</div>`;
        })
        .join("");
      return `<div class="gantt-row"><div class="gantt-worker">${escapeHtml(workerId)}</div><div class="gantt-track">${bars}</div></div>`;
    })
    .join("");

  const renderPhaseSteps = (
    steps: TestRunResult["steps"] | undefined,
    phaseLabel: string,
    maxMs: number,
  ): string => {
    if (!steps || steps.length === 0) return "";
    return steps
      .map((s) => {
        const pct = maxMs > 0 ? Math.max(4, Math.round((s.durationMs / maxMs) * 100)) : 4;
        const badgeClass =
          s.status === "passed" ? "pass" : s.status === "skipped" ? "warn" : "fail";
        const hasInput = s.input && Object.keys(s.input).length > 0;
        const hasOutput = s.output !== undefined;
        const stepShotUri = readInlineScreenshotDataUri(s.screenshotPath);
        const detailParts: string[] = [];
        if (s.report) {
          const metricsHtml = s.report.metrics
            ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">${Object.entries(
                s.report.metrics,
              )
                .map(
                  ([k, v]) =>
                    `<span class="badge" style="background:rgba(88,166,255,.15);color:var(--accent)">${escapeHtml(k)}: ${escapeHtml(String(v))}</span>`,
                )
                .join("")}</div>`
            : "";
          const findingsHtml =
            s.report.findings && s.report.findings.length > 0
              ? `<table><thead><tr><th>Severity</th><th>Rule</th><th>Title</th><th>Target</th></tr></thead><tbody>${s.report.findings
                  .map(
                    (f) =>
                      `<tr><td><span class="badge ${f.severity === "critical" || f.severity === "high" ? "fail" : "pass"}">${escapeHtml(f.severity.toUpperCase())}</span></td><td><code>${escapeHtml(f.ruleId)}</code></td><td>${escapeHtml(f.title)}${f.detail ? ` — ${escapeHtml(f.detail)}` : ""}</td><td><code>${escapeHtml(f.target)}</code></td></tr>`,
                  )
                  .join("")}</tbody></table>`
              : "";
          detailParts.push(
            `<div class="ev-lbl">${escapeHtml(s.report.kind.toUpperCase())} Telemetry — ${escapeHtml(s.report.summary)}</div>${metricsHtml}${findingsHtml}`,
          );
        }
        if (hasInput) {
          detailParts.push(
            `<div class="ev-lbl">Input Parameters (redacted)</div><pre class="ev-pre">${escapeHtml(JSON.stringify(s.input, null, 2))}</pre>`,
          );
        }
        if (hasOutput) {
          detailParts.push(
            `<div class="ev-lbl">Output / Evidence</div><pre class="ev-pre">${escapeHtml(JSON.stringify(s.output, null, 2))}</pre>`,
          );
        }
        if (s.error) {
          detailParts.push(`<pre class="err">${escapeHtml(s.error)}</pre>`);
        }
        if (stepShotUri) {
          detailParts.push(
            `<div class="ev-lbl">Step Screenshot</div><img class="shot" src="${stepShotUri}" alt="Step screenshot" />`,
          );
        }
        return [
          `<details class="step ${badgeClass}"${s.status === "failed" ? " open" : ""}>`,
          `  <summary class="step-row">`,
          `    <span class="badge ${badgeClass}">${escapeHtml(phaseLabel ? `${phaseLabel} ` : "")}${s.status.toUpperCase()}</span>`,
          `    <span class="step-action">#${s.index + 1} ${escapeHtml(s.action)}${s.name ? ` — ${escapeHtml(s.name)}` : ""}</span>`,
          `    <span class="step-ms">${s.durationMs}ms</span>`,
          `  </summary>`,
          `  <div class="bar-track"><div class="bar-fill ${badgeClass}" style="width:${pct}%"></div></div>`,
          detailParts.length > 0 ? `  <div class="ev-box">${detailParts.join("")}</div>` : "",
          `</details>`,
        ].join("\n");
      })
      .join("\n");
  };

  const cardsHtml = tests
    .map((tc) => {
      const allSteps = [...(tc.beforeSteps ?? []), ...tc.steps, ...(tc.afterSteps ?? [])];
      const maxMs = allSteps.reduce((m, s) => Math.max(m, s.durationMs), 1);
      const artNotes: string[] = [];
      const failShotUri = readInlineScreenshotDataUri(tc.artifacts?.screenshotPath);
      if (failShotUri) {
        artNotes.push(
          `<div class="ev-lbl">Failure Screenshot Evidence</div><img class="shot" src="${failShotUri}" alt="Failure screenshot" />`,
        );
      } else if (tc.artifacts?.screenshotPath) {
        artNotes.push(
          `<div>Screenshot: <code>${escapeHtml(tc.artifacts.screenshotPath)}</code></div>`,
        );
      }
      if (tc.artifacts?.tracePath) {
        artNotes.push(
          `<div>Trace: <code>npx playwright show-trace "${escapeHtml(tc.artifacts.tracePath)}"</code></div>`,
        );
      }
      return [
        `<section class="test-card" data-status="${tc.status}">`,
        `  <header class="test-head">`,
        `    <div><strong>${escapeHtml(tc.name)}</strong> <span class="meta">${escapeHtml(tc.app)} · ${escapeHtml(tc.workerId)} · ${tc.durationMs}ms</span></div>`,
        `    <span class="badge ${tc.status === "passed" ? "pass" : tc.status === "skipped" ? "warn" : "fail"}">${tc.status.toUpperCase()}</span>`,
        `  </header>`,
        `  <div class="steps">`,
        renderPhaseSteps(tc.beforeSteps, "BEFORE", maxMs),
        renderPhaseSteps(tc.steps, "", maxMs),
        renderPhaseSteps(tc.afterSteps, "AFTER", maxMs),
        `  </div>`,
        artNotes.length > 0 ? `  <footer class="artifacts">${artNotes.join("")}</footer>` : "",
        `</section>`,
      ].join("\n");
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>qakit Allure-Style Report — ${escapeHtml(result.name)}</title>
<style>
  :root { --bg:#0d1117; --card:#161b22; --border:#30363d; --text:#e6edf3; --muted:#8b949e; --pass:#2ea043; --fail:#f85149; --accent:#58a6ff; }
  * { box-sizing:border-box; }
  body { margin:0; padding:24px; background:var(--bg); color:var(--text); font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; }
  .wrap { max-width:1120px; margin:0 auto; }
  h1 { margin:0 0 4px; font-size:22px; }
  .sub { color:var(--muted); margin-bottom:16px; font-size:13px; }
  .tabs { display:flex; gap:8px; border-bottom:1px solid var(--border); padding-bottom:10px; margin-bottom:18px; flex-wrap:wrap; }
  .tabs button { background:var(--card); color:var(--text); border:1px solid var(--border); border-radius:6px; padding:7px 14px; cursor:pointer; font-weight:600; font-size:13px; }
  .tabs button.active { background:var(--accent); border-color:var(--accent); color:#0d1117; }
  .pane { display:none; }
  .pane.active { display:block; }
  .overview-grid { display:grid; grid-template-columns:160px 1fr; gap:18px; align-items:center; background:var(--card); border:1px solid var(--border); border-radius:10px; padding:18px; margin-bottom:16px; }
  .kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:10px; }
  .kpi { background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:10px 12px; }
  .kpi .lbl { font-size:11px; color:var(--muted); text-transform:uppercase; }
  .kpi .val { font-size:20px; font-weight:700; margin-top:4px; }
  table { width:100%; border-collapse:collapse; background:var(--card); border:1px solid var(--border); border-radius:10px; overflow:hidden; }
  th, td { padding:10px 12px; border-bottom:1px solid var(--border); text-align:left; font-size:13px; }
  th { color:var(--muted); font-size:11px; text-transform:uppercase; }
  .c-pass { color:#3fb950; font-weight:600; }
  .c-fail { color:#f85149; font-weight:600; }
  .filters { display:flex; gap:8px; margin-bottom:14px; }
  .filters button { background:var(--card); color:var(--text); border:1px solid var(--border); border-radius:6px; padding:6px 12px; cursor:pointer; }
  .filters button.active { border-color:var(--accent); color:var(--accent); }
  .test-card, .cat-card { background:var(--card); border:1px solid var(--border); border-radius:10px; margin-bottom:14px; overflow:hidden; }
  .test-head, .cat-head { display:flex; justify-content:space-between; align-items:center; padding:12px 16px; border-bottom:1px solid var(--border); gap:10px; }
  .cat-item { padding:10px 16px; border-bottom:1px solid var(--border); }
  .meta { color:var(--muted); font-size:12px; margin-left:8px; }
  .steps { padding:10px 16px; display:flex; flex-direction:column; gap:8px; }
  .step { background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:8px 10px; }
  .step-row { display:flex; align-items:center; gap:8px; cursor:pointer; list-style:none; }
  .step-action { font-family:ui-monospace,SFMono-Regular,Consolas,monospace; font-size:12px; flex:1; }
  .step-ms { color:var(--muted); font-size:12px; font-family:ui-monospace,monospace; }
  .badge { font-size:11px; font-weight:600; padding:2px 8px; border-radius:999px; }
  .badge.pass { background:rgba(46,160,67,.18); color:#3fb950; }
  .badge.fail { background:rgba(248,81,73,.18); color:#f85149; }
  .bar-track { height:4px; background:#21262d; border-radius:99px; margin-top:6px; overflow:hidden; }
  .bar-fill.pass { height:100%; background:var(--pass); }
  .bar-fill.fail { height:100%; background:var(--fail); }
  .ev-box { margin-top:8px; padding-top:8px; border-top:1px dashed var(--border); }
  .ev-lbl { font-size:11px; color:var(--muted); margin:6px 0 3px; text-transform:uppercase; }
  .ev-pre { margin:0; padding:8px; background:#0b0f14; border:1px solid var(--border); border-radius:6px; font-size:12px; overflow-x:auto; }
  .err { margin:6px 0 0; padding:8px; background:rgba(248,81,73,.1); border-left:3px solid var(--fail); color:#ffa198; font-size:12px; overflow-x:auto; white-space:pre-wrap; }
  .shot { max-width:100%; border-radius:6px; border:1px solid var(--border); margin-top:4px; }
  .artifacts { padding:10px 16px; border-top:1px solid var(--border); font-size:12px; color:var(--muted); display:flex; flex-direction:column; gap:6px; }
  .gantt-row { display:grid; grid-template-columns:120px 1fr; gap:10px; align-items:center; margin-bottom:10px; }
  .gantt-worker { font-family:ui-monospace,monospace; font-size:12px; color:var(--muted); }
  .gantt-track { position:relative; height:30px; background:var(--card); border:1px solid var(--border); border-radius:6px; overflow:hidden; }
  .gantt-bar { position:absolute; top:3px; bottom:3px; border-radius:4px; padding:0 6px; font-size:11px; line-height:24px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; color:#fff; font-weight:600; }
  .gantt-bar.pass { background:var(--pass); }
  .gantt-bar.fail { background:var(--fail); }
  .empty { padding:24px; text-align:center; color:var(--muted); background:var(--card); border:1px solid var(--border); border-radius:10px; }
  code { font-family:ui-monospace,SFMono-Regular,Consolas,monospace; color:var(--accent); }
</style>
</head>
<body>
<div class="wrap">
  <h1>${escapeHtml(result.name)}</h1>
  <div class="sub">qakit Offline Allure-Style Report · ${escapeHtml(result.filePath)} · ${result.durationMs}ms</div>
  <div class="tabs">
    <button class="active" onclick="showTab('overview',this)">Overview</button>
    <button onclick="showTab('suites',this)">Suites &amp; Cases (${tests.length})</button>
    <button onclick="showTab('timeline',this)">Timeline (Gantt)</button>
    <button onclick="showTab('categories',this)">Categories (${failed})</button>
  </div>

  <div id="pane-overview" class="pane active">
    <div class="overview-grid">
      <svg width="140" height="140" viewBox="0 0 130 130">
        <circle cx="65" cy="65" r="52" fill="none" stroke="var(--fail)" stroke-width="12" opacity="0.35" />
        <circle cx="65" cy="65" r="52" fill="none" stroke="var(--pass)" stroke-width="12" stroke-dasharray="${passDash} ${circ.toFixed(1)}" transform="rotate(-90 65 65)" stroke-linecap="round" />
        <text x="65" y="64" text-anchor="middle" fill="var(--text)" font-size="22" font-weight="700">${passRate}%</text>
        <text x="65" y="82" text-anchor="middle" fill="var(--muted)" font-size="11">PASS RATE</text>
      </svg>
      <div class="kpis">
        <div class="kpi"><div class="lbl">Status</div><div class="val" style="color:${result.status === "passed" ? "#3fb950" : result.status === "skipped" ? "#d29922" : "#f85149"}">${result.status.toUpperCase()}</div></div>
        <div class="kpi"><div class="lbl">Total Cases</div><div class="val">${tests.length}</div></div>
        <div class="kpi"><div class="lbl">Passed</div><div class="val c-pass">${passed}</div></div>
        <div class="kpi"><div class="lbl">Failed</div><div class="val c-fail">${failed}</div></div>
        <div class="kpi"><div class="lbl">Duration</div><div class="val">${result.durationMs}ms</div></div>
      </div>
    </div>
    <table><thead><tr><th>App / Feature</th><th>Total</th><th>Passed</th><th>Failed</th><th>Pass Rate</th><th>Duration</th></tr></thead><tbody>${appRowsHtml}</tbody></table>
  </div>

  <div id="pane-suites" class="pane">
    <div class="filters">
      <button class="active" onclick="filterCards('all',this)">All (${tests.length})</button>
      <button onclick="filterCards('passed',this)">Passed (${passed})</button>
      <button onclick="filterCards('failed',this)">Failed (${failed})</button>
    </div>
    ${cardsHtml}
  </div>

  <div id="pane-timeline" class="pane">
    <div class="sub">Total wall-clock span: ${totalSpan}ms across ${workerGroups.size} worker(s)</div>
    ${ganttHtml}
  </div>

  <div id="pane-categories" class="pane">${categoriesHtml}</div>
</div>
<script>
function showTab(id, btn) {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.pane').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('pane-' + id).classList.add('active');
}
function filterCards(st, btn) {
  document.querySelectorAll('.filters button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.test-card').forEach(c => {
    c.style.display = (st === 'all' || c.dataset.status === st) ? '' : 'none';
  });
}
</script>
</body>
</html>`;
}
