const { 
    EmbedBuilder, 
    ActionRowBuilder, 
    StringSelectMenuBuilder, 
    StringSelectMenuOptionBuilder, 
    ModalBuilder, 
    TextInputBuilder, 
    TextInputStyle 
} = require('discord.js');
const { isAuthorized } = require('../utils/permissions');

// --- 30 KỊCH BẢN CUỘC THI "CHỒNG KHỎE CHỒNG ĐẸP" ---
const buffActions = [
    { text: "Khoe cơ bụng 6 múi dưới ánh trăng 🍫", steps: 5 },
    { text: "Cởi áo khoác khoe bắp tay cuồn cuộn 💪", steps: 4 },
    { text: "Sải bước catwalk xuất thần giữa rừng đêm 🚶‍♂️<:win:1582217645334466724>", steps: 4 },
    { text: "Nháy mắt thả thính em dưới ánh trăng 😉", steps: 3 },
    { text: "Vuốt mái tóc ướt sũng sương đêm quyến rũ 💦", steps: 3 },
    { text: "Bắn tim tung tóe khắp sân khấu ánh trăng 🫰💖", steps: 3 },
    { text: "Hát nhép điêu luyện chuẩn nhịp hộp nhạc 🎤", steps: 2 },
    { text: "Cười tỏa nắng làm bừng sáng cả khu rừng 😎", steps: 2 },
    { text: "Tạo dáng góc nghiêng thần thánh 📸", steps: 2 },
    { text: "Đi sát rìa sân khấu liếc nhìn em 🎥", steps: 1 }
];

const debuffActions = [
    { text: "Tụt thắt lưng lộ quần đùi bông 🩳", steps: -2 },
    { text: "Dẫm gấu quần vấp rễ cây té sấp mặt 🤕", steps: -2 },
    { text: "Nháy mắt với em nhưng bị chuột rút cơ mặt 🥴", steps: -1 },
    { text: "Vuốt keo xịt tóc trúng ngay mắt 😵", steps: -1 },
    { text: "Lạnh sương đêm lỡ hắt xì văng cả nước mũi 🤧", steps: -1 },
    { text: "Quên bài catwalk đứng gãi đầu ngơ ngác 🐒", steps: -1 },
    { text: "Rớt mic xuống sàn gỗ cái boong 🎤💥", steps: -1 },
    { text: "Lỡ cười lộ cọng hành dính răng 🥬", steps: -1 },
    { text: "Vẫy tay chào nhưng cả khu rừng im phăng phắc 🦗", steps: -1 },
    { text: "Sương đêm làm trôi sạch lớp trang điểm 🐼", steps: 0 }
];

const neutralActions = [
    { text: "Đứng đực ra ngắm trăng 🧍‍♂️", steps: 0 },
    { text: "Chớp chớp mắt ngây thơ nhìn em 🥺", steps: 0 },
    { text: "Bận liếc xem anh chồng đối thủ làm gì 👀", steps: 0 },
    { text: "Tranh thủ uống ngụm sương mai 💧", steps: 0 },
    { text: "Đang nghĩ xem tối nay nhờ em nấu món gì 🍜", steps: 0 },
    { text: "Chỉnh lại cravat cho bảnh bao 👔", steps: 0 },
    { text: "Vẫy tay với em ở dưới khán đài 👋", steps: 0 },
    { text: "Ngáp ngắn ngáp dài vì buồn ngủ 🥱", steps: 0 },
    { text: "Tìm góc trăng sáng nhất để đứng 💡", steps: 0 },
    { text: "Chỉ tay lên bầu trời sao không rõ lý do ☝️", steps: 0 }
];

const allActions = [...buffActions, ...debuffActions, ...neutralActions];

// Random các Emoji bảnh tỏn cho các Chồng
const EMOJI_LIST = ['🕺', '🤵', '🦸‍♂️', '🧛‍♂️', '🧝‍♂️', '🧜‍♂️', '👼', '🕵️‍♂️', '👨‍🎤', '🧑‍🚀', '🤴', '😎'];

