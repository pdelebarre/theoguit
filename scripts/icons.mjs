// Renders the Plec mascot to PWA icons with the pre-installed Playwright Chromium.
// Usage: npm run icons   (Node >= 22.18 strips the TypeScript types of mascotSvg.ts)
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { mascotInner } from '../src/ui/mascotSvg.ts';

const OUT = new URL('../public/icons/', import.meta.url);
const BG = '#FFF1E0';

// scale = share of the canvas the mascot fills; maskable keeps it inside the 80% safe zone.
const ICONS = [
  { file: 'icon-192.png', size: 192, scale: 0.82, radius: '22%' },
  { file: 'icon-512.png', size: 512, scale: 0.82, radius: '22%' },
  { file: 'icon-maskable-512.png', size: 512, scale: 0.62, radius: '0' },
];

const html = ({ size, scale, radius }) => `<!doctype html><html><body style="margin:0;background:transparent">
<div style="width:${size}px;height:${size}px;background:${BG};border-radius:${radius};display:grid;place-items:center">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${size * scale}" height="${size * scale}">${mascotInner('happy')}</svg>
</div></body></html>`;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  for (const icon of ICONS) {
    const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size }, deviceScaleFactor: 1 });
    await page.setContent(html(icon));
    await page.screenshot({ path: new URL(icon.file, OUT).pathname, omitBackground: true });
    await page.close();
    console.log('wrote', icon.file);
  }
} finally {
  await browser.close();
}
