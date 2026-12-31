const {
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder,
    ButtonBuilder,
    ButtonStyle,
    MessageFlags
} = require('discord.js');
const { CRAFT_IMAGES, MATERIALS, RECIPES } = require('../utils/gameItems');

// Khóa toàn module theo userId để chống bấm đúp / mở 2 bảng mchetac cùng lúc
const busyUsers = new Set();

const EPHEMERAL_OPT = MessageFlags?.Ephemeral
    ? { flags: MessageFlags.Ephemeral }
    : { ephemeral: true };

const buildProgressBar = (percent) => {
    const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
    const filled = Math.round(clamped / 10);
    return '💎'.repeat(filled) + '<:prg_2:1582079029178277908>'.repeat(10 - filled) + ` **${Math.floor(clamped)}%**`;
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
    name: 'chetac',
    aliases: ['ct', 'craft', 'ren'],
    description: 'Chế tác trang sức ánh trăng từ nguyên liệu trong túi',
    async execute(message, args, db, userData, supabase) {
        const ownerId = message.author.id;

        const renderWorkshop = async () => {
            const now = Date.now();
            let { data: workshop, error: fetchErr } = await supabase
                .from('user_workshops')
                .select('*')
                .eq('user_id', ownerId)
                .maybeSingle();

            if (fetchErr) {
                console.error('[chetac] Lỗi đọc user_workshops:', fetchErr);
                return null;
            }

            if (!workshop) {
                const { data: created, error: createErr } = await supabase
                    .from('user_workshops')
                    .upsert({ user_id: ownerId }, { onConflict: 'user_id' })
                    .select()
                    .maybeSingle();

                if (createErr) {
                    console.error('[chetac] Lỗi khởi tạo user_workshops:', createErr);
                    return null;
                }
                workshop = created;
            }

            // TRẠNG THÁI 0: BÀN CHẾ TÁC TRỐNG -> HIỂN THỊ CÔNG THỨC & KIỂM TRA NGUYÊN LIỆU TRONG TÚI
            if (!workshop || !workshop.item_id || !RECIPES[workshop.item_id]) {
                const { data: matRows, error: matErr } = await supabase
                    .from('user_items')
                    .select('item_id, quantity')
                    .eq('user_id', ownerId)
                    .like('item_id', 'mat_%');

                if (matErr) {
                    console.error('[chetac] Lỗi đọc nguyên liệu:', matErr);
                    return null;
                }

                const bagMap = {};
                (matRows || []).forEach(r => { bagMap[r.item_id] = Number(r.quantity || 0); });

                const recipeList = Object.values(RECIPES);
                const recipeLines = recipeList.map(r => {
                    const canCraft = r.ingredients.every(ing => (bagMap[ing.id] || 0) >= ing.qty);
                    const statusIcon = canCraft ? '✅' : '❌';
                    const ingText = r.ingredients
                        .map(ing => {
                            const m = MATERIALS[ing.id] || { emoji: '✨', name: ing.id };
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
                        recipeList.slice(0, 25).map(r => {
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
            const startedAt = Number(workshop.started_at || 0);
            const polishDueAt = Number(workshop.polish_due_at || 0);
            const finishAt = Number(workshop.finish_at || 0);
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
        if (!initialPayload) {
            return message.reply('🌫️ Xưởng chế tác đang trục trặc kết nối, em thử gõ lại `mchetac` sau giây lát nhé!');
        }

        const msg = await message.reply(initialPayload);
        const collector = msg.createMessageComponentCollector({ time: 300000 });

        collector.on('collect', async i => {
            if (i.user.id !== ownerId) {
                return i.reply({
                    content: '🥀 Đừng chạm vào bàn chế tác của nghệ nhân khác nhé!',
                    ...EPHEMERAL_OPT
                }).catch(() => {});
            }

            if (busyUsers.has(ownerId)) {
                return i.reply({
                    content: '⏳ Đợi lò chế tác xử lý xong thao tác vừa rồi nhé!',
                    ...EPHEMERAL_OPT
                }).catch(() => {});
            }

            busyUsers.add(ownerId);

            try {
                await i.deferUpdate();
            } catch (err) {
                busyUsers.delete(ownerId);
                if (err?.code === 10062 || err?.code === 40060) return;
                console.error('[chetac] deferUpdate error:', err);
                return;
            }

            try {
                // 1. TRỪ NGUYÊN LIỆU & BẮT ĐẦU CHẾ TÁC
                if (i.isStringSelectMenu() && i.customId === 'chetac_start') {
                    const recipe = RECIPES[i.values[0]];
                    if (!recipe) return;

                    const { data: current, error: currErr } = await supabase
                        .from('user_workshops')
                        .select('item_id')
                        .eq('user_id', ownerId)
                        .maybeSingle();

                    if (currErr) {
                        console.error('[chetac] Lỗi kiểm tra bàn chế tác:', currErr);
                        await i.followUp({ content: '🌫️ Lỗi kết nối dữ liệu, em thử lại nhé!', ...EPHEMERAL_OPT });
                        return;
                    }

                    if (current && current.item_id) {
                        const updated = await renderWorkshop();
                        if (updated) await safeEditReply(i, updated, msg);
                        await i.followUp({
                            content: '<:nung:1582214940440264754> Bàn chế tác của em đang bận chế tác món khác rồi!',
                            ...EPHEMERAL_OPT
                        });
                        return;
                    }

                    const payloadItems = recipe.ingredients.map(ing => ({ item_id: ing.id, qty: ing.qty }));
                    const { data: consumed, error: consumeErr } = await supabase.rpc('consume_items', {
                        p_user_id: ownerId,
                        p_items: payloadItems
                    });

                    if (consumeErr) {
                        console.error('[chetac] Lỗi consume_items:', consumeErr);
                        await i.followUp({ content: '🌫️ Không thể trừ nguyên liệu lúc này, em thử lại sau nhé!', ...EPHEMERAL_OPT });
                        return;
                    }

                    if (!consumed) {
                        const needList = recipe.ingredients
                            .map(ing => {
                                const m = MATERIALS[ing.id] || { emoji: '✨', name: ing.id };
                                return `${m.emoji} **${ing.qty}x ${m.name}**`;
                            })
                            .join(', ');
                        await i.followUp({
                            content: `🥀 Em chưa đủ nguyên liệu để chế tác **${recipe.name}**!\nCần có: ${needList}\n*(Ghé \`mstore\` để mua thêm nguyên liệu nhé)*`,
                            ...EPHEMERAL_OPT
                        });
                        return;
                    }

                    const now = Date.now();
                    const totalMs = recipe.hours * 60 * 60 * 1000;
                    const polishDueAt = now + Math.floor(totalMs * 0.45);
                    const finishAt = now + totalMs;

                    const { error: upsertErr } = await supabase
                        .from('user_workshops')
                        .upsert(
                            {
                                user_id: ownerId,
                                item_id: recipe.id,
                                started_at: now,
                                polish_due_at: polishDueAt,
                                finish_at: finishAt,
                                is_polished: false
                            },
                            { onConflict: 'user_id' }
                        );

                    if (upsertErr) {
                        console.error('[chetac] Lỗi lưu bàn chế tác, đang hoàn nguyên liệu:', upsertErr);
                        // Hoàn lại nguyên liệu nếu ghi bàn chế tác thất bại
                        for (const ing of recipe.ingredients) {
                            await supabase.rpc('add_item', {
                                p_user_id: ownerId,
                                p_item_id: ing.id,
                                p_qty: ing.qty
                            });
                        }
                        await i.followUp({
                            content: '🌫️ Lò chế tác gặp sự cố, nguyên liệu đã được hoàn về túi. Em thử lại nhé!',
                            ...EPHEMERAL_OPT
                        });
                        return;
                    }

                    const updated = await renderWorkshop();
                    if (updated) await safeEditReply(i, updated, msg);
                    await i.followUp({
                        content: `<:win:1582217645334466724> Đã đưa nguyên liệu vào lò chế tác **${recipe.name}**! Nhớ quay lại mài giũa vào <t:${Math.floor(polishDueAt / 1000)}:R> nhé.`,
                        ...EPHEMERAL_OPT
                    });
                    return;
                }

                // 2. MÀI GIŨA TINH XẢO
                if (i.isButton() && i.customId === 'chetac_polish') {
                    const now = Date.now();
                    const { data: workshop, error: fetchErr } = await supabase
                        .from('user_workshops')
                        .select('*')
                        .eq('user_id', ownerId)
                        .maybeSingle();

                    if (fetchErr || !workshop || !workshop.item_id) {
                        await i.followUp({ content: '🥀 Hiện không có phôi đá nào trên bàn để mài giũa!', ...EPHEMERAL_OPT });
                        return;
                    }

                    if (workshop.is_polished) {
                        const updated = await renderWorkshop();
                        if (updated) await safeEditReply(i, updated, msg);
                        await i.followUp({ content: '✨ Món này đã được mài giũa rồi nhé!', ...EPHEMERAL_OPT });
                        return;
                    }

                    if (now < Number(workshop.polish_due_at || 0)) {
                        await i.followUp({ content: '⏳ Phôi đá vẫn còn nóng, chưa đến lúc mài giũa đâu!', ...EPHEMERAL_OPT });
                        return;
                    }

                    if (now >= Number(workshop.finish_at || 0)) {
                        const updated = await renderWorkshop();
                        if (updated) await safeEditReply(i, updated, msg);
                        await i.followUp({ content: '⏳ Trang sức đã hoàn thiện rồi nên không thể mài giũa thêm nữa!', ...EPHEMERAL_OPT });
                        return;
                    }

                    const { error: polishErr } = await supabase
                        .from('user_workshops')
                        .update({ is_polished: true })
                        .eq('user_id', ownerId)
                        .eq('item_id', workshop.item_id);

                    if (polishErr) {
                        console.error('[chetac] Lỗi mài giũa:', polishErr);
                        await i.followUp({ content: '🌫️ Lỗi lưu trạng thái mài giũa, em bấm lại nhé!', ...EPHEMERAL_OPT });
                        return;
                    }

                    const updated = await renderWorkshop();
                    if (updated) await safeEditReply(i, updated, msg);
                    await i.followUp({
                        content: '<:win:1582217645334466724> Đường cắt pha lê đã tỏa sáng rực rỡ! Thành phẩm sẽ đạt phẩm chất **Hoàn Mỹ**.',
                        ...EPHEMERAL_OPT
                    });
                    return;
                }

                // 3. CẤT THÀNH PHẨM VÀO TÚI ĐỒ (minv)
                if (i.isButton() && i.customId === 'chetac_claim') {
                    const now = Date.now();
                    const { data: workshop, error: fetchErr } = await supabase
                        .from('user_workshops')
                        .select('*')
                        .eq('user_id', ownerId)
                        .maybeSingle();

                    if (fetchErr) {
                        console.error('[chetac] Lỗi đọc workshop khi claim:', fetchErr);
                        await i.followUp({ content: '🌫️ Lỗi kết nối, em bấm nhận lại nhé!', ...EPHEMERAL_OPT });
                        return;
                    }

                    if (!workshop || !workshop.item_id || now < Number(workshop.finish_at || 0)) {
                        await i.followUp({ content: '⏳ Trang sức vẫn chưa chế tác xong!', ...EPHEMERAL_OPT });
                        return;
                    }

                    const recipe = RECIPES[workshop.item_id];
                    if (!recipe) {
                        await i.followUp({ content: '🌫️ Không tìm thấy thông tin bản vẽ của món này!', ...EPHEMERAL_OPT });
                        return;
                    }

                    const craftedItemId = workshop.is_polished ? `${recipe.id}_perfect` : `${recipe.id}_normal`;
                    const gradeLabel = workshop.is_polished ? '[Hoàn Mỹ]' : '[Tiêu Chuẩn]';

                    const { data: cleared, error: clearErr } = await supabase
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

                    if (clearErr || !cleared) {
                        const updated = await renderWorkshop();
                        if (updated) await safeEditReply(i, updated, msg);
                        await i.followUp({ content: '🥀 Món trang sức này đã được nhận rồi!', ...EPHEMERAL_OPT });
                        return;
                    }

                    const { error: addErr } = await supabase.rpc('add_item', {
                        p_user_id: ownerId,
                        p_item_id: craftedItemId,
                        p_qty: 1
                    });

                    if (addErr) {
                        console.error('[chetac] Lỗi add_item khi claim, đang khôi phục bàn chế tác:', addErr);
                        // Khôi phục lại bàn chế tác để không mất trang sức
                        await supabase
                            .from('user_workshops')
                            .update({
                                item_id: workshop.item_id,
                                started_at: workshop.started_at,
                                polish_due_at: workshop.polish_due_at,
                                finish_at: workshop.finish_at,
                                is_polished: workshop.is_polished
                            })
                            .eq('user_id', ownerId);

                        await i.followUp({
                            content: '🌫️ Không thể cất thành phẩm vào túi lúc này, em bấm nhận lại nhé!',
                            ...EPHEMERAL_OPT
                        });
                        return;
                    }

                    const updated = await renderWorkshop();
                    if (updated) await safeEditReply(i, updated, msg);
                    await i.followUp({
                        content: `<:tui:1582216119060533319> Đã cất **${recipe.emoji} ${recipe.name} ${gradeLabel}** vào túi đồ! Em gõ lệnh \`minv\` để xem, bán đổi Dâu hoặc đem tặng anh chồng nhé.`,
                        ...EPHEMERAL_OPT
                    });
                    return;
                }

                // 4. LÀM MỚI
                if (i.isButton() && i.customId === 'chetac_refresh') {
                    const updated = await renderWorkshop();
                    if (updated) await safeEditReply(i, updated, msg);
                }
            } catch (err) {
                if (err?.code === 50027 || err?.code === 10062) return;
                console.error('[chetac] interaction error:', err);
                await i.followUp({ content: '🌫️ Có lỗi nhỏ xảy ra, em bấm lại nhé!', ...EPHEMERAL_OPT }).catch(() => {});
            } finally {
                busyUsers.delete(ownerId);
            }
        });

        collector.on('end', async () => {
            await msg.edit({ components: [] }).catch(() => {});
        });
    }
};
