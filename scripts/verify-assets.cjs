const fs = require('fs');
const path = require('path');

const publicRoot = path.join(__dirname, '..', 'public', 'pets', 'glasses-crawler');
const manifestPath = path.join(publicRoot, 'manifest.json');
if (!fs.existsSync(manifestPath)) throw new Error('Missing public/pets/glasses-crawler/manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (manifest.id !== 'glasses-crawler') throw new Error('Manifest id must be glasses-crawler');
if (!manifest.states || typeof manifest.states !== 'object') throw new Error('Manifest must define states');
const requiredStates = ['idle', 'walk', 'climb', 'perch', 'hop', 'rest'];
for (const state of requiredStates) {
  if (!Array.isArray(manifest.states[state])) throw new Error(`Manifest must define ${state} as a frame array`);
  if (!manifest.states[state].length) throw new Error(`Manifest state ${state} must contain at least one frame`);
}
for (const [state, frames] of Object.entries(manifest.states)) {
  if (!Array.isArray(frames)) throw new Error(`State ${state} must be an array of frame paths`);
  for (const frame of frames) {
    if (path.isAbsolute(frame) || frame.includes('..')) throw new Error(`State ${state} has an unsafe frame path: ${frame}`);
    const filename = path.join(publicRoot, frame);
    if (!fs.existsSync(filename)) throw new Error(`Missing public pet frame for ${state}: ${frame}`);
  }
}
const built = path.join(__dirname, '..', 'dist', 'index.html');
if (!fs.existsSync(built)) throw new Error('Vite build output is missing');
const builtManifest = path.join(__dirname, '..', 'dist', 'pets', 'glasses-crawler', 'manifest.json');
if (!fs.existsSync(builtManifest)) throw new Error('Vite did not copy the pet manifest into dist/ for file:// loading');
for (const [state, frames] of Object.entries(manifest.states)) {
  for (const frame of frames) {
    const builtFrame = path.join(path.dirname(builtManifest), frame);
    if (!fs.existsSync(builtFrame)) throw new Error(`Vite did not copy the ${state} frame into dist/: ${frame}`);
  }
}
const html = fs.readFileSync(built, 'utf8');
if (/\b(?:src|href)="\/(?!\/)/.test(html)) throw new Error('Built HTML has root-absolute assets that fail under file://');
console.log('Asset contract verified: manifest and file://-safe Vite output are present.');
