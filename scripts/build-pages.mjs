// Packs the Worker and the page files into dist/ for Cloudflare Pages.
import { execSync } from 'node:child_process';
import { rmSync, cpSync, renameSync, writeFileSync } from 'node:fs';
rmSync('dist', { recursive: true, force: true });
cpSync('public', 'dist', { recursive: true });
// The skill is served from the site too, so one pasted prompt can install it: whinelist.pages.dev/SKILL.md.
cpSync('skills', 'dist/skills', { recursive: true });
execSync('npx wrangler deploy --dry-run --outdir dist/_worker.js', { stdio: 'inherit' });
rmSync('dist/_worker.js/README.md', { force: true });
rmSync('dist/_worker.js/worker.js.map', { force: true });
renameSync('dist/_worker.js/worker.js', 'dist/_worker.js/index.js');
// The Worker runs only where it is needed; everything else is served as a plain file.
writeFileSync('dist/_routes.json', JSON.stringify({ version: 1, include: ['/', '/index.html', '/api/*', '/auth/*', '/r/*', '/s/*'], exclude: [] }, null, 2));
