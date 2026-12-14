const kovarel = 'https://kovarel.com/cn/wow-forever';

function guide(title, facts, path, description) {
  return { title, facts, source: path.startsWith('https://') ? path : kovarel + path, description };
}

export const nativeGuides = {
  'profession-herbalism': guide('草药学 1–300 路线', [
    ['1–115 · 从起始区换到低级地图', '先采宁神花、银叶草和地根草。约 70 后去黑海岸或银松森林采魔皇草、石南草，荆棘藻到 85 再采。记得开小地图的寻找草药。'],
    ['115–205 · 石爪山脉、阿拉希高地', '在石爪山脉采跌打草、野钢花，够技能后采皇血草和活根草。约 170 后去阿拉希高地或荆棘谷采枯叶草和金棘草，185 后加采卡德加的胡须。'],
    ['205–300 · 塔纳利斯、辛特兰、费伍德', '先在塔纳利斯找紫莲花和火焰花。约 230 后去辛特兰采太阳草，245 后可进洞采幽灵菇。约 270 后去费伍德森林，按当前技能采格罗姆之血、梦叶草等。'],
    ['技能上限', '技能到 50、125、200 时分别找能教相应等级的训练师。进塔纳利斯前先学大师级。'],
  ], 'https://www.wow-professions.com/forever/herbalism-leveling-guide', '按无限服草药采集门槛查看 1–300 建议区域。'),
  'profession-mining': guide('采矿 1–300 路线', [
    ['1–125 · 铜矿和锡矿', '带矿工锄并开启寻找矿物。在起始区挖铜，65 后到洛克莫丹或贫瘠之地加挖锡矿。'],
    ['125–245 · 铁矿到秘银', '125 后到千针石林或阿拉希高地挖铁；已能安全进河林也可在那里找铁矿。175 后去辛特兰或塔纳利斯挖秘银，230 后顺路挖真银。'],
    ['245–300 · 瑟银', '245 后沿安戈洛环形山外围或费伍德森林找小型瑟银矿脉。275 后可挖富瑟银矿，东瘟疫之地也可作为备选。'],
    ['技能上限', '技能到 50、125、200 时分别找能教相应等级的采矿训练师。也可在前段用还会涨点的熔炼配方补技能。'],
  ], 'https://www.wow-professions.com/forever/mining-leveling-guide', '按矿种门槛查看无限服采矿 1–300 路线和熔炼资料。'),
  'profession-skinning': guide('剥皮 1–300 路线', [
    ['1–150 · 从低级野兽开始', '带好剥皮小刀，先给起始区的野兽剥皮。约 75 后联盟可去西部荒野、洛克莫丹，部落可去贫瘠之地。约 130 后可转到湿地采迅猛龙。怪物等级超过当前剥皮能力时，先换低级目标。'],
    ['150–225 · 希尔斯布莱德丘陵', '先在雪人洞外找能剥皮的熊和山地狮。约 160 后进洞剥雪人，暮色森林的狼人也可作为备选。'],
    ['225–300 · 菲拉斯和安戈洛环形山', '225 后去菲拉斯南部找雪人，46 级的目标等剥皮 230 再碰。约 280 后去安戈洛环形山西部剥恐龙。'],
    ['技能上限', '技能到 50、125、200 时分别找能教相应等级的剥皮训练师。'],
  ], 'https://www.wow-professions.com/forever/skinning-leveling-guide', '按技能段查看无限服剥皮 1–300 的野兽和区域。'),
  'profession-fishing': guide('钓鱼 1–300 路线', [
    ['1–150 · 起始区和主城水边', '跟训练师学钓鱼，装备鱼竿，在起始区的水域开钓。角色 10 级、钓鱼 50 后可找钓鱼训练师学中级，把钓鱼上限从 75 提到 150。70 多时可转到暴风城、奥格瑞玛等主城水域，脱钩多就先用鱼饵。'],
    ['150–225 · 钓鱼教材升阶', '到藏宝海湾后，沿木坡道下到靠水的最底层栈道。在飞行管理员下方找「欢乐鱼漂」渔具店（荆棘谷地图约 27.4, 77.2），进屋找老人海明威，花 1 金买《中级钓鱼教材 - 鲈鱼与你》。角色 20 级且钓鱼达到 125 后可阅读，把钓鱼上限从 150 提到 225。可在尘泥沼泽继续钓，也方便下一段接任务。'],
    ['225–300 · 大师级任务', '角色 35 级、钓鱼 225，找尘泥沼泽潮汐海湾的纳特·帕格。任务要从荆棘谷西海岸、凄凉之地海岸、悲伤沼泽东岸和菲拉斯沃丹提斯河各钓一条鱼。解锁 300 后按脱钩情况选择菲拉斯或塔纳利斯海岸等水域。'],
  ], 'https://www.wow-professions.com/forever/fishing-leveling-guide', '查看无限服钓鱼 1–300 的水域、教材和纳特·帕格任务。'),
  classes: guide('九职业机制', [
    ['战士', '怒气来自战斗。武器强调双手打法，狂怒偏向近战输出，防护侧重格挡、减伤和仇恨。'],
    ['圣骑士', '用圣印和审判参与战斗。神圣承担治疗，防护承担坦克，惩戒承担近战输出。'],
    ['猎人', '围绕远程攻击和宠物展开。野兽控制强化宠物，射击强化远程能力，生存提供陷阱和控制。'],
    ['潜行者', '用能量获得连击点，再以终结技消耗。刺杀偏向毒药，战斗偏向武器，敏锐偏向潜行与控制。'],
    ['牧师', '戒律侧重增益、减伤和护盾，神圣侧重治疗，暗影侧重持续伤害。'],
    ['萨满祭司', '图腾提供支援。元素、增强和恢复分别偏向法术、近战和治疗。'],
    ['法师', '奥术重视法力和奥术施法，火焰重视暴击与爆发，冰霜重视减速和控制。'],
    ['术士', '用灵魂碎片管理部分法术和召唤。痛苦偏持续伤害，恶魔学识强化恶魔，毁灭偏直接伤害。'],
    ['德鲁伊', '通过形态切换承担不同职责。平衡是远程法术路线，野性分猫形态输出和熊形态坦克，恢复负责治疗。'],
  ], '/features/classes', '查看九个职业的资源与职责，并打开对应的天赋模拟器。'),
  races: guide('可玩种族', [
    ['联盟', '人类、矮人、暗夜精灵、侏儒，以及联盟一侧的天裔。'],
    ['部落', '兽人、亡灵、牛头人、巨魔，以及部落一侧的天裔。'],
    ['无限版新增组合', '矮人可选萨满祭司，亡灵可选圣骑士。创建角色时可查看该种族的可选职业和种族技能。'],
    ['选择方式', '先确定阵营和职业，再比较种族特长提供的控制、移动、专业或战斗收益。'],
  ], '/features/races', '查看阵营、可玩种族与新增职业组合。'),
  commerce: guide('板条箱上缴与兑换', [
    ['找到板条箱', '野外怪物可能掉落遭劫的板条箱。道具标签说明材料类型。'],
    ['装箱和上缴', '从可装填的材料组合中择一交付。完成首次货运任务后，可继续提交密封的板条箱以换取青睐。'],
    ['联盟集市', '在赤脊山三角路口找艾泽拉斯贸易局。'],
    ['部落集市', '在贫瘠之地十字路口找杜隆塔尔补给后勤部。'],
  ], '/features/commerce', '按客户端板条箱类型查阅上缴方式与阵营集市。'),
  'undermine-real': guide('货币与兑换', [
    ['获取', '55–60 级五人副本首领可获得褪色的安德麦雷亚尔，拾取资格按首领每日重置。'],
    ['携带上限', '每个角色最多携带 165 枚。'],
    ['兑换地点', '藏宝海湾的皮克希·希基克斯，坐标约 28.52、75.86。'],
    ['兑换内容', '补给箱、职业圣物、披风、戒指、饰品和腰带。'],
  ], '/features/undermine-real', '查询褪色的安德麦雷亚尔的获取方式、携带限制和兑换项目。'),
  pvp: guide('装备门槛', [
    ['军衔装备', '按名称、部位或客户端军衔要求筛选。购买前确认当前角色已达装备要求。'],
    ['阵营限制', '部分道具只对相应阵营开放。装备面板的职业和等级限制也需要满足。'],
    ['装备对比', '同一部位可以在物品资料库核对物品等级，再根据对战职责取舍属性。'],
  ], '/features/pvp', '在站内检索客户端 PvP 装备与军衔要求。'),
  camping: guide('营地设施', [
    ['营火', '烹饪制作的营火工具包用于建立营地。基础、中级和高级营火分别提供 3、5 和 10 个设施位置。'],
    ['升级设施', '可用进阶工坊替换同位置的基础设施。在营火旁休息或制作满 1 分钟可获得营地增益。'],
    ['营地帐篷', '制皮可制作的野外休息点，也提供安全下线的便利。'],
    ['持续时间', '设施通常保留 15 分钟，已取得的营地增益通常持续 1 小时。相同类型增益按相应叠加规则处理。'],
  ], '/features/camping', '查看营火容量、营地设施、休息条件与效果持续时间。'),
  'mega-servers': guide('规则集与位面', [
    ['普通', '以世界任务和副本为主，野外玩家交战由 PvP 标记控制。'],
    ['PvP', '敌对阵营可在开放 PvP 的区域交战。'],
    ['角色扮演与角色扮演 PvP', '命名与行为有角色扮演要求，PvP 规则集同时采用对应交战规则。'],
    ['专家模式', '死亡具有永久性，可按开放的角色转移方向离开该规则集。'],
    ['位面与拍卖行', '位面用于分流。同规则集的多个位面共用拍卖行，市场查询应先区分地区、规则集和阵营。'],
  ], '/features/mega-servers', '在站内了解普通、PvP、角色扮演和专家模式的区别。'),
  travel: guide('常用船只与飞艇', [
    ['暴风城港口与奥伯丁', '乘船连接暴风城和黑海岸。'],
    ['米奈希尔港、南海镇与奥伯丁', '去程可在南海镇换乘，回程从奥伯丁直回米奈希尔港。'],
    ['热砂港与河林', '从塔纳利斯热砂港乘船前往河林方向。'],
    ['达拉然与泽风岛', '从达拉然一侧乘坐飞行航线去往泽风岛。'],
    ['天望高地与泽风岛', '莫高雷一侧也有前往泽风岛的飞行航线。'],
    ['荆棘谷与棘齿城', '藏宝海湾与棘齿城之间有跨大陆航线。'],
    ['米奈希尔港与塞拉摩', '乘船往返湿地和尘泥沼泽。'],
    ['部落飞艇', '奥格瑞玛、幽暗城与格罗姆高营地之间可按目的地选择飞艇。'],
  ], 'https://kovarel.com/wow-forever/features/boats-and-zeppelins', '查看主要船只、飞艇与泽风岛接驳方向。'),
  'raid-consumables': guide('按职责准备', [
    ['近战输出', '常见选择包括猫鼬药剂、巨人药剂、锋利武器用的磨刀材料和食物。根据职业能力选择同类型增益。'],
    ['法系输出', '可在物品资料中查超级能量合剂、强效奥法药剂，以及对应法术系的药剂。'],
    ['治疗', '准备法力恢复消耗品，常见项目有精炼智慧合剂和特效法力药水。'],
    ['坦克', '按首领选择生命、防御或抗性消耗品，必要时准备保护药水。'],
    ['出发前', '核对团队已提供的增益和消耗品冷却，按开荒时长准备数量。'],
  ], '/guides/consumables', '在站内按职责查看常见消耗品和准备要点。'),
  'raid-enchants': guide('附魔检查', [
    ['按部位筛选', '同一部位的附魔可按职责比较。衣甲、披风、武器和盾牌分别查看对应条目。'],
    ['输出与治疗', '比较职业所需的命中、法伤、治疗或回蓝，再计算合适的材料预算。'],
    ['坦克与特殊战斗', '按首领机制比较防御、耐力和抗性收益，带备用装备时也要检查附魔。'],
  ], '/guides/enchants', '查询附魔效果、适用部位与材料。'),
  attunements: guide('常用入场任务', [
    ['奥妮克希亚的巢穴', '团队入场需要龙火护符。联盟从燃烧平原摩根的哨岗开始，部落从荒芜之地卡加斯开始。'],
    ['联盟龙火护符路线', '从黑龙的威胁推进到黑石深渊营救温德索尔；完成暴风城后续后，去冬泉谷与哈尔琳交谈，再完成黑石塔上层的证物步骤。'],
    ['部落龙火护符路线', '从高图斯的命令取得线索，继续部落勇士和黑龙伪装任务，完成龙骨试炼及黑石塔上层证物交付。'],
    ['深穴', '深穴的秘密是团队剧情引导。进本前可先确认三个入口与团队集合位置。'],
    ['海加尔峰', '峰巅诸神可作为团队剧情指引。进军海加尔山途中可准备冬泉谷伪装。'],
    ['五人本钥匙', '组队前确认入口是否有钥匙或任务要求，并约好携带钥匙的队员。'],
  ], '/guides/attunements', '在站内查阅龙火护符的阵营路线和团本前置要点。'),
};

