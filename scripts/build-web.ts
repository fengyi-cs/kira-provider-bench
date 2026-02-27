#!/usr/bin/env bun
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const WEB_DIR = join(import.meta.dir, '../web');
const DIST_DIR = join(WEB_DIR, 'dist');
const ASSETS_DIR = join(DIST_DIR, 'assets');
const OUTPUT_FILE = join(import.meta.dir, '../src/ui/inline.ts');
async function buildWeb() {
  console.log('Building web frontend...');
  const buildProc = Bun.spawn(['bun', 'run', 'build'], {
    cwd: WEB_DIR,
    stdout: 'inherit',
    stderr: 'inherit',
  });
  const exitCode = await buildProc.exited;
  if (exitCode !== 0) {
    throw new Error(`Web build failed with exit code ${exitCode}`);
  }
  console.log('Web build completed.');
}
function generateInlineTs() {
  console.log('Generating src/ui/inline.ts...');
  const assetFiles = readdirSync(ASSETS_DIR);
  const jsFiles = assetFiles.filter((f) => f.endsWith('.js'));
  const cssFiles = assetFiles.filter((f) => f.endsWith('.css'));
  if (jsFiles.length === 0) {
    throw new Error('No JS files found in web/dist/assets/');
  }
  if (cssFiles.length === 0) {
    throw new Error('No CSS files found in web/dist/assets/');
  }
  const jsFile = jsFiles[0]!;
  const cssFile = cssFiles[0]!;
  const jsPath = `/assets/${jsFile}`;
  const cssPath = `/assets/${cssFile}`;
  const output = `import indexHtml from "../../web/dist/index.html" with { type: "text" };
import indexJs from "../../web/dist/assets/${jsFile}" with { type: "text" };
import indexCss from "../../web/dist/assets/${cssFile}" with { type: "text" };
interface StaticAsset {
  content: string;
  contentType: string;
  cacheControl: string;
}
export const SPA_INDEX_HTML = indexHtml as unknown as string;
export const STATIC_ASSETS: Record<string, StaticAsset> = {
  "${jsPath}": {
    content: indexJs as unknown as string,
    contentType: "application/javascript; charset=utf-8",
    cacheControl: "public, max-age=31536000, immutable",
  },
  "${cssPath}": {
    content: indexCss as unknown as string,
    contentType: "text/css; charset=utf-8",
    cacheControl: "public, max-age=31536000, immutable",
  },
};
`;
  writeFileSync(OUTPUT_FILE, output, 'utf-8');
  console.log(`Generated ${OUTPUT_FILE}`);
  console.log(`  JS:  ${jsPath}`);
  console.log(`  CSS: ${cssPath}`);
}
async function main() {
  await buildWeb();
  generateInlineTs();
  console.log('Done.');
}
main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
