const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

// Khởi tạo Supabase ngay trong file event để hoạt động độc lập
const supabase = createClient(process.env.SUPABASE_URL_CHUVUADAU, process.env.SUPABASE_KEY_CHUVUADAU);

module.exports = {
    name: 'messageCreate',
    once: false,
    async execute(message) {
        // Bỏ qua tin nhắn của bot hoặc tin nhắn nhắn riêng (DM)
        if (message.author.bot || !message.guild) return;

        try {
            // 1. TÌM HOẶC TỰ ĐỘNG TẠO ROLE "TIÊN GIÀU"
            const roleName = 'Tiên Giàu';
            // Tìm role trong cache của server
            let baHoRole = message.guild.roles.cache.find(r => r.name === roleName);

            // Nếu chưa có, bot sẽ dùng quyền Admin để tự tạo
            if (!baHoRole) {
                baHoRole = await message.guild.roles.create({
                    name: roleName,
                    color: '#FFD700', // Mã màu Vàng Gold
                    hoist: true,      // Bật hiển thị tách biệt với người dùng online khác
                    reason: 'Tự động tạo Role Tiên Giàu cho hệ thống kinh tế Dạ Khúc Rừng Thẳm'
                });
                console.log(`Đã tự động tạo mới role: ${roleName}`);
            }

            const member = message.member;
            if (!member) return;

            // 2. LẤY SỐ DƯ TỪ SUPABASE
            const { data, error } = await supabase
                .from('economy')
                .select('dau')
                .eq('user_id', message.author.id)
                .single();

            // Nếu bị lỗi (khác lỗi chưa có dữ liệu) thì báo ra console
            if (error && error.code !== 'PGRST116') {
                console.error('Lỗi đọc Supabase (Event Role):', error.message);
                return;
            }

            const currentDau = data ? Number(data.dau) : 0;
            const THRESHOLD = 1000000; // Mốc 1.000.000 Dâu
            const hasRole = member.roles.cache.has(baHoRole.id);

            // 3. KIỂM TRA VÀ XỬ LÝ (CẤP/TƯỚC ROLE)
            if (currentDau >= THRESHOLD && !hasRole) {
                // Đủ 1 triệu Dâu nhưng chưa có Role -> Cấp
                await member.roles.add(baHoRole);
                await message.reply(`<:win:1582217645334466724> **PHÚ HỘ RỪNG ĐÊM XUẤT HIỆN!** Chúc mừng bạn đã tích lũy đủ **${THRESHOLD.toLocaleString('en-US')}** <:strawberry:1577198966016049264> trong túi gấm. Ánh trăng chính thức phong tặng bạn danh hiệu **${roleName}**!`);
                
            } else if (currentDau < THRESHOLD && hasRole) {
                // Tiêu xài tụt dưới 1 triệu Dâu mà vẫn cầm Role -> Tước
                await member.roles.remove(baHoRole);
                await message.reply(`🥀 **LỜI NHẮC NHỞ TỪ ÁNH TRĂNG!** Số lượng <:strawberry:1577198966016049264> trong túi gấm của bạn vừa tụt xuống dưới mốc phú hộ. Khu rừng đêm tạm thời thu hồi danh hiệu **${roleName}**!`);
            }
            
        } catch (error) {
            console.error('Lỗi hệ thống auto role:', error);
        }
    },
};