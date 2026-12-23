const { EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getAffectionInfo, updatePetAffection } = require('../utils/affection');

const FOOD_MENU = [
    { id: '1', name: 'Trà Sữa', emoji: '🧋', price: 3000 }, { id: '2', name: 'Gà Rán', emoji: '🍗', price: 5000 },
    { id: '3', name: 'Sushi', emoji: '🍣', price: 10000 }, { id: '4', name: 'Salad Trộn', emoji: '🥗', price: 2000 },
    { id: '5', name: 'Mì Cay', emoji: '🌶️', price: 4000 }, { id: '6', name: 'Pizza', emoji: '🍕', price: 6000 },
    { id: '7', name: 'Hamburger', emoji: '🍔', price: 5000 }, { id: '8', name: 'Kem', emoji: '🍦', price: 2000 },
    { id: '9', name: 'Bít tết', emoji: '🥩', price: 12000 }, { id: '10', name: 'Lẩu', emoji: '🍲', price: 15000 }
];

const QUEST_LIST = [
    { cmd: 'manxin', desc: 'em ra bìa rừng xin lộc (`manxin`) mang về mua món ngon cho anh' },
    { cmd: 'mdaily', desc: 'em ghé điểm danh dưới ánh trăng (`mdaily`) để nhận lộc đêm nay' },
    { cmd: 'mcuoc', desc: 'em thử vận may giữa rừng đêm (`mcuoc`) để góp thêm lộc cho hai đứa' },
    { cmd: 'mdomin', desc: 'em đi thám hiểm dò mìn (`mdomin`) để thử cảm giác mạnh' }
];

const checkIsSameDayVN = (time1, time2) => {
    const d1 = new Date(Number(time1) + 7 * 3600 * 1000);
    const d2 = new Date(Number(time2) + 7 * 3600 * 1000);
    return d1.getUTCFullYear() === d2.getUTCFullYear() &&
           d1.getUTCMonth() === d2.getUTCMonth() &&
           d1.getUTCDate() === d2.getUTCDate();
};

