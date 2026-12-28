const { EmbedBuilder } = require('discord.js');
const { isAuthorized } = require('../utils/permissions'); // Gọi hàm check quyền

module.exports = {
    name: 'add',
    aliases: ['a', 'cong', 'themdau'],
    description: 'Trao tặng Dâu từ kho báu rừng đêm cho cư dân',
    async execute(message, args, db, userData, supabase) {
        // KIỂM TRA QUYỀN
        const hasPerm = await isAuthorized(message.member, supabase);
        if (!hasPerm) return message.reply('<:loose:1582219675008376843> Bạn không nắm giữ chìa khóa mở kho báu của khu rừng đêm!');

        const targetUser = message.mentions.users.first();
        const amount = parseInt(args[1]);

        if (!targetUser) return message.reply('<:trang:1582217096413319228> Vui lòng tag cư dân cần trao tặng <:strawberry:1577198966016049264>!');
        if (!amount || isNaN(amount) || amount <= 0) return message.reply('🌫️ Số lượng <:strawberry:1577198966016049264> không hợp lệ!');

        let { data } = await supabase.from('economy').select('*').eq('user_id', targetUser.id).single();
        if (!data) data = { user_id: targetUser.id, dau: 0, last_daily: 0, last_message: 0, kimbai_expire_time: 0, last_kimbai_buy: 0 };

        const newBalance = Number(data.dau) + amount;
        data.dau = newBalance;
        await supabase.from('economy').upsert(data);

        message.reply(`<:win:1582217645334466724> Người Gác Rừng ${message.author} đã trao tặng **${amount.toLocaleString('en-US')}** <:strawberry:1577198966016049264> từ kho báu ánh trăng cho ${targetUser}!`);
    }
};