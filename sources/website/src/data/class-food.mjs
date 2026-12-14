import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { classFoodUrl } from './routes.mjs';

const cookingLibrary = JSON.parse(readFileSync(resolve('public/data/library/upgrade-cooking.json'), 'utf8'));
const recipeIcons = JSON.parse(readFileSync(resolve('public/data/profession-recipes.json'), 'utf8'));
const cookingRows = new Map(cookingLibrary.rows.map(row => [row.id, row]));

const recipes = {
  royalTea: { id: 1249958, level: 5, effect: '+7 治疗强度', facility: 'fire', source: '石爪山脉的风剪地占师掉落食谱。' },
  triageTea: { id: 1249960, level: 25, effect: '+22 治疗强度', facility: 'fire', source: '菲拉斯木爪岭的木爪秘法师掉落食谱。' },
  sunnyTea: { id: 1249961, level: 35, effect: '+33 治疗强度', facility: 'fire', source: '悲伤沼泽的沼泽鱼人智者掉落食谱。' },
  sagesTea: { id: 1249962, level: 45, effect: '+44 治疗强度', facility: 'fire', source: '逆风小径的逆风食人魔法师掉落食谱。' },
  giantClam: { id: 7213, level: 25, effect: '+10 耐力', facility: 'fire', source: '在荆棘谷藏宝海湾找凯尔希·杨斯购买「食谱：烤巨蚌」。' },
  clamChowder: { id: 20626, level: 35, effect: '+15 耐力', facility: 'fire', source: '在塔纳利斯热砂港找加贝购买食谱。' },
  turtleStew: { id: 1250145, level: 45, effect: '+20 耐力', facility: 'oven', source: '海加尔山的托尔托拉之子掉落食谱。' },
  smokedSagefish: { id: 25704, level: 10, effect: '+4 法术伤害', facility: 'fire', source: '可在荆棘谷藏宝海湾找凯尔希·杨斯购买食谱。' },
  sagefishDelight: { id: 25954, level: 30, effect: '+7 法术伤害', facility: 'fire', source: '可在荆棘谷藏宝海湾找凯尔希·杨斯购买食谱。' },
  seafoodStew: { id: 1295805, level: 25, effect: '+14 法术伤害', facility: 'fire', source: '在河林完成「海之味」任务，或找芬博·格里斯米兹购买食谱。' },
  yellowtail: { id: 18238, level: 35, effect: '+22 法术伤害', facility: 'fire', source: '在塔纳利斯热砂港找吉科希斯购买食谱。' },
  bakedSalmon: { id: 18247, level: 45, effect: '+28 法术伤害', facility: 'oven', source: '菲拉斯出售食谱。联盟找羽月要塞的薇薇安娜，部落找莫沙彻营地的希恩德拉·深草。' },
  nightfinSoup: { id: 18243, level: 35, effect: '+22 法术伤害', facility: 'fire', source: '在塔纳利斯热砂港找吉科希斯购买食谱。' },
  mudSnapper: { id: 7753, level: 5, effect: '+10 攻击强度', facility: 'fire', source: '联盟可找艾尔文森林闪金镇的萨瑞恩·博丁，部落可找雷霆崖的纳尔·迷雾行者购买食谱。' },
  mithrilTrout: { id: 20916, level: 25, effect: '+20 攻击强度', facility: 'fire', source: '可在荆棘谷藏宝海湾找凯尔希·杨斯购买食谱。' },
  glossyMightfish: { id: 18239, level: 35, effect: '+30 攻击强度', facility: 'fire', source: '在荆棘谷藏宝海湾找凯尔希·杨斯购买食谱。' },
  sunscaleSalmon: { id: 18244, level: 35, effect: '+40 攻击强度', facility: 'oven', source: '在塔纳利斯热砂港找吉科希斯购买食谱。' },
  bearBrisket: { id: 1250151, level: 25, effect: '+10 力量', facility: 'fire', source: '灰谷的灰谷熊掉落食谱。' },
  stagSliders: { id: 1250142, level: 35, effect: '+15 力量', facility: 'fire', source: '在冬泉谷永望镇找琦亚购买食谱。' },
  stagSteak: { id: 1250148, level: 45, effect: '+20 力量', facility: 'oven', source: '完成海加尔山任务「大厨上阵」获得食谱。' },
  wolfRibs: { id: 15856, level: 25, effect: '+10 敏捷', facility: 'fire', source: '菲拉斯出售食谱。联盟可找羽月要塞的薇薇安娜，部落可找莫沙彻营地的希恩德拉·深草。' },
  tenderWolf: { id: 22480, level: 35, effect: '+15 敏捷', facility: 'fire', source: '可在塔纳利斯加基森找迪尔格·奎克里弗购买食谱。' },
  swiftstrike: { id: 1250149, level: 45, effect: '+20 敏捷', facility: 'oven', source: '冬泉谷的霜刃守卫者掉落食谱。' },
  grilledSquid: { id: 18240, level: 35, effect: '+1% 暴击几率', facility: 'oven', source: '在塔纳利斯热砂港找吉科希斯购买食谱。' },
  raptorRoll: { id: 1250153, level: 35, effect: '+15 智力', facility: 'fire', source: '尘泥沼泽的血沼鞭尾龙掉落食谱。' },
  batHachee: { id: 1250144, level: 45, effect: '+20 智力', facility: 'oven', source: '东瘟疫之地的巨型瘟疫蝙蝠掉落食谱。' },
  spicySmoothie: { id: 1249967, level: 35, effect: '+15 精神', facility: 'fire', source: '找凯尔茜·桑登（赤脊山）或阿扎贝克（贫瘠之地），用 60 点商人青睐兑换食谱。' },
  wickedSmoothie: { id: 1249968, level: 45, effect: '+20 精神', facility: 'fire', source: '找凯尔茜·桑登（赤脊山）或阿扎贝克（贫瘠之地），用 90 点商人青睐兑换食谱。' },
};

