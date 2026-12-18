#!/usr/bin/env node
/**
 * =============================================================================
 * BANSIFY CSS MODULE VERIFIER
 * =============================================================================
 * Verifies every modular CSS sheet under `src/styles/` exists, has balanced
 * braces, obeys the `<= 500` line limit per file, and matches `index.css`.
 * =============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const CSS_DIR = path.join(ROOT, 'src', 'styles');

const CSS_MODULES = [
  'variables.css',
  'base.css',
  'components.css',
  'auth.css',
  'dashboard.css',
  'me.css',
  'review-polish.css',
  'shell.css',
  'shell-dock.css',
  'shell-content.css',
  'legal.css',
  'legal-content.css',
  'root.css',
  'auth-legacy-base.css',
  'auth-legacy.css',
  'signin.css',
  'signup.css',
];

for (const rel of CSS_MODULES) {
  const filePath = path.join(CSS_DIR, rel);
  if (!fs.existsSync(filePath)) {
    throw new Error(`[bundle-css] Missing required CSS module: ${filePath}`);
  }
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n').length;
  if (lines > 500) {
    throw new Error(`[bundle-css] CSS module exceeds 500-line limit (${lines} lines): ${rel}`);
  }
  const stripped = content.replace(/\/\*[\s\S]*?\*\//g, '');
  const opens = (stripped.match(/\{/g) || []).length;
  const closes = (stripped.match(/\}/g) || []).length;
  if (opens !== closes) {
    throw new Error(`[bundle-css] Unbalanced CSS braces in ${rel} ({=${opens}, }=${closes})`);
  }
}

const indexCss = fs.readFileSync(path.join(CSS_DIR, 'index.css'), 'utf8');
for (const rel of CSS_MODULES) {
  if (!indexCss.includes(`@import './${rel}';`)) {
    throw new Error(`[bundle-css] src/styles/index.css is missing @import './${rel}';`);
  }
}

console.log(
  `✅ [bundle-css] Verified ${CSS_MODULES.length} modular stylesheets in src/styles/ (all <= 500 lines, balanced braces).`,
);
