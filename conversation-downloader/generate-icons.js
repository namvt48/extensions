/**
 * Run this with Node.js to generate icon PNGs.
 * Usage: node generate-icons.js
 * Requires: npm install canvas
 * If canvas is unavailable, it creates SVG placeholders instead.
 */

const fs = require('fs');
const path = require('path');

const assetsDir = path.join(__dirname, 'assets');
if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });

// SVG icon definition
function makeSVG(size) {
  const r = Math.round(size * 0.2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${r}" fill="url(#g)"/>
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#2563eb"/>
      <stop offset="100%" style="stop-color:#10b981"/>
    </linearGradient>
  </defs>
  <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle"
        font-size="${Math.round(size * 0.55)}" font-family="sans-serif">💬</text>
</svg>`;
}

// Try canvas first, fallback to SVG
let canvasAvailable = false;
try {
  require('canvas');
  canvasAvailable = true;
} catch {}

if (canvasAvailable) {
  const { createCanvas } = require('canvas');
  [16, 48, 128].forEach(size => {
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#2563eb');
    grad.addColorStop(1, '#10b981');
    ctx.fillStyle = grad;
    const r = size * 0.2;
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, r);
    ctx.fill();
    ctx.font = `${Math.round(size * 0.55)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('💬', size / 2, size / 2);
    const buf = canvas.toBuffer('image/png');
    fs.writeFileSync(path.join(assetsDir, `icon-${size}.png`), buf);
    console.log(`Generated icon-${size}.png`);
  });
} else {
  // Write SVG files as stand-ins — rename them to .svg
  [16, 48, 128].forEach(size => {
    // Write a minimal 1x1 transparent PNG as placeholder
    // (real icons need to be replaced manually)
    const svg = makeSVG(size);
    fs.writeFileSync(path.join(assetsDir, `icon-${size}.svg`), svg);
    console.log(`Generated icon-${size}.svg (rename to .png or use ImageMagick to convert)`);
  });
  console.log('\nTo convert SVGs to PNGs, run:');
  console.log('  for s in 16 48 128; do convert assets/icon-$s.svg assets/icon-$s.png; done');
}

// Also write logo.svg
const logoSvg = makeSVG(128);
fs.writeFileSync(path.join(assetsDir, 'logo.svg'), logoSvg);
console.log('Generated logo.svg');
