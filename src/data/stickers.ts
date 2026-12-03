import type { StickerDef, StickerId, UpperPoemId } from '../types';
import type { VoiceKey } from './voiceManifest';

function stamp(poemId: UpperPoemId, name: string, voiceKey: VoiceKey, x: number, y: number, partner = false): StickerDef {
  return { id: partner ? `${poemId}_companion` : `${poemId}_stamp`, poemId, name, voiceKey, soundType: 'pentatonic', defaultX: x, defaultY: y };
}

export const STICKERS: Record<StickerId, StickerDef> = {
  goose: {
    id: 'goose',
    name: '大白鹅',
    poemId: 'yonge',
    voiceKey: 'yonge_1',
    soundType: 'goose',
    defaultX: 250,
    defaultY: 420,
  },
  lotus_flower: {
    id: 'lotus_flower',
    name: '粉荷花',
    poemId: 'yonge',
    voiceKey: 'yonge_4',
    soundType: 'water',
    defaultX: 430,
    defaultY: 465,
  },
  red_carp: {
    id: 'red_carp',
    name: '小红鲤',
    poemId: 'jiangnan',
    voiceKey: 'jiangnan_2',
    soundType: 'water',
    defaultX: 600,
    defaultY: 445,
  },
  lotus_leaf: {
    id: 'lotus_leaf',
    name: '碧荷叶',
    poemId: 'jiangnan',
    voiceKey: 'jiangnan_1',
    soundType: 'pentatonic',
    defaultX: 760,
    defaultY: 425,
  },
  oriole: {
    id: 'oriole',
    name: '小黄鹂',
    poemId: 'chunxiao',
    voiceKey: 'chunxiao_2',
    soundType: 'bird',
    defaultX: 340,
    defaultY: 235,
  },
  peach_blossom: {
    id: 'peach_blossom',
    name: '桃花枝',
    poemId: 'chunxiao',
    voiceKey: 'chunxiao_4',
    soundType: 'wind',
    defaultX: 685,
    defaultY: 225,
  },
  moonlight: {
    id: 'moonlight', name: '一轮明月', poemId: 'jingyesi', voiceKey: 'jingyesi_3',
    soundType: 'pentatonic', defaultX: 190, defaultY: 180,
  },
  hometown_window: {
    id: 'hometown_window', name: '故乡的窗', poemId: 'jingyesi', voiceKey: 'jingyesi_4',
    soundType: 'wind', defaultX: 820, defaultY: 185,
  },
  dragonfly: {
    id: 'dragonfly', name: '小蜻蜓', poemId: 'xiaochi', voiceKey: 'xiaochi_4',
    soundType: 'pentatonic', defaultX: 435, defaultY: 235,
  },
  lotus_bud: {
    id: 'lotus_bud', name: '嫩荷尖', poemId: 'xiaochi', voiceKey: 'xiaochi_3',
    soundType: 'water', defaultX: 840, defaultY: 395,
  },
  sunset: {
    id: 'sunset', name: '落日', poemId: 'dengquelou', voiceKey: 'dengquelou_1',
    soundType: 'pentatonic', defaultX: 630, defaultY: 165,
  },
  stork_tower: {
    id: 'stork_tower', name: '鹳雀楼', poemId: 'dengquelou', voiceKey: 'dengquelou_4',
    soundType: 'wind', defaultX: 150, defaultY: 320,
  },
  willow_tree: {
    id: 'willow_tree', name: '碧玉柳', poemId: 'yongliu', voiceKey: 'yongliu_1',
    soundType: 'wind', defaultX: 720, defaultY: 320,
  },
  spring_scissors: {
    id: 'spring_scissors', name: '春风剪刀', poemId: 'yongliu', voiceKey: 'yongliu_4',
    soundType: 'pentatonic', defaultX: 450, defaultY: 335,
  },
  shanxing_stamp: stamp('shanxing', '霜叶画印', 'shanxing_4', 270, 230),
  wangtianmenshan_stamp: stamp('wangtianmenshan', '孤帆画印', 'wangtianmenshan_4', 600, 380),
  jueju_stamp: stamp('jueju', '春燕画印', 'jueju_3', 450, 220),
  huichong_stamp: stamp('huichong', '春江水鸭', 'huichong_2', 700, 390),
  mujiangyin_stamp: stamp('mujiangyin', '江月画印', 'mujiangyin_4', 620, 200),
  tixilinbi_stamp: stamp('tixilinbi', '庐山画印', 'tixilinbi_1', 360, 250),
  sishitianyuan_stamp: stamp('sishitianyuan', '雪白麦花', 'sishitianyuan_2', 490, 320),
  suxinshi_stamp: stamp('suxinshi', '黄蝶画印', 'suxinshi_3', 780, 245),
  shanxing_companion: stamp('shanxing', '山中人家', 'shanxing_2', 690, 305, true),
  wangtianmenshan_companion: stamp('wangtianmenshan', '天门两山', 'wangtianmenshan_1', 280, 250, true),
  jueju_companion: stamp('jueju', '沙上鸳鸯', 'jueju_4', 750, 395, true),
  huichong_companion: stamp('huichong', '竹外桃花', 'huichong_1', 290, 240, true),
  mujiangyin_companion: stamp('mujiangyin', '一江残阳', 'mujiangyin_1', 280, 345, true),
  tixilinbi_companion: stamp('tixilinbi', '山中旅人', 'tixilinbi_4', 710, 385, true),
  sishitianyuan_companion: stamp('sishitianyuan', '枝头金梅', 'sishitianyuan_1', 235, 210, true),
  suxinshi_companion: stamp('suxinshi', '篱边小径', 'suxinshi_1', 300, 375, true),
};

export const STICKER_LIST: StickerDef[] = Object.values(STICKERS);