function numberInput(label, name, value, options = '') {
  return '<label>' + label + '<input class="resource-input" type="number" name="' + name + '" value="' + value + '" ' + options + ' required></label>';
}

function functionForm(tool, title, intro, inputs, action) {
  return `<section class="resource-section native-panel">
    <h2>${title}</h2>
    <p class="resource-description">${intro}</p>
    <form class="native-form" data-native-tool="${tool}">
      <div class="native-fields">${inputs}</div>
      <div class="native-actions">
        <button class="button button-primary" type="submit">${action}</button>
        <output data-native-result aria-live="polite"></output>
      </div>
    </form>
  </section>`;
}

export const nativeWidgetCredits = {
  auction: { sources: [{ name: 'AHledger · 拍卖报价', href: 'https://ahledger.com' }] },
  legacy: {
    note: '节点名称与显示结构经整理。',
    sources: [
      { name: 'Zephras · 传承数据', href: 'https://zephras.com/data/' },
      { name: 'CC BY 4.0', href: 'https://creativecommons.org/licenses/by/4.0/deed.zh-hans' },
    ],
  },
};

export const nativeWidgets = {
  'dps-sim': functionForm('dps', '固定循环输出模拟', '使用示例参数或填写自己的攻击间隔、命中率和暴击率，模拟固定循环的伤害分布。',
    numberInput('战斗时长（秒）', 'duration', 180, 'min="5" max="600"') +
    numberInput('普攻伤害', 'weapon', 260, 'min="0" max="10000000" step="any"') +
    numberInput('攻击间隔（秒）', 'swing', 2.5, 'min=".1" max="20" step="any"') +
    numberInput('技能伤害', 'skill', 460, 'min="0" max="10000000" step="any"') +
    numberInput('技能间隔（秒）', 'cooldown', 6, 'min=".1" max="120" step="any"') +
    numberInput('命中率（%）', 'hit', 92, 'min="0" max="100" step="any"') +
    numberInput('暴击率（%）', 'crit', 20, 'min="0" max="100" step="any"') +
    numberInput('暴击倍率', 'critMultiplier', 2, 'min="1" max="5" step="any"') +
    numberInput('伤害减免（%）', 'mitigation', 0, 'min="0" max="100" step="any"'), '模拟输出'),
  'stat-caps': functionForm('threshold', '属性差额计算', '用相同单位填写目标值、当前值和额外增益，查看需要补足的属性。',
    '<label>属性<select class="select" name="stat"><option>命中</option><option>精准</option><option>暴击</option><option>防御</option><option>其他属性</option></select></label>' +
    numberInput('目标值', 'target', 0, 'min="0" step="any"') +
    numberInput('当前值', 'current', 0, 'min="0" step="any"') +
    numberInput('额外增益', 'bonus', 0, 'min="0" step="any"'), '计算差额'),
  'rage-calculator': functionForm('rage', '怒气积累估算', '用实战观察到的平均单次怒气换算积累速度。可另计受击和技能带来的每秒怒气。',
    numberInput('当前怒气', 'current', 0, 'min="0" max="100" step="any"') +
    numberInput('目标怒气', 'target', 25, 'min="0" max="100" step="any"') +
    numberInput('每次攻击平均怒气', 'perHit', 5, 'min="0" step="any"') +
    numberInput('攻击间隔（秒）', 'interval', 2.5, 'min=".1" step="any"') +
    numberInput('其他来源每秒怒气', 'other', 0, 'min="0" step="any"'), '计算等待时间'),
  'name-generator': functionForm('names', '双名组合', '生成可复制的名字与称号候选。',
    '<label>风格<select class="select" name="theme"><option value="wind">风与星</option><option value="forest">林与野</option><option value="stone">石与火</option></select></label>', '生成候选'),
  auction: `<section class="resource-section native-panel">
    <h2>查询国服拍卖报价</h2>
    <p class="resource-description">从下方材料表找到物品 ID，选择市场后可查看最新上报的单价和最近 7 天的走势。</p>
    <form class="native-form" data-native-tool="market">
      <div class="native-fields">
        <label>市场 <select class="select" name="market"><option value="forever.normal.alliance.cn">普通 · 联盟</option><option value="forever.normal.horde.cn">普通 · 部落</option><option value="forever.pvp.alliance.cn">PvP · 联盟</option><option value="forever.pvp.horde.cn">PvP · 部落</option></select></label>
        <label>物品 ID <input class="resource-input" name="item" type="number" min="1" step="1" placeholder="如 2589" required></label>
      </div>
      <div class="native-actions"><button class="button button-primary" type="submit">查询报价</button><output data-native-result aria-live="polite"></output></div>
    </form>
    <div class="market-history" data-market-history hidden>
      <h3>最近 7 天价格</h3>
      <p class="resource-description" data-market-empty hidden>该市场暂无此物品的历史报价。</p>
      <div data-market-series hidden>
        <p class="market-legend"><span>最低单价</span><span>中位单价</span><small>金币 · 北京时间</small></p>
        <canvas width="720" height="204" data-market-chart aria-hidden="true"></canvas>
        <details>
          <summary>查看历史报价明细</summary>
          <div class="market-table-wrap">
            <table class="library-table">
              <thead><tr><th scope="col">时间（北京）</th><th scope="col">最低（金币）</th><th scope="col">中位（金币）</th></tr></thead>
              <tbody data-market-rows></tbody>
            </table>
          </div>
        </details>
      </div>
      <a class="market-credit" data-market-credit href="https://ahledger.com/" rel="nofollow">Prices from AHledger</a>
    </div>
  </section>`,
  'raid-planner': `<section class="resource-section native-panel" data-native-raid>
    <h2>团队名单</h2>
    <div class="raid-setup">
      <label>团队规模 <select class="select" data-raid-size><option>5</option><option>10</option><option selected>20</option><option>40</option></select></label>
      <button class="button" type="button" data-raid-add>添加成员</button>
      <output data-raid-summary aria-live="polite"></output>
    </div>
    <div data-raid-rows class="raid-rows"></div>
  </section>`,
  legacy: `<section class="resource-section native-panel" data-native-legacy>
    <h2>传承点数规划</h2>
    <p class="resource-status" data-legacy-status role="status">正在加载传承特长…</p>
    <div class="raid-setup" data-legacy-controls hidden>
      <label>可用点数 <input class="resource-input" data-legacy-budget type="number" min="0" step="1"></label>
      <button class="button" type="button" data-legacy-reset>重置</button>
    </div>
    <div class="legacy-trees" data-legacy-trees></div>
  </section>`,
};
