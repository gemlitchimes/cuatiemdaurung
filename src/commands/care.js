const {
  EmbedBuilder,
  ActionRowBuilder,
  AttachmentBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const { getAffectionInfo, updatePetAffection } = require('../utils/affection');
const {
  getRemoteManifest,
  resolveBodyKey,
  normalizeLayers,
  hasEquippedOutfit,
  renderEquippedBuffer,
} = require('../utils/petRenderer');

// Dùng chung toàn module để chặn mở 2 bảng mcare rồi bấm Nhận Quà / Cho Ăn cùng lúc
const busyUsers = new Set();

// Tương thích cả discord.js mới (MessageFlags.Ephemeral) lẫn cũ (ephemeral: true)
const EPHEMERAL_OPT = MessageFlags?.Ephemeral
  ? { flags: MessageFlags.Ephemeral }
  : { ephemeral: true };

const FOOD_MENU = [
  { id: '1', name: 'Trà Sữa', emoji: '🧋', price: 3000 },
  { id: '2', name: 'Gà Rán', emoji: '🍗', price: 5000 },
  { id: '3', name: 'Sushi', emoji: '🍣', price: 10000 },
  { id: '4', name: 'Salad Trộn', emoji: '🥗', price: 2000 },
  { id: '5', name: 'Mì Cay', emoji: '🌶️', price: 4000 },
  { id: '6', name: 'Pizza', emoji: '🍕', price: 6000 },
  { id: '7', name: 'Hamburger', emoji: '🍔', price: 5000 },
  { id: '8', name: 'Kem', emoji: '🍦', price: 2000 },
  { id: '9', name: 'Bít tết', emoji: '🥩', price: 12000 },
  { id: '10', name: 'Lẩu', emoji: '🍲', price: 15000 },
];

const QUEST_LIST = [
  { cmd: 'manxin', desc: 'em ra bìa rừng xin lộc (`manxin`) mang về mua món ngon cho anh' },
  { cmd: 'mdaily', desc: 'em ghé điểm danh dưới ánh trăng (`mdaily`) để nhận lộc đêm nay' },
  { cmd: 'mcuoc', desc: 'em thử vận may giữa rừng đêm (`mcuoc`) để góp thêm lộc cho hai đứa' },
  { cmd: 'mdomin', desc: 'em đi thám hiểm dò mìn (`mdomin`) để thử cảm giác mạnh' },
];

const checkIsSameDayVN = (time1, time2) => {
  const d1 = new Date(Number(time1) + 7 * 3600 * 1000);
  const d2 = new Date(Number(time2) + 7 * 3600 * 1000);
  return (
    d1.getUTCFullYear() === d2.getUTCFullYear() &&
    d1.getUTCMonth() === d2.getUTCMonth() &&
    d1.getUTCDate() === d2.getUTCDate()
  );
};

async function safeEditReply(interaction, payload, fallbackMessage) {
  try {
    return await interaction.editReply(payload);
  } catch (err) {
    if (err?.code === 50027 || err?.code === 10062) {
      if (fallbackMessage && fallbackMessage.editable) {
        return await fallbackMessage.edit(payload).catch(() => null);
      }
      return null;
    }
    throw err;
  }
}

module.exports = {
  name: 'care',
  aliases: ['chamsoc', 'cs', 'henho', 'hh'],
  description: 'Chăm sóc, dỗ dành và hẹn hò cùng anh chồng dưới ánh trăng',
  async execute(message, args, db, userData, supabase) {
    const userId = message.author.id;
    const TWELVE_HOURS = 12 * 60 * 60 * 1000;

    const { data: myPetsChecked, error: fetchPetsErr } = await supabase
      .from('user_pets')
      .select('*, pets(name, image_url, likes, hates)')
      .eq('user_id', userId)
      .order('id', { ascending: true });

    if (fetchPetsErr) {
      console.error('[care] Lỗi đọc user_pets:', fetchPetsErr);
      return message.reply('🌫️ Khu rừng đêm đang trục trặc kết nối, em thử gọi lại lệnh `mcare` sau giây lát nhé!');
    }

    if (!myPetsChecked || myPetsChecked.length === 0) {
      return message.reply(
        '<:trang:1582217096413319228> Em chưa rước anh chồng nào về khu rừng đêm cả! Hãy dùng lệnh `mshop` để đón chồng yêu nhé.'
      );
    }

    const validPets = myPetsChecked.filter((p) => p.pets);
    if (validPets.length === 0) {
      return message.reply('🌫️ Dữ liệu anh chồng đang lỗi, em báo Người Gác Rừng kiểm tra giúp nhé!');
    }

    const petOptions = validPets.slice(0, 25).map((p) =>
      new StringSelectMenuOptionBuilder()
        .setLabel(p.pets.name)
        .setValue(p.id.toString())
        .setEmoji('<:trang:1582217096413319228>')
    );
    const petMenu = new StringSelectMenuBuilder()
      .setCustomId('select_pet_to_care')
      .setPlaceholder('Chọn anh chồng em muốn chăm sóc...')
      .addOptions(petOptions);

    const msg = await message.reply({
      content: '<:win:1582217645334466724> Em hãy chọn anh chồng muốn hẹn hò đêm nay nhé:',
      components: [new ActionRowBuilder().addComponents(petMenu)],
    });

    const collector = msg.createMessageComponentCollector({
      idle: 180000,
      time: 900000,
    });

    collector.on('collect', async (i) => {
      if (i.user.id !== userId) {
        return i
          .reply({
            content: '🥀 Đừng lén ghé thăm anh chồng của người khác chứ!',
            ...EPHEMERAL_OPT,
          })
          .catch(() => {});
      }

      if (busyUsers.has(userId)) {
        return i
          .reply({
            content: '⏳ Đợi anh yêu xử lý xong thao tác vừa rồi nhé!',
            ...EPHEMERAL_OPT,
          })
          .catch(() => {});
      }

      busyUsers.add(userId);
      const now = Date.now();

      try {
        await i.deferUpdate();
      } catch (err) {
        busyUsers.delete(userId);
        if (err?.code === 10062 || err?.code === 40060) return;
        console.error('[care] deferUpdate error:', err);
        return;
      }

      try {
        if (i.isStringSelectMenu() && i.customId === 'select_pet_to_care') {
          const currentPetId = parseInt(i.values[0], 10);
          const payload = await getDashboardPayload(currentPetId);
          if (!payload) {
            await i.followUp({ content: '🥀 Không tìm thấy anh chồng này nữa rồi!', ...EPHEMERAL_OPT });
            return;
          }
          await safeEditReply(i, payload, msg);
          return;
        }

        if (i.isButton() && i.customId.startsWith('btnBack_')) {
          const currentPetId = parseInt(i.customId.split('_')[1], 10);
          const payload = await getDashboardPayload(currentPetId);
          if (!payload) {
            await i.followUp({ content: '🥀 Không tìm thấy anh chồng này nữa rồi!', ...EPHEMERAL_OPT });
            return;
          }
          await safeEditReply(i, payload, msg);
          return;
        }

        if (
          i.isButton() &&
          (i.customId.startsWith('btnHarvest_') ||
            i.customId.startsWith('btnQuest_') ||
            i.customId.startsWith('btnFeed_'))
        ) {
          const [action, petIdStr] = i.customId.split('_');
          const currentPetId = parseInt(petIdStr, 10);

          const { data: petData, error: petFetchErr } = await supabase
            .from('user_pets')
            .select('*, pets(*)')
            .eq('id', currentPetId)
            .eq('user_id', userId)
            .maybeSingle();

          if (petFetchErr || !petData || !petData.pets) {
            await i.followUp({
              content: '🥀 Không tìm thấy dữ liệu của anh chồng này, em mở lại `mcare` nhé!',
              ...EPHEMERAL_OPT,
            });
            return;
          }

          if (action === 'btnHarvest') {
            if (now - Number(petData.last_harvest || 0) < TWELVE_HOURS && Number(petData.last_harvest || 0) !== 0) {
              await i.followUp({
                content: '⏳ Anh yêu vẫn đang miệt mài gom góp dưới ánh trăng! Em quay lại sau 12 tiếng nhé.',
                ...EPHEMERAL_OPT,
              });
              return;
            }
            if (petData.hunger < 50 || petData.happiness < 50) {
              await i.followUp({
                content:
                  '🥀 Chồng yêu đang đói bụng và tủi thân nên dỗi không chịu làm việc rồi! Em mau cho anh ăn đi nhé.',
                ...EPHEMERAL_OPT,
              });
              return;
            }

            const newHunger = Math.max(0, petData.hunger - 20);
            const newHappiness = Math.max(0, petData.happiness - 10);

            // Khóa lạc quan theo last_harvest cũ để chống nhận quà trùng 2 lần
            let harvestQuery = supabase
              .from('user_pets')
              .update({
                last_harvest: now,
                hunger: newHunger,
                happiness: newHappiness,
              })
              .eq('id', currentPetId)
              .eq('user_id', userId);

            if (petData.last_harvest === null || petData.last_harvest === undefined) {
              harvestQuery = harvestQuery.is('last_harvest', null);
            } else {
              harvestQuery = harvestQuery.eq('last_harvest', petData.last_harvest);
            }

            const { data: updatedPet, error: petUpdErr } = await harvestQuery.select('id').maybeSingle();

            if (petUpdErr || !updatedPet) {
              await i.followUp({
                content: '⏳ Quà vừa được nhận hoặc có lỗi kết nối, em kiểm tra lại nhé!',
                ...EPHEMERAL_OPT,
              });
              return;
            }

            const { error: rpcErr } = await supabase.rpc('update_dau', {
              p_user_id: userId,
              p_amount: 20000,
            });

            if (rpcErr) {
              console.error('[care] Lỗi update_dau khi harvest:', rpcErr);
              // Hoàn lại trạng thái pet nếu cộng Dâu thất bại
              await supabase
                .from('user_pets')
                .update({
                  last_harvest: petData.last_harvest,
                  hunger: petData.hunger,
                  happiness: petData.happiness,
                })
                .eq('id', currentPetId)
                .eq('user_id', userId);

              await i.followUp({
                content: '🌫️ Có lỗi khi cộng Dâu vào túi gấm, em bấm nhận lại nhé!',
                ...EPHEMERAL_OPT,
              });
              return;
            }

            const payload = await getDashboardPayload(currentPetId);
            if (payload) await safeEditReply(i, payload, msg);
            await i.followUp({
              content: `<:win:1582217645334466724> Em đã nhận được **20.000** <:strawberry:1577198966016049264> từ anh chồng **${petData.pets.name}**! *(Độ no và tâm trạng của anh yêu giảm đi đôi chút)*`,
              ...EPHEMERAL_OPT,
            });
            return;
          }

          if (action === 'btnQuest') {
            if (!petData.daily_quest || now - Number(petData.last_quest_reset || 0) > 24 * 60 * 60 * 1000) {
              const randomQuest = QUEST_LIST[Math.floor(Math.random() * QUEST_LIST.length)];

              const { error: questErr } = await supabase
                .from('user_pets')
                .update({
                  daily_quest: randomQuest.cmd,
                  quest_status: false,
                  last_quest_reset: now,
                })
                .eq('id', currentPetId)
                .eq('user_id', userId);

              if (questErr) {
                console.error('[care] Lỗi tạo daily_quest:', questErr);
                await i.followUp({ content: '🌫️ Không thể nhận tâm nguyện lúc này, em thử lại nhé!', ...EPHEMERAL_OPT });
                return;
              }

              await i.followUp({
                content: `📜 **Tâm nguyện đêm nay:**\nAnh yêu **${petData.pets.name}** muốn ${randomQuest.desc}!\n*(Em hãy ra ngoài kênh chat gõ lệnh \`${randomQuest.cmd}\` để chiều lòng chồng nhé — hoàn thành nhận **+30 điểm cảm tình**)*`,
                ...EPHEMERAL_OPT,
              });
              return;
            }

            if (!petData.quest_status) {
              const q = QUEST_LIST.find((item) => item.cmd === petData.daily_quest);
              await i.followUp({
                content: `📜 **Tâm nguyện chưa hoàn thành:**\nAnh chồng **${petData.pets.name}** vẫn đang đợi ${q ? q.desc : 'em hoàn thành tâm nguyện'}!\n*(Em hãy gõ lệnh \`${petData.daily_quest}\` ở bên ngoài kênh chat để nhận thưởng từ anh nhé)*`,
                ...EPHEMERAL_OPT,
              });
              return;
            }

            await i.followUp({
              content: '<:win:1582217645334466724> Em đã chiều lòng anh yêu xong hôm nay rồi! Hẹn em vào đêm mai nhé.',
              ...EPHEMERAL_OPT,
            });
            return;
          }

          if (action === 'btnFeed') {
            const isSameDay = checkIsSameDayVN(now, petData.last_fed || 0);
            const currentFeedCount = isSameDay ? petData.feed_count || 0 : 0;

            if (currentFeedCount >= 3) {
              await i.followUp({
                content:
                  '<:trang:1582217096413319228> Chồng yêu đã no căng bụng (**3/3 bữa** hôm nay) rồi! Em hẹn anh bữa ngon vào ngày mai nhé.',
                ...EPHEMERAL_OPT,
              });
              return;
            }

            const foodOptions = FOOD_MENU.map((f) =>
              new StringSelectMenuOptionBuilder()
                .setLabel(`${f.name} (${f.price} Dâu)`)
                .setValue(`feed_${currentPetId}_${f.id}`)
                .setEmoji(f.emoji)
            );
            const feedMenu = new StringSelectMenuBuilder()
              .setCustomId('menu_feed_pet')
              .setPlaceholder('Chọn món ngon dâng chồng yêu...')
              .addOptions(foodOptions);

            const row = new ActionRowBuilder().addComponents(feedMenu);
            const backRow = new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId(`btnBack_${currentPetId}`)
                .setLabel('Quay lại góc riêng')
                .setStyle(ButtonStyle.Secondary)
            );

            await safeEditReply(
              i,
              {
                content:
                  '<:che_tac:1582214650253021235> **Tiệm Ẩm Thực Ánh Trăng**\n<:strawberry:1577198966016049264> sẽ được trừ trực tiếp khi em chọn món cho chồng yêu:',
                embeds: [],
                files: [],
                attachments: [],
                components: [row, backRow],
              },
              msg
            );
            return;
          }
        }

        if (i.isStringSelectMenu() && i.customId === 'menu_feed_pet') {
          const [, petIdStr, foodId] = i.values[0].split('_');
          const currentPetId = parseInt(petIdStr, 10);
          const food = FOOD_MENU.find((f) => f.id === foodId);
          if (!food) return;

          const { data: petData, error: petFetchErr } = await supabase
            .from('user_pets')
            .select('*, pets(*)')
            .eq('id', currentPetId)
            .eq('user_id', userId)
            .maybeSingle();

          if (petFetchErr || !petData || !petData.pets) return;

          const isSameDay = checkIsSameDayVN(now, petData.last_fed || 0);
          const currentFeedCount = isSameDay ? petData.feed_count || 0 : 0;

          if (currentFeedCount >= 3) {
            await i.followUp({
              content:
                '<:trang:1582217096413319228> Chồng yêu đã no căng bụng (**3/3 bữa** hôm nay) rồi! Em hẹn anh bữa ngon vào ngày mai nhé.',
              ...EPHEMERAL_OPT,
            });
            return;
          }

          const { data: paidFood, error: spendErr } = await supabase.rpc('try_spend_dau', {
            p_user_id: userId,
            p_cost: food.price,
          });
          if (spendErr || !paidFood) {
            await i.followUp({
              content: '🥀 Túi gấm của em không đủ <:strawberry:1577198966016049264> để mua món này cho anh rồi!',
              ...EPHEMERAL_OPT,
            });
            return;
          }

          const likes = petData.pets.likes
            ? String(petData.pets.likes).split(',').map((s) => s.trim())
            : [];
          const hates = petData.pets.hates
            ? String(petData.pets.hates).split(',').map((s) => s.trim())
            : [];

          let msgReply = '';
          let affectionDelta = 10;

          if (likes.includes(foodId)) {
            petData.hunger = Math.min(100, petData.hunger + 30);
            petData.happiness = Math.min(100, petData.happiness + 20);
            affectionDelta = 25;
            const { error: bonusErr } = await supabase.rpc('update_dau', {
              p_user_id: userId,
              p_amount: 5000,
            });
            if (bonusErr) console.error('[care] Lỗi cộng thưởng món thích:', bonusErr);
            msgReply = `🥰 **Ngọt ngào quá!** Anh chồng **${petData.pets.name}** CỰC KỲ THÍCH món ${food.emoji} ${food.name} em chọn.\n• Thưởng nóng **5.000** <:strawberry:1577198966016049264> & **+25 điểm cảm tình**!`;
          } else if (hates.includes(foodId)) {
            petData.hunger = Math.min(100, petData.hunger + 10);
            petData.happiness = Math.max(0, petData.happiness - 30);
            affectionDelta = -15;

            const { data: econ } = await supabase
              .from('economy')
              .select('dau')
              .eq('user_id', userId)
              .maybeSingle();

            const penalty = Math.min(5000, Math.max(0, Number(econ?.dau || 0)));
            let actualPenalty = 0;
            if (penalty > 0) {
              const { data: paidPenalty, error: penErr } = await supabase.rpc('try_spend_dau', {
                p_user_id: userId,
                p_cost: penalty,
              });
              if (!penErr && paidPenalty) actualPenalty = penalty;
            }

            msgReply = `🥀 **Ôi không!** Chồng yêu **${petData.pets.name}** RẤT GHÉT món ${food.emoji} ${food.name} nên đã đẩy ra ngay.\n• Tốn **${actualPenalty.toLocaleString('en-US')}** <:strawberry:1577198966016049264> dỗ anh & **-15 điểm cảm tình**!`;
          } else {
            petData.hunger = Math.min(100, petData.hunger + 20);
            petData.happiness = Math.min(100, petData.happiness + 5);
            affectionDelta = 10;
            msgReply = `😋 Anh yêu **${petData.pets.name}** đã ăn hết món ${food.emoji} ${food.name} em mang tới (**+10 điểm cảm tình**).`;
          }

          const { error: feedUpdErr } = await supabase
            .from('user_pets')
            .update({
              hunger: petData.hunger,
              happiness: petData.happiness,
              last_fed: now,
              feed_count: currentFeedCount + 1,
            })
            .eq('id', currentPetId)
            .eq('user_id', userId);

          if (feedUpdErr) console.error('[care] Lỗi cập nhật sau khi cho ăn:', feedUpdErr);

          const affResult = await updatePetAffection(
            supabase,
            currentPetId,
            petData.affection || 0,
            affectionDelta
          );
          if (affResult?.leveledUp) {
            msgReply += `\n🎊 **Thăng cấp cảm tình!** Quan hệ với **${petData.pets.name}** đã tiến lên **Cấp ${affResult.newLevel.level} • ${affResult.newLevel.emoji} ${affResult.newLevel.title}**!`;
          }

          const payload = await getDashboardPayload(currentPetId);
          if (payload) await safeEditReply(i, payload, msg);
          await i.followUp({ content: msgReply, ...EPHEMERAL_OPT });
        }
      } catch (err) {
        if (err?.code === 50027 || err?.code === 10062) return;
        console.error('[care] interaction error:', err);
        await i
          .followUp({ content: 'Có lỗi nhỏ xảy ra, em bấm lại nhé.', ...EPHEMERAL_OPT })
          .catch(() => {});
      } finally {
        busyUsers.delete(userId);
      }
    });

    collector.on('end', async () => {
      await msg.edit({ components: [] }).catch(() => {});
    });

    async function getDashboardPayload(petId) {
      const currentTime = Date.now();
      const { data: p, error: dashErr } = await supabase
        .from('user_pets')
        .select('*, pets(*)')
        .eq('id', petId)
        .eq('user_id', userId)
        .maybeSingle();

      if (dashErr || !p || !p.pets) return null;

      const safeHunger = Math.max(0, Math.min(100, Number(p.hunger || 0)));
      const safeHappiness = Math.max(0, Math.min(100, Number(p.happiness || 0)));
      const hFilled = Math.floor(safeHunger / 10);
      const hapFilled = Math.floor(safeHappiness / 10);

      const hBar =
        '<:pet_status_1:1582081733430345748>'.repeat(hFilled) +
        '<:pet_status_3:1582082387167289444>'.repeat(10 - hFilled);
      const hapBar =
        '<:pet_status_2:1582081216721719308>'.repeat(hapFilled) +
        '<:pet_status_3:1582082387167289444>'.repeat(10 - hapFilled);
      const aff = getAffectionInfo(p.affection || 0);

      let harvestStatus = '⏳ Anh yêu đang chuẩn bị quà...';
      if (currentTime - Number(p.last_harvest || 0) >= TWELVE_HOURS || Number(p.last_harvest || 0) === 0) {
        harvestStatus =
          safeHunger < 50 || safeHappiness < 50
            ? '🥀 Đang dỗi (Đói bụng / Tủi thân)'
            : '<:win:1582217645334466724> Đã sẵn sàng tặng quà cho em!';
      }

      const isSameDay = checkIsSameDayVN(currentTime, p.last_fed || 0);
      const displayFeedCount = isSameDay ? p.feed_count || 0 : 0;
      const feedStatusText = displayFeedCount >= 3 ? 'Đã no căng (3/3 bữa)' : `Đã dùng ${displayFeedCount}/3 bữa`;

      const isNewQuestAvailable =
        !p.daily_quest || currentTime - Number(p.last_quest_reset || 0) > 24 * 60 * 60 * 1000;
      const showQuestDone = p.quest_status && !isNewQuestAvailable;

      const embed = new EmbedBuilder()
        .setColor('#ff99af')
        .setTitle(`<:trang:1582217096413319228> Góc Riêng Của Anh Chồng: ${p.pets.name}`)
        .setDescription(
          `**Trạng thái của chồng yêu:**\n` +
            `🍽️ Độ no: ${hBar} **${safeHunger}%**\n` +
            `💖 Tâm trạng: ${hapBar} **${safeHappiness}%**\n` +
            `${aff.emoji} Cảm tình (**Cấp ${aff.level} • ${aff.title}**):\n` +
            `${aff.bar} **${aff.percent}%** *(${aff.progressText})*\n` +
            `<:che_tac:1582214650253021235> Bữa ăn hôm nay: **${feedStatusText}**\n\n` +
            `**Quà <:strawberry:1577198966016049264> từ anh:** ${harvestStatus}`
        )
        .setFooter({
          text: 'Lưu ý: Nếu em bỏ đói quá 3 đêm dài, anh chồng sẽ rời đi và mang theo 50k Dâu làm lộ phí!',
        });

      const files = [];
      if (p.custom_avatar_url) {
        embed.setImage(p.custom_avatar_url);
      } else if (hasEquippedOutfit(p.equipped_layers)) {
        try {
          const manifest = await getRemoteManifest(false);
          const bodyKey = resolveBodyKey(p.pets?.name, manifest?.body || []);
          const layers = normalizeLayers(p.equipped_layers, bodyKey);
          const buf = await renderEquippedBuffer(layers);
          files.push(new AttachmentBuilder(buf, { name: 'pet_equipped.png' }));
          embed.setImage('attachment://pet_equipped.png');
        } catch (renderErr) {
          console.error('[care] Lỗi render trang phục:', renderErr);
          if (p.pets?.image_url) embed.setImage(p.pets.image_url);
        }
      } else if (p.pets?.image_url) {
        embed.setImage(p.pets.image_url);
      }

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`btnFeed_${petId}`)
          .setLabel('Cho Anh Ăn')
          .setStyle(ButtonStyle.Success)
          .setEmoji('🍽️'),
        new ButtonBuilder()
          .setCustomId(`btnQuest_${petId}`)
          .setLabel(showQuestDone ? 'Đã Chiều Lòng' : 'Tâm Nguyện')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('📜'),
        new ButtonBuilder()
          .setCustomId(`btnHarvest_${petId}`)
          .setLabel('Nhận Quà')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('<:win:1582217645334466724>')
      );

      const backRow = new ActionRowBuilder().addComponents(petMenu);
      return {
        content: '<:win:1582217645334466724> Em hãy chọn anh chồng muốn hẹn hò đêm nay nhé:',
        embeds: [embed],
        files,
        attachments: [],
        components: [row, backRow],
      };
    }
  },
};