function getRecipe(key) {
  const recipe = recipes[key];
  const row = cookingRows.get(recipe.id);
  if (!row || !Number.isInteger(row.required)) {
    throw new Error('职业食物推荐缺少烹饪配方 ' + recipe.id);
  }

  return {
    ...recipe,
    name: row.name,
    skill: row.required,
    materials: row.materials,
    icon: recipeIcons[recipe.id]?.icon,
  };
}

function foodGroup(name, ...keys) {
  return { name, recipes: keys.map(getRecipe) };
}

const healing = foodGroup('提高治疗量', 'royalTea', 'triageTea', 'sunnyTea', 'sagesTea');
const survival = foodGroup('提高生存', 'giantClam', 'clamChowder', 'turtleStew');
const spellDamage = foodGroup('提高法术伤害', 'smokedSagefish', 'sagefishDelight', 'seafoodStew', 'yellowtail', 'nightfinSoup', 'bakedSalmon');
const attackPower = foodGroup('提高攻击强度', 'mudSnapper', 'mithrilTrout', 'glossyMightfish', 'sunscaleSalmon');
const strength = foodGroup('提高力量', 'bearBrisket', 'stagSliders', 'stagSteak');
const agility = foodGroup('提高敏捷', 'wolfRibs', 'tenderWolf', 'swiftstrike');
const criticalStrike = foodGroup('提高暴击几率', 'grilledSquid');
const intellect = foodGroup('增加法力池', 'raptorRoll', 'batHachee');
const spirit = foodGroup('兼顾精神回蓝', 'spicySmoothie', 'wickedSmoothie');

