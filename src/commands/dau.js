const { EmbedBuilder } = require('discord.js');

module.exports = {
    name: 'dau',
    aliases: ['d', 'vi', 'sodu', 'balance', 'cash'],
    description: 'Kiểm tra túi gấm rừng đêm',
    async execute(message, args, db, userData, supabase) {
        let targetUser = message.author;

        // Chỉ xem ví người khác khi có tag hoặc nhập ID ở args[0] (tránh bắt nhầm người bị reply)
        if (args[0]) {
            const rawTarget = args[0].trim();
            const mentionMatch = rawTarget.match(/^<@!?(\d+)>$/);
            const targetId = mentionMatch ? mentionMatch[1] : (/^\d{17,20}$/.test(rawTarget) ? rawTarget : null);

            if (targetId) {
                targetUser =
                    message.mentions.users.get(targetId) ||
                    (await message.client.users.fetch(targetId).catch(() => null));

                if (!targetUser) {
                    return message.reply('<:trang:1582217096413319228> Không tìm thấy cư dân này trong khu rừng đêm!');
                }
            }
        }

        const { data, error } = await supabase
            .from('economy')
            .select('dau')
            .eq('user_id', targetUser.id)
            .maybeSingle();

        if (error) {
            console.error('[dau] Lỗi đọc Supabase:', error);
            return message.reply('🌫️ Túi gấm đang trục trặc khi đọc dữ liệu, bạn thử lại sau giây lát nhé!');
        }

        const balance = Number(data?.dau ?? 0);
        const displayBalance = Number.isFinite(balance) ? balance.toLocaleString('en-US') : '0';

        const embed = new EmbedBuilder()
            .setColor('#ff99af')
            .setTitle('<:trang:1582217096413319228> Túi Gấm Rừng Đêm')
            .setDescription(
                `Trong túi gấm của ${targetUser} hiện đang cất giữ <:strawberry:1577198966016049264> \`${displayBalance}\`!`
            );

        await message.reply({ embeds: [embed] });
    },
};
