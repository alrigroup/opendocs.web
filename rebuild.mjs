/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const run = (command, args) => {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: process.env,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
};

if (!existsSync('node_modules/.bin/vite')) {
  run(npmCommand, ['ci', '--no-audit', '--no-fund']);
}

run(npmCommand, ['run', 'build']);

const distDirectory = resolve('dist');
const indexPath = join(distDirectory, 'index.html');
const arweEntryPath = join(distDirectory, 'main.arhtml');

if (!existsSync(indexPath)) {
  throw new Error('Vite build did not produce dist/index.html');
}

const html = readFileSync(indexPath, 'utf8');

// ARWE hard requirements: no inline <script> bodies and no inline <style> blocks.
const inlineScript = /<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/i.test(html);
const inlineStyle = /<style[\s\S]*?<\/style>/i.test(html);
const referencesBundle = /\bsrc=["']\/main\.js["']/.test(html) && /\bhref=["']\/main\.css["']/.test(html);

if (inlineScript) throw new Error('main.arhtml contains an inline <script> block (forbidden by ARWE).');
if (inlineStyle) throw new Error('main.arhtml contains an inline <style> block (forbidden by ARWE).');
if (!referencesBundle) throw new Error('main.arhtml must reference /main.js and /main.css.');

writeFileSync(arweEntryPath, html, 'utf8');

// The footer links to the license. ARWE only serves what is inside the bundle, so the
// root LICENSE has to be copied into dist/ as a text file the browser can open.
copyFileSync(resolve('LICENSE'), join(distDirectory, 'LICENSE.txt'));

const sizeKb = (path) => `${(readFileSync(path).byteLength / 1024).toFixed(1)} kB`;
console.log('ARWE bundle ready:');
console.log(`  main.arhtml ${sizeKb(arweEntryPath)}`);
console.log(`  main.js     ${sizeKb(join(distDirectory, 'main.js'))}`);
console.log(`  main.css    ${sizeKb(join(distDirectory, 'main.css'))}`);
