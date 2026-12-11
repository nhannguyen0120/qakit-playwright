import { renderStudioClientScript } from "./ui/client.js";
import { renderStudioBody } from "./ui/markup.js";
import { renderStudioStyles } from "./ui/styles.js";

/**
 * Renders the modular qakit Local Visual Studio Web App:
 * - Design System & Themes (`ui/styles.ts`)
 * - Semantic HTML Shell & Accessible Modals (`ui/markup.ts`)
 * - Interactive 8-Tab Client Application (`ui/client.ts`)
 */
export function renderStudioHtml(): string {
  return `<!doctype html>
<html lang="en" data-theme="graphite">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>qakit studio — Local Playwright Testing Workbench</title>
  <style>${renderStudioStyles()}</style>
</head>
<body>${renderStudioBody()}
  <script>${renderStudioClientScript()}</script>
</body>
</html>`;
}
