import { stickersFor } from './stickers';
import type { PoemConfig, PoemId, PoemLine, ReadingClip, TimedVerse } from '../types';
import { VOICE_MANIFEST, type VoiceKey } from './voiceManifest';

export { STICKERS, STICKER_LIST } from './stickers';
import { grade3Poems } from './grade3';
import { grade4Poems } from './grade4';

const textbookDetail = 'https://basic.smartedu.cn/tchMaterial/detail?contentType=assets_document&catalogType=tchMaterial&subCatalog=dzjc&contentId=';
const TEXTBOOKS = {
  firstAutumn: textbookDetail + '1c73b348-e8b6-47d6-84b0-6dbacbe28268',
  firstSpring: textbookDetail + 'b87e153f-a64c-451a-aa6c-6ed9ac7d6821',
  secondAutumn: textbookDetail + '2ce8f153-7bff-4c97-b6db-9aac414fea19',
  secondSpring: textbookDetail + '0f93b83e-b3c2-4a5d-8acd-ea460ab962d4',
};

function line(voiceKey: VoiceKey, hintKey: VoiceKey, ...ranges: [[number, number], ...[number, number][]]): PoemLine {
  const text = VOICE_MANIFEST[voiceKey];
  // One action can reveal two verses, as in the opening of 江南.
  const phrases = ranges.length === 1 ? [text] : text.match(/[^，。！？]+[，。！？]?/g)!;
  const verses = ranges.map(([start, end], index) => ({ text: phrases[index], start, end }));
  return { text, voiceKey, hintKey, verses };
}

