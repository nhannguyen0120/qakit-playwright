import { describe, expect, it } from "vitest";
import { transpilePlaywrightCodegenToYamlSteps } from "../src/codegen-parser.js";

describe("Playwright Codegen -> qakit YAML transpiler", () => {
  it("transpiles goto, getByRole, getByPlaceholder, getByLabel, locator, and expect assertions", () => {
    const code = `
import { test, expect } from '@playwright/test';

test('test', async ({ page }) => {
  await page.goto('http://127.0.0.1:4310/storefront');
  await page.getByPlaceholder('Email').fill('alice@example.com');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.getByLabel('Agree').check();
  await page.locator('#plan').selectOption('pro');
  await expect(page.getByText('Welcome alice@example.com')).toBeVisible();
  await expect(page.locator('#order-result')).toContainText('Order Created:');
});
`;
    const steps = transpilePlaywrightCodegenToYamlSteps(code, "http://127.0.0.1:4310");
    expect(steps).toEqual([
      { action: "ui.goto", with: { url: "/storefront" } },
      {
        action: "ui.fill",
        with: { selector: { by: "placeholder", value: "Email" }, value: "alice@example.com" },
      },
      {
        action: "ui.click",
        with: { selector: { by: "role", value: "button", name: "Sign In", exact: true } },
      },
      { action: "ui.check", with: { selector: { by: "label", value: "Agree" } } },
      { action: "ui.selectOption", with: { selector: "#plan", value: "pro" } },
      {
        action: "ui.assertVisible",
        with: { selector: { by: "text", value: "Welcome alice@example.com" } },
      },
      {
        action: "ui.assertText",
        with: { selector: "#order-result", expected: "Order Created:" },
      },
    ]);

    // Edge cases: port-prefix mismatch, trailing slash baseUrl, embedded .click() in fill arg, backslash unescape
    const edgeCode = `
      await page.goto('http://127.0.0.1:43100/other');
      await page.goto('http://127.0.0.1:4310/storefront?tab=1');
      await page.getByPlaceholder('Code').fill('btn.click()\\\\');
    `;
    const edgeSteps = transpilePlaywrightCodegenToYamlSteps(edgeCode, "http://127.0.0.1:4310/");
    expect(edgeSteps).toEqual([
      { action: "ui.goto", with: { url: "http://127.0.0.1:43100/other" } },
      { action: "ui.goto", with: { url: "/storefront?tab=1" } },
      {
        action: "ui.fill",
        with: { selector: { by: "placeholder", value: "Code" }, value: "btn.click()\\" },
      },
    ]);
  });
});
