// 远征副本，超越副本，圣域副本获得吉纳数和消耗奥德能量（基础单倍版）
export const KinahOdSate = {
  // 远征副本
  expedition: [
    {
      stars: 7,
      name: "狂信乌努库库峡谷",
      difficulties: [
        {
          mode: "困难",
          energy: 60,
          kina: 480,
          boundKina: 0,
          total: 480,
        },
        {
          mode: "普通",
          energy: 60,
          kina: 420,
          boundKina: 0,
          total: 420,
        },
      ],
    },
    {
      stars: 6,
      name: "被蚕食的德乌斯研究基地",
      difficulties: [
        {
          mode: "困难",
          energy: 60,//单次的
          kina: 180,//双倍的
          boundKina: 180,
          total: 360,
        },
        {
          mode: "普通",
          energy: 60,
          kina: 100.5,
          boundKina: 100.5,
          total: 201,
        },
      ],
    },
    {
      stars: 6,
      name: "堕落守护者之城",
      difficulties: [
        {
          mode: "困难",
          energy: 60,
          kina: 180,
          boundKina: 180,
          total: 360,
        },
        {
          mode: "普通",
          energy: 60,
          kina: 100.5,
          boundKina: 100.5,
          total: 201,
        },
      ],
    },
    {
      stars: 5,
      name: "青息之岛",
      difficulties: [
        { mode: "默认", energy: 60, kina: 0, boundKina: 240, total: 240 },
      ],
    },
    // {
    //   stars: 5,
    //   name: "幻影回廊",
    //   difficulties: [
    //     {
    //       mode: "困难",
    //       energy: 40,
    //       kina: 201,
    //       boundKina: 0,
    //       total: 201,
    //     },
    //     {
    //       mode: "普通",
    //       energy: 40,
    //       kina: 162,
    //       boundKina: 0,
    //       total: 162,
    //     },
    //   ],
    // },
    {
      stars: 4,
      name: "无之摇篮",
      difficulties: [
        { mode: "默认", energy: 60, kina: 0, boundKina: 180, total: 180 },
      ],
    },
    // {
    //   stars: 4,
    //   name: "死亡德拉玛塔巢穴",
    //   difficulties: [
    //     {
    //       mode: "困难",
    //       energy: 40,
    //       kina: 0,
    //       boundKina: 162,
    //       total: 162,
    //     },
    //     {
    //       mode: "普通",
    //       energy: 40,
    //       kina: 0,
    //       boundKina: 120,
    //       total: 120,
    //     },
    //   ],
    // },
    // {
    //   stars: 3,
    //   name: "凶猛的角窟",
    //   difficulties: [
    //     {
    //       mode: "困难",
    //       energy: 40,
    //       kina: 0,
    //       boundKina: 102,
    //       total: 102,
    //     },
    //     {
    //       mode: "普通",
    //       energy: 40,
    //       kina: 0,
    //       boundKina: 102,
    //       total: 102,
    //     },
    //   ],
    // },
    {
      stars: 3,
      name: "火之神殿",
      difficulties: [
        { mode: "默认", energy: 60, kina: 0, boundKina: 153, total: 153 },
      ],
    },
    // {
    //   stars: 2,
    //   name: "巴克隆空中岛",
    //   difficulties: [
    //     {
    //       mode: "困难",
    //       energy: 40,
    //       kina: 0,
    //       boundKina: 102,
    //       total: 102,
    //     },
    //     { mode: "普通", energy: 40, kina: 0, boundKina: 102, total: 102 },
    //   ],
    // },
    {
      stars: 2,
      name: "乌努库库峡谷",
      difficulties: [
        { mode: "默认", energy: 60, kina: 0, boundKina: 120, total: 120 },
      ],
    },
    {
      stars: 1,
      name: "德拉乌伯尼尔",
      difficulties: [
        // {
        //   mode: "困难",
        //   energy: 40,
        //   kina: 0,
        //   boundKina: 102,
        //   total: 102,
        // },
        // { mode: "普通", energy: 40, kina: 0, boundKina: 102, total: 102 },
        { mode: "默认", energy: 60, kina: 0, boundKina: 90, total: 90 },
      ],
    },
    // {
    //   stars: 1,
    //   name: "克劳洞穴",
    //   difficulties: [
    //     {
    //       mode: "困难",
    //       energy: 40,
    //       kina: 0,
    //       boundKina: 102,
    //       total: 102,
    //     },
    //     { mode: "普通", energy: 40, kina: 0, boundKina: 102, total: 102 },
    //   ],
    // },
  ],

  // 超越副本
  surpass: [
    {
      stars: 7,
      name: "耶拉庫斯遺跡",
      difficulties: [
        // {
        //   mode: "阶段4",
        //   energy: 60,
        //   kina: 420,
        //   boundKina: 0,
        //   total: 420,
        // },
        {
          mode: "阶段3",
          energy: 80,
          kina: 1160,
          boundKina: 0,
          total: 1160,
        },
        {
          mode: "阶段2",
          energy: 80,
          kina: 1060,
          boundKina: 0,
          total: 1060,
        },
        {
          mode: "阶段1",
          energy: 80,
          kina: 960,
          boundKina: 0,
          total: 960,
        },
      ],
    },
    {
      stars: 6,
      name: "诺伊兰隐藏的遗产",
      difficulties: [
        // {
        //   mode: "阶段4",
        //   energy: 60,
        //   kina: 420,
        //   boundKina: 0,
        //   total: 420,
        // },
        {
          mode: "阶段3",
          energy: 60,
          kina: 210,
          boundKina: 210,
          total: 420,
        },
        {
          mode: "阶段2",
          energy: 60,
          kina: 180,
          boundKina: 180,
          total: 360,
        },
        {
          mode: "阶段1",
          energy: 60,
          kina: 150,
          boundKina: 150,
          total: 300,
        },
      ],
    },
    // {
    //   stars: 4,
    //   name: "深渊角窟",
    //   difficulties: [
    //     {
    //       mode: "阶段4",
    //       energy: 60,
    //       kina: 420,
    //       boundKina: 0,
    //       total: 420,
    //     },
    //     {
    //       mode: "阶段3",
    //       energy: 40,
    //       kina: 240,
    //       boundKina: 0,
    //       total: 240,
    //     },
    //     {
    //       mode: "阶段2",
    //       energy: 40,
    //       kina: 201,
    //       boundKina: 0,
    //       total: 201,
    //     },
    //     {
    //       mode: "阶段1",
    //       energy: 40,
    //       kina: 171,
    //       boundKina: 0,
    //       total: 171,
    //     },
    //   ],
    // },
    // {
    //   stars: 3,
    //   name: "绯红羁绊之镜",
    //   difficulties: [
    //     {
    //       mode: "阶段4",
    //       energy: 40,
    //       kina: 240,
    //       boundKina: 0,
    //       total: 240,
    //     },
    //     {
    //       mode: "阶段3",
    //       energy: 40,
    //       kina: 201,
    //       boundKina: 0,
    //       total: 201,
    //     },
    //     {
    //       mode: "阶段2",
    //       energy: 40,
    //       kina: 171,
    //       boundKina: 0,
    //       total: 171,
    //     },
    //     {
    //       mode: "阶段1",
    //       energy: 40,
    //       kina: 150,
    //       boundKina: 0,
    //       total: 150,
    //     },
    //   ],
    // },
    {
      stars: 5,
      name: "沉没的生命神殿",
      difficulties: [
        {
          mode: "阶段4",
          energy: 60,
          kina: 0,
          boundKina: 240,
          total: 240,
        },
        {
          mode: "阶段3",
          energy: 60,
          kina: 0,
          boundKina: 180,
          total: 180,
        },
        {
          mode: "阶段2",
          energy: 60,
          kina: 0,
          boundKina: 120,
          total: 120,
        },
        {
          mode: "阶段1",
          energy: 60,
          kina: 0,
          boundKina: 80,
          total: 80,
        },
      ],
    },
    // {
    //   stars: 1,
    //   name: "破碎的雅尔卡尼斯",
    //   difficulties: [
    //     {
    //       mode: "阶段4",
    //       energy: 40,
    //       kina: 0,
    //       boundKina: 114,
    //       total: 114,
    //     },
    //     {
    //       mode: "阶段3",
    //       energy: 40,
    //       kina: 0,
    //       boundKina: 90,
    //       total: 90,
    //     },
    //     {
    //       mode: "阶段2",
    //       energy: 40,
    //       kina: 0,
    //       boundKina: 72,
    //       total: 72,
    //     },
    //     {
    //       mode: "阶段1",
    //       energy: 40,
    //       kina: 0,
    //       boundKina: 60,
    //       total: 60,
    //     },
    //   ],
    // },
    // {
    //   stars: 1,
    //   name: "德乌斯研究基地",
    //   difficulties: [
    //     {
    //       mode: "阶段4",
    //       energy: 40,
    //       kina: 0,
    //       boundKina: 114,
    //       total: 114,
    //     },
    //     {
    //       mode: "阶段3",
    //       energy: 40,
    //       kina: 0,
    //       boundKina: 90,
    //       total: 90,
    //     },
    //     {
    //       mode: "阶段2",
    //       energy: 40,
    //       kina: 0,
    //       boundKina: 72,
    //       total: 72,
    //     },
    //     {
    //       mode: "阶段1",
    //       energy: 40,
    //       kina: 0,
    //       boundKina: 60,
    //       total: 60,
    //     },
    //   ],
    // },
  ],

  // 圣域
  sanctuary: [
    {
      stars: 5,
      name: "深渊重铸: 卢德菜",
      key: "s1",
      difficulties: [
        {
          mode: "默认",
          energy: 80,
          kina: 0,
          boundKina: 400,
          total: 400,
        },
      ],
    },
    {
      stars: 5,
      name: "侵蚀净化所",
      key: "s2",
      difficulties: [
        {
          mode: "默认",
          energy: 80,
          kina: 0,
          boundKina: 800,
          total: 800,
        },
      ],
    },
    {
      stars: 5,
      name: "穆斯费尔圣杯",
      key: "s3",
      difficulties: [
        {
          mode: "困难",
          energy: 80,
          kina: 1200,
          boundKina: 0,
          total: 1200,
        },
        {
          mode: "普通",
          energy: 80,
          kina: 1000,
          boundKina: 0,
          total: 1000,
        },
          {
          mode: "简单",
          energy: 80,
          kina: 1000,
          boundKina: 0,
          total: 1000,
        },
      ],
    },
    {
      stars: 5,
      name: "悲叹雪原",
      key: "s4",
      difficulties: [
        {
          mode: "困难",
          energy: 80,
          kina: 1600,
          boundKina: 0,
          total: 1600,
        },
        {
          mode: "普通",
          energy: 80,
          kina: 1400,
          boundKina: 0,
          total: 1400,
        },
        {
          mode: "简单",
          energy: 80,
          kina: 1000,
          boundKina: 0,
          total: 1000,
        },
      ],
    },
  ],
};