export const POEMS: Record<PoemId, PoemConfig> = {
  yonge: {
    id: 'yonge',
    title: '咏鹅',
    dynastyAuthor: '唐 · 骆宾王',
    grade: 1,
    semester: '上册',
    sourceUrl: TEXTBOOKS.firstAutumn,
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/ynjsc/20181214/t20181214_524450204.html',
    museumRecordingId: '9c6ad00f-05aa-01e4-1415-05c2793c0f28',
    readingAudio: 'https://cnvod.cnr.cn/audio2017/ondemand/media/1100/201812/5C08DA13-82E4-4CCA-A085-3D1E0A141C1A_2018-12-0616_11_01_0.m4a',
    reader: '李辉',
    textbookPage: 16,
    introVoiceKey: 'yonge_intro',
    fullVoiceKey: 'yonge_full',
    lines: [
      line('yonge_1', 'yonge_hint_1', [15.68, 18.02]),
      line('yonge_2', 'yonge_hint_2', [18.12, 21.55]),
      line('yonge_3', 'yonge_hint_3', [21.64, 24.66]),
      line('yonge_4', 'yonge_hint_4', [24.84, 28.9]),
    ],
    rewardStickers: stickersFor('yonge'),
    themeColor: '#74C0BC',
    accentColor: '#E56B55',
    bgGradient: ['#F9F6E8', '#DCEEE8'],
  },
  jiangnan: {
    id: 'jiangnan',
    title: '江南',
    dynastyAuthor: '汉乐府',
    grade: 1,
    semester: '上册',
    sourceUrl: TEXTBOOKS.firstAutumn,
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/ynjsc/20180513/t20180513_524231250.html',
    museumRecordingId: 'c7dd6fff-33bf-a59e-5751-dfd7d255532d',
    readingAudio: 'https://cnvod.cnr.cn/audio2017/ondemand/media/1100/201805/5AF547D8-D8F4-4685-B678-2A190A141C1A_2018-05-1115_36_13_0.m4a',
    reader: '马宗武',
    textbookPage: 62,
    introVoiceKey: 'jiangnan_intro',
    fullVoiceKey: 'jiangnan_full_v2',
    lines: [
      line('jiangnan_1', 'jiangnan_hint_1', [13.18, 16.47], [16.91, 20.32]),
      line('jiangnan_between', 'jiangnan_hint_between', [21.05, 24.96]),
      line('jiangnan_2', 'jiangnan_hint_fish', [26.52, 29.72]),
      line('jiangnan_3', 'jiangnan_hint_west', [30.14, 33.96]),
      line('jiangnan_4', 'jiangnan_hint_south', [34.78, 38.05]),
      line('jiangnan_5', 'jiangnan_hint_north', [38.52, 43.03]),
    ],
    rewardStickers: stickersFor('jiangnan'),
    themeColor: '#5E9A78',
    accentColor: '#F29398',
    bgGradient: ['#F7F4E4', '#D7ECE1'],
  },
  chunxiao: {
    id: 'chunxiao',
    title: '春晓',
    dynastyAuthor: '唐 · 孟浩然',
    grade: 1,
    semester: '下册',
    sourceUrl: TEXTBOOKS.firstSpring,
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/ynjxc/20231227/t20231227_526536289.html',
    museumRecordingId: 'f4d65a29-bab6-3afd-3401-a75c4bf5d4ce',
    readingAudio: 'https://mediastorage.cnr.cn/record/video/cnr/CNRCDP/2023/1227/696aa6ce6d70f170364859075017040/696aa6ce6d70f170364859075017040.m3u8?auth=498a78793b910ee7c07305811a8432af',
    reader: '林溪',
    textbookPage: 12,
    introVoiceKey: 'chunxiao_intro',
    fullVoiceKey: 'chunxiao_full',
    lines: [
      line('chunxiao_1', 'chunxiao_hint_1', [13.5, 16.8]),
      line('chunxiao_2', 'chunxiao_hint_2', [16.87, 20.73]),
      line('chunxiao_3', 'chunxiao_hint_3', [20.89, 24.14]),
      line('chunxiao_4', 'chunxiao_hint_4', [24.3, 29]),
    ],
    rewardStickers: stickersFor('chunxiao'),
    themeColor: '#F29398',
    accentColor: '#F5CE5B',
    bgGradient: ['#FDF5EC', '#F9E6E2'],
  },
  jingyesi: {
    id: 'jingyesi', title: '静夜思', dynastyAuthor: '唐 · 李白', grade: 1, semester: '下册',
    sourceUrl: TEXTBOOKS.firstSpring,
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/ynjxc/20181214/t20181214_524450239.html',
    museumRecordingId: 'a00a3c78-72ad-0c63-41b6-70bee746dc97',
    readingAudio: 'https://cnvod.cnr.cn/audio2017/ondemand/media/1100/201812/5C08E58D-AD48-4B9D-B1E2-3D830A141C1A_2018-12-0617_02_14_0.m4a',
    reader: '贾际',
    textbookPage: 39,
    introVoiceKey: 'jingyesi_intro', fullVoiceKey: 'jingyesi_full',
    lines: [
      line('jingyesi_1', 'jingyesi_hint_1', [20.12, 23.7]),
      line('jingyesi_2', 'jingyesi_hint_2', [24.84, 28.84]),
      line('jingyesi_3', 'jingyesi_hint_3', [30.4, 33.56]),
      line('jingyesi_4', 'jingyesi_hint_4', [34.57, 40.05]),
    ],
    rewardStickers: stickersFor('jingyesi'),
    themeColor: '#637E97', accentColor: '#D9C18C', bgGradient: ['#E4ECF0', '#D3DDE5'],
  },
  xiaochi: {
    id: 'xiaochi', title: '小池', dynastyAuthor: '宋 · 杨万里', grade: 1, semester: '下册',
    sourceUrl: TEXTBOOKS.firstSpring,
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/ynjxc/20231223/t20231223_526532344.html',
    museumRecordingId: '3e3379fd-212e-c29b-8871-285f66a6f320',
    readingAudio: 'https://mediastorage.cnr.cn/record/video/cnr/CNRCDP/2023/1220/f47d4910518ef1703064878992805469/f47d4910518ef1703064878992805469.m3u8?auth=6600ef8dbf498dcc292fb1be66e47f0d',
    reader: '肖玉',
    textbookPage: 62,
    introVoiceKey: 'xiaochi_intro', fullVoiceKey: 'xiaochi_full',
    lines: [
      line('xiaochi_1', 'xiaochi_hint_1', [18.14, 23.17]),
      line('xiaochi_2', 'xiaochi_hint_2', [23.64, 29.23]),
      line('xiaochi_3', 'xiaochi_hint_3', [30.36, 35.02]),
      line('xiaochi_4', 'xiaochi_hint_4', [35.42, 41.3]),
    ],
    rewardStickers: stickersFor('xiaochi'),
    themeColor: '#529785', accentColor: '#CF805F', bgGradient: ['#EFF3DF', '#CDE4D6'],
  },
  dengquelou: {
    id: 'dengquelou', title: '登鹳雀楼', dynastyAuthor: '唐 · 王之涣', grade: 2, semester: '上册',
    sourceUrl: TEXTBOOKS.secondAutumn,
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/enjsc/20180513/t20180513_524231244.html',
    museumRecordingId: '77c38bf5-c950-d319-57eb-1135cc5b09fa',
    readingAudio: 'https://cnvod.cnr.cn/audio2017/ondemand/media/1100/201805/5AF54818-1BD4-4219-87A5-2A830A141C1A_2018-05-1115_39_45_0.m4a',
    reader: '忠诚',
    textbookPage: 39,
    introVoiceKey: 'dengquelou_intro', fullVoiceKey: 'dengquelou_full',
    lines: [
      line('dengquelou_1', 'dengquelou_hint_1', [16.55, 19.84]),
      line('dengquelou_2', 'dengquelou_hint_2', [20.08, 24.18]),
      line('dengquelou_3', 'dengquelou_hint_3', [24.56, 27.57]),
      line('dengquelou_4', 'dengquelou_hint_4', [27.72, 31.36]),
    ],
    rewardStickers: stickersFor('dengquelou'),
    themeColor: '#C28952', accentColor: '#AE5144', bgGradient: ['#FAE6D3', '#ECD0A7'],
  },
  yongliu: {
    id: 'yongliu', title: '咏柳', dynastyAuthor: '唐 · 贺知章', grade: 2, semester: '下册',
    sourceUrl: TEXTBOOKS.secondSpring,
    readingUrl: 'https://www.cnr.cn/jy/eduzt/ywkwsfsd/jdld/erx/20190919/t20190919_524783277.html',
    museumRecordingId: 'f3b7bf39-2f95-f3bf-de48-812d3aa5d817',
    readingAudio: 'https://cnvod.cnr.cn/audio2017/ondemand/media/1100/201909/5D789E8C-7214-4BB6-A309-21400A141C1A_2019-09-1115_06_24_0.m4a',
    reader: '肖玉',
    textbookPage: 1,
    introVoiceKey: 'yongliu_intro', fullVoiceKey: 'yongliu_full',
    lines: [
      line('yongliu_1', 'yongliu_hint_1', [12.42, 17.04]),
      line('yongliu_2', 'yongliu_hint_2', [17.16, 22.35]),
      line('yongliu_3', 'yongliu_hint_3', [22.94, 26.78]),
      line('yongliu_4', 'yongliu_hint_4', [26.84, 32.37]),
    ],
    rewardStickers: stickersFor('yongliu'),
    themeColor: '#7F985A', accentColor: '#BE9655', bgGradient: ['#F4F2DB', '#DEE7C7'],
  },
  ...grade3Poems,
  ...grade4Poems,
};

