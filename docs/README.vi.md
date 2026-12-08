# qakit — Hướng dẫn sử dụng (Tiếng Việt)

> Nền tảng **Keyword-Driven Testing** mã nguồn mở (Apache-2.0) xây trên **Playwright TypeScript** — hợp nhất kiểm thử **Web UI, HTTP API, và Read-Only DB** đa ứng dụng với **Local Visual Studio**, **Official Allure 3 Report**, **Playwright Trace Viewer nhúng trực tiếp**, và **MCP Server (Offline & Live)** cho AI Agent.

---

## 1. Cài đặt & chạy thử trong 60 giây

**Yêu cầu:** Node.js `>= 22.5.0` và `pnpm`.

```bash
# 1. Cài dependencies & trình duyệt Chromium của Playwright
pnpm install
npx playwright install chromium

# 2. Build & kiểm tra môi trường
pnpm build
node packages/cli/dist/index.js doctor --config examples/multi-app-demo/qakit.config.ts

# 3. Chạy toàn bộ unit/integration tests + demo E2E
pnpm test
pnpm --filter @qakit/example-multi-app-demo demo
```

### Khởi chạy Local Visual Studio

```bash
# Terminal 1: Khởi chạy 2 app demo (Storefront + Admin + SQLite)
pnpm --filter @qakit/example-multi-app-demo exec tsx -e "import { startDemoServer } from './demo-server.ts'; startDemoServer('.', 4310).then((s) => { console.log(s.baseUrl); setInterval(() => {}, 60000); });"

# Terminal 2: Mở qakit Studio tại http://127.0.0.1:4320
node packages/cli/dist/index.js studio --config examples/multi-app-demo/qakit.config.ts --port 4320
```

---

## 2. Các tính năng nổi bật cho anh em Tester

1. **8-Tab Local Studio trực quan:**
   - **1. Dashboard:** Theo dõi tỷ lệ Pass/Fail theo từng Suite.
   - **2. Test Case:** Quản lý theo **Cây thư mục (Folder Tree)** — tạo/đổi tên/di chuyển file & folder (tự động cập nhật đường dẫn trong `.suite.json` và `data:` để không gãy Regression Suite), chạy cả folder (`▶`), gom cả folder vào Suite (`+S`), kéo thả sắp xếp step, gợi ý biến `{$}` (`$data`/`$vars`/`$env`/`$row`) và dựng Playwright Locator (`⌖`).
   - **3. Test Suite:** Gom nhóm test theo thư mục, chạy song song nhiều workers, hỗ trợ `setup` (đăng nhập 1 lần lưu `storageState` dùng chung).
   - **4. Test Data:** Chỉnh sửa dữ liệu theo bảng trực quan + 4 theme IDE (`Midnight`, `Tokyo Night`, `Dracula`, `Clean Light`), tự động bảo vệ file `.data.ts` có code động.
   - **5. Database:** Tra cứu dữ liệu **chỉ đọc (Read-Only)** an toàn (SQLite, PostgreSQL, MySQL).
   - **6. Config & `.env`:** Quản lý biến môi trường `.env`, tạo nhanh Custom Action (`+ New Custom Action`), và copy 1-click cấu hình kết nối **MCP**.
   - **7. Recording:** Dùng **Playwright Codegen chính chủ** (chọn Chromium/Chrome/Edge/Firefox/WebKit), tự biên dịch sang YAML và tự tách dữ liệu nhập vào `$data`.
   - **8. Report:** Nhúng trực tiếp **Official Allure 3 Awesome Report** và **Playwright Trace Viewer** ngay trong Studio (xem được trace cho cả case Pass và Fail), kèm công tắc **Shots: Every Step** chụp ảnh từng bước khi cần audit chi tiết.
2. **YAML đa test case + Data-Driven (`forEach`):**
   - Một file `.yaml` chứa nhiều `cases`, dùng chung `beforeSteps` / `afterSteps` / `data`, chạy lặp theo mảng dữ liệu với `forEach: "$data.users"` (`$row.*`, `$rowIndex`).
   - Hỗ trợ autocomplete & báo lỗi ngay trong VS Code / Cursor nhờ lệnh `qakit schema`.
3. **Kết nối AI Agent từ project khác qua MCP (100% Offline/Local):**
   - Chạy qua **Stdio** (`qakit mcp --config qakit.config.ts`) hoặc **Localhost HTTP** (`qakit mcp --http --port 4330 --config qakit.config.ts`).
   - Cung cấp 21 tool đầy đủ để AI Agent từ repo khác tự thực hiện trọn vòng đời: *Đọc Requirement → Inspect DOM (`session_snapshot`) → Record (`session_exec`) → Lưu Multi-Case YAML + `$data` → Gắn vào Regression Suite → Chạy verify & xuất Allure Report*.

---

## 3. Khởi tạo dự án mới cho team bạn

```bash
node packages/cli/dist/index.js init --dir ./my-qa-tests
node packages/cli/dist/index.js doctor --config ./my-qa-tests/qakit.config.ts
node packages/cli/dist/index.js studio --config ./my-qa-tests/qakit.config.ts
```
