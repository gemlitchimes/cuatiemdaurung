require('dotenv').config();
const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, EmbedBuilder } = require('discord.js');
const { createClient } = require('@supabase/supabase-js');
const { isAuthorized } = require('../utils/permissions');

const supabase = createClient(process.env.SUPABASE_URL_CHUVUADAU, process.env.SUPABASE_KEY_CHUVUADAU);

const FOOD_MENU = [
    { id: '1', name: 'Trà Sữa', emoji: '🧋' }, { id: '2', name: 'Gà Rán', emoji: '🍗' },
    { id: '3', name: 'Sushi', emoji: '🍣' }, { id: '4', name: 'Salad Trộn', emoji: '🥗' },
    { id: '5', name: 'Mì Cay', emoji: '🌶️' }, { id: '6', name: 'Pizza', emoji: '🍕' },
    { id: '7', name: 'Hamburger', emoji: '🍔' }, { id: '8', name: 'Kem', emoji: '🍦' },
    { id: '9', name: 'Bít tết', emoji: '🥩' }, { id: '10', name: 'Lẩu', emoji: '🍲' }
];

module.exports = {
    name: 'interactionCreate',
    async execute(interaction) {
        // ==============================
        // XỬ LÝ: NÚT BẤM
        // ==============================
        if (interaction.isButton()) {
            const hasPerm = await isAuthorized(interaction.member, supabase);
            const adminButtons = ['btn_shop_add', 'btn_shop_edit', 'btn_shop_del', 'btn_pet_add', 'btn_pet_edit', 'btn_pet_del'];
            
            if (adminButtons.includes(interaction.customId)) {
                if (!hasPerm) return interaction.reply({ content: '🥀 Cư dân bình thường không được phép bước vào kho báu của Cửa Hàng Ánh Trăng!', ephemeral: true });
            }

            // MENU: Thêm Anh Chồng
            if (interaction.customId === 'btn_pet_add') {
                const modal = new ModalBuilder().setCustomId('modal_pet_add').setTitle('Thêm Anh Chồng Mới');
                modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('pet_name').setLabel('Tên Anh Chồng').setStyle(TextInputStyle.Short).setRequired(true)), new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('pet_img').setLabel('Link Ảnh (URL)').setStyle(TextInputStyle.Short).setRequired(true)));
                await interaction.showModal(modal);
                return;
            }

            // MENU: Sửa Anh Chồng
            if (interaction.customId === 'btn_pet_edit') {
                const { data: pets } = await supabase.from('pets').select('*')('.eqguild_id', interaction.guild.id).order('id', { ascending: true });
                if (!pets || pets.length === 0) return interaction.reply({ content: '<:trang:1582217096413319228> Chưa có anh chồng nào trong Cửa Hàng Ánh Trăng để sửa!', ephemeral: true });
                const menu = new StringSelectMenuBuilder()
                    .setCustomId('menu_pet_edit')
                    .setPlaceholder('Chọn anh chồng cần SỬA...')
                    .addOptions(pets.slice(0, 25).map(p => new StringSelectMenuOptionBuilder().setLabel(p.name).setValue(p.id.toString()).setEmoji('<:trang:1582217096413319228>')));
                await interaction.reply({ content: '<:win:1582217645334466724> Vui lòng chọn anh chồng cần chỉnh sửa thông tin:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
                return;
            }

            // MENU: Xóa Anh Chồng
            if (interaction.customId === 'btn_pet_del') {
                const { data: pets } = await supabase.from('pets').select('*').eq('guild_id', interaction.guild.id).order('id', { ascending: true });
                if (!pets || pets.length === 0) return interaction.reply({ content: '<:trang:1582217096413319228> Chưa có anh chồng nào trong Cửa Hàng Ánh Trăng để xóa!', ephemeral: true });
                const menu = new StringSelectMenuBuilder()
                    .setCustomId('menu_pet_del')
                    .setPlaceholder('Chọn anh chồng cần XÓA...')
                    .addOptions(pets.slice(0, 25).map(p => new StringSelectMenuOptionBuilder().setLabel(p.name).setValue(p.id.toString()).setEmoji('<:trang:1582217096413319228>')));
                await interaction.reply({ content: '🥀 Vui lòng chọn anh chồng muốn xóa vĩnh viễn khỏi Cửa Hàng Ánh Trăng:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
                return;
            }

            // MENU: Thêm Link
            if (interaction.customId === 'btn_shop_add') {
                const modal = new ModalBuilder().setCustomId('modal_shop_add').setTitle('Thêm Link Private');
                modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('char_name').setLabel('Tên nhân vật').setStyle(TextInputStyle.Short).setRequired(true)), new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('char_link').setLabel('Link Private').setStyle(TextInputStyle.Paragraph).setRequired(true)));
                await interaction.showModal(modal);
            }

            // MENU: Sửa Link
            if (interaction.customId === 'btn_shop_edit') {
                const { data: chars } = await supabase.from('characters').select('*').order('id', { ascending: true });
                if (!chars || chars.length === 0) return interaction.reply({ content: '<:trang:1582217096413319228> Chưa có nhân vật nào trong Cửa Hàng Ánh Trăng để sửa!', ephemeral: true });
                const menu = new StringSelectMenuBuilder().setCustomId('menu_shop_edit').setPlaceholder('Chọn nhân vật cần SỬA...').addOptions(chars.slice(0, 25).map(c => new StringSelectMenuOptionBuilder().setLabel(c.name).setValue(c.id.toString())));
                await interaction.reply({ content: '<:win:1582217645334466724> Vui lòng chọn nhân vật muốn chỉnh sửa thông tin:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
            }

            // MENU: Xóa Link
            if (interaction.customId === 'btn_shop_del') {
                const { data: chars } = await supabase.from('characters').select('*').order('id', { ascending: true });
                if (!chars || chars.length === 0) return interaction.reply({ content: '<:trang:1582217096413319228> Chưa có nhân vật nào trong Cửa Hàng Ánh Trăng để xóa!', ephemeral: true });
                const menu = new StringSelectMenuBuilder().setCustomId('menu_shop_del').setPlaceholder('Chọn nhân vật cần XÓA...').addOptions(chars.slice(0, 25).map(c => new StringSelectMenuOptionBuilder().setLabel(c.name).setValue(c.id.toString())));
                await interaction.reply({ content: '🥀 Vui lòng chọn nhân vật muốn xóa vĩnh viễn khỏi Cửa Hàng Ánh Trăng:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
            }
        }

        // ==============================
        // XỬ LÝ: LƯU FORM ĐIỀN (MODAL)
        // ==============================
        if (interaction.isModalSubmit()) {
            if (interaction.customId === 'modal_pet_add') {
                const name = interaction.fields.getTextInputValue('pet_name');
                const img = interaction.fields.getTextInputValue('pet_img');
                const guildId = interaction.guild.id;
                const { data, error } = await supabase.from('pets').insert([{ name, image_url: img, guild_id: guildId }]).select('id').single();
                if (error) return interaction.reply({ content: `Lỗi: ${error.message}`, ephemeral: true });
                const options = FOOD_MENU.map(f => new StringSelectMenuOptionBuilder().setLabel(f.name).setValue(f.id).setEmoji(f.emoji));
                const likeMenu = new StringSelectMenuBuilder().setCustomId(`set_pet_likes_${data.id}`).setPlaceholder('Chọn đúng 3 món YÊU THÍCH của anh chồng...').setMinValues(3).setMaxValues(3).addOptions(options);
                await interaction.reply({ content: `<:win:1582217645334466724> Đã đón anh chồng **${name}** vào danh sách.\n👉 Bước 2: Hãy chọn **3 món YÊU THÍCH** của anh yêu:`, components: [new ActionRowBuilder().addComponents(likeMenu)], ephemeral: true });
                return;
            }

            // Bắt form Sửa Anh Chồng
            if (interaction.customId.startsWith('modal_pet_edit_')) {
                const petId = interaction.customId.replace('modal_pet_edit_', '');
                const name = interaction.fields.getTextInputValue('pet_name');
                const img = interaction.fields.getTextInputValue('pet_img');
                const { error } = await supabase.from('pets').update({ name, image_url: img }).eq('id', petId);
                if (error) return interaction.reply({ content: `Lỗi cập nhật: ${error.message}`, ephemeral: true });
                await interaction.reply({ content: `<:win:1582217645334466724> Đã cập nhật thành công thông tin cho anh chồng **${name}**!`, ephemeral: true });
                return;
            }

            if (interaction.customId === 'modal_shop_add') {
                const name = interaction.fields.getTextInputValue('char_name');
                const link = interaction.fields.getTextInputValue('char_link');
                const { error } = await supabase.from('characters').insert([{ name, link }]);
                if (error) return interaction.reply({ content: `Lỗi: ${error.message}`, ephemeral: true });
                await interaction.reply({ content: `<:win:1582217645334466724> Đã thêm nhân vật **${name}** vào Cửa Hàng Ánh Trăng thành công!`, ephemeral: true });
            }

            if (interaction.customId.startsWith('modal_shop_edit_')) {
                const charId = interaction.customId.replace('modal_shop_edit_', '');
                const name = interaction.fields.getTextInputValue('char_name');
                const link = interaction.fields.getTextInputValue('char_link');
                const { error } = await supabase.from('characters').update({ name, link }).eq('id', charId);
                if (error) return interaction.reply({ content: `Lỗi cập nhật: ${error.message}`, ephemeral: true });
                await interaction.reply({ content: `<:win:1582217645334466724> Đã cập nhật thành công thông tin cho nhân vật **${name}**!`, ephemeral: true });
            }
        }

        // ==============================
        // XỬ LÝ: DROPDOWN CHỌN (SELECT MENU)
        // ==============================
        if (interaction.isStringSelectMenu()) {
            
            // Xóa Anh Chồng
            if (interaction.customId === 'menu_pet_del') {
                const petId = interaction.values[0];
                const { error } = await supabase.from('pets').delete().eq('id', petId);
                if (error) return interaction.reply({ content: `Lỗi xóa: ${error.message}`, ephemeral: true });
                await interaction.update({ content: '🗑️ Đã xóa anh chồng khỏi Cửa Hàng Ánh Trăng thành công!', components: [] });
                return;
            }

            // Sửa Anh Chồng -> Bắn ra Modal
            if (interaction.customId === 'menu_pet_edit') {
                const petId = interaction.values[0];
                const { data: petData } = await supabase.from('pets').select('*').eq('id', petId).single();
                if (!petData) return interaction.reply({ content: '🥀 Lỗi: Không tìm thấy anh chồng này trong cơ sở dữ liệu!', ephemeral: true });
                const modal = new ModalBuilder().setCustomId(`modal_pet_edit_${petId}`).setTitle('Sửa Thông Tin Anh Chồng');
                modal.addComponents(
                    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('pet_name').setLabel('Tên Anh Chồng').setStyle(TextInputStyle.Short).setValue(petData.name).setRequired(true)),
                    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('pet_img').setLabel('Link Ảnh (URL)').setStyle(TextInputStyle.Short).setValue(petData.image_url).setRequired(true))
                );
                await interaction.showModal(modal);
                try { await interaction.deleteReply(); } catch(e) {}
                return;
            }

            if (interaction.customId.startsWith('set_pet_likes_')) {
                const petId = interaction.customId.replace('set_pet_likes_', '');
                const likes = interaction.values.join(','); 
                await supabase.from('pets').update({ likes }).eq('id', petId);
                const options = FOOD_MENU.map(f => new StringSelectMenuOptionBuilder().setLabel(f.name).setValue(f.id).setEmoji(f.emoji));
                const hateMenu = new StringSelectMenuBuilder().setCustomId(`set_pet_hates_${petId}`).setPlaceholder('Chọn đúng 3 món CỰC GHÉT của anh chồng...').setMinValues(3).setMaxValues(3).addOptions(options);
                await interaction.update({ content: `👉 Bước 3 (Cuối): Hãy chọn **3 món CỰC GHÉT** của anh yêu:`, components: [new ActionRowBuilder().addComponents(hateMenu)] });
                return;
            }

            if (interaction.customId.startsWith('set_pet_hates_')) {
                const petId = interaction.customId.replace('set_pet_hates_', '');
                const hates = interaction.values.join(','); 
                await supabase.from('pets').update({ hates }).eq('id', petId);
                await interaction.update({ content: `<:win:1582217645334466724> HOÀN TẤT THÊM ANH CHỒNG! Gõ lại lệnh \`mshop\` để ghé Cửa Hàng Ánh Trăng nhé.`, components: [] });
                return;
            }

            // [PET] Em Đón Anh Chồng Về Góc Riêng
            if (interaction.customId === 'shop_pet_menu') {
                await interaction.deferReply({ ephemeral: true });
                const petId = interaction.values[0].replace('buy_pet_', '');
                const userId = interaction.user.id;
                const guildId = interaction.guild.id;

                let { data: userData } = await supabase.from('economy').select('*').eq('user_id', userId).single();
                if (!userData || Number(userData.dau) < 50000) return interaction.editReply('🥀 Túi gấm của em không có đủ **50.000** <:strawberry:1577198966016049264> để rước anh chồng này về góc riêng rồi!');

                const { data: ownPets } = await supabase.from('user_pets').select('id').eq('user_id', userId).eq('pet_id', petId).limit(1);
                if (ownPets && ownPets.length > 0) return interaction.editReply('<:trang:1582217096413319228> Em đã rước anh chồng này về góc riêng rồi, không thể đón thêm bản sao nữa đâu!');

                await supabase.from('economy').update({ dau: Number(userData.dau) - 50000 }).eq('user_id', userId);
                
                // Đã chèn thêm khởi tạo feed_count và last_fed cho Anh Chồng mới rước
                await supabase.from('user_pets').insert([{ 
                    user_id: userId, 
                    guild_id: guildId, 
                    pet_id: petId, 
                    hunger: 100, 
                    happiness: 100,
                    feed_count: 0,
                    last_fed: Date.now()
                }]);
                
                await interaction.editReply('<:win:1582217645334466724> Đón chồng yêu về góc riêng thành công! Em hãy gõ lệnh `mcare` để trò chuyện và chăm sóc anh yêu mỗi đêm nhé!');
                return;
            }

            // [ADMIN] Xóa Link Private
            if (interaction.customId === 'menu_shop_del') {
                const charId = interaction.values[0];
                const { error } = await supabase.from('characters').delete().eq('id', charId);
                if (error) return interaction.reply({ content: `Lỗi xóa: ${error.message}`, ephemeral: true });
                await interaction.update({ content: '🗑️ Đã xóa nhân vật khỏi Cửa Hàng Ánh Trăng thành công!', components: [] });
            }

            // [ADMIN] Sửa Link Private
            if (interaction.customId === 'menu_shop_edit') {
                const charId = interaction.values[0];
                const { data: charData } = await supabase.from('characters').select('*').eq('id', charId).single();
                if (!charData) return interaction.reply({ content: '🥀 Lỗi: Không tìm thấy nhân vật này trong cơ sở dữ liệu!', ephemeral: true });
                const modal = new ModalBuilder().setCustomId(`modal_shop_edit_${charId}`).setTitle('Sửa Link Private');
                modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('char_name').setLabel('Tên nhân vật').setStyle(TextInputStyle.Short).setValue(charData.name).setRequired(true)), new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('char_link').setLabel('Link Private').setStyle(TextInputStyle.Paragraph).setValue(charData.link).setRequired(true)));
                await interaction.showModal(modal);
                try { await interaction.deleteReply(); } catch(e) {}
            }

            // [USER] Đổi Link Private
            if (interaction.customId === 'shop_char_menu') {
                await interaction.deferReply({ ephemeral: true });
                const charId = interaction.values[0].replace('buy_char_', '');
                const userId = interaction.user.id;
                const guildId = interaction.guild.id;

                const { data: ownData } = await supabase.from('inventory').select('*').eq('user_id', userId).eq('char_id', charId).eq('guild_id', guildId).single();
                if (ownData) return interaction.editReply('<:trang:1582217096413319228> Em đã sở hữu link private này rồi, không cần tốn <:strawberry:1577198966016049264> đổi lại đâu!');

                let { data: userData } = await supabase.from('economy').select('*').eq('user_id', userId).single();
                const balance = userData ? Number(userData.dau) : 0;
                if (balance < 300000) return interaction.editReply('🥀 Túi gấm của em không có đủ **300.000** <:strawberry:1577198966016049264> để đổi link này rồi!');

                const { data: charData } = await supabase.from('characters').select('*').eq('id', charId).single();
                if (!charData) return interaction.editReply('🌫️ Nhân vật không tồn tại hoặc đã bị Người Gác Rừng thu hồi!');

                await supabase.from('economy').update({ dau: balance - 300000 }).eq('user_id', userId);
                
                try {
                    await interaction.user.send(`<:win:1582217645334466724> Cảm ơn em đã ghé thăm Cửa Hàng Ánh Trăng! Đây là link private của **${charData.name}**:\n${charData.link}`);
                    await supabase.from('inventory').insert([{ user_id: userId, char_id: charId, guild_id: guildId }]);
                    await interaction.editReply('<:win:1582217645334466724> Giao dịch thành công! Đã trừ **300.000** <:strawberry:1577198966016049264> từ túi gấm của em. Em hãy kiểm tra tin nhắn riêng (DM) để nhận link nhé!');
                } catch (e) {
                    await supabase.from('economy').update({ dau: balance }).eq('user_id', userId); 
                    await interaction.editReply('🥀 Bot không thể gửi tin nhắn riêng cho em. Em vui lòng mở khóa nhận tin nhắn từ thành viên server rồi thử lại nhé. (Số <:strawberry:1577198966016049264> đã được hoàn lại vào túi gấm)');
                }
            }
        }
    }
};