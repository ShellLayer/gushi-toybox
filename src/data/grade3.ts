import { stickersFor } from './stickers';
import type { PoemConfig } from '../types';
import { createPoemLine } from './poemLine';

export const grade3Voices = {
  shanxing_intro: '秋天的山路上，有石径、白云，还有一片红枫林。和杜牧一起走走吧。',
  shanxing_1: '远上寒山石径斜，',
  shanxing_2: '白云生处有人家。',
  shanxing_3: '停车坐爱枫林晚，',
  shanxing_4: '霜叶红于二月花。',
  shanxing_hint_1: '找找山间斜斜的石头小路。',
  shanxing_hint_2: '白云升起的地方，藏着谁的家？',
  shanxing_hint_3: '诗人停下来看枫林了。找找山路边的马车。',
  shanxing_hint_4: '找一找，经霜的枫叶有多红。',
  shanxing_full: '山行，唐，杜牧。远上寒山石径斜，白云生处有人家。停车坐爱枫林晚，霜叶红于二月花。',

  wangtianmenshan_intro: '和李白一起乘船望天门山吧。留心看，江水从哪两座山之间经过？',
  wangtianmenshan_1: '天门中断楚江开，',
  wangtianmenshan_2: '碧水东流至此回。',
  wangtianmenshan_3: '两岸青山相对出，',
  wangtianmenshan_4: '孤帆一片日边来。',
  wangtianmenshan_hint_1: '找找两座山之间，江水通过的地方。',
  wangtianmenshan_hint_2: '沿着碧绿的江水，看看它在哪里转弯。',
  wangtianmenshan_hint_3: '望向两岸，哪两处青山面对面？',
  wangtianmenshan_hint_4: '望向日边，找一找远处的船帆。',
  wangtianmenshan_full: '望天门山，唐，李白。天门中断楚江开，碧水东流至此回。两岸青山相对出，孤帆一片日边来。',

  jueju_intro: '春光里的江山是什么样的？跟着杜甫，去找燕子和鸳鸯吧。',
  jueju_1: '迟日江山丽，',
  jueju_2: '春风花草香。',
  jueju_3: '泥融飞燕子，',
  jueju_4: '沙暖睡鸳鸯。',
  jueju_hint_1: '看看江山怎样沐浴在春光里。',
  jueju_hint_2: '找找春风吹过的花草。',
  jueju_hint_3: '谁在松软的春泥上方飞来飞去？',
  jueju_hint_4: '轻轻地，找找在沙地上睡觉的鸳鸯。',
  jueju_full: '绝句，唐，杜甫。迟日江山丽，春风花草香。泥融飞燕子，沙暖睡鸳鸯。',

  huichong_intro: '苏轼看到惠崇画的春江。我们也从江边的竹林出发，一起找画里的春天吧。',
  huichong_1: '竹外桃花三两枝，',
  huichong_2: '春江水暖鸭先知。',
  huichong_3: '蒌蒿满地芦芽短，',
  huichong_4: '正是河豚欲上时。',
  huichong_hint_1: '看看竹林外开了几枝桃花。',
  huichong_hint_2: '谁先知道江水变暖了？找找它。',
  huichong_hint_3: '江边长着蒌蒿。找找刚刚冒尖的芦芽。',
  huichong_hint_4: '诗人想到，河豚也快要逆流而上了。',
  huichong_full: '惠崇春江晚景，宋，苏轼。竹外桃花三两枝，春江水暖鸭先知。蒌蒿满地芦芽短，正是河豚欲上时。',
} as const;

const textbookDetail = 'https://basic.smartedu.cn/tchMaterial/detail?contentType=assets_document&catalogType=tchMaterial&subCatalog=dzjc&contentId=';
const autumn = textbookDetail + '837f368e-fd4e-404a-ae3f-342d75bc0227';
const spring = textbookDetail + '8e107655-5128-451f-84e5-d158725c537b';

