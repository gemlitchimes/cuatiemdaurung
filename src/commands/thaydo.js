const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
} = require('discord.js');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const CANVAS_W = 702;
const CANVAS_H = 768;
const ASSETS_BASE = 'https://assests-4lf.pages.dev/careAssets';
const MANIFEST_URL = `${ASSETS_BASE}/manifest.json`;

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

const SHOES_OVER_BOTTOM = new Set(['Giày bốt', 'Giày loafers', 'boots_combat_black', 'slippers_plush']);

const ramCache = new Map();
const sessions = new Map();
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
  const target = foldText(petName);
  const exact = manifestBodies.find((n) => String(n).trim() === String(petName).trim());
  if (exact) return exact;

  const folded = manifestBodies.find((n) => foldText(n) === target);
  if (folded) return folded;

  return String(petName || '').trim();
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
      console.warn(`[thaydo] manifest fetch ${res.status}: ${MANIFEST_URL}`);
      return manifestCache.data || {};
    }
    const data = await res.json();
    if (data && typeof data === 'object') {
      manifestCache = { data, expiresAt: now + 5 * 60 * 1000 };
      return data;
    }
  } catch (err) {
    console.warn('[thaydo] manifest fetch error:', err?.message || err);
  }

  return manifestCache.data || {};
}

async function listSlotItems(slot, pet, manifest) {
  const data = manifest || (await getRemoteManifest());
  if (slot === 'body') {
    const bodies = Array.isArray(data?.body) ? data.body : [];
    const matched = resolveBodyKey(pet?.name, bodies);
    if (matched && (!bodies.length || bodies.includes(matched))) {
      return [matched];
    }
    return matched ? [matched] : bodies;
  }

  const list = Array.isArray(data?.[slot]) ? data[slot] : [];
  return list
    .map((name) => String(name).replace(/\.png$/i, '').trim())
    .filter(Boolean);
}

