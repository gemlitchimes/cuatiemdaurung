const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
} = require('discord.js');
const {
  SLOTS,
  getItemPrice,
  resolveBodyKey,
  getRemoteManifest,
  listSlotItems,
  normalizeLayers,
  hasEquippedOutfit,
  renderEquippedBuffer,
} = require('../utils/petRenderer');

const PAGE_SIZE = 25;
const activeCollectors = new Map();

async function loadPetWardrobe(supabase, userPetId) {
  const { data, error } = await supabase
    .from('user_pet_wardrobes')
    .select('slot, item_id')
    .eq('user_pet_id', userPetId);

  if (error) {
    console.error('[thaydo] loadPetWardrobe error:', error);
    return new Set();
  }
  return new Set((data || []).map((r) => `${r.slot}:${r.item_id}`));
}

function getPendingPurchases(layers, ownedSet) {
  const items = [];
  let totalCost = 0;

  for (const slotMeta of SLOTS) {
    const slot = slotMeta.key;
    if (slot === 'body') continue;
    const itemName = layers[slot];
    if (!itemName || itemName === 'none') continue;
    if (slot === 'bg' && itemName === 'default') continue;

    // Nếu đang mặc outfit thì không tính tiền top/bottom
    if (layers.outfit && (slot === 'top' || slot === 'bottom')) continue;

    if (!ownedSet.has(`${slot}:${itemName}`)) {
      const price = getItemPrice(slot, itemName);
      items.push({ slot, item: itemName, price });
      totalCost += price;
    }
  }

  return { items, totalCost };
}

async function buildPayload(userId, session, locked = false) {
  const { pets, activePetId, layers, ownedSet, activeSlot, page, buffer, manifest } = session;
  const activePet = pets.find((p) => String(p.id) === String(activePetId)) || pets[0];
  const file = new AttachmentBuilder(buffer, { name: 'thu_do.png' });

  if (locked) {
    return {
      content: `✅ Đã cập nhật đồ cho **${activePet.name}**.`,
      files: [file],
      attachments: [],
      components: [],
    };
  }

  const activeMeta = SLOTS.find((s) => s.key === activeSlot) || SLOTS[0];
  const allItems = await listSlotItems(activeSlot, activePet, manifest);
  const totalPages = Math.max(1, Math.ceil(allItems.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(0, page), totalPages - 1);
  session.page = safePage;

  const pageItems = allItems.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const { totalCost } = getPendingPurchases(layers, ownedSet);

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

  const itemPlaceholder = pageItems.length
    ? totalPages > 1
      ? `2. Chọn ${activeMeta.label} (Trang ${safePage + 1}/${totalPages})`
      : `2. Chọn ${activeMeta.label}`
    : `Chưa có món cho ${activeMeta.label}`;

  const itemSelect = new StringSelectMenuBuilder()
    .setCustomId(`thaydo_item_${userId}`)
    .setPlaceholder(itemPlaceholder)
    .setDisabled(pageItems.length === 0)
    .addOptions(
      pageItems.length
        ? pageItems.map((name) => {
            const owned = activeSlot === 'body' || ownedSet.has(`${activeSlot}:${name}`);
            const price = getItemPrice(activeSlot, name);
            return {
              label: name.slice(0, 100),
              value: name.slice(0, 100),
              description: owned ? 'Đã sở hữu' : `${price.toLocaleString('en-US')} Dâu (Thử miễn phí)`,
              default: layers[activeSlot] === name,
            };
          })
        : [{ label: 'Trống', value: 'none' }]
    );

  const doneLabel =
    totalCost > 0
      ? `Mua & Mặc (${totalCost.toLocaleString('en-US')} Dâu)`
      : 'Lưu & Xong';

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
      .setLabel(doneLabel.slice(0, 80))
      .setStyle(ButtonStyle.Success)
  );

  const components = [
    new ActionRowBuilder().addComponents(petSelect),
    new ActionRowBuilder().addComponents(slotSelect),
    new ActionRowBuilder().addComponents(itemSelect),
    buttons,
  ];

  if (totalPages > 1) {
    components.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`thaydo_prev_${userId}`)
          .setLabel('◀ Trang trước')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(safePage === 0),
        new ButtonBuilder()
          .setCustomId(`thaydo_pageinfo_${userId}`)
          .setLabel(`Trang ${safePage + 1}/${totalPages}`)
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(true),
        new ButtonBuilder()
          .setCustomId(`thaydo_next_${userId}`)
          .setLabel('Trang sau ▶')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(safePage >= totalPages - 1)
      )
    );
  }

  return {
    content: `**${activePet.name}** — ${activeMeta.label}`,
    files: [file],
    attachments: [],
    components,
  };
}

