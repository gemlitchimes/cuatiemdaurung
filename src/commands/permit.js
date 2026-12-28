const { EmbedBuilder, ActionRowBuilder, RoleSelectMenuBuilder, PermissionsBitField } = require('discord.js');

module.exports = {
    name: 'permit',
    aliases: ['pm', 'quyen', 'capquyen'],
    description: 'Trao chìa khóa quản lý khu rừng đêm (Chỉ dành cho Admin)',
    async execute(message, args, db, userData, supabase) {
        // KHÓA CỨNG: Lệnh này CHỈ Admin gốc mới được xài, cấm tuyệt đối role được ủy quyền dùng lệnh này!
        if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
            return message.reply('🥀 Chỉ Chủ Rừng (Administrator) mới có thẩm quyền trao chìa khóa phân quyền!');
        }

        const embed = new EmbedBuilder()
            .setColor('#ff99af')
            .setTitle('<:trang:1582217096413319228> Bảng Trao Chìa Khóa Gác Rừng')
            .setDescription('Vui lòng chọn các Role (Người Gác Rừng, Đom Đóm Hộ Vệ...) được phép sử dụng các lệnh: `madd`, `mremove` và nút `Thêm Link` trong Cửa Hàng Ánh Trăng.\n*Lưu ý: Chủ Rừng (Administrator) mặc định luôn nắm giữ toàn quyền.*');

        const roleSelect = new RoleSelectMenuBuilder()
            .setCustomId('select_authorized_roles')
            .setPlaceholder('Chọn các Role được trao chìa khóa gác rừng...')
            .setMinValues(0)  // Có thể bỏ tick hết để thu hồi toàn bộ quyền
            .setMaxValues(10); // Chọn tối đa 10 role cùng lúc

        const row = new ActionRowBuilder().addComponents(roleSelect);

        await message.reply({ embeds: [embed], components: [row] });
    }
};