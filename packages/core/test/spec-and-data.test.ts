import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadWorkspaceDotEnv, parseDotEnv } from "../src/config.js";
import { loadDataModule } from "../src/data/loader.js";
import { resolveTemplateValue } from "../src/data/resolver.js";
import { parseJsonTestSuite, parseYamlTestAsset, parseYamlTestCase } from "../src/spec/parser.js";
import { expandYamlAssetToTestCases } from "../src/spec/schemas.js";

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe("YAML TestCase & JSON Suite parsers", () => {
  it("parses a valid declarative YAML test case", () => {
    const yaml = `
name: "Checkout Flow"
app: "storefront"
data: "../data/checkout.data.ts"
tags: ["smoke"]
steps:
  - action: "storefront.login"
    with:
      email: "$data.user.email"
    saveAs: "session"
`;
    const tc = parseYamlTestCase(yaml, "tests/checkout.yaml");
    expect(tc.name).toBe("Checkout Flow");
    expect(tc.app).toBe("storefront");
    expect(tc.steps).toHaveLength(1);
    expect(tc.steps[0]?.saveAs).toBe("session");
  });

  it("reports actionable errors with file path and hint on invalid YAML", () => {
    const badYaml = `
name: "Broken"
app: "storefront"
steps:
  - action: "invalidActionName"
`;
    expect(() => parseYamlTestCase(badYaml, "tests/broken.yaml")).toThrow(
      /tests\/broken\.yaml[\s\S]*Hint:/,
    );
  });

  it("parses a valid JSON test suite", () => {
    const json = JSON.stringify({
      name: "Smoke Suite",
      tests: ["tests/checkout.yaml"],
      retries: 1,
    });
    const suite = parseJsonTestSuite(json, "suites/smoke.suite.json");
    expect(suite.name).toBe("Smoke Suite");
    expect(suite.retries).toBe(1);
    expect(suite.stopOnFailure).toBe(false);
  });

  it("expands a multi-case YAML asset into multiple executable test cases inheriting app/data/tags", () => {
    const multiYaml = `
name: "Checkout Feature"
app: "storefront"
data: "../data/checkout.data.ts"
tags: ["checkout"]
cases:
  - name: "Happy Path"
    tags: ["smoke"]
    steps:
      - action: "ui.goto"
        with: { url: "/storefront" }
  - name: "Empty Cart"
    steps:
      - action: "ui.goto"
        with: { url: "/cart" }
`;
    const asset = parseYamlTestAsset(multiYaml, "tests/checkout.yaml");
    const expanded = expandYamlAssetToTestCases(asset);
    expect(expanded).toHaveLength(2);
    expect(expanded[0]?.name).toBe("Checkout Feature › Happy Path");
    expect(expanded[0]?.app).toBe("storefront");
    expect(expanded[0]?.data).toBe("../data/checkout.data.ts");
    expect(expanded[0]?.tags).toEqual(["checkout", "smoke"]);
    expect(expanded[1]?.name).toBe("Checkout Feature › Empty Cart");
  });

  it("parses .env files cleanly", () => {
    const parsed = parseDotEnv(`
# comment
BASE_URL=http://127.0.0.1:4310
API_TOKEN="sec ret"
`);
    expect(parsed).toEqual({
      BASE_URL: "http://127.0.0.1:4310",
      API_TOKEN: "sec ret",
    });
  });
});

describe("$data & $vars resolver and loader", () => {
  const loc = { filePath: "tests/checkout.yaml", stepIndex: 1, actionId: "storefront.placeOrder" };

  it("preserves primitive and object types for standalone $data/$vars references", () => {
    const resolved = resolveTemplateValue(
      {
        qty: "$data.order.quantity",
        active: "$data.order.active",
        orderId: "$vars.createdId",
        summary: "Order #$vars.createdId for $data.customer.name.",
      },
      {
        data: { order: { quantity: 3, active: true }, customer: { name: "Ada" } },
        vars: { createdId: 42 },
      },
      loc,
    );

    expect(resolved).toEqual({
      qty: 3,
      active: true,
      orderId: 42,
      summary: "Order #42 for Ada.",
    });
  });

  it("blocks prototype chain lookups like $data.toString", () => {
    expect(() =>
      resolveTemplateValue({ bad: "$data.toString" }, { data: {}, vars: {} }, loc),
    ).toThrow(/missing \$data\.toString/i);
  });

  it("fails fast with file path, step index, and missing key hint", () => {
    expect(() =>
      resolveTemplateValue(
        { email: "$data.customer.missingEmail" },
        { data: { customer: {} }, vars: {} },
        loc,
      ),
    ).toThrow(/tests\/checkout\.yaml.*step #2.*missingEmail/i);
  });

  it("loads .ts dynamic factory data modules safely inside workspace", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-data-"));
    tempDirs.push(dir);
    const dataFile = path.join(dir, "sample.data.ts");
    await fs.writeFile(
      dataFile,
      `export default async () => ({ customer: { email: "qa@example.com" }, order: { quantity: 2 } });\n`,
      "utf8",
    );

    const loaded = await loadDataModule(dir, "sample.data.ts");
    expect(loaded).toEqual({
      customer: { email: "qa@example.com" },
      order: { quantity: 2 },
    });
  });

  it("rejects path traversal in loadWorkspaceDotEnv and unescapes quoted .env values", () => {
    expect(() => loadWorkspaceDotEnv(process.cwd(), "../../etc")).toThrow(
      /invalid environment name/i,
    );
    expect(parseDotEnv('QUOTED="hello \\"world\\"\\nline2"\nSINGLE=\'"\'')).toEqual({
      QUOTED: 'hello "world"\nline2',
      SINGLE: '"',
    });
  });
});
