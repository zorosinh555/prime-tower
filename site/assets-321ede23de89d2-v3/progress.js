// Monotonic byte-level download + phase progress tracker for #veil and #load-pill.
const CIRC = 2 * Math.PI * 37;
const $ = id => document.getElementById(id);

export const progressUI = {
 pct: 0,
 activeMode: null, // 'veil' | 'pill' | null
 begin(label = 'Loading 3D model', mode = 'veil') {
  this.pct = 0;
  this.activeMode = mode;
  if (mode === 'veil') {
   $('load-pill').hidden = true;
   $('veil').hidden = false;
   this.draw(0, label);
  } else {
   $('load-pill').hidden = false;
   this.draw(0, label);
  }
 },
 setMode(mode, label) {
  if (!this.activeMode) return;
  this.activeMode = mode;
  $('veil').hidden = mode !== 'veil';
  $('load-pill').hidden = mode !== 'pill';
  this.draw(this.pct, label);
 },
 draw(pct, label) {
  const clamped = Math.max(this.pct, Math.min(100, Math.round(pct)));
  this.pct = clamped;
  const arc = $('veil-arc'), bar = $('veil-bar'), txt = $('veil-pct'), msg = $('veil-msg');
  if (arc) arc.style.strokeDashoffset = (CIRC * (1 - clamped / 100)).toFixed(2);
  if (bar) bar.style.width = clamped + '%';
  if (txt) txt.textContent = clamped + '%';
  if (msg && label) msg.textContent = label;
  const pBar = $('pill-bar'), pMsg = $('pill-msg');
  if (pBar) pBar.style.width = clamped + '%';
  if (pMsg) pMsg.textContent = (label || 'Loading 3D') + ' · ' + clamped + '%';
 },
 end() {
  if (this.activeMode) this.draw(100);
  this.activeMode = null;
  $('veil').hidden = true;
  $('load-pill').hidden = true;
 }
};

export class LoadMeter {
 constructor(label = 'Loading 3D model', mode = 'veil') {
  this.tasks = new Map();
  this.totalWeight = 0;
  this.label = label;
  this.mode = mode;
  progressUI.begin(label, mode);
 }
 track(id, weight = 1, label) {
  let rec = this.tasks.get(id);
  if (!rec) {
   rec = { weight, done: 0 };
   this.tasks.set(id, rec);
   this.totalWeight += weight;
  }
  return (frac, subLabel) => {
   rec.done = Math.max(rec.done, Math.min(1, frac));
   this.flush(subLabel || label);
  };
 }
 flush(label) {
  if (!this.totalWeight) return;
  let acc = 0;
  for (const r of this.tasks.values()) acc += r.weight * r.done;
  const pct = Math.min(99, (acc / this.totalWeight) * 99);
  progressUI.draw(pct, label || this.label);
 }
 finish(label) {
  progressUI.draw(100, label || 'Ready');
  progressUI.end();
 }
}

export async function fetchBufferProgress(url, { signal, expectedBytes = 0, onProgress } = {}) {
 const r = await fetch(url, { signal });
 if (!r.ok) throw Error(url);
 const cl = Number(r.headers.get('content-length')) || 0;
 const total = Math.max(cl, expectedBytes);
 if (!r.body || !onProgress) {
  const buf = await r.arrayBuffer();
  onProgress?.(1);
  return buf;
 }
 const reader = r.body.getReader();
 const chunks = [];
 let received = 0;
 while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  chunks.push(value);
  received += value.byteLength;
  const denom = Math.max(total, received * 1.06, 1);
  onProgress(Math.min(0.98, received / denom));
 }
 const out = new Uint8Array(received);
 let off = 0;
 for (const c of chunks) { out.set(c, off); off += c.byteLength; }
 onProgress(1);
 return out.buffer;
}

export async function fetchGunzipProgress(url, opts = {}) {
 const raw = await fetchBufferProgress(url, opts);
 const ds = new DecompressionStream('gzip');
 const stream = new Blob([raw]).stream().pipeThrough(ds);
 return new Response(stream).arrayBuffer();
}