const foodPlans = {
  warrior: {
    advice: '武器和狂怒可备力量或攻击强度食物，防护扛高伤害时优先耐力。',
    specs: [
      { id: 'arms', role: '输出', advice: '双手近战输出可以从力量或攻击强度入手。普通用火能做美味雄鹿小汉堡和煮熟的光滑大鱼。', groups: [strength, attackPower] },
      { id: 'fury', role: '输出', advice: '练级初期可用长颌泥鲷补攻击强度。能用铁炉时，可在水煮阳鳞鲑鱼和冒热气的雄鹿排之间按材料选。', groups: [attackPower, strength] },
      { id: 'protection', role: '坦克', advice: '开荒或会吃到大伤害时吃耐力。没有铁炉，烹饪 225 可做安德麦蚌肉杂烩。', groups: [survival] },
    ],
  },
  paladin: {
    advice: '神圣选治疗强度，防护按生存或仇恨需求选耐力或法伤，惩戒可选法伤。',
    specs: [
      {
        id: 'holy', role: '治疗',
        question: '无限服神圣圣骑士治疗吃什么食物？',
        advice: '打副本可优先准备治疗强度茶。35 级可喝艳阳茶，45 级可换先知茶，两种都能用普通烹饪用火制作。',
        groups: [healing],
      },
      {
        id: 'protection', role: '坦克',
        question: '防护圣骑士吃耐力还是法伤？没有铁炉能做什么？',
        advice: '扛高伤害时选耐力，开怪或群拉需要更多仇恨时选法伤。普通烹饪用火就能做安德麦蚌肉杂烩和斑点黄尾鱼。',
        groups: [
          survival,
          foodGroup('提高仇恨', 'seafoodStew', 'yellowtail', 'bakedSalmon'),
        ],
      },
      {
        id: 'retribution', role: '输出',
        question: '无限服惩戒圣骑士烹饪各阶段适合做什么？',
        advice: '提高圣印、审判等技能的伤害时可选法伤食物。没有铁炉时，35 级起可吃斑点黄尾鱼。有铁炉后可做烤鲑鱼，45 级可吃。',
        groups: [spellDamage],
      },
    ],
  },
  hunter: {
    advice: '野兽控制和射击可从攻强食物入手，生存可备敏捷或攻强。',
    specs: [
      { id: 'beast-mastery', role: '输出', advice: '练级可从长颌泥鲷和秘银冠鳟过渡。没有铁炉可做煮熟的光滑大鱼，能用铁炉则可换水煮阳鳞鲑鱼。', groups: [attackPower] },
      { id: 'marksmanship', role: '输出', advice: '日常可备攻强鱼。想同时补远程攻强和暴击时也可选敏捷，35 级能吃普通用火制作的嫩狼肉排。', groups: [attackPower, agility] },
      { id: 'survival', role: '输出', advice: '近战生存可以选敏捷或攻击强度食物。25 级可用热狼排，45 级有铁炉可换迅击肉排。', groups: [agility, attackPower] },
    ],
  },
  rogue: {
    advice: '三个专精都能吃敏捷食物，战斗专精也可考虑暴击餐。',
    specs: [
      { id: 'assassination', role: '输出', advice: '敏捷兼顾攻强和暴击。练级材料容易凑齐时也可以用攻强鱼过渡。', groups: [agility, attackPower] },
      { id: 'combat', role: '输出', advice: '没有铁炉时可做热狼排或嫩狼肉排。有铁炉时可以选迅击肉排，也可以带提供 1% 暴击几率的烤鱿鱼。', groups: [agility, criticalStrike] },
      { id: 'subtlety', role: '输出', advice: '以近战输出为主时可吃敏捷食物，普通用火即可做热狼排和嫩狼肉排。', groups: [agility] },
    ],
  },
  priest: {
    advice: '戒律和神圣治疗优先看治疗强度，暗影输出优先看法术伤害。单刷频繁停下来喝水时，可试试精神饮品。',
    specs: [
      { id: 'discipline', role: '治疗', advice: '副本治疗优先备治疗茶，35 级的艳阳茶和 45 级的先知茶都能用普通烹饪用火制作。', groups: [healing] },
      { id: 'holy', role: '治疗', advice: '治疗量吃紧时选治疗强度。自己练级想兼顾回蓝，也可以准备精神冰沙。', groups: [healing, spirit] },
      { id: 'shadow', role: '输出', advice: '打副本可备法伤鱼。野外连续刷怪时，可以试试精神冰沙，观察停下来喝水的次数。', groups: [spellDamage, spirit] },
    ],
  },
  shaman: {
    advice: '元素吃法伤，增强可选力量或攻强，恢复优先选治疗强度。',
    specs: [
      { id: 'elemental', role: '输出', advice: '法伤食物可以从烤鼠尾鱼开始。35 级以后，没有铁炉也能用斑点黄尾鱼或夜鳞鱼汤补 22 点法伤。', groups: [spellDamage] },
      { id: 'enhancement', role: '输出', advice: '双手武器打近战时可备力量或攻强。有普通烹饪用火就能做美味雄鹿小汉堡和煮熟的光滑大鱼。', groups: [attackPower, strength] },
      { id: 'restoration', role: '治疗', advice: '治疗副本可按等级换急救茶、艳阳茶和先知茶，这三种都能用普通烹饪用火制作。', groups: [healing] },
    ],
  },
  mage: {
    advice: '奥术、火焰和冰霜都可沿着法伤食物备餐。奥术在法力紧张时，可以额外考虑智力食物。',
    specs: [
      { id: 'arcane', role: '输出', advice: '常规输出选法伤。长战有法力压力时，可试用迅猛龙肉卷增加法力池。', groups: [spellDamage, intellect] },
      { id: 'fire', role: '输出', advice: '10 级可吃烤鼠尾鱼，35 级可吃斑点黄尾鱼，45 级有铁炉可做烤鲑鱼。', groups: [spellDamage] },
      { id: 'frost', role: '输出', advice: '练级或刷本可沿用法伤食物。只有普通烹饪用火时，斑点黄尾鱼和夜鳞鱼汤都提供 22 点法伤。', groups: [spellDamage] },
    ],
  },
  warlock: {
    advice: '痛苦、恶魔学识和毁灭均可备法伤。独自在野外打高伤害目标时，也可以考虑耐力。',
    specs: [
      { id: 'affliction', role: '输出', advice: '打副本可用法伤食物提高持续伤害。烹饪 225 时用一条新鲜的斑点黄尾鱼即可制作。', groups: [spellDamage] },
      { id: 'demonology', role: '输出', advice: '稳定输出选法伤。野外单挑需要更多生命值时，可改用安德麦蚌肉杂烩等耐力食物。', groups: [spellDamage, survival] },
      { id: 'destruction', role: '输出', advice: '副本输出可备法伤食物。普通用火做斑点黄尾鱼，有铁炉且 45 级后可换烤鲑鱼。', groups: [spellDamage] },
    ],
  },
  druid: {
    advice: '平衡猫头鹰吃法伤，野性猫形态可选敏捷、熊形态扛伤可选耐力，恢复优先治疗强度。',
    specs: [
      { id: 'balance', role: '输出', advice: '平衡输出可备法伤鱼。烹饪 225 后，斑点黄尾鱼用普通烹饪用火即可制作。', groups: [spellDamage] },
      { id: 'feral', role: '输出／坦克', advice: '猫形态输出可选敏捷，熊形态扛爆发时可选耐力。没有铁炉时，两种用途分别可做嫩狼肉排和安德麦蚌肉杂烩。', groups: [foodGroup('猫形态输出 · 敏捷', 'wolfRibs', 'tenderWolf', 'swiftstrike'), foodGroup('熊形态抗伤 · 耐力', 'giantClam', 'clamChowder', 'turtleStew')] },
      { id: 'restoration', role: '治疗', advice: '打副本优先备治疗茶，45 级后先知茶提供 44 点治疗强度，而且普通用火即可制作。', groups: [healing] },
    ],
  },
};

const talentCatalog = JSON.parse(readFileSync(resolve('public/data/talent-catalog.json'), 'utf8'));
export const foodClasses = talentCatalog.classes.map(({ token, name, icon, color, trees }) => {
  const plan = foodPlans[token];
  if (plan.specs.length !== trees.length) throw new Error('职业食物推荐缺少专精 ' + token);
  return {
    id: token, name, icon, color,
    href: classFoodUrl(token),
    advice: plan.advice,
    specs: plan.specs.map((spec, index) => ({
      ...spec,
      name: trees[index].name,
      icon: trees[index].icon,
      question: spec.question ?? ('无限服' + trees[index].name + name + '适合吃什么食物？'),
    })),
  };
});