module.exports = {
  name: 'thaydo',
  aliases: ['td', 'outfit', 'do'],
  description: 'Thử và thay đồ riêng cho từng chồng đã sở hữu',
  async execute(message, args, db, userData, supabase) {
    const userId = message.author.id;

    // Đóng phiên thay đồ cũ nếu user mở lệnh lần nữa
    const prevCollector = activeCollectors.get(userId);
    if (prevCollector) {
      prevCollector.stop('replaced');
    }

    const [manifest, petsRes] = await Promise.all([
      getRemoteManifest(true),
      supabase
        .from('user_pets')
        .select('id, pet_id, custom_avatar_url, equipped_layers, pets(name, image_url)')
        .eq('user_id', userId)
        .order('id', { ascending: true }),
    ]);

    const { data: rows, error } = petsRes;
    if (error || !rows || rows.length === 0) {
      return message.reply('Bạn chưa sở hữu chồng nào để thay đồ.');
    }

    const manifestBodies = Array.isArray(manifest?.body) ? manifest.body : [];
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
    const layers = normalizeLayers(firstPet.equipped_layers, firstPet.bodyKey);
    const [ownedSet, buffer] = await Promise.all([
      loadPetWardrobe(supabase, firstPet.id),
      renderEquippedBuffer(layers),
    ]);

    const session = {
      manifest,
      pets,
      activePetId: firstPet.id,
      activeSlot: 'outfit',
      page: 0,
      layers,
      ownedSet,
      buffer,
      isProcessing: false,
    };

    const msg = await message.reply(await buildPayload(userId, session, false));

    const collector = msg.createMessageComponentCollector({
      time: 10 * 60 * 1000,
    });
    activeCollectors.set(userId, collector);

    collector.on('collect', async (interaction) => {
      if (interaction.user.id !== userId) {
        return interaction.reply({
          content: 'Bạn không thể thao tác trên tủ đồ của người khác.',
          ephemeral: true,
        });
      }

      if (session.isProcessing) {
        return interaction.reply({
          content: 'Đang xử lý thao tác trước đó, đợi một chút nhé.',
          ephemeral: true,
        });
      }

      session.isProcessing = true;
      try {
        await interaction.deferUpdate();

        const activePet =
          session.pets.find((p) => String(p.id) === String(session.activePetId)) || session.pets[0];

        if (interaction.isStringSelectMenu()) {
          if (interaction.customId === `thaydo_pet_${userId}`) {
            const picked = session.pets.find((p) => String(p.id) === interaction.values[0]);
            if (picked) {
              session.activePetId = picked.id;
              session.page = 0;
              session.layers = normalizeLayers(picked.equipped_layers, picked.bodyKey);
              const [nextOwned, nextBuf] = await Promise.all([
                loadPetWardrobe(supabase, picked.id),
                renderEquippedBuffer(session.layers),
              ]);
              session.ownedSet = nextOwned;
              session.buffer = nextBuf;
            }
            await interaction.editReply(await buildPayload(userId, session, false));
            return;
          }

          if (interaction.customId === `thaydo_slot_${userId}`) {
            session.activeSlot = interaction.values[0];
            session.page = 0;
            await interaction.editReply(await buildPayload(userId, session, false));
            return;
          }

          if (interaction.customId === `thaydo_item_${userId}`) {
            const slot = session.activeSlot;
            const itemName = interaction.values[0];
            if (!itemName || itemName === 'none') return;

            if (slot === 'body') {
              session.layers.body = activePet.bodyKey;
            } else {
              session.layers[slot] = itemName;
              // Tự tháo xung đột outfit <-> top/bottom
              if (slot === 'outfit') {
                session.layers.top = null;
                session.layers.bottom = null;
              } else if (slot === 'top' || slot === 'bottom') {
                session.layers.outfit = null;
              }
            }

            session.buffer = await renderEquippedBuffer(session.layers);
            await interaction.editReply(await buildPayload(userId, session, false));
            return;
          }
        }

        if (interaction.isButton()) {
          if (interaction.customId === `thaydo_prev_${userId}`) {
            session.page = Math.max(0, session.page - 1);
            await interaction.editReply(await buildPayload(userId, session, false));
            return;
          }

          if (interaction.customId === `thaydo_next_${userId}`) {
            session.page += 1;
            await interaction.editReply(await buildPayload(userId, session, false));
            return;
          }

          if (interaction.customId === `thaydo_clear_${userId}`) {
            if (session.activeSlot !== 'body') session.layers[session.activeSlot] = null;
          } else if (interaction.customId === `thaydo_drop_outfit_${userId}`) {
            session.layers.outfit = null;
          } else if (interaction.customId === `thaydo_reset_${userId}`) {
            session.layers = normalizeLayers({}, activePet.bodyKey);
          } else if (interaction.customId === `thaydo_done_${userId}`) {
            // Đọc lại tủ đồ mới nhất từ DB trước khi tính tiền
            session.ownedSet = await loadPetWardrobe(supabase, activePet.id);
            const { items: toBuy, totalCost } = getPendingPurchases(session.layers, session.ownedSet);

            if (totalCost > 0) {
              const { data: paid, error: rpcErr } = await supabase.rpc('try_spend_dau', {
                p_user_id: userId,
                p_cost: totalCost,
              });

              if (rpcErr || !paid) {
                await interaction.followUp({
                  content: `Không đủ **${totalCost.toLocaleString('en-US')} Dâu** để mua ${toBuy.length} món mới cho **${activePet.name}**.`,
                  ephemeral: true,
                });
                return;
              }

              const wardrobeRows = toBuy.map((x) => ({
                user_pet_id: activePet.id,
                user_id: userId,
                slot: x.slot,
                item_id: x.item,
              }));

              const { error: wardrobeErr } = await supabase
                .from('user_pet_wardrobes')
                .upsert(wardrobeRows, { onConflict: 'user_pet_id,slot,item_id' });

              if (wardrobeErr) {
                console.error('[thaydo] upsert wardrobe failed, refunding:', wardrobeErr);
                await supabase.rpc('update_dau', { p_user_id: userId, p_amount: totalCost });
                await interaction.followUp({
                  content: 'Có lỗi khi lưu tủ đồ, Dâu đã được hoàn lại. Bạn thử bấm lại nhé.',
                  ephemeral: true,
                });
                return;
              }

              for (const x of toBuy) {
                session.ownedSet.add(`${x.slot}:${x.item}`);
              }
            }

            // Nếu đã về mặc định (không mặc món nào) thì lưu {} để care.js hiển thị ảnh mặc định
            const layersToSave = hasEquippedOutfit(session.layers) ? session.layers : {};
            const { error: updateErr } = await supabase
              .from('user_pets')
              .update({
                equipped_layers: layersToSave,
                custom_avatar_url: null,
              })
              .eq('id', activePet.id)
              .eq('user_id', userId);

            if (updateErr) {
              console.error('[thaydo] update user_pets error:', updateErr);
              await interaction.followUp({
                content: 'Đã mở khóa đồ nhưng lưu trạng thái mặc thất bại, bạn bấm lại nút lưu nhé.',
                ephemeral: true,
              });
              return;
            }

            activePet.equipped_layers = { ...layersToSave };
            session.buffer = await renderEquippedBuffer(session.layers);
            await interaction.editReply(await buildPayload(userId, session, true));
            collector.stop('done');
            return;
          }

          session.buffer = await renderEquippedBuffer(session.layers);
          await interaction.editReply(await buildPayload(userId, session, false));
        }
      } catch (err) {
        console.error('[thaydo] interaction error:', err);
        await interaction
          .followUp({ content: 'Có lỗi xảy ra khi cập nhật tủ đồ, bạn thử lại nhé.', ephemeral: true })
          .catch(() => {});
      } finally {
        session.isProcessing = false;
      }
    });

    collector.on('end', async (_, reason) => {
      if (activeCollectors.get(userId) === collector) {
        activeCollectors.delete(userId);
      }
      if (reason !== 'done') {
        await msg.edit({ components: [] }).catch(() => {});
      }
    });
  },
};
