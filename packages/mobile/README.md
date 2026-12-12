# `@qakit-pw/mobile`

Optional native Android & iOS testing plugin for **qakit** speaking standard **Appium 2 W3C WebDriver** protocol (`UiAutomator2` / `XCUITest`):
- `mobile.startSession` / `mobile.closeSession`
- `mobile.tap`, `mobile.fill`, `mobile.assertText`, `mobile.assertVisible`, `mobile.screenshot`
- Parallel-safe session isolation via `ctx.vars`, strict Appium server URL allowlisting, `redirect: "error"`, and zero bloat in `@qakit-pw/core`.

See [docs/plugins.md](https://github.com/nhannguyen0120/qakit-playwright/blob/main/docs/plugins.md). License: **Apache-2.0**.
