// Cross-device texture-budget, resilient network/gzip, and safe WebGL helpers.
export const isSafari = () => {
	const ua = navigator.userAgent || '';
	return /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Android/i.test(ua);
};

export const isLowMemory = () => {
	if (new URLSearchParams(location.search).get('quality') === 'original') return false;
	return (
		matchMedia('(pointer:coarse)').matches ||
		navigator.deviceMemory <= 4 ||
		(typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4)
	);
};

export function safeCanvas2d(w, h) {
	const c = document.createElement('canvas');
	c.width = Math.max(1, w | 0);
	c.height = Math.max(1, h | 0);
	let ctx = null;
	try {
		ctx = c.getContext('2d');
	} catch {
		ctx = null;
	}
	return { canvas: c, ctx };
}

export async function fetchWithRetry(url, opts = {}, retries = 2, baseDelayMs = 350) {
	let lastErr;
	for (let attempt = 0; attempt <= retries; attempt++) {
		try {
			const r = await fetch(url, opts);
			if (r.ok) return r;
			// Do not retry deterministic 4xx (except 408/429).
			if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) {
				const err = new Error(`${url} (${r.status})`);
				err.noRetry = true;
				throw err;
			}
			lastErr = new Error(`${url} (${r.status})`);
		} catch (err) {
			lastErr = err;
			if (err?.noRetry || opts.signal?.aborted) throw err;
		}
		if (attempt < retries) {
			await new Promise((res) => setTimeout(res, baseDelayMs * 2 ** attempt));
		}
	}
	throw lastErr;
}

// Handles both raw .bin (preferred: let CDN apply Brotli) and gzipped .bin.
// Sniffs 0x1f 0x8b magic bytes and avoids crashing when r.body is null or
// DecompressionStream is missing (Safari < 16.4 / older embedded WebViews).
export async function gunzipResponse(r) {
	const raw = await r.arrayBuffer();
	const bytes = new Uint8Array(raw);
	const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
	if (!isGzip) return raw;
	if (typeof DecompressionStream === 'function') {
		const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
		return new Response(stream).arrayBuffer();
	}
	// Optional self-hosted fallback if bundled alongside the app.
	try {
		const mod = await import('./lib/gunzip.js');
		if (typeof mod.gunzipSync === 'function') {
			const out = mod.gunzipSync(bytes);
			return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
		}
	} catch {}
	const err = new Error('DecompressionStream unavailable for gzipped binary asset');
	err.code = 'NO_GZIP_STREAM';
	throw err;
}

export async function unpackBin(url, retries = 2) {
	const r = await fetchWithRetry(url, {}, retries);
	return gunzipResponse(r);
}

// Multi-tier WebGL2 renderer creation so quirks on mobile, Safari, or low-end GPUs
// never unnecessarily abort Live 3D. Returns null only if WebGL2 truly cannot start.
export function createSafeRenderer(T, canvas, mobile) {
	const attempts = [
		{
			alpha: true,
			antialias: !mobile,
			powerPreference: mobile ? 'default' : 'high-performance',
			failIfMajorPerformanceCaveat: false,
		},
		{
			alpha: true,
			antialias: false,
			powerPreference: 'default',
			failIfMajorPerformanceCaveat: false,
		},
		{
			alpha: false,
			antialias: false,
			stencil: false,
			depth: true,
			powerPreference: 'low-power',
			failIfMajorPerformanceCaveat: false,
		},
	];
	let lastErr = null;
	for (const cfg of attempts) {
		try {
			const probe = canvas.getContext('webgl2', cfg);
			if (!probe) continue;
			const renderer = new T.WebGLRenderer({ canvas, context: probe, ...cfg });
			return { renderer, safeMode: cfg !== attempts[0] };
		} catch (err) {
			lastErr = err;
		}
	}
	if (lastErr) console.warn('WebGL2 renderer creation failed:', lastErr);
	return null;
}

let active = 0;
const waiters = [];
function runQueued(fn, limit = 2) {
	return new Promise((resolve, reject) => {
		const run = () => {
			active++;
			Promise.resolve()
				.then(fn)
				.then(resolve, reject)
				.finally(() => {
					active--;
					const next = waiters.shift();
					if (next) next();
				});
		};
		if (active < limit) run();
		else waiters.push(run);
	});
}

