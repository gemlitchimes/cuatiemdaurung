const {
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require('discord.js');
const { SEEDS, MATERIALS } = require('../utils/gameItems');

module.exports = {
    name: 'store',
    aliases: ['st', 'tiem', 'mua'],
    description: 'Mở Tiệm Hạt Giống & Nguyên Liệu Rừng Đêm',
    async execute(message, args, db, userData, supabase) {
        const ownerId = message.author.id;

        const seedLines = Object.values(SEEDS)
            .map(s => `${s.emoji} **${s.name}** (${s.hours}h) — **${s.cost.toLocaleString('en-US')}** <:strawberry:1577198966016049264> *(Thu: ${s.normalYield.toLocaleString('en-US')} ~ ${s.caredYield.toLocaleString('en-US')})*`)
            .join('\n');

        const matLines = Object.values(MATERIALS)
            .map(m => `${m.emoji} **${m.name}** — **${m.cost.toLocaleString('en-US')}** <:strawberry:1577198966016049264>\n└ *${m.desc}*`)
            .join('\n');

        const embed = new EmbedBuilder()
            .setColor('#ff99af')
            .setTitle('🏪 Tiệm Hạt Giống & Nguyên Liệu Ánh Trăng')
            .setDescription('Chào mừng em ghé tiệm! Hãy chọn hạt giống để mang về `mvuon` gieo trồng, hoặc mua nguyên liệu để `mchetac` trang sức nhé.')
            .addFields(
                { name: '🌱 Hạt Giống Vườn Dâu', value: seedLines },
                { name: '<:mat:1582215609742262323> Nguyên Liệu Chế Tác', value: matLines }
            )
            .setFooter({ text: 'Dạ Khúc Rừng Thẳm • Có thể mua tối đa 50 món mỗi lượt' });

        const seedMenu = new StringSelectMenuBuilder()
            .setCustomId('store_buy_seed')
            .setPlaceholder('🌱 Chọn Hạt Giống muốn mua...')
            .addOptions(
                Object.values(SEEDS).map(s =>
                    new StringSelectMenuOptionBuilder()
                        .setLabel(`${s.name} (${s.cost.toLocaleString('en-US')} Dâu)`)
                        .setDescription(`Thời gian trồng: ${s.hours} tiếng`)
                        .setValue(s.id)
                        .setEmoji(s.emoji)
                )
            );

        const matMenu = new StringSelectMenuBuilder()
            .setCustomId('store_buy_mat')
            .setPlaceholder('🪨 Chọn Nguyên Liệu Chế Tác muốn mua...')
            .addOptions(
                Object.values(MATERIALS).map(m =>
                    new StringSelectMenuOptionBuilder()
                        .setLabel(`${m.name} (${m.cost.toLocaleString('en-US')} Dâu)`)
                        .setDescription(m.desc.slice(0, 90))
                        .setValue(m.id)
                        .setEmoji(m.emoji)
                )
            );

        const msg = await message.reply({
            embeds: [embed],
            components: [
                new ActionRowBuilder().addComponents(seedMenu),
                new ActionRowBuilder().addComponents(matMenu)
            ]
        });

        const collector = msg.createMessageComponentCollector({ time: 300000 });

        collector.on('collect', async i => {
            if (i.user.id !== ownerId) {
                return i.reply({ content: '🥀 Em hãy tự gõ lệnh `mstore` để mở gian hàng riêng nhé!', ephemeral: true });
            }

            if (!i.isStringSelectMenu()) return;

            const itemId = i.values[0];
            const item = SEEDS[itemId] || MATERIALS[itemId];
            if (!item) return;

            const modalId = `modal_store_${itemId}_${i.id}`;
            const modal = new ModalBuilder()
                .setCustomId(modalId)
                .setTitle(`Mua ${item.name}`.slice(0, 45));

            const qtyInput = new TextInputBuilder()
                .setCustomId('buy_qty')
                .setLabel(`Số lượng (1 - 50) | Giá: ${item.cost.toLocaleString('en-US')} Dâu/món`)
                .setStyle(TextInputStyle.Short)
                .setPlaceholder('1')
                .setValue('1')
                .setRequired(true);

            modal.addComponents(new ActionRowBuilder().addComponents(qtyInput));
            await i.showModal(modal);

            try {
                const submit = await i.awaitModalSubmit({
                    filter: m => m.customId === modalId && m.user.id === ownerId,
                    time: 60000
                });

                const rawQty = submit.fields.getTextInputValue('buy_qty').trim();
                const qty = Number(rawQty);
                if (!Number.isInteger(qty) || qty <= 0 || qty > 50) {
                    return submit.reply({ content: '🌫️ Số lượng không hợp lệ! Em chỉ được mua số nguyên từ **1 đến 50** món mỗi lượt.', ephemeral: true });
                }

                const totalCost = item.cost * qty;
                const { data: paid, error: spendError } = await supabase.rpc('try_spend_dau', {
                    p_user_id: ownerId,
                    p_cost: totalCost
                });

                if (spendError) {
                    console.error('❌ Lỗi RPC try_spend_dau (store):', spendError);
                    return submit.reply({ content: `❌ Lỗi hệ thống khi thanh toán: \`${spendError.message}\``, ephemeral: true });
                }

                if (!paid) {
                    return submit.reply({
                        content: `🥀 Túi gấm của em không đủ **${totalCost.toLocaleString('en-US')}** <:strawberry:1577198966016049264> để mua **${qty}x ${item.name}**!`,
                        ephemeral: true
                    });
                }

                const { data: newQty, error: itemError } = await supabase.rpc('add_item', {
                    p_user_id: ownerId,
                    p_item_id: item.id,
                    p_qty: qty
                });

                if (itemError) {
                    console.error('❌ Lỗi RPC add_item (store):', itemError);
                    await supabase.rpc('update_dau', {
                        p_user_id: ownerId,
                        p_amount: totalCost
                    });
                    return submit.reply({
                        content: `❌ Lỗi thêm vật phẩm vào túi đồ (đã hoàn lại **${totalCost.toLocaleString('en-US')}** <:strawberry:1577198966016049264>): \`${itemError.message}\``,
                        ephemeral: true
                    });
                }

                return submit.reply({
                    content: `<:win:1582217645334466724> Đã mua thành công **${qty}x ${item.emoji} ${item.name}** (-**${totalCost.toLocaleString('en-US')}** <:strawberry:1577198966016049264>)!\n*(Trong túi đồ **minv** hiện có: **${newQty}** cái)*`,
                    ephemeral: true
                });
            } catch (err) {
                // Hết thời gian nhập modal (60s) hoặc người dùng bấm Hủy
            }
        });
    }
};