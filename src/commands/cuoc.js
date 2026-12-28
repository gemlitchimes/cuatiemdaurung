const { EmbedBuilder } = require('discord.js');

// Khóa chống người chơi spam nhiều lệnh mcuoc cùng lúc
const activeCuoc = new Set();
const COOLDOWN_SECONDS = 5 * 60; // 5 phút

// Chuyển mọi kiểu thời gian trả về từ Supabase về Unix seconds (10 chữ số)
function parseUnlockUnix(cdInfo, cooldownSeconds) {
    const rawUnix = cdInfo?.unlock_unix ?? cdInfo?.next_unlock_unix ?? cdInfo?.retry_at_unix;
    if (rawUnix !== undefined && rawUnix !== null && Number.isFinite(Number(rawUnix))) {
        const num = Number(rawUnix);
        // Phòng trường hợp DB trả về mili-giây (13 chữ số) thay vì giây (10 chữ số)
        return num > 1e12 ? Math.floor(num / 1000) : Math.floor(num);
    }

    const rawSeconds = cdInfo?.remaining_seconds ?? cdInfo?.retry_after;
    if (rawSeconds !== undefined && rawSeconds !== null && Number.isFinite(Number(rawSeconds))) {
        return Math.floor(Date.now() / 1000 + Math.max(0, Number(rawSeconds)));
    }

    const rawTime = cdInfo?.unlock_at ?? cdInfo?.next_cuoc_at ?? cdInfo?.last_cuoc ?? cdInfo?.prev_last_cuoc;
    if (rawTime) {
        const ms = new Date(rawTime).getTime();
        if (Number.isFinite(ms)) {
            // Nếu là prev_last_cuoc / last_cuoc thì cộng thêm COOLDOWN_SECONDS
            const isPastTime = !cdInfo?.unlock_at && !cdInfo?.next_cuoc_at;
            return Math.floor((isPastTime ? ms + cooldownSeconds * 1000 : ms) / 1000);
        }
    }

    return null;
}

