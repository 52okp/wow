const kovarel = 'https://kovarel.com/cn/wow-forever';

function reference(label, path, description) {
  return { label, href: path.startsWith('https://') ? path : kovarel + path, description };
}

function resource(title, description, path, related = []) {
  return { title, description, sources: [reference('打开' + title + '资料', path)], related };
}

const professions = [
  ['alchemy', '炼金术', '药剂、合剂、转化配方及所需材料。', true, 136240],
  ['blacksmithing', '锻造', '武器、板甲、锻造专精及制作材料。', true, 136241],
  ['enchanting', '附魔', '装备附魔、分解材料与附魔公式。', true, 136244],
  ['engineering', '工程学', '工具、爆炸物、工程装备及专精。', true, 136243],
  ['leatherworking', '制皮', '皮甲、锁甲、护甲片与制皮专精。', true, 136247],
  ['tailoring', '裁缝', '布甲、背包、布料与裁缝图样。', true, 136249],
  ['herbalism', '草药学', '不同区域的草药、采集要求及用途。', false, 136246],
  ['mining', '采矿', '矿脉、熔炼配方和所需技能。', false, 136248],
  ['skinning', '剥皮', '野兽皮革类型、采集区域和生产用途。', false, 134366],
  ['cooking', '烹饪', '食物增益、食谱与常用烹饪材料。', true, 133971],
  ['first-aid', '急救', '绷带、急救训练和织物消耗。', true, 135966],
  ['fishing', '钓鱼', '常见鱼类、钓点与钓鱼训练。', false, 136245],
];

const professionIds = professions.map(([id]) => 'profession-' + id);
const gatheringIds = professions.filter(([, , , upgrade]) => !upgrade).map(([id]) => 'profession-' + id);
const upgradeProfessions = professions.filter(([, , , upgrade]) => upgrade);
const upgradeIds = upgradeProfessions.map(([id]) => 'upgrade-' + id);
const upgradeGuideIds = upgradeProfessions.map(([id]) => 'guide-' + id);

const gearByClass = [
  ['warrior', '战士', [['arms', '武器'], ['fury', '狂怒'], ['protection', '防护']]],
  ['paladin', '圣骑士', [['holy', '神圣'], ['protection', '防护'], ['retribution', '惩戒']]],
  ['hunter', '猎人', [['beast-mastery', '野兽控制'], ['marksmanship', '射击'], ['survival', '生存']]],
  ['rogue', '潜行者', [['assassination', '刺杀'], ['combat', '战斗'], ['subtlety', '敏锐']]],
  ['priest', '牧师', [['discipline', '戒律'], ['holy', '神圣'], ['shadow', '暗影']]],
  ['shaman', '萨满祭司', [['elemental', '元素'], ['enhancement', '增强'], ['restoration', '恢复']]],
  ['mage', '法师', [['arcane', '奥术'], ['fire', '火焰'], ['frost', '冰霜']]],
  ['warlock', '术士', [['affliction', '痛苦'], ['demonology', '恶魔学识'], ['destruction', '毁灭']]],
  ['druid', '德鲁伊', [['balance', '平衡'], ['feral-cat', '野性输出'], ['feral-tank', '野性坦克'], ['restoration', '恢复']]],
];

