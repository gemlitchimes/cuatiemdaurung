require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const { PermissionsBitField } = require('discord.js');

const supabase = createClient(process.env.SUPABASE_URL_CHUVUADAU, process.env.SUPABASE_KEY_CHUVUADAU);

module.exports = {
    name: 'interactionCreate',
    async execute(interaction) {
        if (!interaction.isRoleSelectMenu()) return;
        
        if (interaction.customId === 'select_authorized_roles') {
            // Chốt chặn bảo mật thứ 2: Chống hacker bắt gói tin ấn nút thay Admin
            if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
                return interaction.reply({ content: '🥀 Chỉ Chủ Rừng (Administrator) mới có thẩm quyền thay đổi chìa khóa phân quyền này!', ephemeral: true });
            }

            await interaction.deferReply({ ephemeral: true });
            const selectedRoles = interaction.values; 

            // Xóa sạch quyền cũ trên DB trước khi cập nhật quyền mới
            await supabase.from('authorized_roles').delete().neq('role_id', '0');

            if (selectedRoles.length > 0) {
                const insertData = selectedRoles.map(id => ({ role_id: id }));
                const { error } = await supabase.from('authorized_roles').insert(insertData);
                
                if (error) return interaction.editReply(`Lỗi lưu dữ liệu: ${error.message}`);
                
                const roleMentions = selectedRoles.map(id => `<@&${id}>`).join(', ');
                return interaction.editReply(`<:win:1582217645334466724> Đã trao chìa khóa thành công! Các Role hiện nắm giữ quyền quản lý kho báu rừng đêm và Cửa Hàng Ánh Trăng: ${roleMentions}`);
            } else {
                return interaction.editReply(`<:trang:1582217096413319228> Đã thu hồi toàn bộ chìa khóa phân quyền. Hiện tại chỉ Chủ Rừng (Administrator) mới có thể thao tác.`);
            }
        }
    }
};