async function probeSize(blob) {
	const head = new Uint8Array(await blob.slice(0, Math.min(blob.size, 262144)).arrayBuffer());
	if (head.length < 24) return null;
	// PNG
	if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) {
		const v = new DataView(head.buffer, head.byteOffset, head.byteLength);
		return [v.getUint32(16), v.getUint32(20)];
	}
	// WebP
	if (
		head[0] === 0x52 &&
		head[1] === 0x49 &&
		head[2] === 0x46 &&
		head[3] === 0x46 &&
		head[8] === 0x57 &&
		head[9] === 0x45 &&
		head[10] === 0x42 &&
		head[11] === 0x50
	) {
		const v = new DataView(head.buffer, head.byteOffset, head.byteLength);
		const tag = String.fromCharCode(head[12], head[13], head[14], head[15]);
		if (tag === 'VP8X' && head.length >= 30) {
			const w = 1 + (head[24] | (head[25] << 8) | (head[26] << 16));
			const h = 1 + (head[27] | (head[28] << 8) | (head[29] << 16));
			return [w, h];
		}
		if (tag === 'VP8L' && head.length >= 25) {
			const b = v.getUint32(21, true);
			return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1];
		}
		if (tag === 'VP8 ' && head.length >= 30) {
			return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff];
		}
	}
	// JPEG
	if (head[0] === 0xff && head[1] === 0xd8) {
		let i = 2;
		while (i + 3 < head.length) {
			if (head[i] !== 0xff) {
				i++;
				continue;
			}
			while (i < head.length && head[i] === 0xff) i++;
			if (i >= head.length) break;
			const m = head[i++];
			if (m === 0xd9 || m === 0xda) break;
			if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) continue;
			if (i + 1 >= head.length) break;
			const len = (head[i] << 8) | head[i + 1];
			if (m >= 0xc0 && m <= 0xc3 && i + 6 < head.length) {
				return [(head[i + 5] << 8) | head[i + 6], (head[i + 3] << 8) | head[i + 4]];
			}
			i += len;
		}
	}
	return null;
}

function fitSize(w, h, maxDim) {
	if (!maxDim || Math.max(w, h) <= maxDim) return null;
	const s = maxDim / Math.max(w, h);
	return {
		resizeWidth: Math.max(1, Math.round(w * s)),
		resizeHeight: Math.max(1, Math.round(h * s)),
	};
}

function canvasFallback(blob, maxDim, flipY) {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(blob);
		const img = new Image();
		img.onload = () => {
			URL.revokeObjectURL(url);
			const nw = img.naturalWidth || img.width || 1;
			const nh = img.naturalHeight || img.height || 1;
			const fit = fitSize(nw, nh, maxDim);
			const w = fit ? fit.resizeWidth : nw;
			const h = fit ? fit.resizeHeight : nh;
			const { canvas, ctx } = safeCanvas2d(w, h);
			if (!ctx) {
				// Return raw <img> instead of throwing if iOS exhausted 2D canvas pool.
				resolve(img);
				return;
			}
			if (flipY) {
				ctx.translate(0, h);
				ctx.scale(1, -1);
			}
			ctx.drawImage(img, 0, 0, w, h);
			resolve(canvas);
		};
		img.onerror = (e) => {
			URL.revokeObjectURL(url);
			reject(e);
		};
		img.src = url;
	});
}

