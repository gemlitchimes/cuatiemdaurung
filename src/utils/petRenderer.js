const { createCanvas, loadImage } = require('@napi-rs/canvas');

// Giữ đúng tỉ lệ gốc 1199 x 1312 nhưng xuất ở 702 x 768 để giảm ~3 lần lượng pixel xử lý trên Oppo A12.
// Nếu muốn quay lại ảnh gốc, chỉ cần đổi lại 1199 và 1312.
const CANVAS_W = 702;
const CANVAS_H = 768;

const ASSETS_BASE = 'https://assests-4lf.pages.dev/careAssets';
const MANIFEST_URL = `${ASSETS_BASE}/manifest.json`;

// Lưu buffer PNG nén (~100-250KB/ảnh) thay vì ảnh giải mã thô (~6.3MB/ảnh) để tiết kiệm hàng trăm MB RAM
const MAX_ASSET_BUFFER_CACHE = 60;
const MAX_RENDER_CACHE = 20;
const MAX_CONCURRENT_RENDERS = 2;
const FETCH_TIMEOUT_MS = 8000;

const SLOTS = [
  { key: 'body', label: 'Nhân vật (body)', defaultPrice: 0 },
  { key: 'outfit', label: 'Cả bộ (outfit)', defaultPrice: 25000 },
  { key: 'top', label: 'Áo', defaultPrice: 12000 },
  { key: 'bottom', label: 'Quần', defaultPrice: 10000 },
  { key: 'shoes', label: 'Giày / Dép', defaultPrice: 8000 },
  { key: 'face_acc', label: 'Phụ kiện mặt', defaultPrice: 6000 },
  { key: 'head_acc', label: 'Phụ kiện đầu', defaultPrice: 7000 },
];

const ITEM_PRICES = {
  'outfit/Hầu gái': 30000,
};

const SHOES_OVER_BOTTOM = [
  'Dép bông tai gấu',
];

const assetBufferCache = new Map();
const renderCache = new Map();
const inflightFetches = new Map();
let manifestCache = { data: null, expiresAt: 0 };

// Hàng đợi giới hạn số ảnh vẽ song song để tránh nghẽn CPU/RAM khi nhiều người bấm cùng lúc
let activeRenders = 0;
const renderQueue = [];

function runWithRenderLimit(task) {
  return new Promise((resolve, reject) => {
    const execute = async () => {
      activeRenders++;
      try {
        resolve(await task());
      } catch (err) {
        reject(err);
      } finally {
        activeRenders--;
        if (renderQueue.length > 0) {
          const next = renderQueue.shift();
          next();
        }
      }
    };

    if (activeRenders < MAX_CONCURRENT_RENDERS) {
      execute();
    } else {
      renderQueue.push(execute);
    }
  });
}

function foldText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

const SHOES_OVER_BOTTOM_FOLDED = new Set(SHOES_OVER_BOTTOM.map(foldText));

function lruGet(map, key) {
  if (!map.has(key)) return undefined;
  const val = map.get(key);
  map.delete(key);
  map.set(key, val);
  return val;
}

function lruSet(map, key, val, maxSize) {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  while (map.size > maxSize) {
    const oldestKey = map.keys().next().value;
    map.delete(oldestKey);
  }
}

async function fetchWithTimeout(url, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function resolveBodyKey(petName, manifestBodies = []) {
  const rawName = String(petName || '').replace(/\.png$/i, '').trim();
  const cleanedBodies = manifestBodies.map((n) => String(n).replace(/\.png$/i, '').trim());

  const exact = cleanedBodies.find((n) => n === rawName);
  if (exact) return exact;

  const target = foldText(rawName);
  const folded = cleanedBodies.find((n) => foldText(n) === target);
  if (folded) return folded;

  return rawName;
}

function getItemPrice(slot, name) {
  if (slot === 'body') return 0;
  const key = `${slot}/${name}`;
  if (Object.prototype.hasOwnProperty.call(ITEM_PRICES, key)) {
    return ITEM_PRICES[key];
  }
  const meta = SLOTS.find((s) => s.key === slot);
  return meta ? meta.defaultPrice : 10000;
}

async function getRemoteManifest(force = false) {
  const now = Date.now();
  if (!force && manifestCache.data && now < manifestCache.expiresAt) {
    return manifestCache.data;
  }

  try {
    const res = await fetchWithTimeout(`${MANIFEST_URL}?t=${Math.floor(now / 60000)}`);
    if (!res.ok) {
      console.warn(`[petRenderer] manifest ${res.status}: ${MANIFEST_URL}`);
      return manifestCache.data || {};
    }
    const data = await res.json();
    if (data && typeof data === 'object') {
      manifestCache = { data, expiresAt: now + 5 * 60 * 1000 };
      return data;
    }
  } catch (err) {
    console.warn('[petRenderer] manifest error:', err?.message || err);
  }

  return manifestCache.data || {};
}

async function listSlotItems(slot, pet, manifest) {
  const data = manifest || (await getRemoteManifest());
  if (slot === 'body') {
    const bodies = Array.isArray(data?.body)
      ? data.body.map((name) => String(name).replace(/\.png$/i, '').trim()).filter(Boolean)
      : [];
    const matched = resolveBodyKey(pet?.name, bodies);
    return matched ? [matched] : bodies;
  }

  const list = Array.isArray(data?.[slot]) ? data[slot] : [];
  return list
    .map((name) => String(name).replace(/\.png$/i, '').trim())
    .filter(Boolean);
}

function normalizeLayers(raw, bodyKey) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    body: bodyKey,
    outfit: src.outfit || null,
    top: src.top || null,
    bottom: src.bottom || null,
    shoes: src.shoes || null,
    face_acc: src.face_acc || null,
    head_acc: src.head_acc || null,
  };
}

