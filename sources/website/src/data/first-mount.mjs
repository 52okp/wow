export const firstMountGuideUrl = '/quests/first-mount/';
export const firstMountGuideTitle = '40 级免费坐骑任务攻略';
export const firstMountIconId = 2411;

export const firstMountFactions = [
  {
    id: 'alliance',
    title: '联盟',
    routes: [
      {
        race: '人类', mount: '马', area: '艾尔文森林 · 东谷伐木场',
        trainer: { id: 4732, name: '兰达尔·亨特', point: '84.2, 65.0', quest: 97170 },
        vendor: { id: 384, name: '凯蒂·亨特', point: '84.0, 65.4', quest: 97045 },
      },
      {
        race: '矮人', mount: '山羊', area: '丹莫罗 · 古博拉采掘场附近',
        trainer: { id: 4772, name: '奥萨姆·铁角', point: '63.8, 50.2', quest: 97018 },
        vendor: { id: 1261, name: '维隆·冻石', point: '63.6, 50.6', quest: 97017 },
      },
      {
        race: '暗夜精灵', mount: '刃豹', area: '达纳苏斯',
        trainer: { id: 4753, name: '贾萨姆', point: '38.6, 16.0', quest: 97074 },
        vendor: { id: 4730, name: '莱兰奈', point: '38.6, 15.6', quest: 95511 },
      },
      {
        race: '侏儒', mount: '机械陆行鸟', area: '丹莫罗 · 卡拉诺斯',
        trainer: { id: 7954, name: '宾吉·羽哨', point: '49.2, 48.0', quest: 97188 },
        vendor: { id: 7955, name: '米利·羽哨', point: '49.2, 48.0', quest: 97046 },
      },
    ],
  },
  {
    id: 'horde',
    title: '部落',
    routes: [
      {
        race: '兽人', mount: '狼', area: '奥格瑞玛 · 荣誉谷',
        trainer: { id: 4752, name: '基尔达', point: '69.2, 13.2', quest: 97194 },
        vendor: { id: 3362, name: '奥古纳罗', point: '69.4, 12.4', quest: 96994 },
      },
      {
        race: '亡灵', mount: '骸骨马', area: '提瑞斯法林地 · 布瑞尔',
        trainer: { id: 4773, name: '维尔玛·瓦纳姆', point: '60.0, 52.6', quest: 97203 },
        vendor: { id: 4731, name: '撒迦利亚·普斯特', point: '59.8, 52.6', quest: 96997 },
      },
      {
        race: '牛头人', mount: '科多兽', area: '莫高雷 · 血蹄村',
        trainer: { id: 3690, name: '卡尔·雷歌', point: '46.8, 61.8', quest: 97204 },
        vendor: { id: 3685, name: '哈布·爪蹄', point: '46.6, 62.0', quest: 96982 },
      },
      {
        race: '巨魔', mount: '迅猛龙', area: '杜隆塔尔 · 森金村',
        trainer: { id: 7953, name: '克萨尔迪', point: '55.2, 75.6', quest: 97200 },
        vendor: { id: 7952, name: '祖尼尔', point: '55.2, 75.6', quest: 96989 },
      },
    ],
  },
];
