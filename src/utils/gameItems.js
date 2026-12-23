const BUCKET_URL = 'https://dyjbvogunecihaatlttp.supabase.co/storage/v1/object/public/game-assets';

const GARDEN_IMAGES = {
    empty: `${BUCKET_URL}/vuon_stage0_seed.png`,
    sprout: `${BUCKET_URL}/vuon_stage1_sprout.png`,
    bloom: `${BUCKET_URL}/vuon_stage2_bloom.png`,
    alert: `${BUCKET_URL}/vuon_alert_wilt.png`,
    ripe: {
        seed_1: `${BUCKET_URL}/dau_1_suongmai.png`,
        seed_2: `${BUCKET_URL}/dau_2_domdom.png`,
        seed_3: `${BUCKET_URL}/dau_3_phale.png`,
        seed_4: `${BUCKET_URL}/dau_4_hoahong.png`,
        seed_5: `${BUCKET_URL}/dau_5_nguyetthuc.png`,
        '1': `${BUCKET_URL}/dau_1_suongmai.png`,
        '2': `${BUCKET_URL}/dau_2_domdom.png`,
        '3': `${BUCKET_URL}/dau_3_phale.png`,
        '4': `${BUCKET_URL}/dau_4_hoahong.png`,
        '5': `${BUCKET_URL}/dau_5_nguyetthuc.png`
    }
};

const CRAFT_IMAGES = {
    workbench: `${BUCKET_URL}/chetac_stage0_raw.png`,
    forging: `${BUCKET_URL}/chetac_stage1_forge.png`,
    polish: `${BUCKET_URL}/chetac_alert_polish.png`,
    done: {
        jewel_1: `${BUCKET_URL}/chetac_done_1_ring.png`,
        jewel_2: `${BUCKET_URL}/chetac_done_2_bracelet.png`,
        jewel_3: `${BUCKET_URL}/chetac_done_3_hairpin.png`,
        jewel_4: `${BUCKET_URL}/chetac_done_4_necklace.png`,
        jewel_5: `${BUCKET_URL}/chetac_done_5_tiara.png`,
        '1': `${BUCKET_URL}/chetac_done_1_ring.png`,
        '2': `${BUCKET_URL}/chetac_done_2_bracelet.png`,
        '3': `${BUCKET_URL}/chetac_done_3_hairpin.png`,
        '4': `${BUCKET_URL}/chetac_done_4_necklace.png`,
        '5': `${BUCKET_URL}/chetac_done_5_tiara.png`
    }
};

// 5 LOẠI HẠT GIỐNG (+10% THU HOẠCH THƯỜNG / +30% CHĂM SÓC TỐT)
const SEEDS = {
    seed_1: { id: 'seed_1', name: 'Hạt Dâu Rừng Sương Mai', cropName: 'Dâu Rừng Sương Mai', emoji: '<:seed_1:1582071660067160166>', cost: 5000, hours: 1, normalYield: 5500, caredYield: 6500 },
    seed_2: { id: 'seed_2', name: 'Hạt Dâu Mật Đom Đóm', cropName: 'Dâu Mật Đom Đóm', emoji: '<:seed_2:1582071424191828168>', cost: 15000, hours: 2, normalYield: 16500, caredYield: 19500 },
    seed_3: { id: 'seed_3', name: 'Hạt Dâu Pha Lê Lam', cropName: 'Dâu Pha Lê Lam', emoji: '<:seed_3:1582070547502600212>', cost: 35000, hours: 4, normalYield: 38500, caredYield: 45500 },
    seed_4: { id: 'seed_4', name: 'Hạt Dâu Hoa Hồng Đêm', cropName: 'Dâu Hoa Hồng Đêm', emoji: '<:seed_4:1582070343097647134>', cost: 75000, hours: 6, normalYield: 82500, caredYield: 97500 },
    seed_5: { id: 'seed_5', name: 'Hạt Dâu Nguyệt Thực', cropName: 'Dâu Nguyệt Thực', emoji: '<:seed_5:1582069836576727242>', cost: 150000, hours: 10, normalYield: 165000, caredYield: 195000 }
};

// 6 LOẠI NGUYÊN LIỆU CHẾ TÁC
const MATERIALS = {
    mat_1: { id: 'mat_1', name: 'Nhánh Bạc Rừng Đêm', emoji: '<:mat_1:1582072285202878495>', cost: 2000, desc: 'Cành bạc dẻo dai dùng uốn khung trang sức' },
    mat_2: { id: 'mat_2', name: 'Bụi Sao Lấp Lánh', emoji: '<:mat_2:1582072619132256407>', cost: 3000, desc: 'Bụi ánh sáng tinh khiết phủ lên bề mặt đá' },
    mat_3: { id: 'mat_3', name: 'Đá Nguyệt Quang', emoji: '<:mat_3:1582073087757787227>', cost: 7000, desc: 'Viên đá phát sáng dịu dàng dưới trăng khuya' },
    mat_4: { id: 'mat_4', name: 'Pha Lê Sương Lam', emoji: '<:mat_4:1582073543049609440>', cost: 15000, desc: 'Tinh thể ngưng tụ từ sương đêm ngàn năm' },
    mat_5: { id: 'mat_5', name: 'Cánh Bướm Ánh Trăng', emoji: '<:mat_5:1582073693323005952>', cost: 30000, desc: 'Vảy cánh óng ánh sắc ngũ sắc huyền ảo' },
    mat_6: { id: 'mat_6', name: 'Hồng Ngọc Huyết Trăng', emoji: '<:mat_6:1582073872847474818>', cost: 65000, desc: 'Viên hồng ngọc quý hiếm ẩn chứa ánh trăng đỏ' }
};