function normalizeLayers(raw, bodyKey, manifest) {
  const bgs = Array.isArray(manifest?.bg) ? manifest.bg : [];
  const defaultBg = bgs.includes('default') ? 'default' : (bgs[0] || null);

  const base = {
    bg: defaultBg,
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
  return {
    ...base,
    ...raw,
    body: bodyKey,
  };
}

async function getCachedImage(slot, name) {
  if (!name || name === 'none') return null;
  const cleanName = String(name).replace(/\.png$/i, '').trim();
  if (!cleanName || cleanName.includes('/') || cleanName.includes('\\')) return null;

  const key = `${slot}/${cleanName}`;
  if (ramCache.has(key)) return ramCache.get(key);

  const url = `${ASSETS_BASE}/${slot}/${encodeURIComponent(`${cleanName}.png`)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`[thaydo] image ${res.status}: ${url}`);
      return null;
    }

    const arrayBuffer = await res.arrayBuffer();
    const img = await loadImage(Buffer.from(arrayBuffer));
    ramCache.set(key, img);
    return img;
  } catch (err) {
    console.warn(`[thaydo] image load error (${url}):`, err?.message || err);
    return null;
  }
}

async function drawLayer(ctx, slot, name) {
  const img = await getCachedImage(slot, name);
  if (img) ctx.drawImage(img, 0, 0, CANVAS_W, CANVAS_H);
}

async function renderBuffer(layers) {
  const canvas = createCanvas(CANVAS_W, CANVAS_H);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const shoeOverBottom = layers.shoes && SHOES_OVER_BOTTOM.has(layers.shoes);

  await drawLayer(ctx, 'bg', layers.bg);
  await drawLayer(ctx, 'body', layers.body);

  if (!shoeOverBottom) await drawLayer(ctx, 'shoes', layers.shoes);

  if (layers.outfit) {
    await drawLayer(ctx, 'outfit', layers.outfit);
  } else {
    await drawLayer(ctx, 'bottom', layers.bottom);
    await drawLayer(ctx, 'top', layers.top);
  }

  if (shoeOverBottom) await drawLayer(ctx, 'shoes', layers.shoes);

  await drawLayer(ctx, 'body_acc', layers.body_acc);
  await drawLayer(ctx, 'face_acc', layers.face_acc);
  await drawLayer(ctx, 'head_acc', layers.head_acc);

  return canvas.toBuffer('image/png');
}

async function loadPetWardrobe(supabase, userPetId) {
  const { data } = await supabase
    .from('user_pet_wardrobes')
    .select('slot, item_id')
    .eq('user_pet_id', userPetId);
  return new Set((data || []).map((r) => `${r.slot}:${r.item_id}`));
}

async function buildPayload(userId, session, locked = false) {
  const { pets, activePetId, layers, ownedSet, activeSlot, buffer, manifest } = session;
  const activePet = pets.find((p) => String(p.id) === String(activePetId)) || pets[0];
  const file = new AttachmentBuilder(buffer, { name: 'thu_do.png' });

  if (locked) {
    return {
      content: `✅ Đã cập nhật đồ cho **${activePet.name}**.`,
      files: [file],
      components: [],
    };
  }

  const activeMeta = SLOTS.find((s) => s.key === activeSlot) || SLOTS[0];
  const items = (await listSlotItems(activeSlot, activePet, manifest)).slice(0, 25);

  const petSelect = new StringSelectMenuBuilder()
    .setCustomId(`thaydo_pet_${userId}`)
    .setPlaceholder('0. Chọn chồng đã sở hữu')
    .addOptions(
      pets.slice(0, 25).map((p) => ({
        label: String(p.name).slice(0, 100),
        value: String(p.id),
        default: String(p.id) === String(activePet.id),
      }))
    );

  const slotSelect = new StringSelectMenuBuilder()
    .setCustomId(`thaydo_slot_${userId}`)
    .setPlaceholder('1. Chọn lớp')
    .addOptions(
      SLOTS.map((s) => ({
        label: s.label,
        value: s.key,
        default: s.key === activeSlot,
      }))
    );

  const itemSelect = new StringSelectMenuBuilder()
    .setCustomId(`thaydo_item_${userId}`)
    .setPlaceholder(items.length ? `2. Chọn ${activeMeta.label}` : `Chưa có món cho ${activeMeta.label}`)
    .setDisabled(items.length === 0)
    .addOptions(
      items.length
        ? items.map((name) => {
            const owned = activeSlot === 'body' || ownedSet.has(`${activeSlot}:${name}`);
            const price = getItemPrice(activeSlot, name);
            return {
              label: name.slice(0, 100),
              value: name.slice(0, 100),
              description: owned ? 'Đã sở hữu' : `${price.toLocaleString('en-US')} Dâu`,
              default: layers[activeSlot] === name,
            };
          })
        : [{ label: 'Trống', value: 'none' }]
    );

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`thaydo_clear_${userId}`)
      .setLabel('Bỏ món này')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(activeSlot === 'body'),
    new ButtonBuilder()
      .setCustomId(`thaydo_drop_outfit_${userId}`)
      .setLabel('Bỏ outfit')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(!layers.outfit),
    new ButtonBuilder()
      .setCustomId(`thaydo_reset_${userId}`)
      .setLabel('Mặc định')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(`thaydo_done_${userId}`)
      .setLabel('Xong')
      .setStyle(ButtonStyle.Success)
  );

  return {
    content: `**${activePet.name}** — ${activeMeta.label}`,
    files: [file],
    components: [
      new ActionRowBuilder().addComponents(petSelect),
      new ActionRowBuilder().addComponents(slotSelect),
      new ActionRowBuilder().addComponents(itemSelect),
      buttons,
    ],
  };
}

module.exports = {
  name: 'thaydo',
  description: 'Thay đồ riêng cho từng chồng đã sở hữu',
  async execute(message, args, db, userData, supabase) {
    const userId = message.author.id;
    const manifest = await getRemoteManifest(true);
    const manifestBodies = Array.isArray(manifest?.body) ? manifest.body : [];

    const { data: rows, error } = await supabase
      .from('user_pets')
      .select('id, pet_id, custom_avatar_url, equipped_layers, pets(name, image_url)')
      .eq('user_id', userId)
      .order('id', { ascending: true });

    if (error || !rows || rows.length === 0) {
      return message.reply('Bạn chưa sở hữu chồng nào để thay đồ.');
    }

    const pets = rows.map((r) => {
      const petName = r.pets?.name || `pet_${r.pet_id}`;
      return {
        id: r.id,
        pet_id: r.pet_id,
        name: petName,
        bodyKey: resolveBodyKey(petName, manifestBodies),
        default_image: r.pets?.image_url || null,
        custom_avatar_url: r.custom_avatar_url || null,
        equipped_layers: r.equipped_layers || {},
      };
    });

    const firstPet = pets[0];
    const layers = normalizeLayers(firstPet.equipped_layers, firstPet.bodyKey, manifest);
    const ownedSet = await loadPetWardrobe(supabase, firstPet.id);
    const buffer = await renderBuffer(layers);

    const session = {
      manifest,
      pets,
      activePetId: firstPet.id,
      activeSlot: 'body',
      layers,
      ownedSet,
      buffer,
    };
    sessions.set(userId, session);

    const msg = await message.reply(await buildPayload(userId, session, false));

    const collector = msg.createMessageComponentCollector({
      time: 10 * 60 * 1000,
      filter: (i) => i.user.id === userId,
    });

    collector.on('collect', async (interaction) => {
      const current = sessions.get(userId);
      if (!current) {
        return interaction.reply({ content: 'Phiên đã hết, gõ lại `thaydo`.', ephemeral: true });
      }

      const activePet =
        current.pets.find((p) => String(p.id) === String(current.activePetId)) || current.pets[0];

      if (interaction.isStringSelectMenu()) {
        if (interaction.customId === `thaydo_pet_${userId}`) {
          const picked = current.pets.find((p) => String(p.id) === interaction.values[0]);
          if (!picked) return;
          current.activePetId = picked.id;
          current.layers = normalizeLayers(picked.equipped_layers, picked.bodyKey, current.manifest);
          current.ownedSet = await loadPetWardrobe(supabase, picked.id);
          current.buffer = await renderBuffer(current.layers);
          await interaction.update(await buildPayload(userId, current, false));
          return;
        }

        if (interaction.customId === `thaydo_slot_${userId}`) {
          current.activeSlot = interaction.values[0];
          await interaction.update(await buildPayload(userId, current, false));
          return;
        }

        if (interaction.customId === `thaydo_item_${userId}`) {
          const slot = current.activeSlot;
          const itemName = interaction.values[0];
          if (!itemName || itemName === 'none') return;

          if (slot === 'body') {
            current.layers.body = activePet.bodyKey;
          } else {
            const owned = current.ownedSet.has(`${slot}:${itemName}`);
            if (!owned) {
              const price = getItemPrice(slot, itemName);
              const { data: paid, error: rpcErr } = await supabase.rpc('try_spend_dau', {
                p_user_id: userId,
                p_cost: price,
              });
              if (rpcErr || !paid) {
                return interaction.reply({
                  content: `Không đủ ${price.toLocaleString('en-US')} Dâu để mua món này cho ${activePet.name}.`,
                  ephemeral: true,
                });
              }

              await supabase.from('user_pet_wardrobes').upsert({
                user_pet_id: activePet.id,
                user_id: userId,
                slot,
                item_id: itemName,
              });
              current.ownedSet.add(`${slot}:${itemName}`);
            }
            current.layers[slot] = itemName;
          }

          current.buffer = await renderBuffer(current.layers);
          await interaction.update(await buildPayload(userId, current, false));
          return;
        }
      }

      if (interaction.isButton()) {
        if (interaction.customId === `thaydo_clear_${userId}`) {
          if (current.activeSlot !== 'body') current.layers[current.activeSlot] = null;
        } else if (interaction.customId === `thaydo_drop_outfit_${userId}`) {
          current.layers.outfit = null;
        } else if (interaction.customId === `thaydo_reset_${userId}`) {
          current.layers = normalizeLayers({}, activePet.bodyKey, current.manifest);
        } else if (interaction.customId === `thaydo_done_${userId}`) {
          await interaction.deferUpdate();
          const finalBuf = await renderBuffer(current.layers);

          await supabase
            .from('user_pets')
            .update({ equipped_layers: current.layers })
            .eq('id', activePet.id)
            .eq('user_id', userId);

          activePet.equipped_layers = { ...current.layers };
          current.buffer = finalBuf;
          await msg.edit(await buildPayload(userId, current, true));
          sessions.delete(userId);
          collector.stop('done');
          return;
        }

        current.buffer = await renderBuffer(current.layers);
        await interaction.update(await buildPayload(userId, current, false));
      }
    });

    collector.on('end', async (_, reason) => {
      if (reason !== 'done') {
        sessions.delete(userId);
        await msg.edit({ components: [] }).catch(() => {});
      }
    });
  },
};
