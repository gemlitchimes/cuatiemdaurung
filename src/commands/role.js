const { PermissionsBitField } = require('discord.js');

module.exports = {
    name: 'role',
    aliases: ['r', 'quyenrole', 'caprole'],
    description: 'Quét, gỡ hoặc cấp lại role tự động theo điều kiện tuổi và Creator dành cho Admin',
    async execute(message, args) {
        // 1. Chặn người dùng thường, chỉ Admin mới được dùng
        if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
            return message.reply('❌ Chà, bạn không có quyền Admin nên không thể dùng lệnh này!');
        }

        // Khai báo các ID Role
        const targetRoleId = '1536223522945376357'; // Role cần gỡ / thêm lại
        const ageRoleIds = ['1576970018246107176', '1576970148563255456']; // 2 role tuổi
        const creatorRoleIds = ['1576948128203014196', '1576971737298501772']; // 2 role Creator

        const waitingMsg = await message.reply('<:lam_moi:1582214072978382859> Hệ thống đang quét toàn bộ thành viên trong server, vui lòng chờ trong giây lát...');

        try {
            // Lưu trực tiếp kết quả fetch() để tránh mất dữ liệu khi bot giới hạn cache RAM
            const allMembers = await message.guild.members.fetch();

            // Kiểm tra role đích có tồn tại không
            const targetRole = message.guild.roles.cache.get(targetRoleId);
            if (!targetRole) {
                return waitingMsg.edit(`❌ Không tìm thấy Role đích <@&${targetRoleId}>. Hãy kiểm tra lại ID!`);
            }

            let demDaGo = 0;
            let demDaThem = 0;
            let demLoi = 0;

            // Duyệt toàn bộ thành viên trong server
            for (const [memberId, member] of allMembers) {
                // Bỏ qua các tài khoản Bot để tránh gắn nhầm role
                if (member.user.bot) continue;

                const hasAgeRole = ageRoleIds.some(id => member.roles.cache.has(id));
                const hasCreatorRole = creatorRoleIds.some(id => member.roles.cache.has(id));
                const hasTargetRole = member.roles.cache.has(targetRoleId);

                try {
                    if (hasAgeRole && hasCreatorRole) {
                        // Đủ ít nhất 1 role tuổi VÀ 1 role Creator -> Gỡ role đích (nếu đang có)
                        if (hasTargetRole) {
                            await member.roles.remove(targetRoleId);
                            demDaGo++;
                            console.log(`[Role] Đã gỡ cho: ${member.user.tag} (${demDaGo})`);
                        }
                    } else {
                        // Chưa đủ điều kiện -> Thêm lại role đích (nếu chưa có)
                        if (!hasTargetRole) {
                            await member.roles.add(targetRoleId);
                            demDaThem++;
                            console.log(`[Role] Đã thêm lại cho: ${member.user.tag} (${demDaThem})`);
                        }
                    }
                } catch (err) {
                    demLoi++;
                    console.error(`[Role] Không thể cập nhật cho ${member.user.tag}:`, err.message);
                }
            }

            let ketQua = `✅ **Hoàn tất quét toàn bộ server!**\n` +
                `• Đã **gỡ** role <@&${targetRoleId}> cho **${demDaGo}** thành viên (đủ tuổi & Creator).\n` +
                `• Đã **thêm lại** role <@&${targetRoleId}> cho **${demDaThem}** thành viên (chưa đủ điều kiện).`;

            if (demLoi > 0) {
                ketQua += `\n⚠️ Có **${demLoi}** thành viên gặp lỗi khi cập nhật (kiểm tra log console).`;
            }

            await waitingMsg.edit(ketQua);
        } catch (error) {
            console.error('Sự cố khi quét role:', error);
            waitingMsg.edit('❌ Có lỗi xảy ra trong quá trình quét và cập nhật role. Hãy kiểm tra lại quyền của bot.');
        }
    }
};