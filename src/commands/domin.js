const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType } = require('discord.js');

const activeGames = new Set();
const COOLDOWN_SECONDS = 5 * 60; // 5 phút

module.exports = {
    name: 'domin',
    aliases: ['dm', 'mine'],
    description: 'Thám hiểm rừng đêm dò bẫy cổ tìm pha lê ánh trăng (Giống game Mines)',
    async execute(message, args, db, userData, supabase) {
        const userId = message.author.id;

        if (activeGames.has(userId)) {
            return message.reply('<:trang:1582217096413319228> Bạn đang dở dang một chuyến thám hiểm khác trong rừng đêm rồi! Vui lòng hoàn thành lượt đó trước nhé.');
        }

        const rawAmount = args[0] ? args[0].replace(/,/g, '').trim() : '';
        const betAmount = Number(rawAmount);

        if (!Number.isInteger(betAmount) || betAmount < 1000) {
            return message.reply('<:trang:1582217096413319228> Vui lòng nhập số lượng <:strawberry:1577198966016049264> hợp lệ (Tối thiểu 1.000 <:strawberry:1577198966016049264>)! VD: `mdomin 5000`');
        }

        if (betAmount > 500000) {
            return message.reply('🌫️ Bạn chỉ được đặt cược tối đa **500.000** <:strawberry:1577198966016049264> mỗi chuyến thám hiểm!');
        }

        // Khóa ngay lập tức trước khi gọi async DB
        activeGames.add(userId);

        // Hàm hoàn tác cooldown nếu trừ tiền thất bại hoặc gửi tin nhắn lỗi
        const rollbackCooldown = async (prevTime) => {
            try {
                await supabase
                    .from('economy') // Đổi thành tên bảng của bạn nếu khác
                    .update({ last_domin: prevTime ?? null })
                    .eq('user_id', userId);
            } catch {}
        };

        // 1. Kiểm tra & đặt cooldown 10 phút trên Supabase
        const { data: cdRows, error: cdError } = await supabase.rpc('check_and_set_domin_cooldown', {
            p_user_id: userId,
            p_cooldown_seconds: COOLDOWN_SECONDS
        });

        if (cdError) {
            activeGames.delete(userId);
            return message.reply(`❌ Lỗi kiểm tra thời gian hồi: \`${cdError.message}\``);
        }

        const cdInfo = Array.isArray(cdRows) ? cdRows[0] : cdRows;
        if (cdInfo && !cdInfo.allowed) {
            activeGames.delete(userId);
            // Hiển thị đếm ngược trực tiếp bằng timestamp của Discord
            return message.reply(`⏳ Màn sương rừng đêm chưa tan! Bạn có thể tiếp tục thám hiểm **<t:${cdInfo.unlock_unix}:R>**.`);
        }

        // 2. Trừ tiền cược nguyên tử
        const { data: paid, error: spendError } = await supabase.rpc('try_spend_dau', {
            p_user_id: userId,
            p_cost: betAmount
        });

        if (spendError) {
            await rollbackCooldown(cdInfo?.prev_last_domin);
            activeGames.delete(userId);
            return message.reply(`❌ Lỗi Database: \`${spendError.message}\``);
        }

        if (!paid) {
            await rollbackCooldown(cdInfo?.prev_last_domin);
            activeGames.delete(userId);
            return message.reply('🥀 Túi gấm của bạn không đủ <:strawberry:1577198966016049264> để mở lối vào khu rừng cổ này!');
        }

        // 3. Khởi tạo bãi mìn (20 ô: 16 kim cương, 4 mìn)
        const grid = Array(20).fill('safe');
        let bombsPlaced = 0;
        while (bombsPlaced < 4) {
            const rand = Math.floor(Math.random() * 20);
            if (grid[rand] !== 'bomb') {
                grid[rand] = 'bomb';
                bombsPlaced++;
            }
        }

        const multipliers = [1.2, 1.5, 1.9, 2.4, 3.0, 3.8, 4.8, 6.2, 8.1, 10.8, 14.8, 21.0, 31.5, 50.0, 85.0, 150.0];
        const clicked = new Set();
        let safeClicks = 0;
        let isGameOver = false;

        const generateComponents = (revealAll = false) => {
            const rows = [];
            for (let i = 0; i < 4; i++) {
                const row = new ActionRowBuilder();
                for (let j = 0; j < 5; j++) {
                    const index = i * 5 + j;
                    const isClicked = clicked.has(index);

                    let style = ButtonStyle.Secondary;
                    let emoji = '🌌';
                    const disabled = isGameOver || isClicked;

                    if (isClicked || revealAll) {
                        if (grid[index] === 'bomb') {
                            style = isClicked ? ButtonStyle.Danger : ButtonStyle.Secondary;
                            emoji = '💣';
                        } else {
                            style = ButtonStyle.Success;
                            emoji = '💎';
                            if (!isClicked && revealAll) style = ButtonStyle.Secondary;
                        }
                    }

                    row.addComponents(
                        new ButtonBuilder().setCustomId(`mine_${index}`).setEmoji(emoji).setStyle(style).setDisabled(disabled)
                    );
                }
                rows.push(row);
            }

            const currentWinnings = Math.floor(betAmount * (safeClicks > 0 ? multipliers[safeClicks - 1] : 0));
            const cashoutRow = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('mine_cashout')
                    .setLabel(safeClicks > 0 ? `✨ Thu Hoạch (${currentWinnings.toLocaleString('en-US')} Dâu)` : '✨ Chưa thể thu hoạch')
                    .setStyle(safeClicks > 0 ? ButtonStyle.Primary : ButtonStyle.Secondary)
                    .setDisabled(isGameOver || safeClicks === 0)
            );
            rows.push(cashoutRow);

            return rows;
        };

        const embed = new EmbedBuilder()
            .setColor('#2B2D31')
            .setTitle('<:trang:1582217096413319228> Khu Rừng Pha Lê Ẩn Mình')
            .setDescription(`Vốn đặt cược: **${betAmount.toLocaleString('en-US')}** <:strawberry:1577198966016049264>\nDưới màn sương đêm ẩn giấu **4 💣 Bẫy Cổ** và **16 💎 Pha Lê Ánh Trăng**.\n\nHãy thận trọng mở từng lối đi! Hệ số nhân hiện tại: **x1.0**`)
            .setFooter({ text: 'Bước càng sâu vào rừng đêm, kho báu càng lấp lánh!' });

        let gameMsg;
        try {
            gameMsg = await message.reply({ embeds: [embed], components: generateComponents() });
        } catch (sendErr) {
            try {
                await supabase.rpc('update_dau', { p_user_id: userId, p_amount: betAmount });
            } catch {}
            await rollbackCooldown(cdInfo?.prev_last_domin);
            activeGames.delete(userId);
            return;
        }

        // 4. Bộ thu thập lượt bấm nút
        const collector = gameMsg.createMessageComponentCollector({ componentType: ComponentType.Button, time: 300000 });
        let isProcessing = false;

        collector.on('collect', async i => {
            if (i.user.id !== userId) {
                return i.reply({ content: '🥀 Đừng lén bước vào lối đi rừng đêm của người khác chứ!', ephemeral: true });
            }

            if (isGameOver || isProcessing) return;
            isProcessing = true;

            try {
                // XỬ LÝ CHỐT LỜI
                if (i.customId === 'mine_cashout') {
                    if (safeClicks === 0) return;

                    isGameOver = true;
                    await i.deferUpdate();

                    const finalWinnings = Math.floor(betAmount * multipliers[safeClicks - 1]);
                    const { data: newBalance, error: winError } = await supabase.rpc('update_dau', {
                        p_user_id: userId,
                        p_amount: finalWinnings
                    });

                    collector.stop('cashed_out');

                    if (winError) {
                        console.error('❌ Lỗi cộng thưởng mdomin:', winError);
                        await i.editReply({
                            content: `❌ Lỗi ghi Supabase khi trả thưởng (**${finalWinnings.toLocaleString('en-US')}** Dâu): \`${winError.message}\``,
                            components: generateComponents(true)
                        });
                        return;
                    }

                    embed.setColor('#57F287')
                        .setTitle('<:win:1582217645334466724> Rời Rừng An Toàn!')
                        .setDescription(`Bạn đã dừng bước đúng lúc và mang về trọn vẹn **${finalWinnings.toLocaleString('en-US')}** <:strawberry:1577198966016049264> (Hệ số **x${multipliers[safeClicks - 1]}**)!\nĐã cất giữ an toàn vào túi gấm.`)
                        .setFooter({ text: `Túi gấm hiện tại: ${Number(newBalance ?? 0).toLocaleString('en-US')} Dâu` });

                    await i.editReply({ embeds: [embed], components: generateComponents(true) });
                    return;
                }

                // XỬ LÝ BẤM Ô ĐẤT
                const index = parseInt(i.customId.replace('mine_', ''), 10);
                if (isNaN(index) || clicked.has(index)) return;
                clicked.add(index);

                if (grid[index] === 'bomb') {
                    isGameOver = true;
                    collector.stop('boom');

                    embed.setColor('#ED4245')
                        .setTitle('💥 BÙM! Vướng Bẫy Rừng Đêm')
                        .setDescription(`Bạn vừa chạm phải bẫy cổ giữa màn sương và đánh rơi toàn bộ **${betAmount.toLocaleString('en-US')}** <:strawberry:1577198966016049264>!\nKhu rừng đêm luôn ẩn chứa hiểm nguy cho kẻ quá mạo hiểm.`);

                    await i.update({ embeds: [embed], components: generateComponents(true) });
                } else {
                    safeClicks++;

                    if (safeClicks === 16) {
                        isGameOver = true;
                        await i.deferUpdate();

                        const finalWinnings = Math.floor(betAmount * multipliers[15]);
                        const { data: newBalance, error: winError } = await supabase.rpc('update_dau', {
                            p_user_id: userId,
                            p_amount: finalWinnings
                        });

                        collector.stop('perfect');

                        if (winError) {
                            console.error('❌ Lỗi cộng thưởng tối đa mdomin:', winError);
                            await i.editReply({
                                content: `❌ Lỗi ghi Supabase khi trả thưởng (**${finalWinnings.toLocaleString('en-US')}** Dâu): \`${winError.message}\``,
                                components: generateComponents(true)
                            });
                            return;
                        }

                        embed.setColor('#FEE75C')
                            .setTitle('🏆 HUYỀN THOẠI RỪNG ĐÊM!')
                            .setDescription(`Không thể tin nổi! Bạn đã thu thập trọn vẹn toàn bộ 16 viên Pha Lê Ánh Trăng!\nNhận thưởng cực đại **${finalWinnings.toLocaleString('en-US')}** <:strawberry:1577198966016049264> (Hệ số **x150.0**)!`)
                            .setFooter({ text: `Túi gấm hiện tại: ${Number(newBalance ?? 0).toLocaleString('en-US')} Dâu` });

                        await i.editReply({ embeds: [embed], components: generateComponents(true) });
                    } else {
                        const currentMultiplier = multipliers[safeClicks - 1];
                        const nextMultiplier = multipliers[safeClicks];

                        embed.setDescription(`Vốn đặt cược: **${betAmount.toLocaleString('en-US')}** <:strawberry:1577198966016049264>\nPha lê đã tìm thấy: **${safeClicks}** 💎\n\nHệ số hiện tại: **x${currentMultiplier}**\nNếu mở trúng pha lê ở ô tiếp theo: **x${nextMultiplier}**\n*Lưu ý: Bạn có thể ấn nút Thu Hoạch màu xanh bên dưới để dừng lại mang lộc về túi gấm.*`);

                        await i.update({ embeds: [embed], components: generateComponents(false) });
                    }
                }
            } catch (err) {
                console.error('❌ Lỗi xử lý nút bấm mdomin:', err);
                if (isGameOver && !collector.ended) {
                    collector.stop('error');
                }
            } finally {
                isProcessing = false;
            }
        });

        collector.on('end', async (collected, reason) => {
            try {
                if (reason === 'time' && !isGameOver) {
                    isGameOver = true;

                    if (safeClicks > 0) {
                        const finalWinnings = Math.floor(betAmount * multipliers[safeClicks - 1]);
                        const { data: newBalance } = await supabase.rpc('update_dau', {
                            p_user_id: userId,
                            p_amount: finalWinnings
                        });

                        embed.setColor('#FEE75C')
                            .setTitle('⏰ Sương Đêm Tan Dần - Tự Động Thu Hoạch')
                            .setDescription(`Bạn nán lại quá lâu giữa rừng sâu! Ánh trăng đã tự động đưa bạn ra ngoài cùng **${finalWinnings.toLocaleString('en-US')}** <:strawberry:1577198966016049264>.`)
                            .setFooter({ text: `Túi gấm hiện tại: ${Number(newBalance ?? 0).toLocaleString('en-US')} Dâu` });

                        await gameMsg.edit({ embeds: [embed], components: generateComponents(true) }).catch(() => {});
                    } else {
                        embed.setColor('#ED4245')
                            .setTitle('⏰ Lạc Lối Trong Màn Sương')
                            .setDescription('Bạn đã rời đi mà chưa mở lối nào. Số <:strawberry:1577198966016049264> đặt cược đã tan vào màn đêm.');

                        await gameMsg.edit({ embeds: [embed], components: generateComponents(true) }).catch(() => {});
                    }
                }
            } finally {
                activeGames.delete(userId);
            }
        });
    }
};