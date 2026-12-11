// Builds preview/single.html: one self-contained file (CSS, JS, font, images inlined).
// Classic scripts only, so it opens in sandboxed viewers that block module scripts.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'preview';
let html = readFileSync(join(dir, 'index.html'), 'utf8');
const mime = { jpg: 'image/jpeg', svg: 'image/svg+xml', woff2: 'font/woff2' };
const dataUri = (p) => `data:${mime[p.split('.').pop()]};base64,${readFileSync(join(dir, p)).toString('base64')}`;

// CSS (with font inlined)
const cssFile = readdirSync(join(dir, 'assets')).find((f) => f.endsWith('.css'));
let css = readFileSync(join(dir, 'assets', cssFile), 'utf8').replace(/url\(\.\.\/fonts\/([^)]+)\)/g, (_, f) => `url(${dataUri('fonts/' + f)})`);
html = html.replace(/<link rel="stylesheet" href="[^"]+">/, `<style>${css}</style>`);
html = html.replace(/<link rel="preload"[^>]*>/g, '');

// Scripts: bundle each module entry into a classic IIFE and move to end of body
const bodies = [];
html = html.replace(/<script type="module" src="\.\/assets\/([^"]+)"><\/script>/g, (_, f) => { bodies.push({ file: f }); return ''; });
html = html.replace(/<script type="module">([\s\S]*?)<\/script>/g, (_, code) => { bodies.push({ code }); return ''; });
let js = '';
for (const b of bodies) {
  const r = await build({
    ...(b.file ? { entryPoints: [join(dir, 'assets', b.file)] } : { stdin: { contents: b.code, resolveDir: join(dir, 'assets') } }),
    bundle: true, format: 'iife', minify: true, write: false, target: 'es2019', logLevel: 'error',
  });
  js += `<script>${r.outputFiles[0].text.replace(/<\/script/g, '<\\/script')}</script>`;
}
html = html.replace('</body>', js + '</body>');

// Images and svgs
html = html.replace(/"\.\/((?:img\/[^"]+\.jpg)|(?:(?:logo[a-z-]*|mark|favicon)\.svg))"/g, (_, p) => `"${dataUri(p)}"`);
writeFileSync(join(dir, 'single.html'), html);
console.log('single.html', (html.length / 1024).toFixed(0) + ' KB', 'scripts:', bodies.length);