function hasEquippedOutfit(layers) {
  if (!layers || typeof layers !== 'object') return false;
  return Boolean(
    layers.outfit ||
    layers.top ||
    layers.bottom ||
    layers.shoes ||
    layers.face_acc ||
    layers.head_acc
  );
}

async function getCachedAssetBuffer(slot, name) {
  if (!name || name === 'none') return null;
  const cleanName = String(name).replace(/\.png$/i, '').trim();
  if (!cleanName || cleanName.includes('/') || cleanName.includes('\\')) return null;

  const key = `${slot}/${cleanName}`;
  const cached = lruGet(assetBufferCache, key);
  if (cached) return cached;

  // Gộp các request trùng nhau nếu nhiều người cùng tải 1 món đồ cùng lúc
  if (inflightFetches.has(key)) {
    return inflightFetches.get(key);
  }

  const url = `${ASSETS_BASE}/${slot}/${encodeURIComponent(`${cleanName}.png`)}`;
  const fetchPromise = (async () => {
    try {
      const res = await fetchWithTimeout(url);
      if (!res.ok) {
        console.warn(`[petRenderer] image ${res.status}: ${url}`);
        return null;
      }

      const buf = Buffer.from(await res.arrayBuffer());
      lruSet(assetBufferCache, key, buf, MAX_ASSET_BUFFER_CACHE);
      return buf;
    } catch (err) {
      console.warn(`[petRenderer] load error (${url}):`, err?.message || err);
      return null;
    } finally {
      inflightFetches.delete(key);
    }
  })();

  inflightFetches.set(key, fetchPromise);
  return fetchPromise;
}

async function getLoadedImage(slot, name) {
  const buf = await getCachedAssetBuffer(slot, name);
  if (!buf) return null;
  try {
    return await loadImage(buf);
  } catch (err) {
    console.warn(`[petRenderer] decode error (${slot}/${name}):`, err?.message || err);
    return null;
  }
}

async function renderEquippedBuffer(layers) {
  const safeLayers = layers && typeof layers === 'object' ? layers : {};
  const shoeOverBottom = Boolean(
    safeLayers.shoes && SHOES_OVER_BOTTOM_FOLDED.has(foldText(safeLayers.shoes))
  );

  const orderedLayers = [
    ['body', safeLayers.body],
    ...(!shoeOverBottom ? [['shoes', safeLayers.shoes]] : []),
    ...(safeLayers.outfit
      ? [['outfit', safeLayers.outfit]]
      : [
          ['bottom', safeLayers.bottom],
          ['top', safeLayers.top],
        ]),
    ...(shoeOverBottom ? [['shoes', safeLayers.shoes]] : []),
    ['face_acc', safeLayers.face_acc],
    ['head_acc', safeLayers.head_acc],
  ].filter(([, name]) => Boolean(name && name !== 'none'));

  // Nếu bộ đồ này vừa được vẽ gần đây -> trả ảnh ngay lập tức (0ms, không tốn CPU)
  const renderKey = orderedLayers.map(([slot, name]) => `${slot}:${name}`).join('|');
  const cachedPng = lruGet(renderCache, renderKey);
  if (cachedPng) return cachedPng;

  return runWithRenderLimit(async () => {
    const againCached = lruGet(renderCache, renderKey);
    if (againCached) return againCached;

    const loadedImages = await Promise.all(
      orderedLayers.map(([slot, name]) => getLoadedImage(slot, name))
    );

    const canvas = createCanvas(CANVAS_W, CANVAS_H);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    for (const img of loadedImages) {
      if (img) ctx.drawImage(img, 0, 0, CANVAS_W, CANVAS_H);
    }

    // Dùng encode('png') bất đồng bộ để không làm đơ các lệnh khác của bot trong lúc nén ảnh
    const pngBuffer =
      typeof canvas.encode === 'function'
        ? await canvas.encode('png')
        : canvas.toBuffer('image/png');

    lruSet(renderCache, renderKey, pngBuffer, MAX_RENDER_CACHE);
    return pngBuffer;
  });
}

module.exports = {
  CANVAS_W,
  CANVAS_H,
  ASSETS_BASE,
  MANIFEST_URL,
  SLOTS,
  getItemPrice,
  resolveBodyKey,
  getRemoteManifest,
  listSlotItems,
  normalizeLayers,
  hasEquippedOutfit,
  renderEquippedBuffer,
};
