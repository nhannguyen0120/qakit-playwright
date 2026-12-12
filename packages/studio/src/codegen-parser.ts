import type { LocatorDescriptor, LocatorInput } from "@qakit-pw/core";

export interface TranspiledYamlStep {
  readonly action: string;
  readonly with: Record<string, unknown>;
}

/**
 * Single-pass JS string literal unescaper supporting \\, \', \", \n, \r, \t.
 */
function unquote(raw: string): string {
  const trimmed = raw.trim();
  const quote = trimmed[0];
  if ((quote !== "'" && quote !== '"') || trimmed[trimmed.length - 1] !== quote) {
    return trimmed;
  }
  const inner = trimmed.slice(1, -1);
  let out = "";
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i]!;
    if (ch === "\\" && i + 1 < inner.length) {
      const next = inner[++i]!;
      if (next === "n") out += "\n";
      else if (next === "r") out += "\r";
      else if (next === "t") out += "\t";
      else out += next;
    } else {
      out += ch;
    }
  }
  return out;
}

function parseLocatorExpr(expr: string): LocatorInput | undefined {
  const trimmed = expr.trim();

  const roleMatch = /^page\.getByRole\(\s*(['"])([^'"]+)\1(?:\s*,\s*\{([^}]*)\})?\s*\)$/.exec(
    trimmed,
  );
  if (roleMatch) {
    const role = roleMatch[2]!;
    const opts = roleMatch[3] ?? "";
    const nameMatch = /name\s*:\s*(['"])((?:\\.|[^\\])*?)\1/.exec(opts);
    const exactMatch = /exact\s*:\s*(true|false)/.exec(opts);
    const desc: LocatorDescriptor = {
      by: "role",
      value: role,
      ...(nameMatch ? { name: unquote(`${nameMatch[1]}${nameMatch[2]}${nameMatch[1]}`) } : {}),
      ...(exactMatch ? { exact: exactMatch[1] === "true" } : {}),
    };
    return desc;
  }

  const byMap: Record<string, LocatorDescriptor["by"]> = {
    getByLabel: "label",
    getByPlaceholder: "placeholder",
    getByText: "text",
    getByAltText: "altText",
    getByTitle: "title",
    getByTestId: "testId",
  };
  const byMatch =
    /^page\.(getByLabel|getByPlaceholder|getByText|getByAltText|getByTitle|getByTestId)\(\s*(['"])((?:\\.|[^\\])*?)\2(?:\s*,\s*\{([^}]*)\})?\s*\)$/.exec(
      trimmed,
    );
  if (byMatch) {
    const by = byMap[byMatch[1]!]!;
    const value = unquote(`${byMatch[2]}${byMatch[3]}${byMatch[2]}`);
    const opts = byMatch[4] ?? "";
    const exactMatch = /exact\s*:\s*(true|false)/.exec(opts);
    return {
      by,
      value,
      ...(exactMatch ? { exact: exactMatch[1] === "true" } : {}),
    };
  }

  const locMatch = /^page\.locator\(\s*(['"])((?:\\.|[^\\])*?)\1\s*\)$/.exec(trimmed);
  if (locMatch) {
    return unquote(`${locMatch[1]}${locMatch[2]}${locMatch[1]}`);
  }

  return undefined;
}

/**
 * Splits `page.<locatorExpr>.<method>(<args>)` at the balanced end of `<locatorExpr>`
 * so strings inside `<args>` containing `.click()` never confuse parsing.
 */
function splitLocatorMethodCall(
  stmt: string,
): { locatorExpr: string; method: string; argRaw: string } | undefined {
  if (!stmt.startsWith("page.")) return undefined;
  const openIdx = stmt.indexOf("(");
  if (openIdx === -1) return undefined;

  let depth = 0;
  let inQuote: string | null = null;
  let closeIdx = -1;
  for (let i = openIdx; i < stmt.length; i++) {
    const ch = stmt[i]!;
    if (inQuote) {
      if (ch === "\\") {
        i++;
      } else if (ch === inQuote) {
        inQuote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      inQuote = ch;
    } else if (ch === "(") {
      depth++;
    } else if (ch === ")") {
      depth--;
      if (depth === 0) {
        closeIdx = i;
        break;
      }
    }
  }
  if (closeIdx === -1 || stmt[closeIdx + 1] !== ".") return undefined;

  const locatorExpr = stmt.slice(0, closeIdx + 1);
  const rest = stmt.slice(closeIdx + 2);
  const methodMatch =
    /^(click|dblclick|hover|fill|press|check|uncheck|selectOption)\(([\s\S]*)\)$/.exec(rest);
  if (!methodMatch) return undefined;

  return {
    locatorExpr,
    method: methodMatch[1]!,
    argRaw: methodMatch[2]!.trim(),
  };
}

function stripBaseOrigin(targetUrl: string, baseUrl?: string): string {
  if (!baseUrl) return targetUrl;
  try {
    const parsedTarget = new URL(targetUrl);
    const parsedBase = new URL(baseUrl);
    if (parsedTarget.origin === parsedBase.origin) {
      return `${parsedTarget.pathname}${parsedTarget.search}${parsedTarget.hash}` || "/";
    }
  } catch {
    // Keep original URL if non-standard
  }
  return targetUrl;
}

/**
 * Transpiles genuine Playwright Codegen (`playwright codegen --target=javascript`)
 * output into declarative `qakit` YAML steps using `LocatorBuilder` descriptors.
 */
export function transpilePlaywrightCodegenToYamlSteps(
  code: string,
  baseUrl?: string,
): TranspiledYamlStep[] {
  const steps: TranspiledYamlStep[] = [];
  const lines = code.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim().replace(/;$/, "");
    if (!line.startsWith("await ")) continue;
    const stmt = line.slice("await ".length).trim();

    const gotoMatch = /^page\.goto\(\s*(['"])((?:\\.|[^\\])*?)\1/.exec(stmt);
    if (gotoMatch) {
      const rawUrl = unquote(`${gotoMatch[1]}${gotoMatch[2]}${gotoMatch[1]}`);
      steps.push({ action: "ui.goto", with: { url: stripBaseOrigin(rawUrl, baseUrl) } });
      continue;
    }

    const visibleMatch = /^expect\((.+)\)\.toBeVisible\(\s*\)$/.exec(stmt);
    if (visibleMatch) {
      const selector = parseLocatorExpr(visibleMatch[1]!);
      if (selector) steps.push({ action: "ui.assertVisible", with: { selector } });
      continue;
    }

    const textMatch =
      /^expect\((.+)\)\.(toContainText|toHaveText)\(\s*(['"])((?:\\.|[^\\])*?)\3\s*\)$/.exec(stmt);
    if (textMatch) {
      const selector = parseLocatorExpr(textMatch[1]!);
      const expected = unquote(`${textMatch[3]}${textMatch[4]}${textMatch[3]}`);
      if (selector) {
        steps.push({
          action: "ui.assertText",
          with: { selector, expected, ...(textMatch[2] === "toHaveText" ? { exact: true } : {}) },
        });
      }
      continue;
    }

    const valMatch = /^expect\((.+)\)\.toHaveValue\(\s*(['"])((?:\\.|[^\\])*?)\2\s*\)$/.exec(stmt);
    if (valMatch) {
      const selector = parseLocatorExpr(valMatch[1]!);
      const expected = unquote(`${valMatch[2]}${valMatch[3]}${valMatch[2]}`);
      if (selector) steps.push({ action: "ui.assertValue", with: { selector, expected } });
      continue;
    }

    const split = splitLocatorMethodCall(stmt);
    if (!split) continue;

    const selector = parseLocatorExpr(split.locatorExpr);
    if (!selector) continue;

    if (
      split.method === "click" ||
      split.method === "dblclick" ||
      split.method === "hover" ||
      split.method === "check" ||
      split.method === "uncheck"
    ) {
      steps.push({ action: `ui.${split.method}`, with: { selector } });
    } else if (split.method === "fill") {
      steps.push({ action: "ui.fill", with: { selector, value: unquote(split.argRaw) } });
    } else if (split.method === "press") {
      steps.push({ action: "ui.press", with: { selector, key: unquote(split.argRaw) } });
    } else if (split.method === "selectOption") {
      steps.push({ action: "ui.selectOption", with: { selector, value: unquote(split.argRaw) } });
    }
  }

  return steps;
}