// ==========================================================================
// 国际服（Steam / 全球服）副本配置
// 与台服/韩服（上面 KinahOdSate）的差异：
//   1. 只有 1-3 星副本：远征仅 1-3 星，超越仅 1 星，且没有圣域副本
//   2. 消耗奥德能量不同：单倍 40，双倍 80（这里只配「单倍」，双倍由计算逻辑 ×2 得出）
// 若国际服后续开放新副本，直接往下面的数组里补充即可（格式与 KinahOdSate 完全一致）
// ==========================================================================
export const KinahOdSateGlobal = {
  // 远征副本（仅 1-3 星，单倍 40 奥德）
  expedition: [
    {
      stars: 3,
      name: "火之神殿",
      difficulties: [
        { mode: "默认", energy: 40, kina: 0, boundKina: 153, total: 153 },
      ],
    },
    {
      stars: 2,
      name: "乌努库库峡谷",
      difficulties: [
        { mode: "默认", energy: 40, kina: 0, boundKina: 120, total: 120 },
      ],
    },
    {
      stars: 1,
      name: "德拉乌伯尼尔",
      difficulties: [
        { mode: "默认", energy: 40, kina: 0, boundKina: 90, total: 90 },
      ],
    },
  ],

  // 超越副本（仅 1 星，单倍 40 奥德）
  surpass: [
    {
      stars: 1,
      name: "破碎的雅尔卡尼斯",
      difficulties: [
        {
          mode: "阶段4",
          energy: 40,
          kina: 0,
          boundKina: 114,
          total: 114,
        },
        {
          mode: "阶段3",
          energy: 40,
          kina: 0,
          boundKina: 90,
          total: 90,
        },
        {
          mode: "阶段2",
          energy: 40,
          kina: 0,
          boundKina: 72,
          total: 72,
        },
        {
          mode: "阶段1",
          energy: 40,
          kina: 0,
          boundKina: 60,
          total: 60,
        },
      ],
    },
    // 国际服若也开放该 1 星超越本，取消注释即可
    // {
    //   stars: 1,
    //   name: "德乌斯研究基地",
    //   difficulties: [
    //     { mode: "阶段4", energy: 40, kina: 0, boundKina: 114, total: 114 },
    //     { mode: "阶段3", energy: 40, kina: 0, boundKina: 90, total: 90 },
    //     { mode: "阶段2", energy: 40, kina: 0, boundKina: 72, total: 72 },
    //     { mode: "阶段1", energy: 40, kina: 0, boundKina: 60, total: 60 },
    //   ],
    // },
  ],

  // 国际服暂无圣域副本（保留空数组，UI 会自动隐藏「圣域」页签）
  sanctuary: [   {
      stars: 5,
      name: "深渊重铸: 卢德菜",
      key: "s1",
      difficulties: [
        {
          mode: "默认",
          energy: 80,
          kina: 400,
          boundKina: 0,
          total: 400,
        },
      ],
    },],
};

