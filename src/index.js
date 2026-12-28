require('dotenv').config();

const express = require('express');
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { Client, GatewayIntentBits, Collection, Options } = require('discord.js');
const { updatePetAffection } = require('./utils/affection');

// ==========================================
// 1. MÃ CHỐNG SẬP (ANTI-CRASH)
// ==========================================
process.on('unhandledRejection', (reason) => {
    console.error('🛑 [ANTI-CRASH] Lỗi Promise không được xử lý:', reason);
});

process.on('uncaughtException', (err) => {
    console.error('🛑 [ANTI-CRASH] Lỗi hệ thống nghiêm trọng:', err);
});

process.on('uncaughtExceptionMonitor', (err) => {
    console.error('🛑 [ANTI-CRASH] Lỗi ngoại lệ:', err);
});

// ==========================================
// 2. KHỞI TẠO WEB SERVER (RENDER HEALTH CHECK)
// ==========================================
const app = express();
const port = process.env.PORT || 10000;

app.get('/', (_req, res) => {
    res.status(200).send('Hệ thống bot Dạ Khúc Rừng Thẳm đang hoạt động ổn định');
});

app.listen(port, '0.0.0.0', () => {
    console.log(`🌍 Web server đang chạy trên port ${port}`);
});

// ==========================================
// 3. KHỞI TẠO SUPABASE & DISCORD CLIENT
// ==========================================
const supabaseUrl = process.env.SUPABASE_URL_CHUVUADAU;
const supabaseKey = process.env.SUPABASE_KEY_CHUVUADAU;
const discordToken = process.env.DISCORD_TOKEN_CHUVUADAU;

if (!supabaseUrl || !supabaseKey || !discordToken) {
    console.error('❌ Thiếu biến môi trường (SUPABASE_URL, SUPABASE_KEY hoặc DISCORD_TOKEN).');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
    ],
    // Giới hạn cache để tiết kiệm RAM trên Render
    makeCache: Options.cacheWithLimits({
        ...Options.DefaultMakeCacheSettings,
        MessageManager: 300,       // Chỉ nhớ tối đa 300 tin nhắn
        PresenceManager: 0,       // Không lưu trạng thái online
        ThreadManager: 0,         // Không lưu cache của luồng
        GuildMemberManager: 3000, // Giới hạn tối đa 3000 member trong cache
    }),
});

client.commands = new Collection();
client.aliases = new Collection();
const PREFIXES = ['m', 'M', '.'];
const ONE_MINUTE = 60 * 1000;
const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;
const QUEST_AFFECTION_BONUS = 30;

// ==========================================
// 4. ĐỌC THƯ MỤC COMMANDS & EVENTS
// ==========================================
const commandsPath = path.join(__dirname, 'commands');
if (fs.existsSync(commandsPath)) {
    const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));
    for (const file of commandFiles) {
        const command = require(path.join(commandsPath, file));
        if ('name' in command && 'execute' in command) {
            const commandName = command.name.toLowerCase();
            client.commands.set(commandName, command);

            if (Array.isArray(command.aliases)) {
                for (const alias of command.aliases) {
                    const aliasName = String(alias).toLowerCase();
                    if (!client.aliases.has(aliasName)) {
                        client.aliases.set(aliasName, commandName);
                    }
                }
            }
        }
    }
}

const eventsPath = path.join(__dirname, 'events');
if (fs.existsSync(eventsPath)) {
    const eventFiles = fs.readdirSync(eventsPath).filter(file => file.endsWith('.js'));
    for (const file of eventFiles) {
        const event = require(path.join(eventsPath, file));
        if (event.once) {
            client.once(event.name, (...args) => event.execute(...args));
        } else {
            client.on(event.name, (...args) => event.execute(...args));
        }
    }
}

client.once('clientReady', () => {
    console.log(`<:trang:1582217096413319228> Bot Dạ Khúc Rừng Thẳm đã thức giấc! Đăng nhập dưới tên: ${client.user.tag}`);
});

