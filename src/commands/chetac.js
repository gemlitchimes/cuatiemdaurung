const {
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');
const { CRAFT_IMAGES, MATERIALS, RECIPES } = require('../utils/gameItems');

const buildProgressBar = (percent) => {
    const clamped = Math.max(0, Math.min(100, percent));
    const filled = Math.round(clamped / 10);
    return '💎'.repeat(filled) + '<:prg_2:1582079029178277908>'.repeat(10 - filled) + ` **${Math.floor(clamped)}%**`;
};

module.exports = {
    name: 'chetac',
    aliases: ['ct', 'craft', 'ren'],
    description: 'Chế tác trang sức ánh trăng từ nguyên liệu trong túi',
    async execute(message, args, db, userData, supabase) {
        const ownerId = message.author.id;

        const renderWorkshop = async () => {
            const now = Date.now();
            let { data: workshop } = await supabase
                .from('user_workshops')
                .select('*')
                .eq('user_id', ownerId)
                .maybeSingle();

            if (!workshop) {
                const { data: created } = await supabase
                    .from('user_workshops')
                    .insert([{ user_id: ownerId }])
                    .select()
                    .single();
                workshop = created;
            }

            // TRẠNG THÁI 0: BÀN CHẾ TÁC TRỐNG -> HIỂN THỊ CÔNG THỨC & KIỂM TRA NGUYÊN LIỆU TRONG TÚI
            if (!workshop || !workshop.item_id || !RECIPES[workshop.item_id]) {
                const { data: matRows } = await supabase
                    .from('user_items')
                    .select('item_id, quantity')
                    .eq('user_id', ownerId)
                    .like('item_id', 'mat_%');

                const bagMap = {};
                (matRows || []).forEach(r => { bagMap[r.item_id] = Number(r.quantity); });

                const recipeLines = Object.values(RECIPES).map(r => {
                    const canCraft = r.ingredients.every(ing => (bagMap[ing.id] || 0) >= ing.qty);
                    const statusIcon = canCraft ? '✅' : '❌';
                    const ingText = r.ingredients
                        .map(ing => {
                            const m = MATERIALS[ing.id];
                            const have = bagMap[ing.id] || 0;
                            return `${m.emoji} ${m.name} (**${have}/${ing.qty}**)`;
                        })
                        .join(' • ');

                    return `${statusIcon} ${r.emoji} **${r.name}** (${r.hours}h) — Giá trị: ${r.normalSell.toLocaleString('en-US')} ~ **${r.perfectSell.toLocaleString('en-US')}** <:strawberry:1577198966016049264>\n└ *Cần:* ${ingText}`;
                }).join('\n\n');

                const embed = new EmbedBuilder()
                    .setColor('#ff99af')
                    .setTitle(`<:che_tac:1582214650253021235> Xưởng Chế Tác Ánh Trăng Của ${message.author.username}`)
                    .setDescription(
                        `Chọn bản vẽ trang sức bên dưới để bắt đầu chế tác (mua thêm nguyên liệu tại \`mstore\`):\n\n` +
                        `${recipeLines}\n\n` +
                        `*<:win:1582217645334466724> Thành phẩm hoàn tất sẽ được cất vào túi đồ \`minv\` để em tự do trưng bày, bán đổi Dâu hoặc tặng anh chồng!*`
                    )
                    .setImage(CRAFT_IMAGES.workbench)
                    .setFooter({ text: 'Dạ Khúc Rừng Thẳm • Nhớ vào Mài Giũa giữa chừng để đạt phẩm chất Hoàn Mỹ' });

                const selectMenu = new StringSelectMenuBuilder()
                    .setCustomId('chetac_start')
                    .setPlaceholder('💎 Chọn trang sức muốn chế tác...')
                    .addOptions(
                        Object.values(RECIPES).map(r => {
                            const canCraft = r.ingredients.every(ing => (bagMap[ing.id] || 0) >= ing.qty);
                            return new StringSelectMenuOptionBuilder()
                                .setLabel(`${r.name} (${canCraft ? 'Đủ nguyên liệu' : 'Thiếu nguyên liệu'})`)
                                .setDescription(`Thời gian: ${r.hours}h | Hoàn Mỹ: ${r.perfectSell.toLocaleString('en-US')} Dâu`)
                                .setValue(r.id)
                                .setEmoji(r.emoji);
                        })
                    );

                return {
                    embeds: [embed],
                    components: [new ActionRowBuilder().addComponents(selectMenu)]
                };
            }

            const recipe = RECIPES[workshop.item_id];
            const startedAt = Number(workshop.started_at);
            const polishDueAt = Number(workshop.polish_due_at);
            const finishAt = Number(workshop.finish_at);
            const totalDuration = Math.max(1, finishAt - startedAt);
            const progress = ((now - startedAt) / totalDuration) * 100;

            // TRẠNG THÁI 3: HOÀN THÀNH -> CẤT VÀO TÚI ĐỒ (minv)
            if (now >= finishAt) {
                const value = workshop.is_polished ? recipe.perfectSell : recipe.normalSell;
                const gradeText = workshop.is_polished
                    ? '<:win:1582217645334466724> **Phẩm Chất Hoàn Mỹ** (Đã mài giũa tinh xảo)'
                    : '<:trang:1582217096413319228> **Phẩm Chất Tiêu Chuẩn** (Chưa mài giũa)';

                const embed = new EmbedBuilder()
                    .setColor('#57F287')
                    .setTitle(`${recipe.emoji} ${recipe.name} Đã Hoàn Thiện!`)
                    .setDescription(
                        `Món trang sức lấp lánh ánh trăng đã nằm gọn trong hộp nhung!\n\n` +
                        `• **Đánh giá:** ${gradeText}\n` +
                        `• **Giá trị ước tính:** **${value.toLocaleString('en-US')}** <:strawberry:1577198966016049264>\n\n` +
                        `👉 Bấm nút bên dưới để cất vào túi đồ \`minv\` (tại đó em có thể **Bán đổi Dâu** hoặc **Tặng Anh Chồng** bất cứ lúc nào).`
                    )
                    .setImage(CRAFT_IMAGES.done[recipe.id])
                    .setFooter({ text: 'Dạ Khúc Rừng Thẳm • Bấm Nhận Thành Phẩm để giải phóng bàn chế tác' });

                const row = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId('chetac_claim')
                        .setLabel('Cất Thành Phẩm Vào Túi (minv)')
                        .setStyle(ButtonStyle.Success)
                        .setEmoji('<:tui:1582216119060533319>')
                );

                return { embeds: [embed], components: [row] };
            }

            // TRẠNG THÁI 2: CẦN MÀI GIŨA
            if (now >= polishDueAt && !workshop.is_polished) {
                const embed = new EmbedBuilder()
                    .setColor('#FEE75C')
                    .setTitle(`<:mai_giua:1582215278056710277> Phôi Đá Quý Cần Được Mài Giũa!`)
                    .setDescription(
                        `Khung bạc của **${recipe.name}** đã nguội, bề mặt đá nguyệt quang đang phủ lớp bụi khoáng mờ. Em hãy mài giũa ngay để nâng tầm giá trị lên **${recipe.perfectSell.toLocaleString('en-US')}** <:strawberry:1577198966016049264>!\n\n` +
                        `• **Tiến độ:** ${buildProgressBar(progress)}\n` +
                        `• **Hoàn tất vào:** <t:${Math.floor(finishAt / 1000)}:R>`
                    )
                    .setImage(CRAFT_IMAGES.polish)
                    .setFooter({ text: 'Bấm nút Mài Giũa Tinh Xảo bên dưới trước khi hết giờ!' });

                const row = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId('chetac_polish')
                        .setLabel('Mài Giũa Tinh Xảo')
                        .setStyle(ButtonStyle.Primary)
                        .setEmoji('<:win:1582217645334466724>'),
                    new ButtonBuilder()
                        .setCustomId('chetac_refresh')
                        .setLabel('Làm Mới')
                        .setStyle(ButtonStyle.Secondary)
                        .setEmoji('<:lam_moi:1582214072978382859>')
                );

                return { embeds: [embed], components: [row] };
            }

            // TRẠNG THÁI 1: ĐANG NUNG & UỐN KHUNG BẠC
            const polishStatus = workshop.is_polished
                ? `<:win:1582217645334466724> Đã mài giũa hoàn mỹ (Giá trị: **${recipe.perfectSell.toLocaleString('en-US')}** <:strawberry:1577198966016049264>)`
                : `<:mai_giua:1582215278056710277> Mở mài giũa vào <t:${Math.floor(polishDueAt / 1000)}:R>`;

            const embed = new EmbedBuilder()
                .setColor('#ff99af')
                .setTitle(`<:nung:1582214940440264754> Đang Chế Tác: ${recipe.name}`)
                .setDescription(
                    `Ngọn lửa lam đang uốn nắn từng đường chỉ bạc cho **${recipe.name}**...\n\n` +
                    `• **Tiến độ:** ${buildProgressBar(progress)}\n` +
                    `• **Công đoạn:** ${polishStatus}\n` +
                    `• **Hoàn thiện dự kiến:** <t:${Math.floor(finishAt / 1000)}:R>`
                )
                .setImage(CRAFT_IMAGES.forging)
                .setFooter({ text: 'Dạ Khúc Rừng Thẳm • Gõ lại mchetac hoặc bấm Làm Mới để kiểm tra' });

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('chetac_refresh')
                    .setLabel('Làm Mới Tiến Độ')
                    .setStyle(ButtonStyle.Secondary)
                    .setEmoji('<:lam_moi:1582214072978382859>')
            );

            return { embeds: [embed], components: [row] };
        };

        const initialPayload = await renderWorkshop();
        const msg = await message.reply(initialPayload);
        const collector = msg.createMessageComponentCollector({ time: 300000 });

        collector.on('collect', async i => {
            if (i.user.id !== ownerId) {
                return i.reply({ content: '🥀 Đừng chạm vào bàn chế tác của nghệ nhân khác nhé!', ephemeral: true });
            }

            // 1. TRỪ NGUYÊN LIỆU & BẮT ĐẦU CHẾ TÁC
            if (i.isStringSelectMenu() && i.customId === 'chetac_start') {
                const recipe = RECIPES[i.values[0]];
                if (!recipe) return;

                const { data: current } = await supabase
                    .from('user_workshops')
                    .select('item_id')
                    .eq('user_id', ownerId)
                    .maybeSingle();

                if (current && current.item_id) {
                    return i.reply({ content: '<:nung:1582214940440264754> Bàn chế tác của em đang bận chế tác món khác rồi!', ephemeral: true });
                }

                const payloadItems = recipe.ingredients.map(ing => ({ item_id: ing.id, qty: ing.qty }));
                const { data: consumed } = await supabase.rpc('consume_items', {
                    p_user_id: ownerId,
                    p_items: payloadItems
                });

                if (!consumed) {
                    const needList = recipe.ingredients
                        .map(ing => `${MATERIALS[ing.id].emoji} **${ing.qty}x ${MATERIALS[ing.id].name}**`)
                        .join(', ');
                    return i.reply({
                        content: `🥀 Em chưa đủ nguyên liệu để chế tác **${recipe.name}**!\nCần có: ${needList}\n*(Ghé \`mstore\` để mua thêm nguyên liệu nhé)*`,
                        ephemeral: true
                    });
                }

                const now = Date.now();
                const totalMs = recipe.hours * 60 * 60 * 1000;
                const polishDueAt = now + Math.floor(totalMs * 0.45);
                const finishAt = now + totalMs;

                await supabase.from('user_workshops').upsert({
                    user_id: ownerId,
                    item_id: recipe.id,
                    started_at: now,
                    polish_due_at: polishDueAt,
                    finish_at: finishAt,
                    is_polished: false
                });

                const updated = await renderWorkshop();
                await i.update(updated);
                return i.followUp({
                    content: `<:win:1582217645334466724> Đã đưa nguyên liệu vào lò chế tác **${recipe.name}**! Nhớ quay lại mài giũa vào <t:${Math.floor(polishDueAt / 1000)}:R> nhé.`,
                    ephemeral: true
                });
            }

            // 2. MÀI GIŨA TINH XẢO
            if (i.isButton() && i.customId === 'chetac_polish') {
                await supabase.from('user_workshops').update({ is_polished: true }).eq('user_id', ownerId);
                const updated = await renderWorkshop();
                await i.update(updated);
                return i.followUp({ content: '<:win:1582217645334466724> Đường cắt pha lê đã tỏa sáng rực rỡ! Thành phẩm sẽ đạt phẩm chất **Hoàn Mỹ**.', ephemeral: true });
            }

            // 3. CẤT THÀNH PHẨM VÀO TÚI ĐỒ (minv)
            if (i.isButton() && i.customId === 'chetac_claim') {
                const now = Date.now();
                const { data: workshop } = await supabase
                    .from('user_workshops')
                    .select('*')
                    .eq('user_id', ownerId)
                    .maybeSingle();

                if (!workshop || !workshop.item_id || now < Number(workshop.finish_at)) {
                    return i.reply({ content: '⏳ Trang sức vẫn chưa chế tác xong!', ephemeral: true });
                }

                const recipe = RECIPES[workshop.item_id];
                const craftedItemId = workshop.is_polished ? `${recipe.id}_perfect` : `${recipe.id}_normal`;
                const gradeLabel = workshop.is_polished ? '[Hoàn Mỹ]' : '[Tiêu Chuẩn]';

                const { data: cleared } = await supabase
                    .from('user_workshops')
                    .update({
                        item_id: null,
                        started_at: null,
                        polish_due_at: null,
                        finish_at: null,
                        is_polished: false
                    })
                    .eq('user_id', ownerId)
                    .eq('item_id', workshop.item_id)
                    .select()
                    .maybeSingle();

                if (!cleared) {
                    return i.reply({ content: '🥀 Món trang sức này đã được nhận rồi!', ephemeral: true });
                }

                await supabase.rpc('add_item', {
                    p_user_id: ownerId,
                    p_item_id: craftedItemId,
                    p_qty: 1
                });

                const updated = await renderWorkshop();
                await i.update(updated);
                return i.followUp({
                    content: `<:tui:1582216119060533319> Đã cất **${recipe.emoji} ${recipe.name} ${gradeLabel}** vào túi đồ! Em gõ lệnh \`minv\` để xem, bán đổi Dâu hoặc đem tặng anh chồng nhé.`,
                    ephemeral: true
                });
            }

            // 4. LÀM MỚI
            if (i.isButton() && i.customId === 'chetac_refresh') {
                const updated = await renderWorkshop();
                return i.update(updated);
            }
        });
    }
};