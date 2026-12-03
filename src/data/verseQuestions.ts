import type { PoemId, UpperPoemId } from '../types';

interface VerseQuestion {
  prompt: string;
  choices: [string, string, string];
  answer: number;
  clueLine: number;
  explanation: string;
}

const questions = {
  shanxing: {
    prompt: '诗人为什么停下车？', choices: ['想问山路怎么走', '舍不得错过傍晚的枫林', '要到云中人家投宿'],
    answer: 1, clueLine: 2, explanation: '“爱”写出了停车的缘由。诗人喜爱晚秋枫林，特意停下来欣赏。',
  },
  wangtianmenshan: {
    prompt: '两岸青山为什么像是迎面而来？', choices: ['诗人乘船向前行', '山上的云散开了', '诗人正从山顶往下看'],
    answer: 0, clueLine: 3, explanation: '船在江上前行，诗人眼中的两岸青山仿佛也向他迎来。',
  },
  jueju: {
    prompt: '哪幅小景最能画出春日里的安闲？', choices: ['燕子衔泥飞过河岸', '春风吹得花草摇动', '鸳鸯睡在暖暖的沙上'],
    answer: 2, clueLine: 3, explanation: '一个“睡”字，让人看见鸳鸯卧在暖沙上休息的样子。',
  },
  huichong: {
    prompt: '诗人借哪一种动物写出了春江水暖？', choices: ['在水里游的鸭子', '掠过水面的燕子', '停在苇丛的白鹭'],
    answer: 0, clueLine: 1, explanation: '鸭子常在水里游，春水变暖，它最先感受得到。',
  },
  mujiangyin: {
    prompt: '“半江瑟瑟半江红”画的是哪一刻？', choices: ['月亮挂起的时候', '夕阳斜照的时候', '薄雾初散的清晨'],
    answer: 1, clueLine: 0, explanation: '诗先写残阳斜照，江面一半碧绿、一半映红，随后才写秋夜的露珠和弯月。',
  },
  tixilinbi: {
    prompt: '同一座庐山，为什么一会儿像岭，一会儿像峰？', choices: ['山势随季节改变', '夜色遮住了群峰', '诗人换了观察的位置'],
    answer: 2, clueLine: 0, explanation: '横看、侧看、远看、近看，位置一变，所见的山形也不同。',
  },
  sishitianyuan: {
    prompt: '篱笆旁少有人经过，诗人还看见什么在动？', choices: ['蜻蜓和蝴蝶', '燕子和鸳鸯', '蜜蜂和黄鹂'],
    answer: 0, clueLine: 3, explanation: '篱落旁人影稀少，只有蜻蜓、蝴蝶飞舞，更显夏日田园的安静。',
  },
  suxinshi: {
    prompt: '孩子追着黄蝶，为什么忽然找不到它了？', choices: ['黄蝶停在了树荫下', '黄蝶飞进同色的菜花里', '篱笆挡住了小路'],
    answer: 1, clueLine: 3, explanation: '黄蝶飞入金黄的菜花，颜色融在一起，孩子的目光便追丢了。',
  },
} satisfies Record<UpperPoemId, VerseQuestion>;

export const CHOICE_SHAPES = ['圆圈', '三角形', '方块'] as const;

function voiceKeys(id: UpperPoemId) {
  return {
    prompt: `quiz_${id}_prompt`,
    choices: [`quiz_${id}_circle`, `quiz_${id}_triangle`, `quiz_${id}_square`],
    explanation: `quiz_${id}_explanation`,
  } as const;
}

type QuestionKeys = ReturnType<typeof voiceKeys>;
type QuestionClip = QuestionKeys['prompt' | 'explanation'] | QuestionKeys['choices'][number];
export type GuidedQuestion = VerseQuestion & { voice: QuestionKeys };
export const VERSE_QUESTIONS: Partial<Record<PoemId, GuidedQuestion>> = {};
export const questionVoices = {} as Record<QuestionClip, string>;

for (const id of Object.keys(questions) as UpperPoemId[]) {
  const question = questions[id];
  const voice = voiceKeys(id);
  VERSE_QUESTIONS[id] = { ...question, voice };
  questionVoices[voice.prompt] = question.prompt;
  voice.choices.forEach((key, i) => {
    questionVoices[key] = `${CHOICE_SHAPES[i]}。${question.choices[i]}。`;
  });
  questionVoices[voice.explanation] = `答对啦！${question.explanation}点箭头，听全诗，再跟着读。`;
}
