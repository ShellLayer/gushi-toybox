import type { PoemId, StickerId } from '../types';
import { STICKER_LIST } from './stickers';
import { grade3Voices } from './grade3';
import { grade4Voices } from './grade4';
import { questionVoices } from './verseQuestions';
import { playVoices } from './poetryPlay';

const directions: Partial<Record<StickerId, string>> = {
  fish_east: '小鱼在荷叶的右边，找找看。',
  fish_west: '小鱼在荷叶的左边，找找看。',
  fish_south: '小鱼在荷叶的下面，找找看。',
  fish_north: '小鱼在荷叶的上面，找找看。',
};

const gardenClues = Object.fromEntries(STICKER_LIST.map(sticker =>
  [`garden_find_${sticker.id}`, directions[sticker.id] ?? `在这两张画里，找一找${sticker.name.replace('画印', '')}。`],
)) as Record<`garden_find_${StickerId}`, string>;

// Short invitations to try the image from the poem away from the screen.
export const actionVoices = {
  act_yonge: '小手变红掌，跟我一起，轻轻划两下水。',
  act_jiangnan: '一只手当荷叶，一只手当小鱼。小鱼藏在哪儿了？',
  act_chunxiao: '闭上眼睛，听一听。你听到了什么声音？',
  act_jingyesi: '抬头望一望，再低下头。你想起谁了？',
  act_xiaochi: '竖起一根手指当荷尖。小蜻蜓，轻轻落上来。',
  act_dengquelou: '小手搭在眉毛上。往远处看，你看到了什么？',
  act_yongliu: '手指变成柳丝。春风吹来，柳丝怎么摇？',
  act_shanxing: '伸出小手，张开五指。像不像一片小枫叶？',
  act_wangtianmenshan: '两只手当青山，中间留一条缝。小船从哪里开过来？',
  act_jueju: '小燕子，拍拍翅膀。小鸳鸯，闭上眼睛睡一会儿。',
  act_huichong: '小鸭子下水啦。两只手，学小鸭子游一游。',
  act_mujiangyin: '弯一弯手指，变出一弯小月亮。',
  act_tixilinbi: '把小拳头当成山。从上面看，从旁边看，形状一样吗？',
  act_sishitianyuan: '手指当翅膀。小蝴蝶，轻轻飞过篱笆。',
  act_suxinshi: '两只手变成小蝴蝶。找找身边，哪里有黄色？',
} as const satisfies Record<`act_${PoemId}`, string>;

