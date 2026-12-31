const { EmbedBuilder } = require('discord.js');
const { DROP_POOL, pickWeightedDrop } = require('../utils/gameItems');

// Bộ nhớ tạm để đếm ngược thời gian chờ (3 phút)
const COOLDOWN_MS = 180000;
const cooldowns = new Map();

module.exports = {
    name: 'anxin',
    aliases: ['ax', 'xinloc', 'loc'],
    description: 'Lang thang khắp khu rừng đêm xin lộc ánh trăng',
    async execute(message, args, db, userData, supabase) {
        const userId = message.author.id;
        const userMention = `${message.author}`;
        const now = Date.now();

        // Dọn nhẹ các cooldown đã hết hạn để tránh phình RAM khi chạy lâu
        if (cooldowns.size > 500) {
            for (const [id, timestamp] of cooldowns) {
                if (now - timestamp >= COOLDOWN_MS) cooldowns.delete(id);
            }
        }

        // Xử lý Cooldown (3 phút = 180.000 ms)
        if (cooldowns.has(userId)) {
            const expirationTime = cooldowns.get(userId) + COOLDOWN_MS;
            if (now < expirationTime) {
                const timeLeft = Math.max(1, Math.ceil((expirationTime - now) / 1000));
                const mins = Math.floor(timeLeft / 60);
                const secs = timeLeft % 60;

                const timeText = mins > 0 ? `${mins} phút ${secs} giây` : `${secs} giây`;
                return message.reply(`<:trang:1582217096413319228> Đom Đóm Hộ Vệ đang đi tuần quanh bìa rừng! Ẩn mình vào tán lá đi, **${timeText}** nữa hãy ra xin lộc tiếp.`);
            }
        }

        // Cài đặt lại Cooldown ngay trước khi gọi DB để chặn spam
        cooldowns.set(userId, now);

        // Danh sách 18 kịch bản (6 Thành công, 6 Hòa, 6 Thất bại)
        const successMsgs = [
            `Một vị tiểu thư quý tộc ghé qua Quảng Trường Ánh Trăng thấy thương tình nên khẽ trao cho ${userMention}`,
            `Ngân nga một khúc dạ khúc sầu bi bên hộp nhạc cổ, các tinh linh rừng đêm cảm động rơi lệ tặng ${userMention}`,
            `Đang ngồi tựa gốc cổ thụ thì một lữ khách vô tình làm rơi túi gấm, ${userMention} nhặt lên và nhận được`,
            `Thắp đèn lồng nhảy múa dưới tán rừng khuya, một vị khách quý ghé ngang mỉm cười thưởng cho ${userMention}`,
            `Giả vờ vấp rễ cây đáng thương giữa màn sương, người ấy vội chạy lại đỡ và dỗ dành ${userMention} bằng`,
            `Bà phù thủy bìa rừng vừa luyện thành công dược phẩm hiếm, vui vẻ dúi vào tay ${userMention}`
        ];

        const neutralMsgs = [
            `${userMention} ngồi chờ suốt đêm dưới ánh trăng, nhưng lữ khách đi qua chỉ mỉm cười rồi lướt mất. Bụng đói meo!`,
            `${userMention} chìa tay ra giữa bìa rừng, một chú cáo trắng chạy ngang khẽ dụi mũi rồi biến mất vào màn sương. Không được quả nào.`,
            `Đụng ngay phiên tuần tra của Người Gác Rừng, ${userMention} đành ôm giỏ chạy trối chết vào bụi rậm, thu hoạch bằng 0.`,
            `${userMention} khẩn khoản hát rong xin lộc, nhưng ai cũng tưởng đang hòa âm cho hộp nhạc nên chỉ vỗ tay khen hay. Trắng tay!`,
            `Một cơn gió đêm cuốn tới tay ${userMention} vài chiếc lá khô lấp lánh sương mai. Chẳng có lộc lá nào, chỉ có gió trời.`,
            `Màn sương đêm bỗng đổ mưa rào, ${userMention} ướt sũng phải chạy vội về chòi trú ẩn, đêm nay tay trắng.`
        ];

        const failMsgs = [
            `${userMention} đang ngồi xin lộc thì gặp bầy yêu tinh ranh mãnh đòi thu phí qua đường, đành ngậm ngùi nộp`,
            `${userMention} lỡ tay níu áo nhầm Người Gác Rừng cải trang, bị phạt tội làm ồn giấc ngủ của rừng đêm mất`,
            `Một đàn cú đêm tinh nghịch sà xuống mổ rách túi vải, ${userMention} đánh rơi mất`,
            `Đói bụng quá ${userMention} ghé tiệm trà đêm uống chén trà ấm lấy sức, xin chẳng được lại còn bị tính thêm phí sương khuya, âm`,
            `${userMention} lỡ ngủ gật dưới tán cây phát sáng thì một chú sóc ranh ma lẻn tới cuỗm luôn`,
            `${userMention} hắt xì một cái thật to vì lạnh sương, lỡ tay làm rơi giỏ lộc xuống dòng suối ngầm, trôi tuột`
        ];

        // Random kết quả
        const roll = Math.random();
        let amount = 0;
        let dauDelta = 0;
        let randomMsg = '';

        let embedColor = '';
        let title = '';
        let description = '';

        if (roll < 0.34) {
            // 34% Thành công (Cộng 1000 - 5000)
            amount = Math.floor(Math.random() * (5000 - 1000 + 1)) + 1000;
            randomMsg = successMsgs[Math.floor(Math.random() * successMsgs.length)];
            dauDelta = amount;

            embedColor = '#57F287';
            title = '<:win:1582217645334466724> Trúng lộc rừng đêm!';
            description = `${randomMsg} **+${amount.toLocaleString('en-US')}** <:strawberry:1577198966016049264>`;
        } else if (roll < 0.67) {
            // 33% Hòa (Cộng 0)
            randomMsg = neutralMsgs[Math.floor(Math.random() * neutralMsgs.length)];
            dauDelta = 0;

            embedColor = '#FEE75C';
            title = '<:draw:1582218891663253544> Đêm thanh vắng...';
            description = `${randomMsg}\n*(Không nhận được <:strawberry:1577198966016049264> nào)*`;
        } else {
            // 33% Thất bại (Trừ 500 - 2000)
            amount = Math.floor(Math.random() * (2000 - 500 + 1)) + 500;
            randomMsg = failMsgs[Math.floor(Math.random() * failMsgs.length)];
            dauDelta = -amount;

            embedColor = '#ED4245';
            title = '<:loose:1582219675008376843> Vận xui sương đêm!';
            description = `${randomMsg} **-${amount.toLocaleString('en-US')}** <:strawberry:1577198966016049264>`;
        }

        // Cập nhật Dâu nguyên tử qua RPC chống nuốt Dâu
        const { data: newBalance, error: rpcError } = await supabase.rpc('update_dau', {
            p_user_id: userId,
            p_amount: dauDelta
        });

        if (rpcError) {
            cooldowns.delete(userId);
            console.error('[anxin] Lỗi RPC update_dau:', rpcError);
            return message.reply(`Lỗi ghi Supabase: \`${rpcError.message}\``);
        }

        // Nhặt được Hạt Giống hoặc Nguyên Liệu theo tỷ lệ nghịch với giá tiền
        if (Math.random() < 0.05 && DROP_POOL && DROP_POOL.length > 0) {
            const dropped = typeof pickWeightedDrop === 'function'
                ? pickWeightedDrop(DROP_POOL, 1)
                : DROP_POOL[Math.floor(Math.random() * DROP_POOL.length)];

            if (dropped) {
                const { error: itemError } = await supabase.rpc('add_item', {
                    p_user_id: userId,
                    p_item_id: dropped.id,
                    p_qty: 1
                });

                if (itemError) {
                    console.error('[anxin] Lỗi RPC add_item:', itemError);
                } else {
                    description += `\n\n<:win:1582217645334466724> **KỲ NGỘ HIẾM CÓ!** Giữa tán lá phát sáng, ${userMention} tình cờ nhặt được **1x ${dropped.emoji} ${dropped.name}** *(${dropped.type})*! *(Đã cất vào **minv**)*`;
                }
            }
        }

        const currentDau = Number(newBalance ?? 0);

        const embed = new EmbedBuilder()
            .setColor(embedColor)
            .setTitle(title)
            .setDescription(description)
            .setFooter({ text: `Túi gấm hiện tại: ${currentDau.toLocaleString('en-US')} Dâu` });

        await message.reply({ embeds: [embed] });
    },
};
