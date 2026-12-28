const { EmbedBuilder } = require('discord.js');

module.exports = {
    name: 'give',
    aliases: ['g', 'chuyen', 'tang'],
    description: 'Gửi tặng lộc rừng đêm cho cư dân khác',
    async execute(message, args, db, userData, supabase) {
        const targetUser = message.mentions.users.first();
        const rawAmount = args[1] ? args[1].replace(/,/g, '').trim() : '';
        const amount = Number(rawAmount);

        if (!targetUser || targetUser.bot) {
            return message.reply('<:trang:1582217096413319228> Vui lòng tag một cư dân hợp lệ trong khu rừng đêm!');
        }

        if (targetUser.id === message.author.id) {
            return message.reply('🥀 Bạn không thể tự gửi tặng <:strawberry:1577198966016049264> cho chính mình!');
        }

        if (!Number.isInteger(amount) || amount <= 0) {
            return message.reply('🌫️ Vui lòng nhập số lượng <:strawberry:1577198966016049264> hợp lệ!');
        }

        const { data: success, error } = await supabase.rpc('transfer_dau', {
            p_sender_id: message.author.id,
            p_receiver_id: targetUser.id,
            p_amount: amount
        });

        if (error) {
            return message.reply(`❌ Lỗi giao dịch Supabase: \`${error.message}\``);
        }

        if (!success) {
            return message.reply('🥀 Túi gấm của bạn không đủ <:strawberry:1577198966016049264> để trao gửi!');
        }

        const giveEmbed = new EmbedBuilder()
            .setColor('#ff99af')
            .setTitle('<:win:1582217645334466724> Trao Gửi Thành Công')
            .setDescription(`Dưới ánh trăng rừng đêm, ${message.author} đã gửi tặng <:strawberry:1577198966016049264> **${amount.toLocaleString('en-US')}** vào túi gấm của ${targetUser}!`);

        await message.reply({ embeds: [giveEmbed] });
    },
};