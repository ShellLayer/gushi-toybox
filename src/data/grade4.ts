import { stickersFor } from './stickers';
import type { PoemConfig } from '../types';
import { createPoemLine } from './poemLine';

export const grade4Voices = {
  mujiangyin_intro: '傍晚的江面是什么颜色？跟白居易从日落看到月升。',
  mujiangyin_1: '一道残阳铺水中，',
  mujiangyin_2: '半江瑟瑟半江红。',
  mujiangyin_3: '可怜九月初三夜，',
  mujiangyin_4: '露似真珠月似弓。',
  mujiangyin_hint_1: '找找江面上铺开的斜阳。',
  mujiangyin_hint_2: '看看红色的水面旁边，江水又是什么颜色？',
  mujiangyin_hint_3: '九月初三的夜晚，找一找天边的弯月。',
  mujiangyin_hint_4: '找一找芦苇上的露珠，像不像一颗颗珍珠？',
  mujiangyin_full: '暮江吟，唐，白居易。一道残阳铺水中，半江瑟瑟半江红。可怜九月初三夜，露似真珠月似弓。',

  tixilinbi_intro: '从正面走到侧面，庐山的模样会怎样变？跟苏轼进山看看。',
  tixilinbi_1: '横看成岭侧成峰，',
  tixilinbi_2: '远近高低各不同。',
  tixilinbi_3: '不识庐山真面目，',
  tixilinbi_4: '只缘身在此山中。',
  tixilinbi_hint_1: '找找连绵的山岭，再看从侧面耸起的山峰。',
  tixilinbi_hint_2: '从远山望到近山，山形有什么不同？',
  tixilinbi_hint_3: '看看山腰的云雾，能一下子看清整座庐山吗？',
  tixilinbi_hint_4: '沿着近处的石阶，想一想，走在山里能看到哪一面。',
  tixilinbi_full: '题西林壁，宋，苏轼。横看成岭侧成峰，远近高低各不同。不识庐山真面目，只缘身在此山中。',

  sishitianyuan_intro: '初夏的田里，什么果子熟了？跟范成大去篱笆边看一看。',
  sishitianyuan_1: '梅子金黄杏子肥，',
  sishitianyuan_2: '麦花雪白菜花稀。',
  sishitianyuan_3: '日长篱落无人过，',
  sishitianyuan_4: '惟有蜻蜓蛱蝶飞。',
  sishitianyuan_hint_1: '找找金黄的梅子和饱满的杏子。',
  sishitianyuan_hint_2: '田里的麦花是什么颜色？还有几朵菜花开着？',
  sishitianyuan_hint_3: '夏天白昼渐长，看看篱笆旁有没有人经过。',
  sishitianyuan_hint_4: '看看篱笆旁，找一找飞舞的白蝴蝶。',
  sishitianyuan_full: '四时田园杂兴，其二十五，宋，范成大。梅子金黄杏子肥，麦花雪白菜花稀。日长篱落无人过，惟有蜻蜓蛱蝶飞。',

  suxinshi_intro: '沿着新市的小路走走，看看那只黄蝶最后飞到了哪里。',
  suxinshi_1: '篱落疏疏一径深，',
  suxinshi_2: '树头新绿未成阴。',
  suxinshi_3: '儿童急走追黄蝶，',
  suxinshi_4: '飞入菜花无处寻。',
  suxinshi_hint_1: '找找篱笆旁伸向远方的小路。',
  suxinshi_hint_2: '抬头看看，枝上的嫩叶能遮出浓浓的树荫吗？',
  suxinshi_hint_3: '看看孩子正在追哪只蝴蝶。',
  suxinshi_hint_4: '黄蝶飞进了哪里？看看花和蝴蝶的颜色。',
  suxinshi_full: '宿新市徐公店，宋，杨万里。篱落疏疏一径深，树头新绿未成阴。儿童急走追黄蝶，飞入菜花无处寻。',
} as const;

const textbookDetail = 'https://basic.smartedu.cn/tchMaterial/detail?contentType=assets_document&catalogType=tchMaterial&subCatalog=tchMaterial&contentId=';
const autumn = textbookDetail + '5cd7e623-5c38-4602-871a-3fba8a551db2';
const spring = textbookDetail + '53d6315e-5f90-42c4-904f-2d4e95fe99ed';

