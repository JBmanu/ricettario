/**
 * Genera i file che ripetono dati già scritti altrove (nome, colori, icone, elenco file):
 *   public/index.html, public/manifest.webmanifest, public/sw-files.js, public/icons/*.png, public/favicon.ico
 *   public/icons/sprite.svg (solo le icone nominate nel codice), public/vendor/ (lettore di codici a barre)
 * Fonti: public/js/config.js, public/css/theme.css, templates/index.html, assets/icona.png.
 * Parte da solo con `npm run dev` e `npm run deploy`. Con --check controlla soltanto (lo usano i test).
 */
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
import { APP, STATUS } from '../public/js/config.js';
import { paths } from '../public/js/paths.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const at = (...p) => path.join(root, ...p);
const check = process.argv.includes('--check');

/* ---------- Icone: per cambiarle basta sostituire assets/icona.png (quadrata) ---------- */
const SOURCE = at('assets/icona.png');
const FRAME = '#FE9D0D';  // colore della cornice: riempie gli angoli trasparenti, che iPhone mostrerebbe neri
const INSIDE = '#1C171A'; // sfondo interno
/** `inline`: scritta dentro index.html, perché il telefono scarica le icone senza login e Access le bloccherebbe. */
/** Ritagli in frazioni del lato: `face` per le misure minuscole, `inner` senza cornice per le icone tonde di Android. */
const CROPS = { face: [0.313, 0, 0.51], inner: [0.02, 0.02, 0.96] };
const ICONS = [
  { file: 'favicon-32.png', size: 32, crop: 'face', rel: 'icon', inline: true },
  { file: 'icon-96.png', size: 96, rel: 'icon' },
  { file: 'icon-192.png', size: 192, manifest: 'any' },
  { file: 'icon-512.png', size: 512, manifest: 'any' },
  { file: 'icon-maskable-512.png', size: 512, crop: 'inner', fill: INSIDE, manifest: 'maskable' },
  { file: 'apple-touch-icon.png', size: 180, fill: FRAME, rel: 'apple-touch-icon', inline: true },
];
const ICO_SIZES = [16, 32, 48];

async function draw({ size, crop, fill }) {
  let img = sharp(SOURCE);
  if (crop) {
    const { width: w } = await img.metadata(), [x, y, s] = CROPS[crop].map((v) => Math.round(v * w));
    img = img.extract({ left: x, top: y, width: s, height: s });
  }
  img = img.resize(size, size);
  if (fill) img = img.flatten({ background: fill });
  return img.png({ compressionLevel: 9, palette: size > 100, quality: 95 }).toBuffer();
}
/** File .ico che contiene direttamente dei PNG. */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, i) => {
    const o = 6 + 16 * i;
    head[o] = size; head[o + 1] = size;
    head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(data.length, o + 8); head.writeUInt32LE(offset, o + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.data)]);
}

