// src/utils/affection.js

const AFFECTION_LEVELS = [
    { level: 1, title: 'Sơ Ngộ Dưới Trăng', emoji: '🌑', min: 0, max: 500 },
    { level: 2, title: 'Rung Động Khẽ Khàng', emoji: '🌒', min: 500, max: 1500 },
    { level: 3, title: 'Tri Kỷ Rừng Đêm', emoji: '🌓', min: 1500, max: 3200 },
    { level: 4, title: 'Quyến Luyến Khó Rời', emoji: '🌔', min: 3200, max: 5700 },
    { level: 5, title: 'Nguyện Ước Bạc Đầu', emoji: '🌕', min: 5700, max: 9000 },
    { level: 6, title: 'Định Mệnh Vĩnh Hằng', emoji: '💖', min: 9000, max: null }
];

function getAffectionInfo(rawPoints = 0) {
    const points = Math.max(0, Number(rawPoints) || 0);

    let current = AFFECTION_LEVELS[0];
    for (const tier of AFFECTION_LEVELS) {
        if (points >= tier.min) {
            current = tier;
        } else {
            break;
        }
    }

    const isMax = current.max === null;
    if (isMax) {
        return {
            ...current,
            points,
            isMax: true,
            percent: 100,
            bar: '<:aff_prg_0:1587520309282607217>'.repeat(10),
            progressText: `${points.toLocaleString('en-US')} điểm (Tối đa)`
        };
    }

    const span = current.max - current.min;
    const progressInTier = points - current.min;
    const ratio = Math.min(1, Math.max(0, progressInTier / span));
    const filled = Math.floor(ratio * 10);
    const percent = Math.floor(ratio * 100);
    const bar = '<:aff_prg_0:1587520309282607217>'.repeat(filled) + '<:aff_prg_1:1587520311786733700>'.repeat(10 - filled);

    return {
        ...current,
        points,
        isMax: false,
        percent,
        bar,
        progressText: `${points.toLocaleString('en-US')}/${current.max.toLocaleString('en-US')} điểm`
    };
}

async function updatePetAffection(supabase, userPetId, currentPoints, delta) {
    const oldInfo = getAffectionInfo(currentPoints);
    const newPoints = Math.max(0, oldInfo.points + delta);
    const newInfo = getAffectionInfo(newPoints);

    await supabase
        .from('user_pets')
        .update({ affection: newPoints })
        .eq('id', userPetId);

    return {
        oldPoints: oldInfo.points,
        newPoints,
        delta,
        leveledUp: newInfo.level > oldInfo.level,
        oldLevel: oldInfo,
        newLevel: newInfo
    };
}

module.exports = {
    AFFECTION_LEVELS,
    getAffectionInfo,
    updatePetAffection
};