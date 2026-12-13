import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {
  type ActionContext,
  addTestsToSuiteFile,
  computeRelativeAssetPath,
  type DbAdapter,
  type LoadedQakitRuntime,
  launchPlaywrightSession,
  loadDataModule,
  type ManagedBrowserSession,
  PlaywrightApiAdapter,
  QakitLogger,
  redactSecrets,
  resolveLimits,
  resolveSafePath,
  resolveTemplateValue,
  SessionRecorder,
  saveYamlTestAssetFile,
  type UiAdapter,
  type YamlStep,
} from "@qakit-pw/core";

export interface InteractiveElementSnapshot {
  readonly tag: string;
  readonly role?: string;
  readonly name?: string;
  readonly text?: string;
  readonly testId?: string;
  readonly placeholder?: string;
  readonly inputType?: string;
  readonly recommendedLocator: Record<string, unknown>;
}

export interface SessionSnapshotResult {
  readonly sessionId: string;
  readonly url: string;
  readonly title: string;
  readonly interactiveElements: InteractiveElementSnapshot[];
  readonly ariaSnapshot?: string;
  readonly screenshotBase64?: string;
}

export interface ActiveSession {
  readonly id: string;
  readonly workerId: string;
  readonly appId: string;
  readonly baseUrl: string;
  readonly logger: QakitLogger;
  readonly recorder: SessionRecorder;
  readonly api: PlaywrightApiAdapter;
  readonly db?: DbAdapter;
  readonly data: Record<string, unknown>;
  readonly vars: Record<string, unknown>;
  readonly envVars: Record<string, string | undefined>;
  browserSession?: ManagedBrowserSession;
  ui?: UiAdapter;
}

export class McpSessionStore {
  private readonly sessions = new Map<string, ActiveSession>();
  private workerSeq = 0;

  constructor(private readonly runtime: LoadedQakitRuntime) {}

  listSessions(): Array<{
    sessionId: string;
    workerId: string;
    appId: string;
    recordedSteps: number;
    hasBrowser: boolean;
  }> {
    return Array.from(this.sessions.values()).map((s) => ({
      sessionId: s.id,
      workerId: s.workerId,
      appId: s.appId,
      recordedSteps: s.recorder.getSteps().length,
      hasBrowser: Boolean(s.ui),
    }));
  }

  async start(options: {
    appId: string;
    env?: string;
    dataFile?: string;
    launchBrowser?: boolean;
  }): Promise<{
    sessionId: string;
    workerId: string;
    appId: string;
    baseUrl: string;
    dataKeys: string[];
  }> {
    const appCfg = this.runtime.resolveAppConfig(options.appId, options.env);
    if (!appCfg) {
      const known = Object.keys(this.runtime.config.apps).join(", ");
      throw new Error(`Unknown app "${options.appId}". Known apps: ${known}.`);
    }

    const sessionId = crypto.randomUUID();
    const workerId = `mcp-worker-${++this.workerSeq}`;
    const logger = new QakitLogger("info", { workerId, sessionId, appId: options.appId });

    const data = options.dataFile
      ? await loadDataModule(this.runtime.workspaceRoot, options.dataFile)
      : {};
    const db = this.runtime.createDbAdapterForApp(options.appId, options.env);
    const api = new PlaywrightApiAdapter(appCfg.baseUrl, logger);
    const recorder = new SessionRecorder(options.appId, options.dataFile);
    const envVars = this.runtime.resolveEnvVars(options.env);

    const session: ActiveSession = {
      id: sessionId,
      workerId,
      appId: options.appId,
      baseUrl: appCfg.baseUrl,
      logger,
      recorder,
      api,
      db,
      data,
      vars: {},
      envVars,
    };

    if (options.launchBrowser) {
      try {
        await this.ensureBrowser(session);
      } catch (err) {
        await Promise.allSettled([session.api.dispose(), session.db?.close()]);
        throw err;
      }
    }

    this.sessions.set(session.id, session);
    return {
      sessionId: session.id,
      workerId: session.workerId,
      appId: session.appId,
      baseUrl: session.baseUrl,
      dataKeys: Object.keys(data),
    };
  }