module.exports = {
    name: 'care',
    description: 'Chăm sóc, dỗ dành và hẹn hò cùng anh chồng dưới ánh trăng',
    async execute(message, args, db, userData, supabase) {
        const userId = message.author.id;
        const TWELVE_HOURS = 12 * 60 * 60 * 1000;

        const { data: myPetsChecked } = await supabase
            .from('user_pets')
            .select('*, pets(name, image_url, likes, hates)')
            .eq('user_id', userId);

        if (!myPetsChecked || myPetsChecked.length === 0) {
            return message.reply('<:trang:1582217096413319228> Em chưa rước anh chồng nào về khu rừng đêm cả! Hãy dùng lệnh `mshop` để đón chồng yêu nhé.');
        }

        const petOptions = myPetsChecked.map(p => new StringSelectMenuOptionBuilder().setLabel(p.pets.name).setValue(p.id.toString()).setEmoji('<:trang:1582217096413319228>'));
        const petMenu = new StringSelectMenuBuilder().setCustomId('select_pet_to_care').setPlaceholder('Chọn anh chồng em muốn chăm sóc...').addOptions(petOptions);

        const msg = await message.reply({ content: '<:win:1582217645334466724> Em hãy chọn anh chồng muốn hẹn hò đêm nay nhé:', components: [new ActionRowBuilder().addComponents(petMenu)] });
        const collector = msg.createMessageComponentCollector({ time: 300000 });

        collector.on('collect', async i => {
            if (i.user.id !== userId) return i.reply({ content: '🥀 Đừng lén ghé thăm anh chồng của người khác chứ!', ephemeral: true });

            let currentPetId;
            const now = Date.now();

            if (i.isStringSelectMenu() && i.customId === 'select_pet_to_care') {
                currentPetId = parseInt(i.values[0]);
                await renderPetDashboard(i, currentPetId);
            }

            if (i.isButton() && i.customId.startsWith('btnBack_')) {
                currentPetId = parseInt(i.customId.split('_')[1]);
                await renderPetDashboard(i, currentPetId);
            }

            if (i.isButton() && (i.customId.startsWith('btnHarvest_') || i.customId.startsWith('btnQuest_') || i.customId.startsWith('btnFeed_'))) {
                const action = i.customId.split('_')[0];
                currentPetId = parseInt(i.customId.split('_')[1]);

                let { data: petData } = await supabase.from('user_pets').select('*, pets(*)').eq('id', currentPetId).single();
                let { data: economyData } = await supabase.from('economy').select('*').eq('user_id', userId).single();

                if (action === 'btnHarvest') {
                    if (now - Number(petData.last_harvest) < TWELVE_HOURS && Number(petData.last_harvest) !== 0) {
                        return i.reply({ content: '⏳ Anh yêu vẫn đang miệt mài gom góp dưới ánh trăng! Em quay lại sau 12 tiếng nhé.', ephemeral: true });
                    }
                    if (petData.hunger < 50 || petData.happiness < 50) {
                        return i.reply({ content: '🥀 Chồng yêu đang đói bụng và tủi thân nên dỗi không chịu làm việc rồi! Em mau cho anh ăn đi nhé.', ephemeral: true });
                    }

                    economyData.dau = Number(economyData.dau) + 20000;
                    await supabase.from('economy').upsert(economyData);

                    petData.last_harvest = now;
                    petData.hunger = Math.max(0, petData.hunger - 20);
                    petData.happiness = Math.max(0, petData.happiness - 10);

                    await supabase.from('user_pets').update({
                        last_harvest: petData.last_harvest,
                        hunger: petData.hunger,
                        happiness: petData.happiness
                    }).eq('id', currentPetId);

                    await i.reply({ content: `<:win:1582217645334466724> Em đã nhận được **20.000** <:strawberry:1577198966016049264> từ anh chồng **${petData.pets.name}**! *(Độ no và tâm trạng của anh yêu giảm đi đôi chút)*`, ephemeral: true });
                    await renderPetDashboard(i, currentPetId, true);
                }

                if (action === 'btnQuest') {
                    if (!petData.daily_quest || now - Number(petData.last_quest_reset) > 24 * 60 * 60 * 1000) {
                        const randomQuest = QUEST_LIST[Math.floor(Math.random() * QUEST_LIST.length)];
                        petData.daily_quest = randomQuest.cmd;

                        await supabase.from('user_pets').update({
                            daily_quest: randomQuest.cmd,
                            quest_status: false,
                            last_quest_reset: now
                        }).eq('id', currentPetId);

                        return i.reply({ content: `📜 **Tâm nguyện đêm nay:**\nAnh yêu **${petData.pets.name}** muốn ${randomQuest.desc}!\n*(Em hãy ra ngoài kênh chat gõ lệnh \`${randomQuest.cmd}\` để chiều lòng chồng nhé — hoàn thành nhận **+30 điểm cảm tình**)*`, ephemeral: true });
                    }

                    if (!petData.quest_status) {
                        const q = QUEST_LIST.find(q => q.cmd === petData.daily_quest);
                        return i.reply({ content: `📜 **Tâm nguyện chưa hoàn thành:**\nAnh chồng **${petData.pets.name}** vẫn đang đợi ${q ? q.desc : 'em hoàn thành tâm nguyện'}!\n*(Em hãy gõ lệnh \`${petData.daily_quest}\` ở bên ngoài kênh chat để nhận thưởng từ anh nhé)*`, ephemeral: true });
                    } else {
                        await i.reply({ content: '<:win:1582217645334466724> Em đã chiều lòng anh yêu xong hôm nay rồi! Hẹn em vào đêm mai nhé.', ephemeral: true });
                    }
                }

                if (action === 'btnFeed') {
                    const isSameDay = checkIsSameDayVN(now, petData.last_fed || 0);
                    const currentFeedCount = isSameDay ? (petData.feed_count || 0) : 0;

                    if (currentFeedCount >= 3) {
                        return i.reply({ content: '<:trang:1582217096413319228> Chồng yêu đã no căng bụng (**3/3 bữa** hôm nay) rồi! Em hẹn anh bữa ngon vào ngày mai nhé.', ephemeral: true });
                    }

                    const foodOptions = FOOD_MENU.map(f => new StringSelectMenuOptionBuilder().setLabel(`${f.name} (${f.price} Dâu)`).setValue(`feed_${currentPetId}_${f.id}`).setEmoji(f.emoji));
                    const feedMenu = new StringSelectMenuBuilder().setCustomId('menu_feed_pet').setPlaceholder('Chọn món ngon dâng chồng yêu...').addOptions(foodOptions);

                    const row = new ActionRowBuilder().addComponents(feedMenu);
                    const backRow = new ActionRowBuilder().addComponents(
                        new ButtonBuilder().setCustomId(`btnBack_${currentPetId}`).setLabel('Quay lại góc riêng').setStyle(ButtonStyle.Secondary)
                    );

                    await i.update({ content: '<:che_tac:1582214650253021235> **Tiệm Ẩm Thực Ánh Trăng**\n<:strawberry:1577198966016049264> sẽ được trừ trực tiếp khi em chọn món cho chồng yêu:', embeds: [], components: [row, backRow] });
                }
            }

            if (i.isStringSelectMenu() && i.customId === 'menu_feed_pet') {
                const [_, petIdStr, foodId] = i.values[0].split('_');
                currentPetId = parseInt(petIdStr);
                const food = FOOD_MENU.find(f => f.id === foodId);

                let { data: petData } = await supabase.from('user_pets').select('*, pets(*)').eq('id', currentPetId).single();
                let { data: economyData } = await supabase.from('economy').select('*').eq('user_id', userId).single();

                const isSameDay = checkIsSameDayVN(now, petData.last_fed || 0);
                const currentFeedCount = isSameDay ? (petData.feed_count || 0) : 0;

                if (currentFeedCount >= 3) {
                    return i.reply({ content: '<:trang:1582217096413319228> Chồng yêu đã no căng bụng (**3/3 bữa** hôm nay) rồi! Em hẹn anh bữa ngon vào ngày mai nhé.', ephemeral: true });
                }

                if (Number(economyData.dau) < food.price) {
                    return i.reply({ content: '🥀 Túi gấm của em không đủ <:strawberry:1577198966016049264> để mua món này cho anh rồi!', ephemeral: true });
                }

                const likes = petData.pets.likes ? petData.pets.likes.split(',') : [];
                const hates = petData.pets.hates ? petData.pets.hates.split(',') : [];

                let msgReply = '';
                let dauChange = -food.price;
                let affectionDelta = 10;

                if (likes.includes(foodId)) {
                    petData.hunger = Math.min(100, petData.hunger + 30);
                    petData.happiness = Math.min(100, petData.happiness + 20);
                    dauChange += 5000;
                    affectionDelta = 25;
                    msgReply = `🥰 **Ngọt ngào quá!** Anh chồng **${petData.pets.name}** CỰC KỲ THÍCH món ${food.emoji} ${food.name} em chọn.\n• Thưởng nóng **5.000** <:strawberry:1577198966016049264> & **+25 điểm cảm tình**!`;
                } else if (hates.includes(foodId)) {
                    petData.hunger = Math.min(100, petData.hunger + 10);
                    petData.happiness = Math.max(0, petData.happiness - 30);
                    dauChange -= 5000;
                    affectionDelta = -15;
                    msgReply = `🥀 **Ôi không!** Chồng yêu **${petData.pets.name}** RẤT GHÉT món ${food.emoji} ${food.name} nên đã đẩy ra ngay.\n• Tốn **5.000** <:strawberry:1577198966016049264> dỗ anh & **-15 điểm cảm tình**!`;
                } else {
                    petData.hunger = Math.min(100, petData.hunger + 20);
                    petData.happiness = Math.min(100, petData.happiness + 5);
                    affectionDelta = 10;
                    msgReply = `😋 Anh yêu **${petData.pets.name}** đã ăn hết món ${food.emoji} ${food.name} em mang tới (**+10 điểm cảm tình**).`;
                }

                economyData.dau = Math.max(0, Number(economyData.dau) + dauChange);
                await supabase.from('economy').upsert(economyData);

                await supabase.from('user_pets').update({
                    hunger: petData.hunger,
                    happiness: petData.happiness,
                    last_fed: now,
                    feed_count: currentFeedCount + 1
                }).eq('id', currentPetId);

                // Cập nhật điểm cảm tình
                const affResult = await updatePetAffection(supabase, currentPetId, petData.affection || 0, affectionDelta);
                if (affResult.leveledUp) {
                    msgReply += `\n🎊 **Thăng cấp cảm tình!** Quan hệ với **${petData.pets.name}** đã tiến lên **Cấp ${affResult.newLevel.level} • ${affResult.newLevel.emoji} ${affResult.newLevel.title}**!`;
                }

                await renderPetDashboard(i, currentPetId);
                await i.followUp({ content: msgReply, ephemeral: true });
            }
        });

        async function renderPetDashboard(interaction, petId, isUpdate = false) {
            const payload = await getDashboardPayload(petId);
            if (isUpdate) {
                try { await msg.edit(payload); } catch (e) {}
            } else {
                await interaction.update(payload);
            }
        }

        async function getDashboardPayload(petId) {
            const currentTime = Date.now();
            const { data: p } = await supabase.from('user_pets').select('*, pets(*)').eq('id', petId).single();
            const hBar = '<:pet_status_1:1582081733430345748>'.repeat(Math.floor(p.hunger / 10)) + '<:pet_status_3:1582082387167289444>'.repeat(10 - Math.floor(p.hunger / 10));
            const hapBar = '<:pet_status_2:1582081216721719308>'.repeat(Math.floor(p.happiness / 10)) + '<:pet_status_3:1582082387167289444>'.repeat(10 - Math.floor(p.happiness / 10));
            const aff = getAffectionInfo(p.affection || 0);

            let harvestStatus = '⏳ Anh yêu đang chuẩn bị quà...';
            if (currentTime - Number(p.last_harvest) >= TWELVE_HOURS || Number(p.last_harvest) === 0) {
                harvestStatus = (p.hunger < 50 || p.happiness < 50) ? '🥀 Đang dỗi (Đói bụng / Tủi thân)' : '<:win:1582217645334466724> Đã sẵn sàng tặng quà cho em!';
            }

            const isSameDay = checkIsSameDayVN(currentTime, p.last_fed || 0);
            const displayFeedCount = isSameDay ? (p.feed_count || 0) : 0;
            const feedStatusText = displayFeedCount >= 3 ? 'Đã no căng (3/3 bữa)' : `Đã dùng ${displayFeedCount}/3 bữa`;

            const isNewQuestAvailable = !p.daily_quest || (currentTime - Number(p.last_quest_reset) > 24 * 60 * 60 * 1000);
            const showQuestDone = p.quest_status && !isNewQuestAvailable;

            const embed = new EmbedBuilder()
                .setColor('#ff99af')
                .setTitle(`<:trang:1582217096413319228> Góc Riêng Của Anh Chồng: ${p.pets.name}`)
                .setDescription(
                    `**Trạng thái của chồng yêu:**\n` +
                    `🍽️ Độ no: ${hBar} **${p.hunger}%**\n` +
                    `💖 Tâm trạng: ${hapBar} **${p.happiness}%**\n` +
                    `${aff.emoji} Cảm tình (**Cấp ${aff.level} • ${aff.title}**):\n` +
                    `${aff.bar} **${aff.percent}%** *(${aff.progressText})*\n` +
                    `<:che_tac:1582214650253021235> Bữa ăn hôm nay: **${feedStatusText}**\n\n` +
                    `**Quà <:strawberry:1577198966016049264> từ anh:** ${harvestStatus}`
                )
                .setImage(p.pets.image_url)
                .setFooter({ text: 'Lưu ý: Nếu em bỏ đói quá 3 đêm dài, anh chồng sẽ rời đi và mang theo 50k Dâu làm lộ phí!' });

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`btnFeed_${petId}`).setLabel('Cho Anh Ăn').setStyle(ButtonStyle.Success).setEmoji('🍽️'),
                new ButtonBuilder().setCustomId(`btnQuest_${petId}`).setLabel(showQuestDone ? 'Đã Chiều Lòng' : 'Tâm Nguyện').setStyle(ButtonStyle.Secondary).setEmoji('📜'),
                new ButtonBuilder().setCustomId(`btnHarvest_${petId}`).setLabel('Nhận Quà').setStyle(ButtonStyle.Primary).setEmoji('<:win:1582217645334466724>')
            );

            const backRow = new ActionRowBuilder().addComponents(petMenu);
            return { content: '<:win:1582217645334466724> Em hãy chọn anh chồng muốn hẹn hò đêm nay nhé:', embeds: [embed], components: [row, backRow] };
        }
    }
};