// 区域 -> 副本配置映射：台服(tw)、韩服(kr) 共用一套；国际服(global) 独立一套
export const dungeonStateByRegion = {
  tw: KinahOdSate,
  kr: KinahOdSate,
  global: KinahOdSateGlobal,
};

/**
 * 根据角色区域（'tw' | 'kr' | 'global'）获取对应的副本配置
 * 传入未知区域时回退到台服/韩服通用配置，保持历史行为
 */
export const getKinahOdSate = (region) => {
  return dungeonStateByRegion[region] || KinahOdSate;
};

/** 根据角色区域 + 副本大类（expedition/surpass/sanctuary）获取副本列表 */
export const getDungeonListByRegion = (region, dungeonType) => {
  return getKinahOdSate(region)?.[dungeonType] || [];
};

// 副本挑战次数与吉纳获取规则
// 新规则：收益率恒为 100%，超过阈值后收益不衰减，但基纳全部转为“绑定吉纳”（allBound 标记）
export const dungeonDecayRules = {
  // 征服/远征副本阶梯（阈值 62 次）
  expedition: [
    { maxCount: 61, rate: 1.0, label: "0-62次 (基纳获得量 100%)" },
    // { maxCount: 105, rate: 0.8, label: "85-105次 (基纳获得量 80%)" },
    // { maxCount: 126, rate: 0.6, label: "106-126次 (基纳获得量 60%)" },
    // { maxCount: 147, rate: 0.4, label: "127-147次 (基纳获得量 40%)" },
    // { maxCount: Infinity, rate: 0.2, label: "148次以上 (基纳获得量 20%)" },
    {
      maxCount: Infinity,
      rate: 1.0,
      allBound: true, // 超过阈值后：非绑定基纳全部转为绑定吉纳
      label: "62次以上 (基纳获得量 100%获得绑定吉纳)",
    },
  ],
  // 超越副本阶梯（阈值 14 次）
  surpass: [
    { maxCount: 13, rate: 1.0, label: "0-14次 (基纳获得量 100%)" },
    // { maxCount: 70, rate: 0.8, label: "57-70次 (基纳获得量 80%)" },
    // { maxCount: 84, rate: 0.6, label: "71-84次 (基纳获得量 60%)" },
    // { maxCount: 98, rate: 0.4, label: "85-98次 (基纳获得量 40%)" },
    // { maxCount: Infinity, rate: 0.2, label: "99次以上 (基纳获得量 20%)" },
    {
      maxCount: Infinity,
      rate: 1.0,
      allBound: true, // 超过阈值后：非绑定基纳全部转为绑定吉纳
      label: "14次以上 (基纳获得量 100%获得绑定吉纳)",
    },
  ],
  // 圣域默认不衰减 (100%)
  sanctuary: [{ maxCount: Infinity, rate: 1.0, label: "无衰减 (基纳获得量 100%)" }],
};