export const pages = {
  items: resource('全部物品', '按物品名称、部位、品质或来源查找装备和材料。', '/items', ['item-changes', 'sets', 'dungeons', 'auction']),
  'item-changes': resource('物品改动', '对照经典旧世与无限版的物品属性和效果。', '/items/changes', ['items', 'tier-one', 'spell-changes']),
  sets: resource('全部套装', '按职业或套装名称查看部件、来源和套装效果。', '/item-sets', ['items', 'tier-one', 'bis']),
  'tier-one': resource('新 T1 套装', '查看无限版的职业 T1 套装部件与套装奖励。', '/item-sets/changes', ['sets', 'raids', 'bis']),
  quests: resource('任务', '查看任务的起点、目标、等级要求和奖励。', '/quests', ['npcs', 'zones', 'attunements']),
  dungeons: {
    title: '地下城',
    description: '按等级查看五人地下城的入口位置、首领、掉落和关联任务。',
    sources: [
      reference('地下城目录', '/dungeons'),
      reference('怒焰裂谷', '/dungeons/2437-怒焰裂谷', '13 级起'),
      reference('死亡矿井', '/dungeons/1581-死亡矿井', '16 级起'),
      reference('哀嚎洞穴', '/dungeons/718-哀嚎洞穴', '17 级起'),
      reference('影牙城堡', '/dungeons/209-影牙城堡', '18 级起'),
    ],
    related: ['raids', 'quests', 'attunements', 'items'],
  },
  raids: {
    title: '团队副本',
    description: '查阅团队副本的首领、掉落、地图和入场任务。',
    sources: [
      reference('团队副本目录', '/raids'),
      reference('深穴', '/raids/3052-深穴'),
      reference('海加尔峰', '/raids/2981-海加尔峰'),
    ],
    related: ['attunements', 'raid-enchants', 'raid-consumables', 'raid-planner'],
  },
  npcs: resource('NPC', '查找任务 NPC、商人、训练师和首领的位置。', '/npcs', ['quests', 'zones', 'commerce']),
  pets: {
    title: '猎人宠物',
    description: '对照宠物家族的食性、技能、训练途径和可驯服目标。',
    sources: [
      reference('猎人宠物家族目录', '/hunter-pets'),
      reference('豹', '/hunter-pets/2-豹'),
      reference('海龟', '/hunter-pets/21-海龟'),
      reference('狼', '/hunter-pets/1-狼'),
    ],
    related: ['classes', 'talents', 'zones'],
  },
  reputation: {
    ...resource('声望阵营', '按阵营查找声望获取途径、军需官和相关任务。', '/factions', ['reputation-rewards', 'quests', 'commerce']),
    shortcut: '声望',
  },
  'reputation-rewards': resource('声望奖励', '按阵营和声望等级筛查可兑换的装备、配方等奖励。', '/reputation/rewards', ['reputation', 'items', 'commerce']),
  zones: resource('区域', '浏览野外区域与城市的等级、地图、任务和 NPC。', '/zones', ['map', 'travel', 'quests', 'dungeons']),
  spells: {
    title: '全部法术',
    description: '本站可按名称、职业和法术 ID 查找天赋关联法术及各等级说明。其他法术可查外部目录。',
    component: 'spells',
    sources: [reference('完整法术目录', '/spells')],
    related: ['classes', 'talents', 'spell-changes'],
  },
  'spell-changes': resource('技能改动', '按职业和专精查看技能新增与效果变化，便于对照旧版配点。', '/spells/changes', ['classes', 'spells', 'talents']),
  professions: {
    title: '专业升级',
    description: '选择专业，查看 1–300 级路线、制作材料或采集区域。',
    directoryTitle: '1–300 级升级路线',
    directory: [...upgradeIds, ...gatheringIds],
    sources: [reference('专业升级总览', '/professions')],
    related: ['auction', 'commerce', 'raid-consumables'],
  },
  auction: {
    title: '拍卖行',
    description: '按国服市场查询物品报价、在售数量与价格走势。',
    sources: [reference('按专业查看拍卖行材料计算', '/tools/auction-house')],
    related: ['professions', 'items', 'commerce'],
  },
  'dps-sim': {
    title: 'DPS 模拟器',
    description: '选择职业和用途，进入对应的输出、坦克或治疗规划工具。',
    sources: [
      reference('查看全部职业模拟器', '/tools/sims'),
      reference('战士输出', '/tools/sims/warrior/dps'),
      reference('战士防护', '/tools/sims/warrior/protection'),
      reference('圣骑士治疗', '/tools/sims/paladin/holy'),
      reference('圣骑士惩戒', '/tools/sims/paladin/retribution'),
      reference('猎人输出', '/tools/sims/hunter/dps'),
      reference('牧师治疗', '/tools/sims/priest/healer'),
      reference('牧师输出', '/tools/sims/priest/dps'),
      reference('萨满恢复', '/tools/sims/shaman/restoration'),
      reference('萨满增强', '/tools/sims/shaman/enhancement'),
      reference('法师输出', '/tools/sims/mage/dps'),
      reference('术士输出', '/tools/sims/warlock/dps'),
      reference('德鲁伊平衡', '/tools/sims/druid/balance'),
      reference('德鲁伊野性坦克', '/tools/sims/druid/feralbear'),
      reference('德鲁伊恢复', '/tools/sims/druid/restoration'),
    ],
    related: ['talents', 'stat-caps', 'dps-rankings', 'bis'],
  },
  'stat-caps': resource('属性阈值', '按职业和战斗目标查看命中、精准、暴击或防御阈值。', '/tools/stat-caps', ['bis', 'dps-sim', 'raid-enchants']),
  'raid-planner': resource('团队配置规划器', '安排团队职业和小队，核对增益与减益覆盖。', '/tools/raid-planner', ['raids', 'classes', 'raid-consumables']),
  'name-generator': resource('双名制起名器', '按种族和双名规则挑选角色名字。', '/tools/name-generator', ['races', 'classes']),
  map: resource('世界地图', '按区域查位置和坐标，并关联任务、NPC 和交通路线。', '/tools/maps', ['zones', 'npcs', 'travel']),
  'rage-calculator': resource('怒气计算器', '用武器和战斗参数估算战士的怒气获取。', '/tools/rage-calculator', ['talents', 'dps-sim', 'classes']),
  bis: {
    title: 'BiS 装备',
    description: '按职业和专精选择装备清单，查看各部位推荐及获取途径。',
    sources: gearByClass.flatMap(([id, label, specs]) =>
      specs.map(([spec, name]) => reference(label + ' · ' + name, '/bis/' + id + '/' + spec))),
    related: ['items', 'raids', 'raid-enchants', 'stat-caps'],
  },
  'dps-rankings': resource('DPS 排名', '查阅满级输出对比，并查看排名采用的战斗场景与装备口径。', '/dps-rankings', ['dps-sim', 'bis', 'stat-caps']),
  'raid-enchants': resource('团本附魔', '按部位和职责查找团队副本常用附魔及替代选项。', '/guides/enchants', ['bis', 'profession-enchanting', 'raid-consumables']),
  'raid-consumables': resource('团本消耗品', '按输出、坦克和治疗整理团本用药剂、合剂与食物。', '/guides/consumables', ['raid-enchants', 'profession-alchemy', 'profession-cooking']),
  'class-food': {
    title: '职业食物推荐',
    description: '按职业和专精查找无限服烹饪食物、属性增益、制作门槛、食材与食谱来源。',
    iconFileId: 133971,
  },
  attunements: resource('副本门任务', '查阅地下城和团队副本的钥匙、入场任务及前置条件。', '/guides/attunements', ['quests', 'dungeons', 'raids']),
  classes: {
    title: '职业机制',
    description: '查看九个职业的天赋系，进入对应职业的加点页或查阅技能改动。',
    component: 'classes',
    sources: [reference('职业机制与改动资料', '/features/classes')],
    related: ['talents', 'spell-changes', 'races', 'bis', 'class-food'],
  },
  races: resource('种族天赋', '按阵营对照种族特质和可选职业。', '/features/races', ['classes', 'name-generator', 'pvp']),
  legacy: resource('传承', '查看账号传承挑战，规划冒险、充裕和专业三系特长。', '/features/legacy', ['talents', 'professions', 'camping']),
  camping: resource('野外营地与帐篷', '了解野外帐篷、营火和专业营地设施的用途与材料。', '/features/camping', ['professions', 'legacy', 'zones']),
  commerce: resource('商人青睐', '查找板条箱装填物资、阵营商人及可兑换的配方。', '/features/commerce', ['professions', 'auction', 'reputation']),
  'undermine-real': resource('安德麦雷亚尔', '查询地下城货币的获取方式、兑换地点和奖励。', '/features/undermine-real', ['dungeons', 'items', 'bis']),
  pvp: resource('PvP 装备', '按荣誉、军衔和职责查看可获取的 PvP 装备。', '/features/pvp', ['races', 'items', 'stat-caps']),
  'mega-servers': resource('超级大区', '查阅大区规则集、组队与拍卖行范围，以及角色转移规则。', '/features/mega-servers', ['auction', 'pvp', 'travel']),
  travel: {
    title: '航线',
    description: '查找船只、飞艇停靠点以及前往泽风岛的接驳路线。',
    sources: [
      reference('船只与飞艇航线（英文）', 'https://kovarel.com/wow-forever/features/boats-and-zeppelins'),
      reference('中文世界地图', '/tools/maps'),
    ],
    related: ['map', 'zones', 'mega-servers'],
  },
};

