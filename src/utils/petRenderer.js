const { createCanvas, loadImage } = require('@napi-rs/canvas');

const CANVAS_W = 702;
const CANVAS_H = 768;
const ASSETS_BASE = 'https://assests-4lf.pages.dev/careAssets';
const MANIFEST_URL = `${ASSETS_BASE}/manifest.json`;
const MAX_CACHE_IMAGES = 80;

const SLOTS = [
  { key: 'body', label: 'Nhân vật (body)', defaultPrice: 0 },
  { key: 'outfit', label: 'Cả bộ (outfit)', defaultPrice: 1000000 },
  { key: 'top', label: 'Áo', defaultPrice: 300000 },
  { key: 'bottom', label: 'Quần', defaultPrice: 300000 },
  { key: 'shoes', label: 'Giày / Dép', defaultPrice: 200000 },
  { key: 'body_acc', label: 'Phụ kiện thân', defaultPrice: 100000 },
  { key: 'face_acc', label: 'Phụ kiện mặt', defaultPrice: 120000 },
  { key: 'head_acc', label: 'Phụ kiện đầu', defaultPrice: 150000 },
  { key: 'bg', label: 'Nền', defaultPrice: 50000 },
];

const ITEM_PRICES = {
  // 'outfit/Hầu gái': 30000,
};

const SHOES_OVER_BOTTOM = new Set([
  'Giày bốt',
  'Giày loafers',
  'boots_combat_black',
  'slippers_plush',
]);

const ramCache = new Map();
let manifestCache = { data: null, expiresAt: 0 };

function foldText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

function resolveBodyKey(petName, manifestBodies = []) {
  const rawName = String(petName || '').trim();
  const exact = manifestBodies.find((n) => String(n).trim() === rawName);
  if (exact) return exact;

  const target = foldText(rawName);
  const folded = manifestBodies.find((n) => foldText(n) === target);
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
    const res = await fetch(`${MANIFEST_URL}?t=${Math.floor(now / 60000)}`);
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
    const bodies = Array.isArray(data?.body) ? data.body : [];
    const matched = resolveBodyKey(pet?.name, bodies);
    return matched ? [matched] : bodies;
  }

  const list = Array.isArray(data?.[slot]) ? data[slot] : [];
  return list
    .map((name) => String(name).replace(/\.png$/i, '').trim())
    .filter(Boolean);
}

function normalizeLayers(raw, bodyKey) {
  const base = {
    bg: null,
    body: bodyKey,
    outfit: null,
    top: null,
    bottom: null,
    shoes: null,
    body_acc: null,
    face_acc: null,
    head_acc: null,
  };

  if (!raw || typeof raw !== 'object') return base;

  const merged = {
    ...base,
    ...raw,
    body: bodyKey,
  };

  if (merged.bg === 'default') merged.bg = null;
  return merged;
}

function hasEquippedOutfit(layers) {
  if (!layers || typeof layers !== 'object') return false;
  return Boolean(
    layers.outfit ||
    layers.top ||
    layers.bottom ||
    layers.shoes ||
    layers.body_acc ||
    layers.face_acc ||
    layers.head_acc ||
    (layers.bg && layers.bg !== 'default')
  );
}

function cacheSet(key, img) {
  if (ramCache.has(key)) ramCache.delete(key);
  ramCache.set(key, img);
  if (ramCache.size > MAX_CACHE_IMAGES) {
    const oldestKey = ramCache.keys().next().value;
    ramCache.delete(oldestKey);
  }
}

async function getCachedImage(slot, name) {
  if (!name || name === 'none') return null;
  const cleanName = String(name).replace(/\.png$/i, '').trim();
  if (!cleanName || cleanName.includes('/') || cleanName.includes('\\')) return null;

  const key = `${slot}/${cleanName}`;
  if (ramCache.has(key)) {
    const img = ramCache.get(key);
    cacheSet(key, img);
    return img;
  }

  const url = `${ASSETS_BASE}/${slot}/${encodeURIComponent(`${cleanName}.png`)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`[petRenderer] image ${res.status}: ${url}`);
      return null;
    }

    const arrayBuffer = await res.arrayBuffer();
    const img = await loadImage(Buffer.from(arrayBuffer));
    cacheSet(key, img);
    return img;
  } catch (err) {
    console.warn(`[petRenderer] load error (${url}):`, err?.message || err);
    return null;
  }
}

async function renderEquippedBuffer(layers) {
  const shoeOverBottom = layers.shoes && SHOES_OVER_BOTTOM.has(layers.shoes);

  const orderedLayers = [
    ['bg', layers.bg],
    ['body', layers.body],
    ...(!shoeOverBottom ? [['shoes', layers.shoes]] : []),
    ...(layers.outfit
      ? [['outfit', layers.outfit]]
      : [
          ['bottom', layers.bottom],
          ['top', layers.top],
        ]),
    ...(shoeOverBottom ? [['shoes', layers.shoes]] : []),
    ['body_acc', layers.body_acc],
    ['face_acc', layers.face_acc],
    ['head_acc', layers.head_acc],
  ].filter(([, name]) => Boolean(name && name !== 'none'));

  // Tải song song các lớp chưa có trong cache để tránh vượt giới hạn 3 giây của Discord
  const loadedImages = await Promise.all(
    orderedLayers.map(([slot, name]) => getCachedImage(slot, name))
  );

  const canvas = createCanvas(CANVAS_W, CANVAS_H);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (const img of loadedImages) {
    if (img) ctx.drawImage(img, 0, 0, CANVAS_W, CANVAS_H);
  }

  return canvas.toBuffer('image/png');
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