export async function loadBitmap(source, { maxDim = 0, flipY = false, queue = false } = {}) {
	const job = async () => {
		let blob = source;
		if (typeof source === 'string') {
			const r = await fetchWithRetry(source);
			blob = await r.blob();
		}
		const dim = maxDim ? await probeSize(blob).catch(() => null) : null;
		const fit = dim ? fitSize(dim[0], dim[1], maxDim) : null;
		const opts = { imageOrientation: flipY ? 'flipY' : 'none', colorSpaceConversion: 'none' };
		if (typeof createImageBitmap === 'function') {
			try {
				// Safari has historically been flaky with blob + resizeWidth + flipY combined.
				if (fit && !isSafari()) {
					return await createImageBitmap(blob, { ...opts, ...fit, resizeQuality: 'medium' });
				}
				const bmp = await createImageBitmap(blob, opts);
				const over = fitSize(bmp.width, bmp.height, maxDim);
				if (!over) return bmp;
				const { canvas, ctx } = safeCanvas2d(over.resizeWidth, over.resizeHeight);
				if (ctx) {
					ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
					bmp.close?.();
					return canvas;
				}
				return bmp;
			} catch {
				return canvasFallback(blob, maxDim, flipY);
			}
		}
		return canvasFallback(blob, maxDim, flipY);
	};
	return queue ? runQueued(job, isSafari() ? 1 : 2) : job();
}

export function shrinkTexture(tex, maxDim) {
	const im = tex?.image;
	if (!im || !maxDim) return;
	const sw = im.width || im.naturalWidth || 0;
	const sh = im.height || im.naturalHeight || 0;
	const fit = fitSize(sw, sh, maxDim);
	if (!fit) return;
	const { canvas, ctx } = safeCanvas2d(fit.resizeWidth, fit.resizeHeight);
	if (!ctx) return;
	try {
		ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
		if (typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap) im.close?.();
		tex.image = canvas;
		tex.needsUpdate = true;
	} catch {}
}

export async function loadMobileGlbMaterial(url, T, { colorMax = 512, dataMax = 256, anisotropy = 4 } = {}) {
	const r = await fetchWithRetry(url);
	let buf = await r.arrayBuffer();
	const dv = new DataView(buf);
	if (dv.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) {
		throw new Error('Invalid GLB: ' + url);
	}
	const jsonLen = dv.getUint32(12, true);
	const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
	const binStart = 20 + jsonLen + 8;
	const matDef = gltf.materials?.[0] || {};
	const pbr = matDef.pbrMetallicRoughness || {};
	const extract = (texRef) => {
		if (!texRef) return null;
		const texDef = gltf.textures?.[texRef.index];
		const imgIdx = texDef?.extensions?.EXT_texture_webp?.source ?? texDef?.source;
		const im = gltf.images?.[imgIdx];
		if (!im || im.bufferView == null) return null;
		const bv = gltf.bufferViews[im.bufferView];
		const off = binStart + (bv.byteOffset || 0);
		if (off + bv.byteLength > buf.byteLength) return null;
		return new Blob([new Uint8Array(buf, off, bv.byteLength).slice()], {
			type: im.mimeType || 'image/jpeg',
		});
	};
	const colorBlob = extract(pbr.baseColorTexture);
	const ormBlob = extract(pbr.metallicRoughnessTexture);
	const normBlob = extract(matDef.normalTexture);
	buf = null;

	const makeTex = async (blob, colour, maxDim) => {
		if (!blob) return null;
		try {
			const im = await loadBitmap(blob, { maxDim, flipY: false, queue: true });
			const tex = new T.Texture(im);
			tex.flipY = false;
			tex.wrapS = tex.wrapT = T.RepeatWrapping;
			tex.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace;
			tex.anisotropy = anisotropy;
			tex.needsUpdate = true;
			return tex;
		} catch (err) {
			console.warn('Mobile GLB texture decode skipped:', url, err);
			return null;
		}
	};

	// Decode sequentially to prevent 3x concurrent 4K spikes on iOS Safari Jetsam.
	const map = await makeTex(colorBlob, true, colorMax);
	const orm = await makeTex(ormBlob, false, dataMax);
	const normalMap = await makeTex(normBlob, false, dataMax);

	return new T.MeshStandardMaterial({
		name: matDef.name || '',
		color: pbr.baseColorFactor
			? new T.Color().setRGB(pbr.baseColorFactor[0], pbr.baseColorFactor[1], pbr.baseColorFactor[2])
			: new T.Color(0xffffff),
		metalness: pbr.metallicFactor ?? 1,
		roughness: pbr.roughnessFactor ?? 1,
		map,
		roughnessMap: orm,
		metalnessMap: orm,
		normalMap,
	});
}