export const grade4Poems = {
  mujiangyin: {
    id: 'mujiangyin', title: '暮江吟', dynastyAuthor: '唐 · 白居易', grade: 4, semester: '上册',
    sourceUrl: autumn, textbookPage: 34,
    reader: '小草',
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/snjs/20231226/t20231226_526534794.html',
    readingAudio: 'https://mediastorage.cnr.cn/record/video/cnr/CNRCDP/2023/1220/a639631df93971703042914966233606/a639631df93971703042914966233606.m3u8?auth=74064059cd59c5bb0ddd0592698861ac',
    museumRecordingId: 'cd23f21a-cca7-bb59-2cf8-11be79b15e45',
    introVoiceKey: 'mujiangyin_intro', fullVoiceKey: 'mujiangyin_full',
    lines: [
      createPoemLine(grade4Voices, 'mujiangyin_1', 'mujiangyin_hint_1', 19.55, 24.02),
      createPoemLine(grade4Voices, 'mujiangyin_2', 'mujiangyin_hint_2', 25.28, 31.31),
      createPoemLine(grade4Voices, 'mujiangyin_3', 'mujiangyin_hint_3', 32.81, 36.46),
      createPoemLine(grade4Voices, 'mujiangyin_4', 'mujiangyin_hint_4', 37.62, 43.68),
    ],
    rewardStickers: stickersFor('mujiangyin'),
    themeColor: '#986247', accentColor: '#AE664E', bgGradient: ['#F6E8D3', '#D8E3DB'],
  },
  tixilinbi: {
    id: 'tixilinbi', title: '题西林壁', dynastyAuthor: '宋 · 苏轼', grade: 4, semester: '上册',
    sourceUrl: autumn, textbookPage: 34,
    reader: '任鲁豫',
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/snjs/20231226/t20231226_526534802.html',
    readingAudio: 'https://mediastorage.cnr.cn/record/video/cnr/CNRCDP/2023/1220/30c7f97117fab1703043016036666773/30c7f97117fab1703043016036666773.m3u8?auth=aca7772169a193041311470c88f7ef07',
    museumRecordingId: 'd75e6df3-0438-fba5-cc83-7a14e0e859f8',
    introVoiceKey: 'tixilinbi_intro', fullVoiceKey: 'tixilinbi_full',
    lines: [
      createPoemLine(grade4Voices, 'tixilinbi_1', 'tixilinbi_hint_1', 13.55, 17.7),
      createPoemLine(grade4Voices, 'tixilinbi_2', 'tixilinbi_hint_2', 17.87, 21.59),
      createPoemLine(grade4Voices, 'tixilinbi_3', 'tixilinbi_hint_3', 21.77, 24.82),
      createPoemLine(grade4Voices, 'tixilinbi_4', 'tixilinbi_hint_4', 24.88, 30.33),
    ],
    rewardStickers: stickersFor('tixilinbi'),
    themeColor: '#5D7783', accentColor: '#58795E', bgGradient: ['#E9EEE1', '#D5DFE5'],
  },
  sishitianyuan: {
    id: 'sishitianyuan', title: '四时田园杂兴（其二十五）', dynastyAuthor: '宋 · 范成大', grade: 4, semester: '下册',
    sourceUrl: spring, textbookPage: 2,
    reader: '肖玉',
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/snjx/20231226/t20231226_526534717.html',
    readingAudio: 'https://mediastorage.cnr.cn/record/video/cnr/CNRCDP/2023/1219/1332b278ba64f1702970763455525922/1332b278ba64f1702970763455525922.m3u8?auth=1e85b001bc8134d43f93721c5c88c80f',
    museumRecordingId: '70d7cf77-34ef-02f5-3612-b5c5955e1cef',
    introVoiceKey: 'sishitianyuan_intro', fullVoiceKey: 'sishitianyuan_full',
    lines: [
      createPoemLine(grade4Voices, 'sishitianyuan_1', 'sishitianyuan_hint_1', 20.14, 24.54),
      createPoemLine(grade4Voices, 'sishitianyuan_2', 'sishitianyuan_hint_2', 24.79, 29.32),
      createPoemLine(grade4Voices, 'sishitianyuan_3', 'sishitianyuan_hint_3', 30.02, 33.94),
      createPoemLine(grade4Voices, 'sishitianyuan_4', 'sishitianyuan_hint_4', 34.13, 39.17),
    ],
    rewardStickers: stickersFor('sishitianyuan'),
    themeColor: '#8D8748', accentColor: '#B08344', bgGradient: ['#F4F1DC', '#DDE5C7'],
  },
  suxinshi: {
    id: 'suxinshi', title: '宿新市徐公店', dynastyAuthor: '宋 · 杨万里', grade: 4, semester: '下册',
    sourceUrl: spring, textbookPage: 2,
    reader: '肖玉',
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/snjx/20231226/t20231226_526534719.html',
    readingAudio: 'https://mediastorage.cnr.cn/record/video/cnr/CNRCDP/2023/1219/ccb302e98c3b1702971185169925550/ccb302e98c3b1702971185169925550.m3u8?auth=2ceb6f66b8dde0bffbb5a6ba4fd761c2',
    museumRecordingId: 'fd34e88f-b287-f969-d65e-ee0a844b333f',
    introVoiceKey: 'suxinshi_intro', fullVoiceKey: 'suxinshi_full',
    lines: [
      createPoemLine(grade4Voices, 'suxinshi_1', 'suxinshi_hint_1', 18.03, 22.84),
      createPoemLine(grade4Voices, 'suxinshi_2', 'suxinshi_hint_2', 22.96, 28.02),
      createPoemLine(grade4Voices, 'suxinshi_3', 'suxinshi_hint_3', 28.44, 31.86),
      createPoemLine(grade4Voices, 'suxinshi_4', 'suxinshi_hint_4', 31.95, 37.21),
    ],
    rewardStickers: stickersFor('suxinshi'),
    themeColor: '#819149', accentColor: '#BD963E', bgGradient: ['#F5F3DD', '#DBE7C8'],
  },
} satisfies Record<'mujiangyin' | 'tixilinbi' | 'sishitianyuan' | 'suxinshi', PoemConfig>;