// 5 CÔNG THỨC TRANG SỨC (MỖI MÓN YÊU CẦU NGUYÊN LIỆU KHÁC NHAU)
const RECIPES = {
    jewel_1: {
        id: 'jewel_1',
        name: 'Nhẫn Cỏ Đom Đóm',
        emoji: '<:jewel_1:1582074686794235914>',
        hours: 1.5,
        normalSell: 9500,
        perfectSell: 12000,
        ingredients: [
            { id: 'mat_1', qty: 1 },
            { id: 'mat_2', qty: 2 }
        ]
    },
    jewel_2: {
        id: 'jewel_2',
        name: 'Vòng Tay Chuông Pha Lê',
        emoji: '<:jewel_2:1582075184792207540>',
        hours: 3,
        normalSell: 31000,
        perfectSell: 39000,
        ingredients: [
            { id: 'mat_1', qty: 2 },
            { id: 'mat_3', qty: 1 },
            { id: 'mat_4', qty: 1 }
        ]
    },
    jewel_3: {
        id: 'jewel_3',
        name: 'Trâm Cài Bướm Đêm',
        emoji: '<:jewel_3:1582075359724179466>',
        hours: 5,
        normalSell: 70000,
        perfectSell: 88000,
        ingredients: [
            { id: 'mat_2', qty: 2 },
            { id: 'mat_3', qty: 1 },
            { id: 'mat_4', qty: 1 },
            { id: 'mat_5', qty: 1 }
        ]
    },
    jewel_4: {
        id: 'jewel_4',
        name: 'Dây Chuyền Giọt Lệ Trăng',
        emoji: '<:jewel_4:1582076275428827246>',
        hours: 8,
        normalSell: 145000,
        perfectSell: 185000,
        ingredients: [
            { id: 'mat_1', qty: 2 },
            { id: 'mat_3', qty: 3 },
            { id: 'mat_5', qty: 1 },
            { id: 'mat_6', qty: 1 }
        ]
    },
    jewel_5: {
        id: 'jewel_5',
        name: 'Vương Miện Dạ Khúc',
        emoji: '<:jewel_5:1582076803281981570>',
        hours: 12,
        normalSell: 305000,
        perfectSell: 390000,
        ingredients: [
            { id: 'mat_2', qty: 3 },
            { id: 'mat_3', qty: 3 },
            { id: 'mat_4', qty: 2 },
            { id: 'mat_5', qty: 2 },
            { id: 'mat_6', qty: 2 }
        ]
    }
};

// Danh sách vật phẩm rớt ngẫu nhiên trong manxin (0.5%)
const DROP_POOL = [
    ...Object.values(SEEDS).map(s => ({ id: s.id, name: s.name, emoji: s.emoji, type: 'Hạt giống' })),
    ...Object.values(MATERIALS).map(m => ({ id: m.id, name: m.name, emoji: m.emoji, type: 'Nguyên liệu' }))
];

// Tra cứu thông tin trang sức thành phẩm trong túi đồ (Tiêu Chuẩn & Hoàn Mỹ)
const JEWELRY_ITEMS = {};
for (const r of Object.values(RECIPES)) {
    JEWELRY_ITEMS[`${r.id}_normal`] = {
        id: `${r.id}_normal`,
        recipeId: r.id,
        name: `${r.name} [Tiêu Chuẩn]`,
        emoji: r.emoji,
        sellPrice: r.normalSell,
        giftBonus: Math.floor(r.normalSell * 0.6),
        isPerfect: false
    };
    JEWELRY_ITEMS[`${r.id}_perfect`] = {
        id: `${r.id}_perfect`,
        recipeId: r.id,
        name: `${r.name} [Hoàn Mỹ]`,
        emoji: r.emoji,
        sellPrice: r.perfectSell,
        giftBonus: Math.floor(r.perfectSell * 0.6),
        isPerfect: true
    };
}

module.exports = {
    BUCKET_URL,
    GARDEN_IMAGES,
    CRAFT_IMAGES,
    SEEDS,
    MATERIALS,
    RECIPES,
    DROP_POOL,
    JEWELRY_ITEMS
};