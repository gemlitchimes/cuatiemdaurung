const { EmbedBuilder } = require('discord.js');

const ONE_DAY = 24 * 60 * 60 * 1000;
const DAILY_REWARD = 10000;

// Khóa theo userId để chống spam nhiều lệnh mdaily cùng lúc
const activeDaily = new Set();

module.exports = {
    name: 'daily',
    aliases: ['di', 'diemdanh', 'dd'],
    description: 'Điểm danh dưới ánh trăng nhận lộc rừng đêm',
    async execute(message, args, db, userData, supabase) {
        const userId = message.author.id;

        if (activeDaily.has(userId)) {
            return message.reply('⏳ Ánh trăng đang ghi nhận lượt điểm danh của bạn, vui lòng đợi giây lát nhé!');
        }

        activeDaily.add(userId);
        const now = Date.now();

        try {
            const { data, error: selectError } = await supabase
                .from('economy')
                .select('last_daily')
                .eq('user_id', userId)
                .maybeSingle();

            if (selectError) {
                console.error('[daily] Lỗi đọc Supabase:', selectError);
                return message.reply(`Lỗi đọc Supabase: \`${selectError.message}\``);
            }

            // Trường hợp cư dân đã có bản ghi trong bảng economy
            if (data) {
                const lastDailyRaw = data.last_daily;
                const lastDailyNum = Number(lastDailyRaw || 0);

                if (now - lastDailyNum < ONE_DAY) {
                    const timeLeft = Math.max(1, Math.ceil((ONE_DAY - (now - lastDailyNum)) / (60 * 1000)));
                    const hours = Math.floor(timeLeft / 60);
                    const mins = timeLeft % 60;

                    const cooldownEmbed = new EmbedBuilder()
                        .setColor('#ff99af')
                        .setTitle('<:trang:1582217096413319228> Chưa tới giờ đón trăng!')
                        .setDescription(
                            `Bạn đã nhận lộc <:strawberry:1577198966016049264> của đêm nay rồi. Hãy quay lại khu rừng sau **${hours} giờ ${mins} phút** nữa nhé!`
                        );

                    return message.reply({ embeds: [cooldownEmbed] });
                }

                // Khóa lạc quan theo đúng last_daily cũ để chặn tuyệt đối việc nhận 2 lần đồng thời
                let lockQuery = supabase
                    .from('economy')
                    .update({ last_daily: now })
                    .eq('user_id', userId);

                if (lastDailyRaw === null || lastDailyRaw === undefined) {
                    lockQuery = lockQuery.is('last_daily', null);
                } else {
                    lockQuery = lockQuery.eq('last_daily', lastDailyRaw);
                }

                const { data: lockedRow, error: lockError } = await lockQuery
                    .select('user_id')
                    .maybeSingle();

                if (lockError) {
                    console.error('[daily] Lỗi cập nhật last_daily:', lockError);
                    return message.reply(`Lỗi ghi Supabase: \`${lockError.message}\``);
                }

                if (!lockedRow) {
                    return message.reply('<:trang:1582217096413319228> Bạn vừa điểm danh đêm nay rồi!');
                }

                // Cộng Dâu nguyên tử qua RPC để không ghi đè mất Dâu từ các lệnh khác
                const { error: rpcError } = await supabase.rpc('update_dau', {
                    p_user_id: userId,
                    p_amount: DAILY_REWARD
                });

                if (rpcError) {
                    console.error('[daily] Lỗi RPC update_dau, đang hoàn tác last_daily:', rpcError);
                    await supabase
                        .from('economy')
                        .update({ last_daily: lastDailyRaw })
                        .eq('user_id', userId);

                    return message.reply(`Lỗi cộng Dâu Supabase: \`${rpcError.message}\``);
                }
            } else {
                // Người mới chưa có dòng trong economy -> dùng insert (nếu chạy trùng sẽ vướng mã 23505)
                const { error: insertError } = await supabase.from('economy').insert({
                    user_id: userId,
                    dau: DAILY_REWARD,
                    last_daily: now,
                    last_message: 0
                });

                if (insertError) {
                    if (insertError.code === '23505') {
                        return message.reply('<:trang:1582217096413319228> Bạn vừa điểm danh đêm nay rồi!');
                    }
                    console.error('[daily] Lỗi tạo mới economy:', insertError);
                    return message.reply(`Lỗi ghi Supabase: \`${insertError.message}\``);
                }
            }

            const successEmbed = new EmbedBuilder()
                .setColor('#ff99af')
                .setTitle('<:win:1582217645334466724> Điểm danh rừng đêm thành công!')
                .setDescription(
                    `Ánh trăng khẽ gửi tặng ${message.author} <:strawberry:1577198966016049264> **${DAILY_REWARD.toLocaleString('en-US')}**!`
                );

            await message.reply({ embeds: [successEmbed] });
        } finally {
            activeDaily.delete(userId);
        }
    },
};
