#!/usr/bin/env node
import { createCliProgram } from "@qakit-pw/cli";

createCliProgram()
  .parseAsync(process.argv)
  .catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