module.exports = {
    name: 'song',
    aliases: ['sg', 'thi', 'cuocthi'],
    description: 'Mở cổng bình chọn Đại Hội Chồng Khỏe Chồng Đẹp dưới ánh trăng',
    async execute(message, args, db, userData, supabase) {
        // 1. KIỂM TRA QUYỀN
        const hasPerm = await isAuthorized(message.member, supabase);
        if (!hasPerm) return message.reply('🥀 Bạn không nắm giữ chìa khóa mở cổng đại hội rừng đêm!');

        // 2. KÉO DANH SÁCH "CHỒNG" TỪ DATABASE
        const { data: petsData } = await supabase.from('pets').select('*').eq('guild_id', message.guild.id);
        if (!petsData || petsData.length === 0) {
            return message.reply('<:trang:1582217096413319228> Hậu trường rừng đêm đang trống vắng! Chưa có anh chồng nào góp mặt trong danh sách, Người Gác Rừng vui lòng dùng lệnh `mshop` để thêm anh chồng trước nhé!');
        }

        const RACERS = {};
        petsData.slice(0, 25).forEach((p, index) => {
            RACERS[p.id.toString()] = {
                id: p.id.toString(),
                name: p.name,
                emoji: EMOJI_LIST[index % EMOJI_LIST.length]
            };
        });

        // 3. LẤY THỜI GIAN CƯỢC
        let minutes = parseInt(args[0]);
        if (!minutes || isNaN(minutes) || minutes <= 0) minutes = 3;
        const bettingTimeMs = minutes * 60 * 1000;

        const bets = {}; 
        let totalPool = 0; 
        let isRaceStarted = false; 

        // 4. TẠO GIAO DIỆN
        const options = Object.values(RACERS).map(r => 
            new StringSelectMenuOptionBuilder()
                .setLabel(r.name)
                // ĐÃ BỎ: Không set Emoji ở menu nữa theo yêu cầu
                .setValue(r.id)
                .setDescription('Đặt cược Dâu cho anh chồng ngay!')
        );

        const selectMenu = new StringSelectMenuBuilder()
            .setCustomId('select_racer')
            .setPlaceholder('💖 Chọn anh chồng em muốn ủng hộ đêm nay <:trang:1582217096413319228>')
            .addOptions(options);

        const row = new ActionRowBuilder().addComponents(selectMenu);

        const openEmbed = new EmbedBuilder()
            .setColor('#FF69B4')
            .setTitle('👑 ĐẠI HỘI CHỒNG KHỎE CHỒNG ĐẸP DƯỚI ÁNH TRĂNG 👑')
            .setDescription(`**Cổng bình chọn sẽ khép lại trong vòng ${minutes} phút.**\n\n📌 **Thể lệ đêm hội:**\nChọn anh chồng ở menu bên dưới để đặt cược <:strawberry:1577198966016049264> **(Em có thể ủng hộ nhiều anh chồng cùng lúc)**.\n\nTối đa **1.000.000** <:strawberry:1577198966016049264> / 1 anh chồng.\n\nSố <:strawberry:1577198966016049264> sẽ được trừ trực tiếp từ túi gấm. Nếu anh chồng của em trình diễn cuốn hút nhất đêm nay, em sẽ được chia tổng quỹ thưởng (Ban tổ chức giữ lại 5% phí duy trì rừng đêm).`)
            .setTimestamp();

        const sMessage = await message.channel.send({ embeds: [openEmbed], components: [row] });

        // 5. LẮNG NGHE SỰ KIỆN CHỌN
        const collector = sMessage.createMessageComponentCollector({ time: bettingTimeMs });

        collector.on('collect', async interaction => {
            if (interaction.customId === 'select_racer') {
                if (isRaceStarted) {
                    return interaction.reply({ content: '🥀 Cổng bình chọn đã khép lại, các anh chồng đang tỏa sáng trên sàn diễn ánh trăng rồi!', ephemeral: true });
                }

                const racerId = interaction.values[0];
                const racer = RACERS[racerId];

                const modal = new ModalBuilder()
                    .setCustomId(`modal_cuoc_${racerId}_${interaction.id}`)
                    .setTitle(`Ủng hộ ${racer.name}`);

                const moneyInput = new TextInputBuilder()
                    .setCustomId('cuoc_amount')
                    .setLabel('Số Dâu đặt cược (Tối đa 1M):')
                    .setStyle(TextInputStyle.Short)
                    .setPlaceholder('VD: 500000')
                    .setRequired(true);

                modal.addComponents(new ActionRowBuilder().addComponents(moneyInput));
                await interaction.showModal(modal);

                try {
                    const modalSubmit = await interaction.awaitModalSubmit({
                        filter: i => i.customId === `modal_cuoc_${racerId}_${interaction.id}` && i.user.id === interaction.user.id,
                        time: 60000
                    });

                    if (isRaceStarted) {
                        return modalSubmit.reply({ content: '🥀 Chậm một nhịp rồi! Cổng bình chọn vừa khép lại nên lượt ủng hộ này của em không được ghi nhận.', ephemeral: true });
                    }

                    const amountStr = modalSubmit.fields.getTextInputValue('cuoc_amount').replace(/,/g, '');
                    const amount = parseInt(amountStr);

                    if (isNaN(amount) || amount <= 0) {
                        return modalSubmit.reply({ content: '🌫️ Số lượng <:strawberry:1577198966016049264> không hợp lệ!', ephemeral: true });
                    }

                    const userId = interaction.user.id;
                    if (!bets[userId]) bets[userId] = {};
                    const currentBet = bets[userId][racerId] || 0;

                    if (currentBet + amount > 1000000) {
                        return modalSubmit.reply({ content: `<:trang:1582217096413319228> Em chỉ được đặt cược tối đa **1.000.000** <:strawberry:1577198966016049264> cho anh chồng **${racer.name}** thôi! (Hiện em đã cược: **${currentBet.toLocaleString('en-US')}** <:strawberry:1577198966016049264>)`, ephemeral: true });
                    }

                    let { data, error: selectError } = await supabase.from('economy').select('*').eq('user_id', userId).single();
                    if (!data || Number(data.dau) < amount) {
                        return modalSubmit.reply({ content: '🥀 Túi gấm của em không đủ <:strawberry:1577198966016049264> để ủng hộ anh chồng rồi!', ephemeral: true });
                    }

                    data.dau = Number(data.dau) - amount;
                    await supabase.from('economy').upsert(data);

                    bets[userId][racerId] = currentBet + amount;
                    totalPool += amount;

                    await modalSubmit.reply({ content: `<:win:1582217645334466724> Em đã đặt cược **${amount.toLocaleString('en-US')}** <:strawberry:1577198966016049264> cho anh chồng **${racer.name}**!`, ephemeral: true });
                } catch (err) {
                    // Timeout
                }
            }
        });

        // 6. HẾT GIỜ -> BẮT ĐẦU TRÌNH DIỄN GỬI TIN NHẮN MỚI
        collector.on('end', async () => {
            isRaceStarted = true;
            
            const participatingIds = new Set();
            for (const uid in bets) {
                for (const rId in bets[uid]) {
                    participatingIds.add(rId);
                }
            }

            if (participatingIds.size === 0) {
                const disabledRow = new ActionRowBuilder().addComponents(selectMenu.setDisabled(true));
                return sMessage.edit({ content: '🥀 **ĐẠI HỘI TẠM HOÃN!**\nKhông có em nào chi <:strawberry:1577198966016049264> ủng hộ cả. Các anh chồng đành lủi thủi rời sân khấu ánh trăng trở về rừng sâu.', embeds: [], components: [disabledRow] });
            }

            const disabledRow = new ActionRowBuilder().addComponents(selectMenu.setDisabled(true));
            await sMessage.edit({ content: '🔒 **ĐÃ KHÓA SỔ! CÁC ANH CHỒNG ĐANG BƯỚC LÊN SÀN DIỄN ÁNH TRĂNG (Em theo dõi ở tin nhắn bên dưới nhé)!**', components: [disabledRow] });

            let raceMessage = await message.channel.send('<:win:1582217645334466724> **SÀN DIỄN ÁNH TRĂNG ĐANG SÁNG ĐÈN...** <:win:1582217645334466724>');

            const trackLength = 20; 
            let raceState = {};
            participatingIds.forEach(id => raceState[id] = 0);

            let historyLog = [];

            const getProgressBar = (steps) => {
                const safeSteps = Math.max(0, Math.min(steps, trackLength));
                const filled = '<:prg_3:1582079926033715460>'.repeat(safeSteps);
                const empty = '<:prg_2:1582079029178277908>'.repeat(trackLength - safeSteps);
                return `${filled}${empty}`;
            };

            let isRaceFinished = false;
            let currentRound = 1;
            const MAX_ROUNDS = 50; 

            while (!isRaceFinished && currentRound <= MAX_ROUNDS) {
                await new Promise(r => setTimeout(r, 3000));
                historyLog = []; 

                for (const rId of participatingIds) {
                    const action = allActions[Math.floor(Math.random() * allActions.length)];
                    raceState[rId] += action.steps;
                    
                    if (raceState[rId] < 0) raceState[rId] = 0; 
                    
                    if (raceState[rId] >= trackLength) {
                        raceState[rId] = trackLength;
                        isRaceFinished = true; 
                    }
                    
                    // ĐÃ SỬA: Loại bỏ dấu ** vì Footer không hỗ trợ Markdown, giữ nguyên tiếng Việt và Emoji
                    let actionTextClean = action.text.replace(/\*\*/g, '');
                    historyLog.push(`${RACERS[rId].name}: ${actionTextClean} (${action.steps > 0 ? '+'+action.steps : action.steps} điểm)`);
                }

                let descriptionLines = [];
                for (const rId of participatingIds) {
                    const bar = getProgressBar(raceState[rId]);
                    descriptionLines.push(`${RACERS[rId].emoji} ${bar} <:win:1582217645334466724>\n└ **${RACERS[rId].name}**\n`);
                }

                let footerContent = `Diễn biến vòng ${currentRound}\n${historyLog.join('\n')}\nTổng quỹ giải thưởng: ${totalPool.toLocaleString('en-US')} Dâu`;
                
                // Đề phòng nội dung Footer vượt 2048 ký tự gây lỗi sập bot
                if (footerContent.length > 2000) {
                    footerContent = footerContent.substring(0, 1995) + '...';
                }

                const raceEmbed = new EmbedBuilder()
                    .setColor('#FFB6C1')
                    .setTitle('<:win:1582217645334466724> SÀN DIỄN ÁNH TRĂNG ĐANG NÓNG LÊN... <:win:1582217645334466724>')
                    .setDescription(descriptionLines.join('\n'))
                    .setFooter({ text: footerContent });

                await raceMessage.edit({ content: '', embeds: [raceEmbed], components: [] });
                currentRound++;
            }

            // 7. KẾT THÚC VÀ TÍNH THƯỞNG
            let maxSteps = -1;
            let winnersList = [];
            for (const rId of participatingIds) {
                if (raceState[rId] > maxSteps) {
                    maxSteps = raceState[rId];
                    winnersList = [rId];
                } else if (raceState[rId] === maxSteps) {
                    winnersList.push(rId);
                }
            }

            const winningRacerId = winnersList[0]; 
            const winnerObj = RACERS[winningRacerId];

            const rewardPool = Math.floor(totalPool * 0.95);
            
            let betOnWinner = 0;
            for (const uid in bets) {
                if (bets[uid][winningRacerId]) {
                    betOnWinner += bets[uid][winningRacerId];
                }
            }

            let winLog = [];
            if (betOnWinner > 0) {
                for (const uid in bets) {
                    const userBet = bets[uid][winningRacerId];
                    if (userBet) {
                        const payout = Math.floor((userBet / betOnWinner) * rewardPool);
                        
                        // ĐÃ SỬA: Bọc Try Catch cho việc cộng tiền, chống sập bot cuối game
                        try {
                            let { data: winData, error } = await supabase.from('economy').select('*').eq('user_id', uid).single();
                            if (!error && winData) {
                                winData.dau = Number(winData.dau) + payout;
                                await supabase.from('economy').upsert(winData);
                            }
                        } catch (error) {
                            console.error(`Lỗi trả thưởng cho user ${uid}:`, error);
                        }
                        
                        winLog.push(`<@${uid}>: +**${payout.toLocaleString('en-US')}** <:strawberry:1577198966016049264>`);
                    }
                }
            } else {
                winLog.push('Không có em nào chọn đúng Nam Vương đêm nay. Ban tổ chức xin giữ lại quỹ thưởng cho khu rừng đêm!');
            }

            let finalDesc = [];
            for (const rId of participatingIds) {
                const bar = getProgressBar(raceState[rId]);
                const isWinner = rId === winningRacerId ? '👑 (NAM VƯƠNG)' : '';
                finalDesc.push(`${RACERS[rId].emoji} ${bar} <:win:1582217645334466724>\n└ **${RACERS[rId].name}** ${isWinner}\n`);
            }
            finalDesc.push(`\n**<:win:1582217645334466724> TỔNG KẾT QUÀ TẶNG ÁNH TRĂNG:**\nNam Vương Đêm Nay: **${winnerObj.name}**\n${winLog.join('\n')}`);

            const finalEmbed = new EmbedBuilder()
                .setColor('#FF69B4')
                .setTitle('👑 KẾT QUẢ ĐẠI HỘI CHỒNG ĐẸP RỪNG ĐÊM 👑')
                .setDescription(finalDesc.join('\n'))
                .setFooter({ text: `Tổng quỹ: ${totalPool.toLocaleString('en-US')} Dâu | Đã trừ 5% phí duy trì rừng đêm` });

            await raceMessage.edit({ content: '🎉 **ĐẠI HỘI ÁNH TRĂNG ĐÃ KHÉP LẠI!**', embeds: [finalEmbed] });
        });
    }
};