const scripts = {
  ...actionVoices,
  ...playVoices,
  explore_welcome: '点点闪光的地方，找一找诗里的宝贝。也可以用手指照一照。',
  explore_mouse: '动一动鼠标，照亮画里的风景。找到闪闪的光，就点一下。',
  explore_done: '都找到了！听听完整的诗吧。',
  explore_hint: '跟着小灯笼，点一下亮起来的地方。',
  stage_child: '轮到你啦。',
  stage_grown: '轮到大人啦。',
  stage_next: '拖一拖，木偶会动哦。演好了，点亮起来的木偶。',
  stage_together: '现在，一起把整首诗演一遍吧！',
  stage_again: '点两支弯箭头，换个角色再演一次吧。',
  studio_welcome: '点贴纸，拖一拖，想贴哪里都可以。点画里的贴纸听一句，点上面的三角形听整首诗。',
  studio_mouse: '点一张贴纸，再点画里想贴的地方。点下面的小画，还能换一组贴纸。',
  studio_listen: '点画里的贴纸听一句，点绿色三角形听整首诗。想把贴纸收起来，就点小篮子。',
  studio_move: '按住贴纸，拖一拖。放进小篮子，就收好啦。',
  studio_remove: '收好啦。点弯箭头，还能拿回来。',
  studio_full: '画里贴满啦，先收起一张吧。',
  pick_poem: '点一幅画，选一首喜欢的诗。',
  ...grade3Voices,
  ...grade4Voices,
  ...questionVoices,
  ...gardenClues,
  quiz_how: '点图形，可以再听一遍。选好了，点对勾。想先听整首诗，点红色的播放键。',
  relay_word: '我先读，你接最后一个字。说完，点亮起来的画。',
  relay_line: '我读上一句，你来接下一句。想听答案，就点亮起来的画。',
  relay_next: '点绿箭头，再接一句。',
  quiz_confirm: '想选这个，就点对勾。',
  quiz_retry: '再听一句诗。听完了，可以换一个答案。',
  // 全局引导
  welcome: '点小喇叭听诗。拿放大镜找宝贝，跟两只兔子一起演戏，点蝴蝶玩贴纸。',
  echo_turn: '轮到你啦。读完这一句，点箭头听下一句。',
  echo_finish: '最后一句，自己读一读。读完了，点三角形，把整首诗连起来听一遍吧。',
  seek_start: '听一听，找一找。两个印记，哪一个说的是这句诗里的景物？',
  seek_retry: '再听听提示，试试另一处。',
  mic_invite: '轮到你读诗了！对着荷花慢慢读，看看花瓣怎样打开。你也可以轻拍花朵。',
  mic_praise: '看，荷花为你开了！去领这首诗的小贴纸吧。',
  sticker_unlock: '你收到了诗里的贴纸！去百宝园，把它们摆进自己的画里吧。',
  sticker_repeat: '这首诗又读了一遍，送你一朵小红花！点贴纸，去百宝园接着玩吧。',
  garden_title_yonge: '《咏鹅》。',
  garden_title_jiangnan: '《江南》。',
  garden_title_chunxiao: '《春晓》。',
  garden_title_jingyesi: '《静夜思》。',
  garden_title_xiaochi: '《小池》。',
  garden_title_dengquelou: '《登鹳雀楼》。',
  garden_title_yongliu: '《咏柳》。',
  garden_title_shanxing: '《山行》。',
  garden_title_wangtianmenshan: '《望天门山》。',
  garden_title_jueju: '《绝句》。',
  garden_title_huichong: '《惠崇春江晚景》。',
  garden_title_mujiangyin: '《暮江吟》。',
  garden_title_tixilinbi: '《题西林壁》。',
  garden_title_sishitianyuan: '《四时田园杂兴（其二十五）》。',
  garden_title_suxinshi: '《宿新市徐公店》。',
  garden_welcome: '点贴纸，听一句。点绿色的三角形，听整首诗。想自己贴，点上面的蝴蝶。',
  garden_demo: '点贴纸，听听大白鹅的诗。想自己贴，点上面的蝴蝶。',
  garden_place: '看看画里的影子，点一下和它一样的贴纸。',
  garden_place_retry: '再看看影子的样子，换一个试试。',
  garden_placed: '贴好啦！一起来听整首诗吧。',
  garden_retry: '没关系，再听一听。',
  garden_found: '都找到了！我们一起听整首诗吧。',
  garden_find: '听一句诗，选一张画。',
  garden_complete: '贴纸都亮啦！一起来听整首诗吧。',
  garden_arrange: '想多贴一张，点加号。想收好它，点减号。',
  garden_empty: '百宝园等着你的第一张画呢。点中间的按钮，一起去找大白鹅吧！',
  sleep_guard: '大白鹅盖好小被子了。让眼睛也休息一下，看看窗外远处的风景吧。',

  // 《咏鹅》
  yonge_intro: '我们来到白鹅小池塘啦！今天一起玩一首好听的古诗，《咏鹅》。',
  yonge_1: '鹅，鹅，鹅，',
  yonge_2: '曲项向天歌。',
  yonge_3: '白毛浮绿水，',
  yonge_4: '红掌拨清波。',
  yonge_full: '咏鹅，唐，骆宾王。鹅，鹅，鹅，曲项向天歌。白毛浮绿水，红掌拨清波。',
  yonge_hint_1: '点一点发光的绿芦苇，把三只小白鹅叫出来吧！',
  yonge_hint_2: '向上摸一摸大白鹅的长脖子，听它仰起头唱歌吧！',
  yonge_hint_3: '用小手划一划绿色的池水，看大白鹅漂起来啦！',
  yonge_hint_4: '轻拍三下红脚掌，送白鹅游向粉荷花吧！',

  // 《江南》
  jiangnan_intro: '欢迎来到荷花大池塘！今天的小游戏叫《江南》。',
  jiangnan_1: '江南可采莲，莲叶何田田。',
  jiangnan_between: '鱼戏莲叶间。',
  jiangnan_2: '鱼戏莲叶东，',
  jiangnan_3: '鱼戏莲叶西，',
  jiangnan_4: '鱼戏莲叶南，',
  jiangnan_5: '鱼戏莲叶北。',
  jiangnan_full_v2: '江南，汉乐府。江南可采莲，莲叶何田田。鱼戏莲叶间。鱼戏莲叶东，鱼戏莲叶西，鱼戏莲叶南，鱼戏莲叶北。',
  jiangnan_hint_1: '找出三片卷起来的嫩荷叶。每片点一下，让它们都展开吧！',
  jiangnan_hint_between: '点点莲叶间的小红鱼，看它穿过荷塘。',
  jiangnan_hint_fish: '小鱼游到东边啦。点一点右边冒泡泡的荷叶。',
  jiangnan_hint_west: '小鱼游到西边，找找左边的荷叶。',
  jiangnan_hint_south: '小鱼游到南边，点下面的荷叶。',
  jiangnan_hint_north: '小鱼游到北边，点上面的荷叶。',

  // 《春晓》
  chunxiao_intro: '春天的早晨，窗上起了一层薄雾。一起听《春晓》吧。',
  chunxiao_1: '春眠不觉晓，',
  chunxiao_2: '处处闻啼鸟。',
  chunxiao_3: '夜来风雨声，',
  chunxiao_4: '花落知多少。',
  chunxiao_full: '春晓，唐，孟浩然。春眠不觉晓，处处闻啼鸟。夜来风雨声，花落知多少。',
  chunxiao_hint_1: '点一点窗户，或者用手擦一擦。看看窗外有什么？',
  chunxiao_hint_2: '找找三只黄鹂，每只点一下，听听它们的歌声。',
  chunxiao_hint_3: '点两下雨云，听听沙沙的春雨声。',
  chunxiao_hint_4: '轻点三下桃花枝，看看落下来多少花瓣。',

  // 《静夜思》
  jingyesi_intro: '窗外的月亮升起来了。跟李白一起，看看床前的月光吧。',
  jingyesi_1: '床前明月光，',
  jingyesi_2: '疑是地上霜。',
  jingyesi_3: '举头望明月，',
  jingyesi_4: '低头思故乡。',
  jingyesi_full: '静夜思，唐，李白。床前明月光，疑是地上霜。举头望明月，低头思故乡。',
  jingyesi_hint_1: '点亮床前的月光。',
  jingyesi_hint_2: '轻轻扫一扫地面，月光白得像霜。',
  jingyesi_hint_3: '抬起眼睛，找找窗外的明月。',
  jingyesi_hint_4: '低下头，想一想故乡的家。',

  // 《小池》
  xiaochi_intro: '夏天来了。我们去杨万里笔下的小池边，找找泉水和蜻蜓吧。',
  xiaochi_1: '泉眼无声惜细流，',
  xiaochi_2: '树阴照水爱晴柔。',
  xiaochi_3: '小荷才露尖尖角，',
  xiaochi_4: '早有蜻蜓立上头。',
  xiaochi_full: '小池，宋，杨万里。泉眼无声惜细流，树阴照水爱晴柔。小荷才露尖尖角，早有蜻蜓立上头。',
  xiaochi_hint_1: '点一点泉眼，看细细的水流出来。',
  xiaochi_hint_2: '拂过水面，让树影轻轻晃动。',
  xiaochi_hint_3: '找一找，哪片嫩荷叶露出了尖尖角？',
  xiaochi_hint_4: '引着蜻蜓，落到小荷尖上。',

  // 《登鹳雀楼》
  dengquelou_intro: '来到黄河边了。跟着王之涣，一起登上鹳雀楼。',
  dengquelou_1: '白日依山尽，',
  dengquelou_2: '黄河入海流。',
  dengquelou_3: '欲穷千里目，',
  dengquelou_4: '更上一层楼。',
  dengquelou_full: '登鹳雀楼，唐，王之涣。白日依山尽，黄河入海流。欲穷千里目，更上一层楼。',
  dengquelou_hint_1: '送夕阳落到山后面。',
  dengquelou_hint_2: '沿着黄河划一划，看河水流向远方。',
  dengquelou_hint_3: '向远处望一望，找找天边的群山。',
  dengquelou_hint_4: '再上一层楼，眼前的风景更开阔了。',

  // 《咏柳》
  yongliu_intro: '河岸上的柳树发了新芽。走近一点，听贺知章写的《咏柳》。',
  yongliu_1: '碧玉妆成一树高，',
  yongliu_2: '万条垂下绿丝绦。',
  yongliu_3: '不知细叶谁裁出，',
  yongliu_4: '二月春风似剪刀。',
  yongliu_full: '咏柳，唐，贺知章。碧玉妆成一树高，万条垂下绿丝绦。不知细叶谁裁出，二月春风似剪刀。',
  yongliu_hint_1: '点一点柳树，看看它碧玉一样的颜色。',
  yongliu_hint_2: '顺着枝条向下，轻轻拂过柳丝。',
  yongliu_hint_3: '仔细看看，找到新长出的细叶。',
  yongliu_hint_4: '让二月的春风吹过，裁出更多柳叶。',
} as const;

// In 江南, “鱼戏莲叶间” introduces the east/west exchange. Both opening lines share one recording.
export function replyIndices(id: PoemId): readonly (1 | 3 | 4 | 6)[] {
  return id === 'jiangnan' ? [1, 4, 6] : [1, 3];
}

const riverReplies = {
  1: scripts.jiangnan_1.split('，')[1],
  4: scripts.jiangnan_3,
  6: scripts.jiangnan_5,
} as const;

type PromptKey = `relay_${PoemId}_${1 | 3 | 4 | 6}`;
const replyClips = Object.fromEntries(STICKER_LIST
  .filter(item => replyIndices(item.poemId).some(index => index === item.verseIndex))
  .map(({ poemId, verseIndex }) => {
    const text = poemId === 'jiangnan'
      ? riverReplies[verseIndex as keyof typeof riverReplies]
      : scripts[`${poemId}_${verseIndex === 1 ? 2 : 4}`];
    return [`relay_${poemId}_${verseIndex}`, text.replace(/.[，。！？]$/u, '……')];
  })) as Record<PromptKey, string>;

export const VOICE_MANIFEST = { ...scripts, ...replyClips };
export type VoiceKey = keyof typeof VOICE_MANIFEST;