export const grade3Poems = {
  shanxing: {
    id: 'shanxing', title: '山行', dynastyAuthor: '唐 · 杜牧', grade: 3, semester: '上册',
    sourceUrl: autumn, textbookPage: 14,
    reader: '黎江',
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/ss/20190920/t20190920_524784993.html',
    readingAudio: 'https://cnvod.cnr.cn/audio2017/ondemand/media/1100/201909/5D82E865-8988-4F54-8D77-48FB0A141C1A_2019-09-1910_35_03_0.m4a',
    museumRecordingId: '98d9f5fb-6011-7103-a2fc-b45427933df5',
    introVoiceKey: 'shanxing_intro', fullVoiceKey: 'shanxing_full',
    lines: [
      createPoemLine(grade3Voices, 'shanxing_1', 'shanxing_hint_1', 9.58, 13.78),
      createPoemLine(grade3Voices, 'shanxing_2', 'shanxing_hint_2', 13.98, 18.05),
      createPoemLine(grade3Voices, 'shanxing_3', 'shanxing_hint_3', 18.72, 22.52),
      createPoemLine(grade3Voices, 'shanxing_4', 'shanxing_hint_4', 22.65, 27.68),
    ],
    rewardStickers: stickersFor('shanxing'),
    themeColor: '#A14D38', accentColor: '#C88844', bgGradient: ['#FAEFDC', '#EDD8BE'],
  },
  wangtianmenshan: {
    id: 'wangtianmenshan', title: '望天门山', dynastyAuthor: '唐 · 李白', grade: 3, semester: '上册',
    sourceUrl: autumn, textbookPage: 84,
    reader: '雅坤',
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/ss/20231223/t20231223_526532354.html',
    readingAudio: 'https://mediastorage.cnr.cn/record/video/cnr/CNRCDP/2023/1220/aca1ba577c608170307017994897476/aca1ba577c608170307017994897476.m3u8?auth=eb2334323f8c07b5882706647964b27a',
    museumRecordingId: '56c50e70-76e1-7bb9-504d-69e29892b248',
    introVoiceKey: 'wangtianmenshan_intro', fullVoiceKey: 'wangtianmenshan_full',
    lines: [
      createPoemLine(grade3Voices, 'wangtianmenshan_1', 'wangtianmenshan_hint_1', 10.07, 15.23),
      createPoemLine(grade3Voices, 'wangtianmenshan_2', 'wangtianmenshan_hint_2', 15.98, 21.2),
      createPoemLine(grade3Voices, 'wangtianmenshan_3', 'wangtianmenshan_hint_3', 21.48, 25.83),
      createPoemLine(grade3Voices, 'wangtianmenshan_4', 'wangtianmenshan_hint_4', 25.97, 31.78),
    ],
    rewardStickers: stickersFor('wangtianmenshan'),
    themeColor: '#3D7977', accentColor: '#BB7545', bgGradient: ['#E5F0EA', '#C7DAD9'],
  },
  jueju: {
    id: 'jueju', title: '绝句', dynastyAuthor: '唐 · 杜甫', grade: 3, semester: '下册',
    sourceUrl: spring, textbookPage: 2,
    reader: '毛舟',
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/snjxc/20231226/t20231226_526534576.html',
    readingAudio: 'https://mediastorage.cnr.cn/record/video/cnr/CNRCDP/2023/1218/7033a266b071170288953733045126/7033a266b071170288953733045126.m3u8?auth=95f88f1e90c60404f261f53c232bf44c',
    museumRecordingId: '39c00c1f-a8fb-d3e4-a43c-95ee07a824ae',
    introVoiceKey: 'jueju_intro', fullVoiceKey: 'jueju_full',
    lines: [
      createPoemLine(grade3Voices, 'jueju_1', 'jueju_hint_1', 12.54, 15.79),
      createPoemLine(grade3Voices, 'jueju_2', 'jueju_hint_2', 16.22, 19.76),
      createPoemLine(grade3Voices, 'jueju_3', 'jueju_hint_3', 20.35, 23.36),
      createPoemLine(grade3Voices, 'jueju_4', 'jueju_hint_4', 23.63, 27.49),
    ],
    rewardStickers: stickersFor('jueju'),
    themeColor: '#6D8C64', accentColor: '#BC805D', bgGradient: ['#F4EFD8', '#D6E5D4'],
  },
  huichong: {
    id: 'huichong', title: '惠崇春江晚景', dynastyAuthor: '宋 · 苏轼', grade: 3, semester: '下册',
    sourceUrl: spring, textbookPage: 2,
    reader: '王大民',
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/snjxc/20231226/t20231226_526534579.html',
    readingAudio: 'https://mediastorage.cnr.cn/record/video/cnr/CNRCDP/2023/1219/cc7005374a9bc1702948625417983777/cc7005374a9bc1702948625417983777.m3u8?auth=df0d02c60a786732fdd85601c0d41a60',
    museumRecordingId: '400feafa-e3b4-0fdf-1b21-d984dc9ebea5',
    introVoiceKey: 'huichong_intro', fullVoiceKey: 'huichong_full',
    lines: [
      createPoemLine(grade3Voices, 'huichong_1', 'huichong_hint_1', 14.8, 19.36),
      createPoemLine(grade3Voices, 'huichong_2', 'huichong_hint_2', 20.12, 24.99),
      createPoemLine(grade3Voices, 'huichong_3', 'huichong_hint_3', 26.37, 30.52),
      createPoemLine(grade3Voices, 'huichong_4', 'huichong_hint_4', 30.76, 36.26),
    ],
    rewardStickers: stickersFor('huichong'),
    themeColor: '#558374', accentColor: '#C5848C', bgGradient: ['#EFF2DD', '#D4E6D9'],
  },
} satisfies Record<'shanxing' | 'wangtianmenshan' | 'jueju' | 'huichong', PoemConfig>;
