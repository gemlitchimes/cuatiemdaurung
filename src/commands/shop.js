const { EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { isAuthorized } = require('../utils/permissions'); 

module.exports = {
    name: 'shop',
    aliases: ['s', 'cuahang', 'ch'],
    description: 'Mở Cửa Hàng Ánh Trăng (Link Private & Đón Anh Chồng)',
    async execute(message, args, db, userData, supabase) {
        const { data: chars } = await supabase.from('characters').select('*').order('id', { ascending: true });
        const { data: pets } = await supabase.from('pets').select('*').order('id', { ascending: true });

        const embed = new EmbedBuilder()
            .setColor('#ff99af')
            .setTitle('<:trang:1582217096413319228> Cửa Hàng Ánh Trăng')
            .setDescription('**🎭 Link Private (300.000 <:strawberry:1577198966016049264>)**\nMỗi link chỉ có thể đổi 1 lần, em có thể sưu tầm nhiều link khác nhau.\n\n**<:trang:1582217096413319228> Tiệm Rước Chồng Yêu (50.000 <:strawberry:1577198966016049264>)**\nĐón anh chồng về góc riêng dưới ánh trăng để em chăm sóc và nhận quà mỗi ngày.');

        const components = [];

        // 1. Menu Nhân Vật (Link Private)
        const charOptions = (chars && chars.length > 0) ? chars.slice(0, 25).map(c => 
            new StringSelectMenuOptionBuilder().setLabel(c.name).setDescription('Đổi link private (300k)').setValue(`buy_char_${c.id}`).setEmoji('🎭')
        ) : [new StringSelectMenuOptionBuilder().setLabel('Trống').setValue('none')];
        
        components.push(new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder().setCustomId('shop_char_menu').setPlaceholder('Mở danh sách Link Private ánh trăng...').setDisabled(!chars || chars.length === 0).addOptions(charOptions)
        ));

        // 2. Tiệm Chồng Yêu
        const petOptions = (pets && pets.length > 0) ? pets.slice(0, 25).map(p => 
            new StringSelectMenuOptionBuilder().setLabel(p.name).setDescription('Đón anh chồng về góc riêng (50k)').setValue(`buy_pet_${p.id}`).setEmoji('<:trang:1582217096413319228>')
        ) : [new StringSelectMenuOptionBuilder().setLabel('Trống').setValue('none')];
        
        components.push(new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder().setCustomId('shop_pet_menu').setPlaceholder('Mở danh sách anh chồng đang chờ em...').setDisabled(!pets || pets.length === 0).addOptions(petOptions)
        ));

        // 3. Thanh công cụ Admin (Được chia làm 2 hàng để không bị quá giới hạn 5 nút)
        const hasPerm = await isAuthorized(message.member, supabase);
        if (hasPerm) {
            // Hàng 1: Quản lý Link Private
            components.push(new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('btn_shop_add').setLabel('Thêm Link').setStyle(ButtonStyle.Secondary).setEmoji('🔗'),
                new ButtonBuilder().setCustomId('btn_shop_edit').setLabel('Sửa Link').setStyle(ButtonStyle.Secondary).setEmoji('✏️'),
                new ButtonBuilder().setCustomId('btn_shop_del').setLabel('Xóa Link').setStyle(ButtonStyle.Secondary).setEmoji('🗑️')
            ));
            // Hàng 2: Quản lý Anh Chồng (Pet)
            components.push(new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('btn_pet_add').setLabel('Thêm Chồng Mới').setStyle(ButtonStyle.Success).setEmoji('<:trang:1582217096413319228>'),
                new ButtonBuilder().setCustomId('btn_pet_edit').setLabel('Sửa Chồng').setStyle(ButtonStyle.Success).setEmoji('🛠️'),
                new ButtonBuilder().setCustomId('btn_pet_del').setLabel('Xóa Chồng').setStyle(ButtonStyle.Success).setEmoji('🧨')
            ));
        }

        await message.reply({ embeds: [embed], components: components });
    }
};