for (const [id, title, description, upgrade, iconFileId] of professions) {
  pages['profession-' + id] = {
    title,
    iconFileId,
    description,
    levelingGuide: upgrade ? 'guide-' + id : undefined,
    sources: [reference(title + '资料与配方', '/professions/' + id)],
    related: upgrade ? ['upgrade-' + id, 'professions', 'auction'] : ['professions', 'zones', 'auction'],
  };
  if (upgrade) {
    pages['upgrade-' + id] = {
      iconFileId,
      levelingGuide: 'guide-' + id,
      title: title + ' 1–300',
      description: '查阅' + title + '各阶段的训练、推荐配方和材料用量。',
      sources: [reference(title + '完整升级路线', '/professions/' + id + '/leveling')],
      related: ['profession-' + id, 'auction', 'professions'],
    };
    pages['guide-' + id] = {
      title: title + '升级指南',
      description: '按技能阶段查看' + title + ' 1–300 级推荐配方、制作次数和材料清单。',
      levelingProfession: id,
      related: ['professions', 'auction'],
    };
  }
}

export const menuGroups = [
  {
    title: '资料库',
    sections: [
      { title: '装备与套装', pages: ['items', 'item-changes', 'sets', 'tier-one'] },
      { title: '技能与世界', pages: ['quests', 'dungeons', 'raids', 'npcs', 'pets', 'reputation', 'reputation-rewards', 'zones', 'spells', 'spell-changes'] },
      { title: '专业技能', pages: professionIds },
    ],
  },
  {
    title: '工具箱',
    sections: [
      { title: '角色与团队', pages: ['talents', 'dps-sim', 'stat-caps', 'raid-planner', 'legacy', 'rage-calculator'] },
      { title: '实用工具', pages: ['auction', 'name-generator', 'map'] },
    ],
  },
  {
    title: '攻略',
    sections: [
      { title: '专业升级', pages: upgradeGuideIds },
      { title: '满级与团本', pages: ['bis', 'dps-rankings', 'raid-enchants', 'raid-consumables', 'class-food', 'attunements'] },
    ],
  },
  {
    title: '特色系统',
    sections: [
      { title: '职业与玩法', pages: ['classes', 'races', 'legacy', 'pvp'] },
      { title: '世界与兑换', pages: ['camping', 'commerce', 'undermine-real', 'mega-servers', 'travel'] },
    ],
  },
];

export const shortcuts = [
  'talents', 'professions', 'quests', 'dungeons', 'pets', 'auction', 'commerce', 'dps-sim',
  'bis', 'dps-rankings', 'undermine-real', 'pvp', 'stat-caps', 'classes', 'raid-enchants',
];
