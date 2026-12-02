import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const pubDir = path.resolve('public');
const svgPath = path.join(pubDir, 'icon.svg');
const baseSvg = fs.readFileSync(svgPath, 'utf8');
const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="#0055B8" />
  <svg x="8" y="8" width="48" height="48" viewBox="0 0 64 64">${baseSvg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')}</svg>
</svg>`;

const TARGETS = [
  { name: 'pwa-192x192.png', size: 192, svg: baseSvg },
  { name: 'pwa-512x512.png', size: 512, svg: baseSvg },
  { name: 'pwa-maskable-512x512.png', size: 512, svg: maskableSvg },
  { name: 'apple-touch-icon.png', size: 180, svg: baseSvg },
];

fs.mkdirSync(pubDir, { recursive: true });
for (const { name, size, svg } of TARGETS) {
  const dest = path.join(pubDir, name);
  if (!fs.existsSync(dest)) {
    const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: size } });
    fs.writeFileSync(dest, resvg.render().asPng());
  }
}