// 职业字典数组对象（带繁体对照）
export const characterClasses = [
  { id: 1, name: "剑星", twName: "劍星" },
  { id: 2, name: "守护星", twName: "守護星" },
  { id: 3, name: "拳星", twName: "拳星" },
  { id: 4, name: "护法星", twName: "護法星" },
  { id: 5, name: "弓星", twName: "弓星" },
  { id: 6, name: "魔道星", twName: "魔道星" },
  { id: 7, name: "精灵星", twName: "精靈星" },
  { id: 8, name: "治愈星", twName: "治癒星" },
  { id: 8, name: "杀星", twName: "殺星" },
];
// 简繁互转映射表（如果以后职业增多，也可以引入成熟的库如 'china-conversion'，目前只有7个职业直接写映射最省事高效）
export const twToScMap = {
  "劍星": "剑星",
  "守護星": "守护星",
  "拳星": "拳星",
  "護法星": "护法星",
  "弓星": "弓星",
  "魔道星": "魔道星",
  "精靈星": "精灵星",
  "治癒星": "治愈星",
  "殺星": "杀星",
};

export const scToTwMap = {
  "剑星": "劍星",
  "守护星": "守護星",
  "拳星": "拳星",
  "护法星": "護法星",
  "弓星": "弓星",
  "魔道星": "魔道星",
  "精灵星": "精靈星",
  "治愈星": "治癒星",
  "杀星": "殺星",
};

