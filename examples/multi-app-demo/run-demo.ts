import path from "node:path";
import {
  formatConsoleReport,
  formatJunitXmlReport,
  loadQakitConfig,
  runTestSuiteFile,
} from "@qakit-pw/core";
import { startDemoServer } from "./demo-server.js";

const demoDir = path.resolve(import.meta.dirname);
const server = await startDemoServer(demoDir);

try {
  process.env.QAKIT_DEMO_URL = server.baseUrl;
  const runtime = await loadQakitConfig(path.join(demoDir, "qakit.config.ts"));
  const result = await runTestSuiteFile(runtime, path.join(demoDir, "suites/smoke.suite.json"));

  console.log(formatConsoleReport(result));
  if (process.argv.includes("--junit")) {
    console.log(`\n${formatJunitXmlReport(result)}`);
  }

  if (result.status !== "passed") {
    process.exitCode = 1;
  }
} finally {
  await server.close();
}
