const {
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');
const { SEEDS, MATERIALS, JEWELRY_ITEMS } = require('../utils/gameItems');
const { updatePetAffection } = require('../utils/affection');

module.exports = {
    name: 'inv',
    aliases: ['i', 'kho', 'tui'],
    description: 'Kiểm tra túi đồ hạt giống, nguyên liệu và trang sức đã chế tác',
    async execute(message, args, db, userData, supabase) {
        const ownerId = message.author.id;
        let selectedJewelId = null;
        let selectedHusbandId = null; // Lưu ID dòng user_pets của anh chồng được chọn để tặng quà
        let isChoosingHusband = false;

        const fetchHusbands = async () => {
            const { data } = await supabase
                .from('user_pets')
                .select('id, affection, pets(name)')
                .eq('user_id', ownerId)
                .order('id', { ascending: true });
            return data || [];
        };

        const renderInventory = async () => {
            const { data: rows } = await supabase
                .from('user_items')
                .select('item_id, quantity')
                .eq('user_id', ownerId)
                .gt('quantity', 0);

            const items = rows || [];
            const seedList = [];
            const matList = [];
            const jewelList = [];

            for (const r of items) {
                if (SEEDS[r.item_id]) {
                    const s = SEEDS[r.item_id];
                    seedList.push(`${s.emoji} **${s.name}**: \`x${r.quantity}\``);
                } else if (MATERIALS[r.item_id]) {
                    const m = MATERIALS[r.item_id];
                    matList.push(`${m.emoji} **${m.name}**: \`x${r.quantity}\``);
                } else if (JEWELRY_ITEMS[r.item_id]) {
                    const j = JEWELRY_ITEMS[r.item_id];
                    jewelList.push({
                        ...j,
                        qty: Number(r.quantity),
                        line: `${j.emoji} **${j.name}**: \`x${r.quantity}\` *(Bán: ${j.sellPrice.toLocaleString('en-US')} <:strawberry:1577198966016049264>)*`
                    });
                }
            }

            const embed = new EmbedBuilder()
                .setColor('#ff99af')
                .setTitle(`<:tui:1582216119060533319> Túi Đồ Rừng Đêm Của ${message.author.username}`)
                .setThumbnail(message.author.displayAvatarURL({ dynamic: true }))
                .addFields(
                    {
                        name: '🌱 Hạt Giống (Dùng tại `mvuon`)',
                        value: seedList.length > 0 ? seedList.join('\n') : '*Trống*'
                    },
                    {
                        name: '<:mat:1582215609742262323> Nguyên Liệu Chế Tác (Dùng tại `mchetac`)',
                        value: matList.length > 0 ? matList.join('\n') : '*Trống*'
                    },
                    {
                        name: '💎 Trang Sức Đã Chế Tác',
                        value: jewelList.length > 0 ? jewelList.map(j => j.line).join('\n') : '*Chưa có trang sức nào*'
                    }
                )
                .setFooter({ text: 'Dạ Khúc Rừng Thẳm • Chọn trang sức bên dưới để Bán hoặc Tặng 1 Anh Chồng' });

            const components = [];

            if (jewelList.length > 0) {
                if (!jewelList.some(j => j.id === selectedJewelId)) {
                    selectedJewelId = jewelList[0].id;
                }
                const activeJewel = jewelList.find(j => j.id === selectedJewelId);

                const selectMenu = new StringSelectMenuBuilder()
                    .setCustomId('inv_select_jewel')
                    .setPlaceholder('💎 Chọn trang sức muốn sử dụng...')
                    .addOptions(
                        jewelList.map(j =>
                            new StringSelectMenuOptionBuilder()
                                .setLabel(`${j.name} (x${j.qty})`)
                                .setDescription(`Bán: ${j.sellPrice.toLocaleString('en-US')} Dâu | Tặng 1 chồng: +${j.giftBonus.toLocaleString('en-US')} Dâu`)
                                .setValue(j.id)
                                .setEmoji(j.emoji)
                                .setDefault(j.id === activeJewel.id)
                        )
                    );

                const actionRow = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId('inv_sell_jewel')
                        .setLabel(`Bán 1 Cái (+${activeJewel.sellPrice.toLocaleString('en-US')} Dâu)`)
                        .setStyle(ButtonStyle.Success)
                        .setEmoji('<:ban:1582216590940971059>'),
                    new ButtonBuilder()
                        .setCustomId('inv_open_gift_menu')
                        .setLabel(`Tặng 1 Anh Chồng (+${activeJewel.giftBonus.toLocaleString('en-US')} Dâu)`)
                        .setStyle(ButtonStyle.Primary)
                        .setEmoji('<:prg_3:1582079926033715460>')
                );

                components.push(new ActionRowBuilder().addComponents(selectMenu), actionRow);

                // Nếu người chơi đang mở bước chọn 1 anh chồng để tặng món trang sức hiện tại
                if (isChoosingHusband) {
                    const husbands = await fetchHusbands();
                    if (husbands.length > 0) {
                        if (!husbands.some(h => String(h.id) === String(selectedHusbandId))) {
                            selectedHusbandId = String(husbands[0].id);
                        }

                        const husbandMenu = new StringSelectMenuBuilder()
                            .setCustomId('inv_select_husband')
                            .setPlaceholder('💖 Chọn 1 anh chồng để trao tặng món trang sức này...')
                            .addOptions(
                                husbands.slice(0, 25).map(h =>
                                    new StringSelectMenuOptionBuilder()
                                        .setLabel(h.pets?.name || `Anh chồng #${h.id}`)
                                        .setDescription(`Cảm tình hiện tại: ${Number(h.affection || 0).toLocaleString('en-US')} điểm`)
                                        .setValue(String(h.id))
                                        .setEmoji('💖')
                                        .setDefault(String(h.id) === String(selectedHusbandId))
                                )
                            );

                        const confirmRow = new ActionRowBuilder().addComponents(
                            new ButtonBuilder()
                                .setCustomId('inv_confirm_gift')
                                .setLabel(`Xác Nhận Tặng ${activeJewel.name}`)
                                .setStyle(ButtonStyle.Danger)
                                .setEmoji('🎁'),
                            new ButtonBuilder()
                                .setCustomId('inv_cancel_gift')
                                .setLabel('Hủy')
                                .setStyle(ButtonStyle.Secondary)
                        );

                        components.push(
                            new ActionRowBuilder().addComponents(husbandMenu),
                            confirmRow
                        );
                    }
                }
            }

            return { embeds: [embed], components };
        };

        const initialPayload = await renderInventory();
        const msg = await message.reply(initialPayload);
        const collector = msg.createMessageComponentCollector({ time: 300000 });

        collector.on('collect', async i => {
            if (i.user.id !== ownerId) {
                return i.reply({ content: '🥀 Đừng lục túi đồ của cư dân khác chứ!', ephemeral: true });
            }

            if (i.isStringSelectMenu() && i.customId === 'inv_select_jewel') {
                selectedJewelId = i.values[0];
                const updated = await renderInventory();
                return i.update(updated);
            }

            if (i.isStringSelectMenu() && i.customId === 'inv_select_husband') {
                selectedHusbandId = i.values[0];
                const updated = await renderInventory();
                return i.update(updated);
            }

            if (i.isButton() && i.customId === 'inv_cancel_gift') {
                isChoosingHusband = false;
                const updated = await renderInventory();
                return i.update(updated);
            }

            // BÁN 1 TRANG SỨC ĐỔI DÂU
            if (i.isButton() && i.customId === 'inv_sell_jewel') {
                const jewel = JEWELRY_ITEMS[selectedJewelId];
                if (!jewel) return;

                const { data: consumed } = await supabase.rpc('consume_items', {
                    p_user_id: ownerId,
                    p_items: [{ item_id: jewel.id, qty: 1 }]
                });

                if (!consumed) {
                    return i.reply({ content: '🥀 Em không còn món trang sức này trong túi nữa!', ephemeral: true });
                }

                const { data: newBalance } = await supabase.rpc('update_dau', {
                    p_user_id: ownerId,
                    p_amount: jewel.sellPrice
                });

                const updated = await renderInventory();
                await i.update(updated);
                return i.followUp({
                    content: `<:ban:1582216590940971059> Thương nhân rừng đêm đã thu mua **1x ${jewel.emoji} ${jewel.name}** với giá **${jewel.sellPrice.toLocaleString('en-US')}** <:strawberry:1577198966016049264>! *(Túi gấm: **${Number(newBalance).toLocaleString('en-US')}** <:strawberry:1577198966016049264>)*`,
                    ephemeral: true
                });
            }

            // MỞ MENU CHỌN 1 ANH CHỒNG ĐỂ TẶNG
            if (i.isButton() && i.customId === 'inv_open_gift_menu') {
                const jewel = JEWELRY_ITEMS[selectedJewelId];
                if (!jewel) return;

                const myHusbands = await fetchHusbands();
                if (myHusbands.length === 0) {
                    return i.reply({
                        content: '<:trang:1582217096413319228> Em chưa rước anh chồng nào về góc riêng nên chưa có ai nhận quà cả! Hãy ghé `mshop` hoặc chờ `mruoc` đón chồng về trước nhé.',
                        ephemeral: true
                    });
                }

                isChoosingHusband = true;
                if (!selectedHusbandId || !myHusbands.some(h => String(h.id) === String(selectedHusbandId))) {
                    selectedHusbandId = String(myHusbands[0].id);
                }

                const updated = await renderInventory();
                return i.update(updated);
            }

            // XÁC NHẬN TẶNG 1 MÓN TRANG SỨC CHO ĐÚNG 1 ANH CHỒNG ĐÃ CHỌN
            if (i.isButton() && i.customId === 'inv_confirm_gift') {
                const jewel = JEWELRY_ITEMS[selectedJewelId];
                if (!jewel) return;

                const myHusbands = await fetchHusbands();
                const targetHusband = myHusbands.find(h => String(h.id) === String(selectedHusbandId));

                if (!targetHusband) {
                    isChoosingHusband = false;
                    const updated = await renderInventory();
                    await i.update(updated);
                    return i.followUp({
                        content: '🥀 Không tìm thấy anh chồng em muốn tặng quà!',
                        ephemeral: true
                    });
                }

                const { data: consumed } = await supabase.rpc('consume_items', {
                    p_user_id: ownerId,
                    p_items: [{ item_id: jewel.id, qty: 1 }]
                });

                if (!consumed) {
                    isChoosingHusband = false;
                    const updated = await renderInventory();
                    await i.update(updated);
                    return i.followUp({ content: '🥀 Em không còn món trang sức này trong túi nữa!', ephemeral: true });
                }

                // Chỉ hồi 100% Độ No & Tâm Trạng cho đúng anh chồng được chọn
                await supabase
                    .from('user_pets')
                    .update({ hunger: 100, happiness: 100 })
                    .eq('id', targetHusband.id)
                    .eq('user_id', ownerId);

                const affectionGain = jewel.affectionBonus ?? 50;
                const affRes = await updatePetAffection(
                    supabase,
                    targetHusband.id,
                    targetHusband.affection || 0,
                    affectionGain
                );

                const { data: newBalance } = await supabase.rpc('update_dau', {
                    p_user_id: ownerId,
                    p_amount: jewel.giftBonus
                });

                isChoosingHusband = false;
                const updated = await renderInventory();
                await i.update(updated);

                const husbandName = targetHusband.pets?.name || 'anh chồng';
                const levelUpNotice = affRes.leveledUp
                    ? `\n🎊 **Thăng cấp cảm tình!** Quan hệ với **${husbandName}** đã tiến lên **Cấp ${affRes.newLevel.level} • ${affRes.newLevel.emoji} ${affRes.newLevel.title}**!`
                    : '';

                return i.followUp({
                    content:
                        `<:prg_3:1582079926033715460> Em đã trao tặng **1x ${jewel.emoji} ${jewel.name}** cho riêng anh chồng **${husbandName}**!\n` +
                        `• **${husbandName}** hồi đầy **100% Độ No & 100% Tâm Trạng**, nhận **+${affectionGain} điểm cảm tình**.\n` +
                        `• Anh yêu xúc động tặng lại em **${jewel.giftBonus.toLocaleString('en-US')}** <:strawberry:1577198966016049264> làm quà cảm ơn! *(Túi gấm: **${Number(newBalance).toLocaleString('en-US')}** <:strawberry:1577198966016049264>)*` +
                        levelUpNotice,
                    ephemeral: true
                });
            }
        });
    }
};