/**
 * 日志日期解析函数：兼容标准 ISO 格式、日期字符串以及带有中文“下午/上午”的自定义格式
 */
/**
 * 极其稳妥的日志时间戳获取方法（优先使用标准的 log.date，如 "2026-08-06"）
 */
export const parseLogTimestamp = (log) => {
  if (!log) return 0;

  // 优先用标准的 date 字段 (YYYY-MM-DD)，它是万无一失的标准格式
  if (log.date) {
    const time = new Date(log.date).getTime();
    if (!isNaN(time)) return time;
  }

  // 如果没有 date，再尝试解析 createdAt
  if (log.createdAt) {
    // 简单粗暴：把中文“下午/上午”及斜杠转换掉，或者直接靠标准解析
    const cleanStr = log.createdAt.replace(/下午|上午/g, '').trim();
    const time = new Date(cleanStr).getTime();
    if (!isNaN(time)) return time;
  }

  return 0;
};


export const defGameData = {
  characters: [],
  accounts: [],
  groups: [
    {
      id: 1,
      name: "分组1",
      sort: 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      runs: 0,
      transcendRuns: 0,
      runLogs: [],
    },
    {
      id: 2,
      name: "分组2",
      sort: 2,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      runs: 0,
      transcendRuns: 0,
      runLogs: [],
    },
    {
      id: 3,
      name: "分组3",
      sort: 3,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      runs: 0,
      transcendRuns: 0,
      runLogs: [],
    },
    {
      id: 4,
      name: "分组4",
      sort: 4,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      runs: 0,
      transcendRuns: 0,
      runLogs: [],
    },
    {
      id: 5,
      name: "分组5",
      sort: 5,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      runs: 0,
      transcendRuns: 0,
      runLogs: [],
    },
  ],
  groupCount: 5,
  autoRefreshEnabled: true,
  teams: [],
  accountSharedData: {},
  version: "1.0.0",
  dataType: "complete",
  characterCount: 0,
  exportDate: Date.now(),
};


// 一键本地部署安装包下载地址（文件放在 public/locdw/ 目录下，部署后直接以 /locdw/xxx 路径访问）
export const localDeployPackage = {
  url: "/locdw/bbbs.zip",
  fileName: "bbbs.zip",
};

// 公告内容数组对象
export const updateLogs = ref([
  {
    tag: "重要",
    tagClass:
      "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200/50 dark:border-amber-800/50",
    title: "由于我已经退坑了，所以有提的更改请详细说明一下，谢谢",
    desc:
      "例如添加了副本，你要告诉我消耗多少奥德获取多少吉纳和绑定吉纳。虽然我退坑了只要有人提bug我一定会改！！！！",
      
  },
  // {
  //   tag: "新更新",
  //   tagClass:
  //     "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/50",
  //   title: "同步近期游戏更改，感谢b友【zoieder】提供的游戏信息数据支持。",
  //   desc:
  //     "",
  // },
  //   {
  //   tag: "新功能",
  //   tagClass:
  //     "bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 border border-sky-200/50 dark:border-sky-800/50",
  //   title: "双击圣域支持修改",
  //   desc:
  //     "新增会员到期提示",
  // },
  //   {
  //   tag: "新更新",
  //   tagClass:
  //     "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/50",
  //   title: "20261009",
  //   desc:
  //     "消耗奥德添加按钮，关闭和保留功能",
  // },
  //     {
  //     tag: "新功能",
  //     tagClass:
  //       "bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 border border-sky-200/50 dark:border-sky-800/50",
  //     title: "双击圣域支持修改",
  //     desc:
  //       "优化了圣域手动修改功能。",
  //   },
  // {
  //   tag: "新更新20260922",
  //   tagClass:
  //     "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/50",
  //   title: "添加表格模式",
  //   desc:
  //     "角色卡片显示中添加表格显示。",
  // },
  //   {
  //     tag: "新功能",
  //     tagClass:
  //       "bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 border border-sky-200/50 dark:border-sky-800/50",
  //     title: "全新滑动 3 小时能量恢复系统",
  //     desc:
  //       "优化了游戏数据状态中的能量恢复逻辑，采用更平滑的滑动窗口计算方式，保证多端切换与长期挂机时的精准同步。",
  //   },
  // {
  //   tag: "体验",
  //   tagClass:
  //     "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/50",
  //   title: "UI 界面与全局弹窗优化",
  //   desc: "重构了全局通知弹窗与顶部导航横幅，视觉更通透，操作更流畅，完美支持深色模式。",
  // },
]);
