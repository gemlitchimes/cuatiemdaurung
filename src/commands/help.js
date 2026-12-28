const { EmbedBuilder } = require('discord.js');

module.exports = {
    name: 'help',
    aliases: ['h', 'trogiup', 'camnang', 'guide', 'manual', 'commands'],
    description: 'Xem cẩm nang hướng dẫn của khu rừng đêm',
    async execute(message, args, db, userData, supabase) {
        const helpEmbed = new EmbedBuilder()
            .setColor('#ff99af')
            .setTitle('<:trang:1582217096413319228> Cẩm Nang Dạ Khúc Rừng Thẳm')
            .setDescription('Tiền tố lệnh của hệ thống là `m`. Dưới đây là danh sách toàn bộ các tính năng giữa khu rừng đêm:')
            .addFields(
                {
                    name: '<:trang:1582217096413319228> Túi Gấm & Lộc Rừng Đêm',
                    value: [
                        '• `mdau [@user]`: Kiểm tra số dư <:strawberry:1577198966016049264> trong túi gấm.',
                        '• `mtop`: Xem bảng vàng top 10 phú hộ của khu rừng đêm.',
                        '• `mdaily`: Điểm danh dưới ánh trăng nhận **10.000** <:strawberry:1577198966016049264> mỗi ngày.',
                        '• `manxin`: Dạo bước bìa rừng xin lộc ánh trăng (hồi chiêu 3 phút).',
                        '• `mcare`: Chăm sóc chồng yêu để anh chồng mang quà <:strawberry:1577198966016049264> về cho em.',
                        '• `mgive @user <số_tiền>`: Trao gửi <:strawberry:1577198966016049264> cho cư dân khác.',
                        '• 💬 *Trò chuyện dưới tán rừng đêm tự động nhận **500** <:strawberry:1577198966016049264> mỗi phút.*'
                    ].join('\n')
                },
                {
                    name: '<:win:1582217645334466724> Giải Trí & Thử Vận May',
                    value: [
                        '• `mcuoc <số_tiền>`: Thử vận may 50/50 cùng hộp nhạc định mệnh.',
                        '• `mdomin <số_tiền>`: Thám hiểm khu rừng pha lê tránh bẫy cổ. Bước càng sâu thưởng càng lớn (Max x150).',
                        '• `mstore`: Mở tiệm mua hạt giống trồng cây và nguyên liệu chế tác.',
                        '• `mvuon`: Gieo hạt và chăm sóc Vườn Dâu Ánh Trăng theo từng giai đoạn.',
                        '• `mchetac`: Chế tác trang sức ánh trăng từ nguyên liệu trong túi.',
                        '• `minv`: Kiểm tra hạt giống, nguyên liệu và trang sức đang sở hữu.',
                    ].join('\n')
                },
                {
                    name: '<:che_tac:1582214650253021235> Sổ Tay Chăm Sóc Anh Chồng',
                    value: [
                        '• `mthaydo`: Thay đổi trang phục cho anh chồng yêu.',
                        '• **Cho Anh Ăn**: Mang món ngon dâng chồng yêu để tăng độ no. Nếu chọn trúng món anh thích, anh yêu sẽ vui vẻ thưởng nóng cho em **5.000** <:strawberry:1577198966016049264>. Ngược lại, nếu chọn nhầm món anh ghét, anh chồng sẽ dỗi và em đành mất **5.000** <:strawberry:1577198966016049264> để dỗ anh. Mỗi ngày em có thể chăm anh tối đa 3 bữa.',
                        '• **Tâm Nguyện**: Xem những mong muốn nhỏ bé của anh yêu mỗi ngày, chiều lòng chồng để nhận phần thưởng bất ngờ.',
                        '• **Nhận Quà**: Mỗi ngày, chồng yêu sẽ chuẩn bị món quà **20.000** <:strawberry:1577198966016049264> dành tặng em. Tuy nhiên, anh cần được ăn no và vui vẻ mới có sức làm việc. Em hãy chăm sóc anh chồng thật chu đáo nha.',
                        '• **Lưu ý**: Anh chồng rất cần sự quan tâm của em. Nếu bị bỏ đói quá 3 đêm dài, anh chồng sẽ lặng lẽ rời đi và mang theo **50.000** <:strawberry:1577198966016049264> làm lộ phí. Em có thể ghé cửa hàng để rước chồng yêu về lại từ đầu.'
                    ].join('\n')
                },
                {
                    name: '🎀 Cửa Hàng Ánh Trăng',
                    value: [
                        '• `mshop`: Mở gian hàng đổi link private nhân vật (Giá: **300.000** <:strawberry:1577198966016049264>/char) và rước anh chồng về góc riêng.'
                    ].join('\n')
                },
                {
                    name: '👑 Dành Cho Người Gác Rừng',
                    value: [
                        '• `madd @user <số_dâu>`: Trao thêm <:strawberry:1577198966016049264> từ kho báu cho cư dân.',
                        '• `mremove @user <số_dâu>`: Thu hồi bớt <:strawberry:1577198966016049264> của cư dân.',
                        '• `msong <thời gian>`: Tổ chức Cuộc thi Chồng khỏe Chồng đẹp dưới ánh trăng.',
                        '• `mpermit`: Trao chìa khóa quản lý kho báu cho Role (Chỉ Admin gốc).'
                    ].join('\n')
                }
            )
            .setFooter({ text: 'Dạ Khúc Rừng Thẳm • Hệ thống tự động trên đám mây' })
            .setTimestamp();

        await message.reply({ embeds: [helpEmbed] });
    },
};