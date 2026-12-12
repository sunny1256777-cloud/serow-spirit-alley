import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'file:///D:/Projects/hyperframes-student-kit/node_modules/playwright/index.mjs';

const DIST_DIR = 'D:/Projects/serow-spirit-alley/dist';
const VERIFY_DIR = 'D:/Projects/serow-spirit-alley/verify_out';
const PICTURES_DIR = 'D:/Pictures';

fs.mkdirSync(VERIFY_DIR, { recursive: true });
fs.mkdirSync(PICTURES_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json'
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((resolve) => server.listen(4179, '127.0.0.1', resolve));
console.log('Static verify server listening on http://127.0.0.1:4179');

const errors = [];
const badHttp = [];

const browser = await chromium.launch({
  executablePath: 'C:/Users/Hp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
});

try {
  const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('response', (res) => {
    if (res.status() >= 400) badHttp.push(`${res.status()} ${res.url()}`);
  });

  await page.goto('http://127.0.0.1:4179', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForFunction(() => typeof window.render4KPng === 'function', { timeout: 20000 });
  await page.waitForTimeout(1200);

  // Check screenshot previews + full 4K exports
  const shots = [
    { out: path.join(VERIFY_DIR, 'preview_hero_9x16.png'), w: 1080, h: 1920, preset: 'hero', clay: false },
    { out: path.join(VERIFY_DIR, 'preview_clay_9x16.png'), w: 1080, h: 1920, preset: 'hero', clay: true },
    { out: path.join(VERIFY_DIR, 'preview_macro_fur.png'), w: 1200, h: 1200, preset: 'macro', clay: false },
    { out: path.join(VERIFY_DIR, 'preview_girl_canopy.png'), w: 1080, h: 1440, preset: 'alley', clay: false },
    { out: path.join(PICTURES_DIR, 'serow_spirit_4k_portrait.png'), w: 2160, h: 3840, preset: 'hero', clay: false },
    { out: path.join(PICTURES_DIR, 'serow_spirit_4k_wide.png'), w: 3840, h: 2160, preset: 'wide', clay: false }
  ];

  for (const s of shots) {
    const t0 = Date.now();
    const dataUrl = await page.evaluate(({ w, h, preset, clay }) => {
      return window.render4KPng(w, h, preset, clay);
    }, s);
    const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
    fs.writeFileSync(s.out, Buffer.from(base64, 'base64'));
    const kb = Math.round(fs.statSync(s.out).size / 1024);
    console.log(`Rendered ${path.basename(s.out)} (${s.w}x${s.h}, ${kb} KB) in ${Date.now() - t0}ms`);
  }

  console.log(`VERIFY_SUMMARY errors=${errors.length} badHttp=${badHttp.length}`);
  if (errors.length) console.error(errors.join('\n'));
  if (badHttp.length) console.error(badHttp.join('\n'));
} finally {
  await browser.close();
  server.close();
}