/* ---------- Testi ---------- */
const css = readFileSync(at('public/css/theme.css'), 'utf8');
const [, light, dark] = css.match(/--paper:\s*light-dark\((#\w+),\s*(#\w+)\)/) ?? (() => { throw new Error('Manca --paper: light-dark(…) in theme.css'); })();
const iconUrl = (i) => `/icons/${i.file}`;
const dataUrl = (i) => `data:image/png;base64,${readFileSync(at('public/icons', i.file)).toString('base64')}`;
const attr = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

function indexHtml() {
  const values = {
    avviso: '<!-- File generato da `npm run build`: modifica templates/index.html o public/js/config.js -->',
    lang: APP.lang, name: attr(APP.name), description: attr(APP.description),
    themeColor: [['light', light], ['dark', dark]].map(([m, c]) => `<meta name="theme-color" media="(prefers-color-scheme: ${m})" content="${c}">`).join('\n  '),
    icons: ['<link rel="icon" href="/favicon.ico" sizes="48x48">', ...ICONS.filter((i) => i.rel).map((i) => `<link rel="${i.rel}" href="${i.inline ? dataUrl(i) : iconUrl(i)}" sizes="${i.size}x${i.size}">`)].join('\n  '),
  };
  return readFileSync(at('templates/index.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => values[k] ?? (() => { throw new Error(`Segnaposto sconosciuto: ${k}`); })());
}
function manifest() {
  const png = (i) => ({ src: iconUrl(i), sizes: `${i.size}x${i.size}`, type: 'image/png' });
  const small = png(ICONS.find((i) => i.size === 192));
  return `${JSON.stringify({
    id: '/', name: APP.name, short_name: APP.name, description: APP.description, lang: APP.lang, start_url: '/', scope: '/', display: 'standalone',
    background_color: light, theme_color: light, categories: ['food', 'lifestyle'],
    icons: ICONS.filter((i) => i.manifest).map((i) => ({ ...png(i), purpose: i.manifest })),
    shortcuts: [{ name: 'Nuova ricetta', url: `/${paths.create()}`, icons: [small] }, { name: STATUS.todo.title, url: `/${paths.list('todo')}`, icons: [small] }],
  }, null, 2)}\n`;
}
/** Tutto quello che serve per aprirsi senza rete: pagina, codice, stili, font, sprite e un'icona. */
function shell() {
  const walk = (dir) => readdirSync(at('public', dir)).sort().flatMap((f) => { const p = `${dir}/${f}`; return statSync(at('public', p)).isDirectory() ? walk(p) : [`/${p}`]; });
  const files = ['/', '/manifest.webmanifest', ...['css', 'js', 'fonts'].flatMap(walk), '/icons/sprite.svg', '/icons/icon-192.png'];
  return `// File generato da \`npm run build\`.\nself.SHELL = ${JSON.stringify(files, null, 2)};\n`;
}

/* ---------- Esecuzione: prima le icone, perché index.html ne contiene due ---------- */
if (!check) {
  mkdirSync(at('public/icons'), { recursive: true });
  for (const i of ICONS) writeFileSync(at('public/icons', i.file), await draw(i));
  writeFileSync(at('public/favicon.ico'), ico(await Promise.all(ICO_SIZES.map(async (size) => ({ size, data: await draw({ size, crop: size < 48 && 'face' }) })))));
  mkdirSync(at('public/vendor'), { recursive: true });
  copyFileSync(at('node_modules/barcode-detector/dist/iife/ponyfill.js'), at('public/vendor/barcode-detector.js'));
  copyFileSync(at('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm'), at('public/vendor/zxing_reader.wasm'));
  console.log('Icone generate da assets/icona.png');
}

/** Icone Lucide nominate nel codice: usarne una nuova non richiede altro. */
function sprite() {
  const dir = at('node_modules/lucide-static/icons'), have = new Set(readdirSync(dir).map((f) => f.replace('.svg', '')));
  const code = readdirSync(at('public/js'), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => readFileSync(at('public/js', f), 'utf8')).join('\n');
  const names = [...new Set([...code.matchAll(/'([a-z][a-z0-9-]*)'/g)].map((m) => m[1]))].filter((n) => have.has(n)).sort();
  const symbol = (n) => `<symbol id="${n}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${readFileSync(path.join(dir, `${n}.svg`), 'utf8').match(/<svg[^>]*>([\s\S]*)<\/svg>/)[1].replace(/\n */g, '')}</symbol>`;
  return `<svg xmlns="http://www.w3.org/2000/svg"><!-- Generato da npm run build. Icone Lucide, licenza ISC: lucide.dev -->\n${names.map(symbol).join('\n')}\n</svg>\n`;
}

const TEXTS = { 'public/index.html': indexHtml, 'public/manifest.webmanifest': manifest, 'public/sw-files.js': shell, 'public/icons/sprite.svg': sprite };
let old = 0;
for (const [file, make] of Object.entries(TEXTS)) {
  const text = make();
  let now = null;
  try { now = readFileSync(at(file), 'utf8'); } catch { /* non c'è ancora */ }
  if (now === text) continue;
  if (check) { console.error(`Da rigenerare: ${file}`); old++; } else { writeFileSync(at(file), text); console.log(`Generato ${file}`); }
}
if (old) process.exitCode = 1;
