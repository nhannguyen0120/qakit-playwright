# qakit — Hướng dẫn nhanh (Tiếng Việt · v0.2.0)

> **Nền tảng kiểm thử mã nguồn mở (Apache-2.0), local-first xây trên Playwright** — hợp nhất kiểm thử **Web UI, HTTP API và Read-Only SQL Database** với **Local Visual Studio**, **YAML đa test-case + `$data`**, **Official Allure 3 + Playwright Trace Viewer nhúng**, và **MCP Server 26 công cụ** cho AI coding agents.

[English README](../README.md) · [Quickstart 5 phút](./quickstart.md) · [Khả năng đã kiểm chứng](./verified-capabilities.md) · [Cài đặt MCP](./mcp-setup.md) · [Tham gia Beta](../BETA_TESTING.md)

---

## Điểm nổi bật mới nhất

- **Unified Abstraction & Domain Packs (`QakitPlugin` + `defineDomainPack()`):** Chuẩn hóa toàn bộ tính năng Web UI, API, DB, Mobile (`@qakit-pw/mobile`), Performance (`@qakit-pw/perf`) và Security (`@qakit-pw/security`) dưới hệ thống `CapabilityId` thống nhất. Cho phép giới hạn capability theo từng App, cấu hình `defaultWith` + **1-Click Presets** trên Studio Step Card, và kiểm tra CLI (`k6`, `nuclei`, `appium`) trong tab **Config & MCP**.
- **Unified Cross-Engine Locator Builder (Web & Mobile):** Một `LocatorBuilder` dùng chung cho cả Playwright (`role`, `label`, `testId`, `css`, `xpath`...) và Appium 2 (`accessibilityId`, `id`, `className`, `androidUiAutomator`, `iosPredicate`, `text` kèm escape XPath 1.0 an toàn), thao tác trực tiếp qua modal **Unified Locator Builder** trên Studio UI.
- **Correlated System-Wide Logging (`runId`, `layer`, `capability`):** Liên kết log và event xuyên suốt từ `@qakit-pw/core`, `@qakit-pw/studio` (Live SSE + Report badge `run:<shortId>`), `@qakit-pw/cli`, đến `@qakit-pw/mcp` (`stderr` + `redactSecrets`).
- **Local Visual Studio (`@qakit-pw/studio`):** Hệ màu Playwright Emerald (Graphite Dark & Editorial Light đạt WCAG AA), Run Options Popover, Workspace Health Strip, Quickstart 1-click, Biểu đồ Regression Trend, In-App Dialog, Live Validation Pill, phím tắt `Ctrl+S` / `Ctrl+K`, và Copy Markdown Summary.
- **An toàn DB chỉ đọc 2 lớp & MCP 26 công cụ:** Kiểm tra SQL fail-closed kết hợp transaction read-only (SQLite/PostgreSQL/MySQL), và MCP Stdio/HTTP để AI agents tự tạo test YAML + `$data` tại local ($0 token CI).

---

## Hình ảnh hướng dẫn trên Local Visual Studio

### Bộ lọc Capability & 1-Click Presets trên Test Case Editor
![qakit Studio Test Case Editor với Capability Filter và Presets](./assets/studio-testcase-unified.png)

### Unified Locator Builder (Playwright Web & Appium 2 Mobile)
![qakit Studio Unified Locator Builder](./assets/studio-locator-builder.png)

### Quản lý Target Apps, Domain Packs & External CLI Health
![qakit Studio Config & Domain Packs](./assets/studio-config-domain.png)

---

## Khởi chạy trong 60 giây

> **Yêu cầu:** Node.js `>= 22.5.0`

```bash
# Cách 1: Dùng trực tiếp qua npx (không cần clone repo)
npx qakit-pw init --dir ./my-qa --with perf,security
cd my-qa && npx qakit-pw studio

# Cài rời từng plugin khi cần:
npm i -D @qakit-pw/mobile @qakit-pw/perf @qakit-pw/security
npm i -D @qakit-pw/db-postgres @qakit-pw/db-mysql @qakit-pw/db-mssql @qakit-pw/db-oracle @qakit-pw/db-mongodb

# Cách 2: Chạy từ monorepo này (trên Windows dùng pnpm.cmd)
pnpm install
pnpm --filter @qakit-pw/core exec playwright install chromium
pnpm lint && pnpm build && pnpm test
pnpm studio
```

## Tài liệu chi tiết (Tiếng Anh chuẩn OSS)
- [docs/quickstart.md](./quickstart.md) — Chạy test đầu tiên trong 5 phút
- [docs/verified-capabilities.md](./verified-capabilities.md) — Ma trận tương thích & kiểm chứng thực tế
- [docs/mcp-setup.md](./mcp-setup.md) — Kết nối MCP với Cursor / Claude Code / Antigravity / VS Code
- [docs/ci-github-actions.md](./ci-github-actions.md) — Tích hợp GitHub Actions & parallel sharding
- [docs/migration-guide.md](./migration-guide.md) — Hướng dẫn chuyển đổi từ Katalon / Robot Framework / Playwright thuần
- [docs/troubleshooting.md](./troubleshooting.md) & [docs/faq.md](./faq.md)