// ==========================================
// 5. XỬ LÝ TIN NHẮN, CỘNG DÂU & LỆNH
// ==========================================
client.on('messageCreate', async (message) => {
    if (message.author.bot || !message.guild) return;

    const userId = message.author.id;
    const now = Date.now();
    const matchedPrefix = PREFIXES.find(prefix => message.content.startsWith(prefix));

    try {
        // --- A. CỘNG DÂU KHI CHAT (GLOBAL) ---
        let { data: userData } = await supabase
            .from('economy')
            .select('*')
            .eq('user_id', userId)
            .single();

        if (!userData) {
            userData = {
                user_id: userId,
                dau: 0,
                last_daily: 0,
                last_message: 0,
                kimbai_expire_time: 0,
                last_kimbai_buy: 0,
            };
        }

        let currentDau = Number(userData.dau) || 0;
        const lastMessageTime = Number(userData.last_message) || 0;

        if (now - lastMessageTime >= ONE_MINUTE) {
            currentDau += 500;
            userData.dau = currentDau;
            userData.last_message = now;
            await supabase.from('economy').upsert(userData);
        }

        // --- B. MÁY QUÉT THÚ CƯNG (BỎ NHÀ RA ĐI SAU 3 NGÀY) ---
        const { data: userPets } = await supabase
            .from('user_pets')
            .select('*, pets(name)')
            .eq('user_id', userId);

        if (userPets && userPets.length > 0) {
            let hasRunaway = false;
            let runawayMsg = '';

            for (const pet of userPets) {
                const lastFed = Number(pet.last_fed) || 0;

                if (lastFed === 0) {
                    await supabase.from('user_pets').update({ last_fed: now }).eq('id', pet.id);
                    continue;
                }

                if (now - lastFed >= THREE_DAYS) {
                    hasRunaway = true;
                    currentDau = Math.max(0, currentDau - 50000);

                    await supabase.from('user_pets').delete().eq('id', pet.id);

                    const petName = pet.pets?.name || 'anh chồng';
                    runawayMsg += `\n🥀 **DẠ KHÚC CHIA LY!** Vì bị bỏ đói suốt 3 đêm dài trong khu rừng, anh chồng **${petName}** đã thu dọn hành lý lặng lẽ rời đi. Trước lúc chia xa, anh chồng đã tiện tay mở rương của bạn và mang theo **50.000 <:strawberry:1577198966016049264>** làm lộ phí! (Bạn có thể ghé Shop để rước lại em ấy từ đầu).`;
                }
            }

            if (hasRunaway) {
                userData.dau = currentDau;
                await supabase.from('economy').upsert(userData);
                await message.channel.send({ content: `<@${userId}> ${runawayMsg}` });
            }
        }

        // --- C. CHẠY LỆNH TEXT (PREFIX 'm', 'M', '.') ---
        if (!matchedPrefix) return;

        const args = message.content.slice(matchedPrefix.length).trim().split(/ +/);
        const inputName = (args.shift() || '').toLowerCase();
        if (!inputName) return;

        const resolvedName = client.commands.has(inputName)
            ? inputName
            : client.aliases.get(inputName);
        const command = resolvedName ? client.commands.get(resolvedName) : null;
        if (!command) return;

        await command.execute(message, args, null, null, supabase);

        // --- D. TỰ ĐỘNG THEO DÕI VÀ TRẢ THƯỞNG NHIỆM VỤ PET ---
        const { data: qPets } = await supabase
            .from('user_pets')
            .select('*, pets(name)')
            .eq('user_id', userId);

        if (qPets && qPets.length > 0) {
            const canonicalName = command.name.toLowerCase();
            const validQuestNames = PREFIXES.map(prefix => prefix + canonicalName);

            for (const pet of qPets) {
                if (validQuestNames.includes(pet.daily_quest) && !pet.quest_status) {
                    const reward = Math.floor(Math.random() * (10000 - 5000 + 1)) + 5000;
                    const { data: eco } = await supabase
                        .from('economy')
                        .select('*')
                        .eq('user_id', userId)
                        .single();

                    if (eco) {
                        eco.dau = (Number(eco.dau) || 0) + reward;
                        await supabase.from('economy').upsert(eco);
                        await supabase
                            .from('user_pets')
                            .update({ quest_status: true, happiness: 100 })
                            .eq('id', pet.id);

                        const affRes = await updatePetAffection(
                            supabase,
                            pet.id,
                            pet.affection || 0,
                            QUEST_AFFECTION_BONUS
                        );

                        const petName = pet.pets?.name || 'anh chồng';
                        const levelUpText = affRes.leveledUp
                            ? `\n🎊 **Thăng cấp cảm tình!** Quan hệ với **${petName}** đã tiến lên **Cấp ${affRes.newLevel.level} • ${affRes.newLevel.emoji} ${affRes.newLevel.title}**!`
                            : '';

                        await message.channel.send(
                            `<:win:1582217645334466724> **Giai điệu hoàn mỹ!** <@${userId}> vừa thực hiện xong lệnh \`${canonicalName}\`, hoàn thành tâm nguyện của anh chồng **${petName}** và được thưởng nóng **${reward.toLocaleString('en-US')} <:strawberry:1577198966016049264>** (**+${QUEST_AFFECTION_BONUS} điểm cảm tình**)!${levelUpText}`
                        );
                    }
                }
            }
        }
    } catch (error) {
        console.error('❌ Lỗi khi xử lý tin nhắn/lệnh:', error);
        if (matchedPrefix) {
            message.reply('🌫️ Màn sương rừng đêm vừa làm gián đoạn phép thuật, đã có lỗi xảy ra khi thực thi lệnh này!').catch(() => {});
        }
    }
});

// ==========================================
// 6. ĐĂNG NHẬP BOT
// ==========================================
console.log('<:trang:1582217096413319228> Đang đánh thức bot Dạ Khúc Rừng Thẳm...');
client.login(discordToken).catch((err) => {
    console.error('❌ Lỗi đăng nhập Discord:', err);
});
