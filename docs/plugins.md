# Optional Plugin Ecosystem — Mobile App, Performance, Security & Domain Packs

`qakit` keeps `@qakit-pw/core` lightweight and focused on Web UI, HTTP API, and Read-Only SQL. When your team also needs **Native Mobile App**, **Performance / Load Testing**, or **Security / DAST**, install only the optional plugin packages you need and register them via `plugins` and `domainPacks` in `qakit.config.ts`.

All plugin actions declare strict Zod schemas, `capability` tags, `riskLevel`, and 1-click `presets` — so they automatically appear in **Local Visual Studio** (Capability Filter Pills, Preset Picker, Action Catalog, and Unified Locator Builder), **CLI validation**, **Allure 3 Reports**, and **MCP `list_actions`**.

---

## Plugin Matrix

| Package | Underlying OSS Engine | Actions Provided | Built-In Safety Guardrails |
| :--- | :--- | :--- | :--- |
| **`@qakit-pw/perf`** | Playwright Timing + **Grafana k6** + **Lighthouse** | `perf.webVitals`, `perf.k6Load`, `perf.lighthouse` | Origin allowlist (`assertAllowedTargetUrl`), `redirects: 0`, VU cap (`<= 50`), duration cap (`<= 60s`) |
| **`@qakit-pw/security`** | Playwright `APIRequestContext` + **ProjectDiscovery Nuclei** | `security.auditHeaders`, `security.auditCookies`, `security.auditCors`, `security.nucleiScan` | Origin allowlist, `maxRedirects: 0`, blocks destructive tags (`dos`, `fuzz`, `intrusive`, `exploit`, `brute-force`, `rce`, `sqli`, `takeover`), blocks `-` flag injection |
| **`@qakit-pw/mobile`** | **Appium 2** (W3C WebDriver: Android `UiAutomator2` & iOS `XCUITest`) | `mobile.startSession`, `mobile.tap`, `mobile.fill`, `mobile.assertText`, `mobile.assertVisible`, `mobile.screenshot`, `mobile.closeSession` | Trusted Appium server URL allowlist, `redirect: "error"`, request timeout, parallel-safe session isolation via `ctx.vars` |

---

## Registering Plugins & Domain Packs in `qakit.config.ts`

```ts
import { defineConfig, defineDomainPack } from "@qakit-pw/core";
import { mobilePlugin } from "@qakit-pw/mobile";
import { perfPlugin } from "@qakit-pw/perf";
import { securityPlugin } from "@qakit-pw/security";

const storefrontPack = defineDomainPack({
  domain: "ecommerce-storefront",
  appId: "storefront",
  description: "Scoped capabilities, defaults, and 1-click presets for storefront QA",
  capabilities: ["ui", "api", "db", "perf", "security", "domain"],
  defaultWith: {
    "perf.k6Load": { maxP95Ms: 300, maxErrorRate: 0.01 },
  },
  presets: {
    "perf.k6Load": {
      "Storefront Health Burst": { path: "/api/health", vus: 10, durationSec: 10 },
    },
  },
});

export default defineConfig({
  apps: {
    storefront: {
      baseUrl: "http://127.0.0.1:4310",
      capabilities: ["ui", "api", "db", "perf", "security", "domain"],
    },
  },
  plugins: [
    perfPlugin({ maxVus: 25, maxDurationSec: 30 }),
    securityPlugin(),
    mobilePlugin({ serverUrl: "http://127.0.0.1:4723" }),
  ],
  domainPacks: [storefrontPack],
});
```

![Target Apps, Domain Packs and CLI Health in Studio](./assets/studio-config-domain.png)

---

## Example YAML Flows

### 1. Performance (Web Vitals + k6 Load)
```yaml
name: "Storefront Performance Gate"
app: "storefront"
steps:
  - action: "ui.goto"
    with: { url: "/" }
  - action: "perf.webVitals"
    with: { maxTtfbMs: 500, maxLoadMs: 2500 }
  - action: "perf.k6Load"
    with: { path: "/api/health", vus: 10, durationSec: 10, maxP95Ms: 250, maxErrorRate: 0.01 }
```

### 2. Security (Passive OWASP + Nuclei DAST)
```yaml
name: "Storefront Security Gate"
app: "storefront"
steps:
  - action: "security.auditHeaders"
    with: { path: "/" }
  - action: "security.auditCookies"
    with: { path: "/" }
  - action: "security.auditCors"
    with: { path: "/api/orders" }
  - action: "security.nucleiScan"
    with: { path: "/", tags: ["misconfig"], failOnSeverity: "high" }
```

### 3. Native Mobile App (Appium 2 + Unified `selector`)

`@qakit-pw/mobile` supports both the **Unified Cross-Engine `selector` (`LocatorInput`)** — configurable visually in Studio's **Unified Locator Builder (Web & Mobile)** — and legacy `{ using, value }` inputs:

```yaml
name: "Android Checkout Flow"
app: "storefront"
steps:
  - action: "mobile.startSession"
    with:
      platformName: "Android"
      deviceName: "Pixel_8_API_34"
      appPackage: "com.example.shop"
  - action: "mobile.fill"
    with:
      selector: { by: "accessibilityId", value: "email-input" }
      text: "qa@example.com"
  - action: "mobile.tap"
    with:
      selector: { by: "testId", value: "login-btn" }
  - action: "mobile.assertVisible"
    with:
      selector: { by: "text", value: "Welcome back" }
afterSteps:
  - action: "mobile.closeSession"
    with: {}
```

![Unified Locator Builder (Web and Mobile) in Studio](./assets/studio-locator-builder.png)

---

## Checking Optional External Binaries
Run `qakit doctor --config qakit.config.ts` or check **Config & MCP -> External Engine & CLI Health** (`GET /api/config` / `GET /api/health`) in Studio to see whether optional `k6`, `nuclei`, and `appium` binaries are installed on `PATH`. Missing optional binaries never fail core Web/API/DB workspaces.