export const POEM_LIST: PoemConfig[] = Object.values(POEMS);

// Start in the breath before the title, after the grade / lesson announcement.
// These positions apply only to the CNR streams. The first line and the title have different cues.
export const titleStarts = {
  yonge: 7.50, jiangnan: 5.28, chunxiao: 6.18, jingyesi: 5.88, xiaochi: 7.91,
  dengquelou: 8.14, yongliu: 6.78, shanxing: 5.55, wangtianmenshan: 5.10,
  jueju: 5.84, huichong: 5.02, mujiangyin: 7.35, tixilinbi: 7.04,
  sishitianyuan: 7.10, suxinshi: 7.27,
} satisfies Record<PoemId, number>;

// End of the separate "listen to the author" sample. Six narrators announce only
// the title. Keep their complete readings untouched and offer the bundled credit on request.
export const creditEnds = {
  yonge: null, jiangnan: 9.65, chunxiao: 12.10, jingyesi: 11.20, xiaochi: 13.85,
  dengquelou: 14.35, yongliu: null, shanxing: null, wangtianmenshan: null,
  jueju: 10.15, huichong: 11.15, mujiangyin: null, tixilinbi: null,
  sishitianyuan: 15.05, suxinshi: 13.35,
} satisfies Record<PoemId, number | null>;

export const VOICE_ENTRIES = POEM_LIST.flatMap((poem) =>
  [...poem.lines.map((line) => line.voiceKey), poem.fullVoiceKey].map((key) => ({
    key, text: VOICE_MANIFEST[key], group: `《${poem.title}》`,
  })),
).concat((['mic_praise', 'sticker_unlock'] as const).map((key) => ({
  key, text: VOICE_MANIFEST[key], group: '鼓励夸奖',
})));

interface PoemReading extends ReadingClip {
  poemId: PoemId;
  firstVerse: number;
  verses: TimedVerse[];
}

export function verseAtTime(starts: readonly number[], seconds: number): number {
  // Keep the preceding verse visible through the reader's breath.
  for (let i = starts.length - 1; i >= 0; i--) if (seconds >= starts[i]) return i;
  return -1;
}

export const TEXTBOOK_CLIPS = new Map<VoiceKey, PoemReading>();
for (const poem of POEM_LIST) {
  const add = (key: VoiceKey, verses: TimedVerse[], firstVerse: number, start = verses[0].start) =>
    TEXTBOOK_CLIPS.set(key, {
      url: poem.readingAudio, start, end: verses[verses.length - 1].end,
      poemId: poem.id, verses, firstVerse,
    });
  let firstVerse = 0;
  for (const { voiceKey, verses } of poem.lines) {
    add(voiceKey, verses, firstVerse);
    firstVerse += verses.length;
  }
  add(poem.fullVoiceKey, poem.lines.flatMap(line => line.verses), 0, titleStarts[poem.id]);
}
