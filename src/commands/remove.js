const { EmbedBuilder } = require('discord.js');
const { isAuthorized } = require('../utils/permissions'); // Gọi hàm check quyền

module.exports = {
    name: 'remove',
    aliases: ['rm', 'tru', 'xoadau'],
    description: 'Thu hồi Dâu từ túi gấm cư dân về lại kho báu rừng đêm',
    async execute(message, args, db, userData, supabase) {
        // KIỂM TRA QUYỀN (Admin hoặc Role được cấp phép)
        const hasPerm = await isAuthorized(message.member, supabase);
        if (!hasPerm) return message.reply('🥀 Bạn không nắm giữ chìa khóa can thiệp vào kho báu của khu rừng đêm!');

        const targetUser = message.mentions.users.first();
        const amount = parseInt(args[1]);

        if (!targetUser) return message.reply('<:trang:1582217096413319228> Vui lòng tag cư dân cần thu hồi <:strawberry:1577198966016049264>! VD: `mremove @MeoMeo 1000`');
        if (!amount || isNaN(amount) || amount <= 0) return message.reply('🌫️ Số lượng <:strawberry:1577198966016049264> không hợp lệ!');

        // Đọc dữ liệu ví của người bị thu hồi
        let { data } = await supabase.from('economy').select('*').eq('user_id', targetUser.id).single();
        
        // Nếu họ chưa từng nhắn tin hay có dữ liệu
        if (!data) data = { user_id: targetUser.id, dau: 0, last_daily: 0, last_message: 0, kimbai_expire_time: 0, last_kimbai_buy: 0 };

        let currentBalance = Number(data.dau);
        let newBalance = currentBalance - amount;

        // Chặn lỗi tiền âm (Thu 100k của người chỉ có 50k thì ví về 0)
        if (newBalance < 0) {
            newBalance = 0;
        }

        // Ghi lại dữ liệu mới
        data.dau = newBalance;
        await supabase.from('economy').upsert(data);

        // Báo cáo thành công
        message.reply(`<:trang:1582217096413319228> Người Gác Rừng ${message.author} đã thu hồi **${amount.toLocaleString('en-US')}** <:strawberry:1577198966016049264> từ túi gấm của ${targetUser} về kho báu ánh trăng!\n*(Trong túi gấm hiện còn: ${newBalance.toLocaleString('en-US')} <:strawberry:1577198966016049264>)*`);
    }
};