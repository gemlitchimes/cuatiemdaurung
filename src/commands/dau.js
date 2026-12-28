const { EmbedBuilder } = require('discord.js');

module.exports = {
    name: 'dau',
    aliases: ['d', 'vi', 'sodu', 'balance', 'cash'],
    description: 'Kiểm tra túi gấm rừng đêm',
    async execute(message, args, db, userData, supabase) {
        const targetUser = message.mentions.users.first() || message.author;
        
        const { data } = await supabase.from('economy').select('dau').eq('user_id', targetUser.id).single();
        const balance = data ? data.dau : 0;

        const embed = new EmbedBuilder()
            .setColor('#ff99af')
            .setTitle('<:trang:1582217096413319228> Túi Gấm Rừng Đêm')
            .setDescription(`Trong túi gấm của ${targetUser} hiện đang cất giữ <:strawberry:1577198966016049264> \`${balance.toLocaleString('en-US')}\`!`);

        await message.reply({ embeds: [embed] });
    },
};