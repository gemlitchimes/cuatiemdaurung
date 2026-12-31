const { isAuthorized } = require('../utils/permissions'); // Gọi hàm check quyền

module.exports = {
    name: 'add',
    aliases: ['a', 'cong', 'themdau'],
    description: 'Trao tặng Dâu từ kho báu rừng đêm cho cư dân',
    async execute(message, args, db, userData, supabase) {
        // KIỂM TRA QUYỀN
        const hasPerm = await isAuthorized(message.member, supabase);
        if (!hasPerm) {
            return message.reply('<:loose:1582219675008376843> Bạn không nắm giữ chìa khóa mở kho báu của khu rừng đêm!');
        }

        // Lấy đúng người được tag/ID ở args[0], tránh lấy nhầm người bị reply
        const rawTarget = args[0] || '';
        const mentionMatch = rawTarget.match(/^<@!?(\d+)>$/);
        const targetId = mentionMatch ? mentionMatch[1] : (/^\d{17,20}$/.test(rawTarget) ? rawTarget : null);

        if (!targetId) {
            return message.reply('<:trang:1582217096413319228> Vui lòng tag cư dân cần trao tặng <:strawberry:1577198966016049264>!');
        }

        const targetUser =
            message.mentions.users.get(targetId) ||
            (await message.client.users.fetch(targetId).catch(() => null));

        if (!targetUser) {
            return message.reply('<:trang:1582217096413319228> Không tìm thấy cư dân này!');
        }

        // Parse số lượng an toàn (hỗ trợ cả 500000, 500,000 và 500.000; chặn chữ hoặc số thập phân)
        const rawAmount = (args[1] || '').trim();
        let cleanedAmount = null;
        if (/^\d+$/.test(rawAmount)) {
            cleanedAmount = rawAmount;
        } else if (/^\d{1,3}([.,]\d{3})+$/.test(rawAmount)) {
            cleanedAmount = rawAmount.replace(/[.,]/g, '');
        }

        const amount = cleanedAmount ? Number(cleanedAmount) : NaN;
        if (!Number.isSafeInteger(amount) || amount <= 0) {
            return message.reply('🌫️ Số lượng <:strawberry:1577198966016049264> không hợp lệ!');
        }

        // Dùng maybeSingle + check error để KHÔNG bao giờ reset nhầm số dư về 0 khi lỗi mạng
        const { data, error: fetchError } = await supabase
            .from('economy')
            .select('dau')
            .eq('user_id', targetUser.id)
            .maybeSingle();

        if (fetchError) {
            console.error('[add] Lỗi đọc bảng economy:', fetchError);
            return message.reply('🌫️ Kho báu đang trục trặc khi đọc dữ liệu, vui lòng thử lại sau!');
        }

        let saveError = null;
        if (data) {
            // Chỉ update đúng cột dau, không ghi đè các cột khác
            const newBalance = (Number(data.dau) || 0) + amount;
            const { error } = await supabase
                .from('economy')
                .update({ dau: newBalance })
                .eq('user_id', targetUser.id);
            saveError = error;
        } else {
            const { error } = await supabase.from('economy').insert({
                user_id: targetUser.id,
                dau: amount,
                last_daily: 0,
                last_message: 0,
                kimbai_expire_time: 0,
                last_kimbai_buy: 0,
            });
            saveError = error;
        }

        if (saveError) {
            console.error('[add] Lỗi cập nhật bảng economy:', saveError);
            return message.reply('🌫️ Không thể cập nhật số dư vào kho báu lúc này, vui lòng thử lại!');
        }

        return message.reply(
            `<:win:1582217645334466724> Người Gác Rừng ${message.author} đã trao tặng **${amount.toLocaleString('en-US')}** <:strawberry:1577198966016049264> từ kho báu ánh trăng cho ${targetUser}!`
        );
    },
};
