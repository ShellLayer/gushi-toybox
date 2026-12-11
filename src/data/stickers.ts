import type { PoemId, SoundEffectType, StickerDef } from '../types';

type StickerSpec = readonly [id: string, name: string, x: number, y: number, sound?: SoundEffectType];

// Rows follow the printed verses, including both verses in the first action of 江南.
// Keep the original collection IDs so an existing sticker keeps its saved position.
const pages = {
  yonge: [
    ['goose', '大白鹅', 225, 350, 'goose'],
    ['singing_goose', '唱歌的鹅', 485, 145, 'goose'],
    ['white_feather', '水上白羽', 780, 260, 'water'],
    ['lotus_flower', '红脚掌', 515, 475, 'water'],
  ],
  jiangnan: [
    ['lotus_boat', '采莲船', 135, 120, 'water'],
    ['lotus_leaf', '碧荷叶', 865, 120],
    ['red_carp', '小红鲤', 500, 315, 'water'],
    ['fish_east', '东边的鱼', 790, 355, 'water'],
    ['fish_west', '西边的鱼', 210, 355, 'water'],
    ['fish_south', '南边的鱼', 500, 530, 'water'],
    ['fish_north', '北边的鱼', 500, 100, 'water'],
  ],
  chunxiao: [
    ['spring_sleep', '睡梦中的孩子', 215, 390],
    ['oriole', '小黄鹂', 365, 155, 'bird'],
    ['dawn_rain', '风雨云', 745, 130, 'wind'],
    ['peach_blossom', '落花', 785, 435, 'wind'],
  ],
  jingyesi: [
    ['window_moonbeam', '床前月光', 200, 370],
    ['frost', '白霜', 550, 495, 'wind'],
    ['moonlight', '一轮明月', 790, 125],
    ['hometown_window', '故乡的家', 475, 170, 'wind'],
  ],
  xiaochi: [
    ['spring_water', '小泉水', 190, 480, 'water'],
    ['tree_reflection', '水中树影', 340, 220, 'water'],
    ['lotus_bud', '嫩荷尖', 680, 400, 'water'],
    ['dragonfly', '小蜻蜓', 835, 180],
  ],
  dengquelou: [
    ['sunset', '落日', 175, 185],
    ['yellow_river', '黄河', 350, 445, 'water'],
    ['far_view', '望远的诗人', 580, 170, 'wind'],
    ['stork_tower', '鹳雀楼', 830, 310, 'wind'],
  ],
  yongliu: [
    ['willow_tree', '碧玉柳', 165, 320, 'wind'],
    ['willow_threads', '长柳丝', 390, 155, 'wind'],
    ['new_leaves', '细柳叶', 595, 390, 'wind'],
    ['spring_scissors', '春风剪刀', 825, 245],
  ],
  shanxing: [
    ['stone_path', '石头小路', 330, 285],
    ['shanxing_companion', '山中人家', 545, 135],
    ['maple_cart', '枫林马车', 135, 470],
    ['shanxing_stamp', '霜叶画印', 810, 355, 'wind'],
  ],
  wangtianmenshan: [
    ['wangtianmenshan_companion', '天门两山', 230, 180],
    ['river_bend', '回旋的江水', 315, 485, 'water'],
    ['green_banks', '两岸青山', 820, 185],
    ['wangtianmenshan_stamp', '孤帆画印', 565, 350, 'water'],
  ],
  jueju: [
    ['spring_hills', '春日江山', 285, 135],
    ['flower_meadow', '花草', 160, 445, 'wind'],
    ['jueju_stamp', '春燕画印', 520, 305, 'bird'],
    ['jueju_companion', '沙上鸳鸯', 805, 450, 'bird'],
  ],
  huichong: [
    ['huichong_companion', '竹外桃花', 275, 130],
    ['huichong_stamp', '春江水鸭', 630, 215, 'bird'],
    ['reed_shoots', '小芦芽', 230, 460, 'wind'],
    ['pufferfish', '河豚', 810, 460, 'water'],
  ],
  mujiangyin: [
    ['mujiangyin_companion', '一江残阳', 170, 245],
    ['two_colors', '红绿江水', 385, 455, 'water'],
    ['mujiangyin_stamp', '江月画印', 815, 125],
    ['pearl_dew', '珍珠露水', 725, 435, 'water'],
  ],
  tixilinbi: [
    ['tixilinbi_stamp', '庐山画印', 215, 145],
    ['near_far', '远山近峰', 810, 185],
    ['mist_mountain', '云雾中的山', 520, 290, 'wind'],
    ['tixilinbi_companion', '山中旅人', 285, 475],
  ],
  sishitianyuan: [
    ['sishitianyuan_companion', '枝头金梅', 190, 125],
    ['sishitianyuan_stamp', '雪白麦花', 215, 455],
    ['summer_fence', '竹篱笆', 830, 385],
    ['butterfly_pair', '蜻蜓和蝴蝶', 530, 215, 'wind'],
  ],
  suxinshi: [
    ['suxinshi_companion', '篱边小径', 260, 460],
    ['treetop', '嫩绿树梢', 265, 140, 'wind'],
    ['suxinshi_stamp', '追蝶的孩子', 515, 315],
    ['rapeseed', '黄菜花', 825, 370, 'wind'],
  ],
} as const satisfies Record<PoemId, readonly StickerSpec[]>;

export type GardenStickerId = (typeof pages)[PoemId][number][0];

export function stickersFor(poemId: PoemId): GardenStickerId[] {
  return pages[poemId].map(row => row[0]);
}

export const STICKER_LIST: StickerDef[] = (Object.keys(pages) as PoemId[]).flatMap(poemId =>
  pages[poemId].map(([id, name, defaultX, defaultY, soundType], verseIndex): StickerDef => ({
    id, name, poemId, verseIndex, defaultX, defaultY, soundType: soundType ?? 'pentatonic',
  })),
);

export const STICKERS = Object.fromEntries(STICKER_LIST.map(item => [item.id, item])) as Record<GardenStickerId, StickerDef>;
