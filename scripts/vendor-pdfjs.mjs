// Copies the pdf.js browser build from node_modules into vendor/pdfjs/ (committed, served as
// static files). Run after upgrading pdfjs-dist:  npm run vendor:pdfjs
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const from = join(root, 'node_modules', 'pdfjs-dist');
const to = join(root, 'vendor', 'pdfjs');
await mkdir(to, { recursive: true });
for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) await copyFile(join(from, 'build', f), join(to, f));
await copyFile(join(from, 'LICENSE'), join(to, 'LICENSE'));
const { version } = JSON.parse(await readFile(join(from, 'package.json'), 'utf8'));
await writeFile(join(to, 'VERSION'), `pdfjs-dist ${version}\n`);
console.log(`vendored pdfjs-dist ${version} → vendor/pdfjs/`);