module.exports = {
    name: 'cuoc',
    aliases: ['c', 'bet'],
    description: 'Thử vận may giữa rừng đêm (tỷ lệ 50/50)',
    async execute(message, args, db, userData, supabase) {
        const userId = message.author.id;

        if (activeCuoc.has(userId)) {
            return message.reply('⏳ Hộp nhạc định mệnh của bạn đang xoay rồi, hãy đợi lượt hiện tại kết thúc nhé!');
        }

        const rawAmount = args[0] ? args[0].replace(/,/g, '').trim() : '';
        const betAmount = Number(rawAmount);

        if (!Number.isInteger(betAmount) || betAmount <= 0) {
            return message.reply('<:trang:1582217096413319228> Vui lòng nhập số lượng <:strawberry:1577198966016049264> hợp lệ để thử vận may! VD: `mcuoc 10000`');
        }

        // Giới hạn tối đa 1.000.000 Dâu
        if (betAmount > 1000000) {
            return message.reply('🌫️ Giới hạn đặt cược tối đa là **1.000.000** <:strawberry:1577198966016049264> mỗi lượt để giữ an toàn cho túi gấm của bạn!');
        }

        // Khóa ngay lập tức trước khi gọi async DB để chống spam 2 lệnh trong tích tắc
        activeCuoc.add(userId);

        // Hàm hoàn tác cooldown nếu trừ tiền thất bại hoặc ván cược lỗi giữa chừng
        const rollbackCooldown = async (prevTime) => {
            if (prevTime === undefined) return; // Không ghi đè nếu RPC không trả về prev_last_cuoc
            try {
                await supabase
                    .from('economy')
                    .update({ last_cuoc: prevTime })
                    .eq('user_id', userId);
            } catch {}
        };

        let prevLastCuoc = undefined;
        let hasSpent = false;

        try {
            // 1. Kiểm tra & đặt cooldown 5 phút trên Supabase
            const { data: cdRows, error: cdError } = await supabase.rpc('check_and_set_cuoc_cooldown', {
                p_user_id: userId,
                p_cooldown_seconds: COOLDOWN_SECONDS
            });

            if (cdError) {
                return message.reply(`❌ Lỗi kiểm tra thời gian hồi: \`${cdError.message}\``);
            }

            const cdInfo = Array.isArray(cdRows) ? cdRows[0] : cdRows;
            if (cdInfo && Object.prototype.hasOwnProperty.call(cdInfo, 'prev_last_cuoc')) {
                prevLastCuoc = cdInfo.prev_last_cuoc ?? null;
            }

            if (cdInfo && !cdInfo.allowed) {
                const unlockUnix = parseUnlockUnix(cdInfo, COOLDOWN_SECONDS);
                if (!unlockUnix) {
                    // Log ra để kiểm tra chính xác tên key mà Supabase trả về
                    console.warn('⚠️ check_and_set_cuoc_cooldown trả về thiếu timestamp:', cdInfo);
                    return message.reply('⏳ Hộp nhạc định mệnh cần thời gian lên dây cót! Bạn vui lòng thử lại sau ít phút nhé.');
                }
                return message.reply(`⏳ Hộp nhạc định mệnh cần thời gian lên dây cót! Bạn có thể thử vận may tiếp **<t:${unlockUnix}:R>**.`);
            }

            // 2. Trừ tiền cược nguyên tử ngay lập tức
            const { data: paid, error: spendError } = await supabase.rpc('try_spend_dau', {
                p_user_id: userId,
                p_cost: betAmount
            });

            if (spendError) {
                await rollbackCooldown(prevLastCuoc);
                return message.reply(`❌ Lỗi đọc/ghi Supabase: \`${spendError.message}\``);
            }

            if (!paid) {
                await rollbackCooldown(prevLastCuoc);
                return message.reply('🥀 Túi gấm của bạn không đủ <:strawberry:1577198966016049264> cho ván cược này. Hãy ghé điểm danh dưới ánh trăng hoặc ra bìa rừng xin lộc thêm nhé!');
            }

            hasSpent = true;

            // 3. Bắt đầu xoay hộp nhạc
            const gambleMsg = await message.reply('<:trang:1582217096413319228> Hộp nhạc định mệnh đang xoay vòng giữa màn sương đêm...');

            const delay = (ms) => new Promise(res => setTimeout(res, ms));
            await delay(8000);

            const isWin = Math.random() < 0.5;
            let finalBalance = 0;
            let embedColor = '';
            let title = '';
            let desc = '';

            if (isWin) {
                // Hoàn vốn + tiền lãi (= betAmount * 2) trực tiếp trên số dư mới nhất của DB
                const { data: newBalance, error: winError } = await supabase.rpc('update_dau', {
                    p_user_id: userId,
                    p_amount: betAmount * 2
                });

                if (winError) {
                    return gambleMsg.edit(`❌ Lỗi cộng thưởng Supabase: \`${winError.message}\``);
                }

                finalBalance = Number(newBalance ?? 0);
                embedColor = '#57F287';
                title = '<:win:1582217645334466724> Ánh trăng mỉm cười!';
                desc = `tuyệt vời! Vận may rừng đêm đứng về phía bạn, mang về trọn vẹn **${betAmount.toLocaleString('en-US')}** <:strawberry:1577198966016049264> lấp lánh!`;
            } else {
                // Tiền cược đã được trừ ở đầu ván, chỉ đọc lại số dư mới nhất để hiển thị
                const { data: latestRow } = await supabase
                    .from('economy')
                    .select('dau')
                    .eq('user_id', userId)
                    .maybeSingle();

                finalBalance = latestRow ? Number(latestRow.dau) : 0;
                embedColor = '#ED4245';
                title = '🥀 Lạc lối trong sương...';
                desc = `màn sương đêm vừa cuốn mất **${betAmount.toLocaleString('en-US')}** <:strawberry:1577198966016049264> vào rừng sâu rồi. Đừng buồn nhé, lượt sau ánh trăng sẽ lại ưu ái bạn!`;
            }

            const resultEmbed = new EmbedBuilder()
                .setColor(embedColor)
                .setTitle(title)
                .setDescription(`${message.author}, ${desc}`)
                .setFooter({ text: `Túi gấm hiện tại: ${finalBalance.toLocaleString('en-US')} Dâu` });

            await gambleMsg.edit({ content: '<:win:1582217645334466724> Định mệnh đã gọi tên!', embeds: [resultEmbed] });
        } catch (err) {
            // Chỉ hoàn lại tiền nếu thực sự đã trừ tiền thành công ở bước 2
            if (hasSpent) {
                try {
                    await supabase.rpc('update_dau', {
                        p_user_id: userId,
                        p_amount: betAmount
                    });
                } catch {}
            }
            await rollbackCooldown(prevLastCuoc);
            console.error('❌ Lỗi lệnh mcuoc:', err);
        } finally {
            activeCuoc.delete(userId);
        }
    },
};
