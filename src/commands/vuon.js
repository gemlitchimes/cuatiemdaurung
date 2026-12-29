const {
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');
const { GARDEN_IMAGES, SEEDS } = require('../utils/gameItems');

const buildProgressBar = (percent) => {
    const clamped = Math.max(0, Math.min(100, percent));
    const filled = Math.round(clamped / 10);
    return '<:prg_1:1582078471998279710>'.repeat(filled) + '<:prg_2:1582079029178277908>'.repeat(10 - filled) + ` **${Math.floor(clamped)}%**`;
};

module.exports = {
    name: 'vuon',
    aliases: ['v', 'garden', 'trongcay'],
    description: 'Trồng và chăm sóc Vườn Dâu Ánh Trăng bằng hạt giống trong túi',
    async execute(message, args, db, userData, supabase) {
        const ownerId = message.author.id;

        const renderGarden = async () => {
            const now = Date.now();
            const { data: fetchedGarden, error: fetchError } = await supabase
                .from('user_gardens')
                .select('*')
                .eq('user_id', ownerId)
                .maybeSingle();

            if (fetchError) {
                console.error('[VUON_RENDER_ERROR]', fetchError);
            }

            let garden = fetchedGarden;

            if (!garden && !fetchError) {
                const { data: created } = await supabase
                    .from('user_gardens')
                    .insert([{ user_id: ownerId }])
                    .select()
                    .single();
                garden = created;
            }

            // TRẠNG THÁI 0: CHẬU TRỐNG -> LẤY HẠT GIỐNG TỪ TÚI ĐỒ
            if (!garden || !garden.seed_id || !SEEDS[garden.seed_id]) {
                const { data: ownedRows } = await supabase
                    .from('user_items')
                    .select('item_id, quantity')
                    .eq('user_id', ownerId)
                    .like('item_id', 'seed_%')
                    .gt('quantity', 0);

                const ownedSeeds = (ownedRows || []).filter(r => SEEDS[r.item_id]);

                if (ownedSeeds.length === 0) {
                    const embed = new EmbedBuilder()
                        .setColor('#ff99af')
                        .setTitle(`<:trang:1582217096413319228> Vườn Dâu Ánh Trăng Của ${message.author.username}`)
                        .setDescription(
                            `Chậu bạc giữa khu rừng đêm đang trống, nhưng trong túi đồ của em hiện chưa có hạt giống nào cả!\n\n` +
                            `👉 Em hãy ghé \`mstore\` để mua hạt giống, hoặc thử vận may dạo rừng với \`manxin\` nhé.`
                        )
                        .setImage(GARDEN_IMAGES.empty)
                        .setFooter({ text: 'Dạ Khúc Rừng Thẳm • Gõ minv để kiểm tra túi đồ' });

                    return { embeds: [embed], components: [] };
                }

                const bagDesc = ownedSeeds
                    .map(r => {
                        const s = SEEDS[r.item_id];
                        return `${s.emoji} **${s.name}** — Đang có: **${r.quantity}** hạt *(Trồng ${s.hours}h | Thu tối đa: ${s.caredYield.toLocaleString('en-US')} <:strawberry:1577198966016049264>)*`;
                    })
                    .join('\n');

                const embed = new EmbedBuilder()
                    .setColor('#ff99af')
                    .setTitle(`<:trang:1582217096413319228> Vườn Dâu Ánh Trăng Của ${message.author.username}`)
                    .setDescription(
                        `Chậu bạc đã sẵn sàng! Hãy chọn một loại hạt giống trong túi của em để gieo trồng:\n\n` +
                        `**<:sprout:1582080553816170596> Hạt Giống Trong Túi:**\n${bagDesc}`
                    )
                    .setImage(GARDEN_IMAGES.empty)
                    .setFooter({ text: 'Dạ Khúc Rừng Thẳm • Nhớ vào tưới sương giữa chừng để đạt sản lượng cao nhất' });

                const selectMenu = new StringSelectMenuBuilder()
                    .setCustomId('vuon_plant_seed')
                    .setPlaceholder('🌱 Chọn hạt giống trong túi để gieo...')
                    .addOptions(
                        ownedSeeds.map(r => {
                            const s = SEEDS[r.item_id];
                            return new StringSelectMenuOptionBuilder()
                                .setLabel(`${s.name} (Đang có: ${r.quantity})`)
                                .setDescription(`Thời gian lớn: ${s.hours} tiếng | Thu tối đa: ${s.caredYield.toLocaleString('en-US')} Dâu`)
                                .setValue(s.id)
                                .setEmoji(s.emoji);
                        })
                    );

                return {
                    embeds: [embed],
                    components: [new ActionRowBuilder().addComponents(selectMenu)]
                };
            }

            const seed = SEEDS[garden.seed_id];
            const plantedAt = Number(garden.planted_at);
            const careDueAt = Number(garden.care_due_at);
            const harvestAt = Number(garden.harvest_at);
            const totalDuration = Math.max(1, harvestAt - plantedAt);
            const progress = ((now - plantedAt) / totalDuration) * 100;

            // TRẠNG THÁI 4: ĐÃ CHÍN RỘ
            if (now >= harvestAt) {
                const finalYield = garden.is_cared ? seed.caredYield : seed.normalYield;
                const qualityNote = garden.is_cared
                    ? '<:win:1582217645334466724> **Chăm sóc hoàn hảo** (Sản lượng tối đa)'
                    : '🥀 **Thiếu sương đêm** (Sản lượng cơ bản)';

                const embed = new EmbedBuilder()
                    .setColor('#57F287')
                    .setTitle(`🍓 ${seed.cropName} Đã Chín Rộ!`)
                    .setDescription(
                        `Những trái **${seed.cropName}** căng mọng đã tỏa sáng rực rỡ dưới ánh trăng!\n\n` +
                        `• **Tình trạng:** ${qualityNote}\n` +
                        `• **Sản lượng thu hoạch:** **${finalYield.toLocaleString('en-US')}** <:strawberry:1577198966016049264>`
                    )
                    .setImage(GARDEN_IMAGES.ripe[seed.id])
                    .setFooter({ text: 'Bấm nút bên dưới để thu hoạch vào túi gấm' });

                const row = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId('vuon_harvest')
                        .setLabel(`Thu Hoạch (+${finalYield.toLocaleString('en-US')} Dâu)`)
                        .setStyle(ButtonStyle.Success)
                        .setEmoji('<:thu_hoach:1582213549160403044>')
                );

                return { embeds: [embed], components: [row] };
            }

            // TRẠNG THÁI CẢNH BÁO: KHÁT SƯƠNG / BỌ ĐÊM
            if (now >= careDueAt && !garden.is_cared) {
                const embed = new EmbedBuilder()
                    .setColor('#FEE75C')
                    .setTitle(`🥀 Cảnh Báo: ${seed.cropName} Đang Khát Sương Đêm!`)
                    .setDescription(
                        `Lá cây bắt đầu rũ xuống và có bọ đêm vây quanh! Em hãy tưới sương kịp thời trước lúc cây chín để giữ trọn **${seed.caredYield.toLocaleString('en-US')}** <:strawberry:1577198966016049264> nhé.\n\n` +
                        `• **Tiến độ:** ${buildProgressBar(progress)}\n` +
                        `• **Thời gian chín:** <t:${Math.floor(harvestAt / 1000)}:R>`
                    )
                    .setImage(GARDEN_IMAGES.alert)
                    .setFooter({ text: 'Cư dân khác cũng có thể bấm Tưới Phụ để giúp chủ vườn và nhận thưởng!' });

                const row = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId('vuon_care')
                        .setLabel('Tưới Sương & Bắt Sâu')
                        .setStyle(ButtonStyle.Primary)
                        .setEmoji('<:tuoi:1582081459861069885>'),
                    new ButtonBuilder()
                        .setCustomId('vuon_help_care')
                        .setLabel('Tưới Phụ (+1.000 Dâu)')
                        .setStyle(ButtonStyle.Secondary)
                        .setEmoji('<:tuoi_nuoc:1582212911105970398>'),
                    new ButtonBuilder()
                        .setCustomId('vuon_refresh')
                        .setLabel('Làm Mới')
                        .setStyle(ButtonStyle.Secondary)
                        .setEmoji('<:lam_moi:1582214072978382859>')
                );

                return { embeds: [embed], components: [row] };
            }

            // TRẠNG THÁI PHÁT TRIỂN: NẢY MẦM / RA HOA
            const isBlooming = garden.is_cared || progress >= 45;
            const stageTitle = isBlooming
                ? '<:prg_1:1582078471998279710> Cây Đang Ra Hoa Dưới Trăng'
                : '<:sprout:1582080553816170596> Mầm Non Đang Vươn Mình';
            const stageImage = isBlooming ? GARDEN_IMAGES.bloom : GARDEN_IMAGES.sprout;
            const careStatusText = garden.is_cared
                ? `<:win:1582217645334466724> Đã tưới sương đầy đủ (Dự kiến thu: **${seed.caredYield.toLocaleString('en-US')}** <:strawberry:1577198966016049264>)`
                : `<:tuoi:1582081459861069885> Cần tưới sương vào <t:${Math.floor(careDueAt / 1000)}:R>`;

            const embed = new EmbedBuilder()
                .setColor('#ff99af')
                .setTitle(`${stageTitle} — ${seed.cropName}`)
                .setDescription(
                    `Chậu **${seed.cropName}** của ${message.author} đang hấp thụ tinh hoa ánh trăng...\n\n` +
                    `• **Tiến độ:** ${buildProgressBar(progress)}\n` +
                    `• **Chăm sóc:** ${careStatusText}\n` +
                    `• **Thu hoạch dự kiến:** <t:${Math.floor(harvestAt / 1000)}:R>`
                )
                .setImage(stageImage)
                .setFooter({ text: 'Dạ Khúc Rừng Thẳm • Gõ lại mvuon hoặc bấm Làm Mới để xem tiến độ' });

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('vuon_refresh')
                    .setLabel('Làm Mới Tiến Độ')
                    .setStyle(ButtonStyle.Secondary)
                    .setEmoji('<:lam_moi:1582214072978382859>')
            );

            return { embeds: [embed], components: [row] };
        };

        const initialPayload = await renderGarden();
        const msg = await message.reply(initialPayload);
        const collector = msg.createMessageComponentCollector({ time: 300000 });

        let isProcessing = false;

        collector.on('collect', async i => {
            if (i.customId !== 'vuon_help_care' && i.user.id !== ownerId) {
                return i.reply({
                    content: '🥀 Đây là khu vườn riêng của người khác, em đừng tự ý chạm vào nhé!',
                    ephemeral: true
                });
            }

            if (i.isButton() && i.customId === 'vuon_help_care' && i.user.id === ownerId) {
                return i.reply({
                    content: '<:trang:1582217096413319228> Em là chủ vườn, hãy bấm nút **Tưới Sương & Bắt Sâu** màu xanh nhé!',
                    ephemeral: true
                });
            }

            if (isProcessing) {
                return i.reply({
                    content: '⏳ Đang xử lý thao tác trước đó, em đợi xíu nhé!',
                    ephemeral: true
                });
            }

            isProcessing = true;

            try {
                // Giữ kết nối interaction ngay lập tức để tránh hết hạn 3 giây của Discord
                await i.deferUpdate();

                // 1. GIEO HẠT TỪ TÚI ĐỒ
                if (i.isStringSelectMenu() && i.customId === 'vuon_plant_seed') {
                    const seed = SEEDS[i.values[0]];
                    if (!seed) return;

                    const { data: current, error: currentError } = await supabase
                        .from('user_gardens')
                        .select('seed_id')
                        .eq('user_id', ownerId)
                        .maybeSingle();

                    if (currentError) {
                        console.error('[VUON_PLANT_CHECK_ERROR]', currentError);
                        return i.followUp({ content: '⚠️ Lỗi kiểm tra chậu cây, em thử lại nhé!', ephemeral: true });
                    }

                    if (current && current.seed_id) {
                        const updated = await renderGarden();
                        await i.editReply(updated);
                        return i.followUp({
                            content: '<:sprout:1582080553816170596> Chậu của em đang có cây trồng rồi!',
                            ephemeral: true
                        });
                    }

                    // Trừ 1 hạt giống trong túi đồ nguyên tử
                    const { data: consumed, error: consumeError } = await supabase.rpc('consume_items', {
                        p_user_id: ownerId,
                        p_items: [{ item_id: seed.id, qty: 1 }]
                    });

                    if (consumeError) {
                        console.error('[VUON_CONSUME_ERROR]', consumeError);
                        return i.followUp({ content: '⚠️ Lỗi trừ hạt giống trong túi, em thử lại nhé!', ephemeral: true });
                    }

                    if (!consumed) {
                        const updated = await renderGarden();
                        await i.editReply(updated);
                        return i.followUp({
                            content: `🥀 Em không còn **${seed.name}** trong túi đồ nữa! Hãy ghé \`mstore\` mua thêm nhé.`,
                            ephemeral: true
                        });
                    }

                    const now = Date.now();
                    const totalMs = seed.hours * 60 * 60 * 1000;
                    const careDueAt = now + Math.floor(totalMs * 0.4);
                    const harvestAt = now + totalMs;

                    const { error: plantError } = await supabase.from('user_gardens').upsert({
                        user_id: ownerId,
                        seed_id: seed.id,
                        planted_at: now,
                        care_due_at: careDueAt,
                        harvest_at: harvestAt,
                        is_cared: false
                    });

                    if (plantError) {
                        console.error('[VUON_PLANT_UPSERT_ERROR]', plantError);
                        return i.followUp({ content: '⚠️ Lỗi lưu dữ liệu gieo hạt, em báo admin kiểm tra nhé!', ephemeral: true });
                    }

                    const updated = await renderGarden();
                    await i.editReply(updated);
                    return i.followUp({
                        content: `<:win:1582217645334466724> Em đã gieo **1x ${seed.name}** từ túi đồ! Nhớ quay lại tưới sương vào <t:${Math.floor(careDueAt / 1000)}:R> nhé.`,
                        ephemeral: true
                    });
                }

                // 2. TƯỚI SƯƠNG & BẮT SÂU
                if (i.isButton() && i.customId === 'vuon_care') {
                    const { data: cared, error: careError } = await supabase
                        .from('user_gardens')
                        .update({ is_cared: true })
                        .eq('user_id', ownerId)
                        .not('seed_id', 'is', null)
                        .eq('is_cared', false)
                        .select()
                        .maybeSingle();

                    if (careError) {
                        console.error('[VUON_CARE_ERROR]', careError);
                        return i.followUp({ content: '⚠️ Lỗi tưới sương, em thử bấm lại nhé!', ephemeral: true });
                    }

                    const updated = await renderGarden();
                    await i.editReply(updated);

                    if (!cared) {
                        return i.followUp({
                            content: '<:win:1582217645334466724> Cây này đã được tưới sương hoặc thu hoạch rồi!',
                            ephemeral: true
                        });
                    }

                    return i.followUp({
                        content: '<:tuoi:1582081459861069885> Em đã tưới sương đêm và xua bọ thành công!',
                        ephemeral: true
                    });
                }

                // 3. TƯỚI PHỤ GIÚP CHỦ VƯỜN
                if (i.isButton() && i.customId === 'vuon_help_care') {
                    const { data: helped, error: helpError } = await supabase
                        .from('user_gardens')
                        .update({ is_cared: true })
                        .eq('user_id', ownerId)
                        .not('seed_id', 'is', null)
                        .eq('is_cared', false)
                        .select()
                        .maybeSingle();

                    if (helpError) {
                        console.error('[VUON_HELP_CARE_ERROR]', helpError);
                        return i.followUp({ content: '⚠️ Lỗi tưới phụ, bạn thử bấm lại nhé!', ephemeral: true });
                    }

                    if (!helped) {
                        const updated = await renderGarden();
                        await i.editReply(updated);
                        return i.followUp({
                            content: '<:win:1582217645334466724> Cây này vừa được tưới sương hoặc đã thu hoạch rồi!',
                            ephemeral: true
                        });
                    }

                    await supabase.rpc('update_dau', { p_user_id: i.user.id, p_amount: 1000 });
                    const updated = await renderGarden();
                    await i.editReply(updated);
                    return i.followUp({
                        content: `<:tuoi_nuoc:1582212911105970398> Cảm ơn ${i.user} đã tưới sương phụ giúp vườn của ${message.author}! Khu rừng đêm tặng bạn **1.000** <:strawberry:1577198966016049264>.`,
                        ephemeral: false
                    });
                }

                // 4. THU HOẠCH DÂU CHÍN
                if (i.isButton() && i.customId === 'vuon_harvest') {
                    const now = Date.now();
                    const { data: garden, error: gardenError } = await supabase
                        .from('user_gardens')
                        .select('*')
                        .eq('user_id', ownerId)
                        .maybeSingle();

                    if (gardenError) {
                        console.error('[VUON_HARVEST_SELECT_ERROR]', gardenError);
                        return i.followUp({ content: '⚠️ Lỗi kết nối dữ liệu vườn, em thử bấm lại nhé!', ephemeral: true });
                    }

                    if (!garden || !garden.seed_id || !SEEDS[garden.seed_id]) {
                        const updated = await renderGarden();
                        await i.editReply(updated);
                        return i.followUp({
                            content: '🥀 Chậu này đã được thu hoạch rồi! Mình vừa cập nhật lại bảng vườn cho em.',
                            ephemeral: true
                        });
                    }

                    if (now < Number(garden.harvest_at)) {
                        return i.followUp({ content: '⏳ Cây chưa sẵn sàng thu hoạch!', ephemeral: true });
                    }

                    const seed = SEEDS[garden.seed_id];
                    const reward = garden.is_cared ? seed.caredYield : seed.normalYield;

                    const { data: cleared, error: clearError } = await supabase
                        .from('user_gardens')
                        .update({
                            seed_id: null,
                            planted_at: null,
                            care_due_at: null,
                            harvest_at: null,
                            is_cared: false
                        })
                        .eq('user_id', ownerId)
                        .eq('seed_id', garden.seed_id)
                        .select()
                        .maybeSingle();

                    if (clearError) {
                        console.error('[VUON_HARVEST_CLEAR_ERROR]', clearError);
                        return i.followUp({ content: '⚠️ Lỗi khi thu hoạch chậu cây, em thử bấm lại nhé!', ephemeral: true });
                    }

                    if (!cleared) {
                        const updated = await renderGarden();
                        await i.editReply(updated);
                        return i.followUp({ content: '🥀 Chậu này đã được thu hoạch rồi!', ephemeral: true });
                    }

                    const { data: newBalance, error: dauError } = await supabase.rpc('update_dau', {
                        p_user_id: ownerId,
                        p_amount: reward
                    });

                    if (dauError) {
                        console.error('[VUON_UPDATE_DAU_ERROR]', dauError);
                    }

                    const updated = await renderGarden();
                    await i.editReply(updated);
                    return i.followUp({
                        content: `<:thu_hoach:1582213549160403044> Em đã thu hoạch **${seed.cropName}** và nhận được **${reward.toLocaleString('en-US')}** <:strawberry:1577198966016049264>! *(Túi gấm hiện có: **${Number(newBalance || 0).toLocaleString('en-US')}** <:strawberry:1577198966016049264>)*`,
                        ephemeral: true
                    });
                }

                // 5. LÀM MỚI
                if (i.isButton() && i.customId === 'vuon_refresh') {
                    const updated = await renderGarden();
                    return i.editReply(updated);
                }
            } catch (err) {
                console.error('[VUON_COLLECTOR_ERROR]', err);
                const errPayload = {
                    content: '⚠️ Có lỗi xảy ra khi xử lý, em thử gõ lại `mvuon` nhé!',
                    ephemeral: true
                };
                if (i.deferred || i.replied) {
                    await i.followUp(errPayload).catch(() => {});
                } else {
                    await i.reply(errPayload).catch(() => {});
                }
            } finally {
                isProcessing = false;
            }
        });
    }
};