  private async ensureBrowser(session: ActiveSession): Promise<UiAdapter> {
    if (session.ui) return session.ui;
    const appCfg = this.runtime.resolveAppConfig(session.appId);
    session.browserSession = await launchPlaywrightSession(session.baseUrl, {
      headed: false,
      workspaceRoot: this.runtime.workspaceRoot,
      contextConfig: appCfg?.context,
      logger: session.logger,
    });
    session.ui = session.browserSession.ui;
    return session.ui;
  }

  private getSession(sessionId: string): ActiveSession {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session "${sessionId}" not found. Hint: call "session_start" first.`);
    }
    return session;
  }

  async exec(options: {
    sessionId: string;
    actionId: string;
    params?: Record<string, unknown>;
    saveAs?: string;
    stepName?: string;
  }): Promise<{ status: "passed"; stepNumber: number; output: unknown }> {
    const session = this.getSession(options.sessionId);
    const actionDef = this.runtime.registry.resolve(session.appId, options.actionId);

    const rawParams = options.params ?? {};
    const stepIndex = session.recorder.getSteps().length;
    const rawResolved = resolveTemplateValue(
      rawParams,
      { data: session.data, vars: session.vars, env: session.envVars },
      { filePath: `mcp-session:${session.id}`, stepIndex, actionId: options.actionId },
    ) as Record<string, unknown>;
    const domainDefaults = this.runtime.registry.getDefaultWith(session.appId, options.actionId);
    const resolvedInput = domainDefaults ? { ...domainDefaults, ...rawResolved } : rawResolved;

    // Validate input before lazily launching Playwright
    const parsedInput = actionDef.inputSchema.parse(resolvedInput);

    if (
      (actionDef.id.startsWith("ui.") ||
        actionDef.id === "perf.webVitals" ||
        actionDef.capability === "ui") &&
      !session.ui
    ) {
      await this.ensureBrowser(session);
    }

    const createCtx = (): ActionContext => ({
      appId: session.appId,
      baseUrl: session.baseUrl,
      workspaceRoot: this.runtime.workspaceRoot,
      workerId: session.workerId,
      sessionId: session.id,
      logger: session.logger,
      limits: resolveLimits(this.runtime.config.limits, { origin: "mcp" }),
      get ui() {
        return session.ui;
      },
      api: session.api,
      db: session.db,
      data: session.data,
      vars: session.vars,
      invoke,
    });

    const invoke = async (
      nestedActionId: string,
      nestedRawInput: Record<string, unknown> = {},
    ): Promise<unknown> => {
      const nestedDef = this.runtime.registry.resolve(session.appId, nestedActionId);
      const nestedDefaults = this.runtime.registry.getDefaultWith(session.appId, nestedActionId);
      const mergedNested = nestedDefaults
        ? { ...nestedDefaults, ...nestedRawInput }
        : nestedRawInput;
      const nestedParsed = nestedDef.inputSchema.parse(mergedNested);
      if ((nestedDef.id.startsWith("ui.") || nestedDef.scope !== "global") && !session.ui) {
        await this.ensureBrowser(session);
      }
      return nestedDef.run(createCtx(), nestedParsed);
    };

    const output = await actionDef.run(createCtx(), parsedInput);
    if (options.saveAs) {
      session.vars[options.saveAs] = output;
    }

    // Record the original (template-preserving) params so YAML keeps $data/$vars references
    session.recorder.record({
      name: options.stepName,
      action: options.actionId,
      with: rawParams,
      saveAs: options.saveAs,
    });

    return {
      status: "passed",
      stepNumber: session.recorder.getSteps().length,
      output: redactSecrets(output),
    };
  }

  async snapshot(options: {
    sessionId: string;
    includeAriaSnapshot?: boolean;
    includeScreenshot?: boolean;
    maxElements?: number;
  }): Promise<SessionSnapshotResult> {
    const session = this.getSession(options.sessionId);
    const mobileSid = session.vars.__qakit_mobile_session_id;
    if (typeof mobileSid === "string" && mobileSid.length > 0 && !session.ui) {
      let xmlSource = "";
      try {
        const srcRes = await this.exec({ sessionId: session.id, actionId: "mobile.getPageSource" });
        xmlSource = String((srcRes.output as { xml?: string })?.xml ?? "");
      } catch {
        // Fallback when mobile.getPageSource is not registered
      }
      const elements: InteractiveElementSnapshot[] = [];
      for (const m of xmlSource.matchAll(/<([A-Za-z0-9_.-]+)\s+([^>]+)>/g)) {
        const attrs = m[2] ?? "";
        const rid = /resource-id="([^"]+)"/.exec(attrs)?.[1];
        const desc = /(?:content-desc|accessibility-id|name)="([^"]+)"/.exec(attrs)?.[1];
        const txt = /(?:text|label)="([^"]+)"/.exec(attrs)?.[1];
        if (rid || desc || txt) {
          const recommendedLocator = desc
            ? { by: "accessibilityId", value: desc }
            : rid
              ? { by: "id", value: rid }
              : { by: "text", value: txt ?? "" };
          elements.push({
            tag: m[1] ?? "element",
            ...(rid ? { testId: rid } : {}),
            ...(desc ? { role: desc } : {}),
            ...(txt ? { text: txt } : {}),
            recommendedLocator,
          });
        }
        if (elements.length >= (options.maxElements ?? 80)) break;
      }
      return {
        sessionId: session.id,
        url: `appium://session/${mobileSid}`,
        title: `Mobile Session (${mobileSid.slice(0, 8)})`,
        interactiveElements: elements,
        ...(xmlSource ? { ariaSnapshot: xmlSource.slice(0, 8000) } : {}),
      };
    }
    const ui = await this.ensureBrowser(session);
    const page = ui.page;
    const limit = Math.max(1, Math.min(200, options.maxElements ?? 80));

    const interactiveElements = (await page.evaluate((maxCount: number) => {
      const selector =
        'a[href], button, input, select, textarea, [role="button"], [role="link"], [role="textbox"], [role="checkbox"], [role="radio"], [role="combobox"], [role="tab"], [data-testid]';
      const collectNodes = (root: Document | ShadowRoot, acc: Element[]): void => {
        for (const el of Array.from(root.querySelectorAll("*"))) {
          if (el.matches(selector)) acc.push(el);
          if (el.shadowRoot) collectNodes(el.shadowRoot, acc);
          if (el.tagName === "IFRAME") {
            try {
              const doc = (el as HTMLIFrameElement).contentDocument;
              if (doc) collectNodes(doc, acc);
            } catch {
              // Cross-origin iframe ignored safely
            }
          }
        }
      };
      const nodes: Element[] = [];
      collectNodes(document, nodes);
      const results: Array<Record<string, unknown>> = [];

      for (const el of nodes) {
        if (results.length >= maxCount) break;
        const htmlEl = el as HTMLElement;
        const style = window.getComputedStyle(htmlEl);
        if (style.display === "none" || style.visibility === "hidden") continue;
        const rect = htmlEl.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;

        const tag = htmlEl.tagName.toLowerCase();
        const testId = htmlEl.getAttribute("data-testid") || undefined;
        const explicitRole = htmlEl.getAttribute("role") || undefined;
        const inputType = htmlEl.getAttribute("type") || undefined;
        const role =
          explicitRole ??
          (tag === "button" ||
          (tag === "input" && (inputType === "submit" || inputType === "button"))
            ? "button"
            : tag === "a"
              ? "link"
              : tag === "select"
                ? "combobox"
                : tag === "textarea" ||
                    (tag === "input" && inputType !== "checkbox" && inputType !== "radio")
                  ? "textbox"
                  : tag === "input" && inputType === "checkbox"
                    ? "checkbox"
                    : tag === "input" && inputType === "radio"
                      ? "radio"
                      : undefined);

        const ariaLabel = htmlEl.getAttribute("aria-label")?.trim() || undefined;
        const placeholder = htmlEl.getAttribute("placeholder")?.trim() || undefined;
        let labelText: string | undefined;
        if (htmlEl.id) {
          const lbl = document.querySelector(`label[for="${CSS.escape(htmlEl.id)}"]`);
          labelText = lbl?.textContent?.trim() || undefined;
        }
        const text =
          (htmlEl.innerText || htmlEl.textContent || "").trim().slice(0, 80) || undefined;
        const accessibleName =
          ariaLabel || labelText || (tag === "button" || tag === "a" ? text : undefined);

        let recommendedLocator: Record<string, unknown>;
        if (testId) {
          recommendedLocator = { by: "testId", value: testId };
        } else if (role && accessibleName) {
          recommendedLocator = { by: "role", value: role, name: accessibleName };
        } else if (labelText) {
          recommendedLocator = { by: "label", value: labelText };
        } else if (placeholder) {
          recommendedLocator = { by: "placeholder", value: placeholder };
        } else if (text && text.length <= 50) {
          recommendedLocator = { by: "text", value: text };
        } else if (htmlEl.id) {
          recommendedLocator = { by: "css", value: `#${htmlEl.id}` };
        } else {
          recommendedLocator = { by: "css", value: tag };
        }

        results.push({
          tag,
          ...(role ? { role } : {}),
          ...(accessibleName ? { name: accessibleName } : {}),
          ...(text ? { text } : {}),
          ...(testId ? { testId } : {}),
          ...(placeholder ? { placeholder } : {}),
          ...(inputType ? { inputType } : {}),
          recommendedLocator,
        });
      }
      return results;
    }, limit)) as unknown as InteractiveElementSnapshot[];

    let ariaSnapshot: string | undefined;
    if (options.includeAriaSnapshot) {
      ariaSnapshot = await page.locator("body").ariaSnapshot();
    }

    let screenshotBase64: string | undefined;
    if (options.includeScreenshot) {
      const buf = await page.screenshot({ type: "png" });
      screenshotBase64 = buf.toString("base64");
    }

    return {
      sessionId: session.id,
      url: page.url(),
      title: await page.title(),
      interactiveElements,
      ...(ariaSnapshot ? { ariaSnapshot } : {}),
      ...(screenshotBase64 ? { screenshotBase64 } : {}),
    };
  }

  undo(sessionId: string): { removed?: unknown; remainingSteps: number } {
    const session = this.getSession(sessionId);
    const removed = session.recorder.undoLastStep();
    return { removed: redactSecrets(removed), remainingSteps: session.recorder.getSteps().length };
  }

  reset(sessionId: string): { cleared: true; remainingSteps: 0 } {
    const session = this.getSession(sessionId);
    session.recorder.reset();
    return { cleared: true, remainingSteps: 0 };
  }

  async saveYaml(options: {
    sessionId: string;
    relativePath: string;
    name: string;
    caseName?: string;
    mode?: "replace" | "append_case";
    description?: string;
    tags?: string[];
    extractDataFile?: string;
    addToSuite?: string;
    closeSession?: boolean;
  }): Promise<{
    filePath: string;
    stepCount: number;
    yaml: string;
    extractedDataFile?: string;
    suiteUpdate?: { suitePath: string; addedCount: number; totalTests: number };
  }> {
    const session = this.getSession(options.sessionId);
    const recorded = session.recorder.getSteps();
    if (recorded.length === 0) {
      throw new Error(
        "Cannot save YAML: no verified steps have been recorded in this session yet.",
      );
    }

    let stepsToSave: YamlStep[] = recorded.map((s) => ({
      ...(s.name ? { name: s.name } : {}),
      action: s.action,
      with: { ...(s.with ?? {}) },
      ...(s.saveAs ? { saveAs: s.saveAs } : {}),
    }));

    let dataRelField: string | undefined;
    let extractedDataFile: string | undefined;
    if (options.extractDataFile) {
      if (!/\.data\.(js|ts|mjs)$/i.test(options.extractDataFile)) {
        throw new Error('extractDataFile must end with ".data.ts", ".data.js", or ".data.mjs".');
      }
      const extracted: Record<string, string> = {};
      let idx = 1;
      stepsToSave = stepsToSave.map((s) => {
        if (
          s.action === "ui.fill" &&
          typeof s.with?.value === "string" &&
          s.with.value.length > 0 &&
          !s.with.value.startsWith("$")
        ) {
          const key = `input${idx++}`;
          extracted[key] = s.with.value;
          return { ...s, with: { ...s.with, value: `$data.recorded.${key}` } };
        }
        return s;
      });
      if (Object.keys(extracted).length > 0) {
        const safeDataPath = resolveSafePath(this.runtime.workspaceRoot, options.extractDataFile);
        await fs.mkdir(path.dirname(safeDataPath), { recursive: true });
        await fs.writeFile(
          safeDataPath,
          `export default () => (${JSON.stringify({ recorded: extracted }, null, 2)});\n`,
          "utf8",
        );
        extractedDataFile = options.extractDataFile;
        dataRelField = computeRelativeAssetPath(options.relativePath, options.extractDataFile);
      }
    } else if (session.recorder.dataPath) {
      dataRelField = computeRelativeAssetPath(options.relativePath, session.recorder.dataPath);
    }

    const saved =
      options.mode === "append_case"
        ? await saveYamlTestAssetFile(this.runtime.workspaceRoot, options.relativePath, {
            mode: "append_case",
            defaultApp: session.appId,
            defaultAssetName: options.name,
            defaultDataPath: dataRelField,
            defaultTags: options.tags,
            caseToAppend: {
              name: options.caseName ?? options.name,
              description: options.description,
              ...(dataRelField ? { data: dataRelField } : {}),
              tags: options.tags,
              steps: stepsToSave,
            },
          })
        : await saveYamlTestAssetFile(this.runtime.workspaceRoot, options.relativePath, {
            mode: "replace",
            asset: {
              name: options.name,
              app: session.appId,
              ...(options.description ? { description: options.description } : {}),
              ...(dataRelField ? { data: dataRelField } : {}),
              ...(options.tags?.length ? { tags: options.tags } : {}),
              steps: stepsToSave,
            },
          });

    let suiteUpdate: { suitePath: string; addedCount: number; totalTests: number } | undefined;
    if (options.addToSuite) {
      suiteUpdate = await addTestsToSuiteFile(this.runtime.workspaceRoot, options.addToSuite, [
        saved.relativePath,
      ]);
    }

    const stepCount = stepsToSave.length;
    if (options.closeSession !== false) {
      await this.close(session.id);
    }
    return {
      filePath: saved.filePath,
      stepCount,
      yaml: saved.yaml,
      ...(extractedDataFile ? { extractedDataFile } : {}),
      ...(suiteUpdate ? { suiteUpdate } : {}),
    };
  }

  async close(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    this.sessions.delete(sessionId);
    const mobileCleanup = async () => {
      const mobileSid = session.vars.__qakit_mobile_session_id;
      if (typeof mobileSid !== "string" || !mobileSid) return;
      try {
        const closeDef = this.runtime.registry.resolve(session.appId, "mobile.closeSession");
        await closeDef.run(
          {
            appId: session.appId,
            baseUrl: session.baseUrl,
            workerId: session.workerId,
            sessionId: session.id,
            logger: session.logger,
            api: session.api,
            db: session.db,
            data: session.data,
            vars: session.vars,
            invoke: async () => undefined,
          },
          { sessionId: mobileSid },
        );
      } catch {
        // mobile plugin not registered or session already closed
      }
    };
    await Promise.allSettled([
      mobileCleanup(),
      session.api.dispose(),
      session.db?.close(),
      session.browserSession?.close(),
    ]);
  }

  async closeAll(): Promise<void> {
    const ids = Array.from(this.sessions.keys());
    for (const id of ids) {
      await this.close(id);
    }
  }
}
