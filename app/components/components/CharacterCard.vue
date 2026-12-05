<script setup>
import { computed } from "vue";
import { dungeonDecayRules, parseLogTimestamp } from "../config/userAdmin";
import cloneDeep from "lodash/cloneDeep";
import { calcPremiumRemainingDays } from "@/utils/index.ts";
import { getCharRegion } from "@/utils/serverRegion";

// ==================== 角色来源（区服）标识 ====================
// 台服 / 韩服 / 国际服 / 自定义：卡片背景、边框与徽标均按来源区分
const charSourceMap = {
  tw: {
    label: "台服",
    dot: "bg-[#45a6d5]",
    badge:
      "bg-[#45a6d5]/10 text-[#3b95c0] border-[#45a6d5]/25 dark:bg-[#45a6d5]/20 dark:text-[#8ecdea] dark:border-[#45a6d5]/30",
    card:
      "border-l-4 border-l-[#45a6d5] border-[#45a6d5]/30 bg-gradient-to-br from-[#45a6d5]/10 via-white to-white dark:from-[#45a6d5]/20 dark:via-slate-900 dark:to-slate-900 dark:border-[#45a6d5]/30",
  },
  kr: {
    label: "韩服",
    dot: "bg-rose-500",
    badge:
      "bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/70",
    card:
      "border-l-4 border-l-rose-400 dark:border-l-rose-500 border-rose-200/80 bg-gradient-to-br from-rose-50/80 via-white to-white dark:from-rose-950/30 dark:via-slate-900 dark:to-slate-900 dark:border-rose-900/60",
  },
  global: {
    label: "国际服",
    dot: "bg-emerald-500",
    badge:
      "bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900/70",
    card:
      "border-l-4 border-l-emerald-400 dark:border-l-emerald-500 border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 via-white to-white dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900 dark:border-emerald-900/60",
  },
  custom: {
    label: "自定义",
    dot: "bg-slate-400 dark:bg-slate-300",
    badge:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700",
    card:
      "border-l-4 border-l-slate-300 dark:border-l-slate-400 border-slate-300/80 bg-gradient-to-br from-slate-100/80 via-white to-white dark:from-slate-800/60 dark:via-slate-900 dark:to-slate-900 dark:border-slate-700/80",
  },
};

// 判断角色来源：手动添加（自定义角色）优先，其余按 serverId / region 推导
const getCharSource = (char) => {
  if (!char) return charSourceMap.tw;

  const isCustom =
    char.isCustom === true ||
    char.source === "custom" ||
    char.region === "custom" ||
    !char.characterId ||
    typeof char.characterId !== "string";

  if (isCustom) return charSourceMap.custom;

  return charSourceMap[getCharRegion(char)] || charSourceMap.tw;
};

// 头像地址兼容：官方接口返回的是相对路径（如 images?gameServerKey=...），需要补全图床域名
const getProfileImageUrl = (char) => {
  const url = char?.profileImage;
  if (!url) return "";
  if (/^(https?:)?\/\//i.test(url) || url.startsWith("data:") || url.startsWith("blob:")) {
    return url;
  }
  return `https://profileimg.plaync.com/${url.replace(/^\/+/, "")}`;
};

// 1. 定义 Props
const props = defineProps({
  // 完整数据
  gameData: {
    type: Object,
    default: () => {},
  },
  // 数据的配置
  gameDataOptions: {
    type: Object,
    default: () => {},
  },
  // 角色列表数据
  characters: {
    type: Array,
    default: () => [],
  },
  // 当前分组数据
  getGroup: {
    type: Function,
    default: () => {},
  },
  // 戦斗力格式化方法
  formatCombatPower: {
    type: Function,
    default: (val) => val || 0,
  },
  // ⚙️ 核心配置对象
  config: {
    type: Object,
    default: () => ({
      columns: 3, // 列数: 1, 2, 3, 4
      mode: "default", // 显示模式: "simple"(简单模式) | "default"(列表/标准模式) | "custom"(自定义模式)
      customFields: {
        // 自定义模式下控制显隐的开关
        showCombatPower: true, // 是否显示装等/战力
        showDungeons: true, // 是否显示副本进度 (远征/超越)
        showDungeonsKina: true, // 是否显示副本吉纳
        showEnergy: true, // 是否显示奥德能量
        showTasks: true, // 是否显示任务状态按钮
        showNotes: true, // 是否显示备注框
        showDailyRuns: true, // 是否显示每日运行次数
        showMinigameCount: true, // 是否显示小游戏次数
        showDimensionalCount: true, // 是否显示维度次数
        showBattlefield: true, // 是否显示战场次数
        showAwakening: true, // 是否显示觉醒次数
        showNightmareCount: true, // 是否显示噩梦次数
        showCloister: true, // 是否显示深渊回廊次数
        showTrial: true, // 是否显示试炼次数
      },
      energy: {
        baseColor: "#78afd0",
        storedColor: "#F1F3F4",
        limitStored: true,
      },
      sort: {
        energySort: "", //asc:升序,desc:降序
      },
    }),
  },
});

// 表格模式下相关配置
const currentModeTableConfig = reactive({
  energySort: "asc", //asc:升序,desc:降序
});

const charactersTable = computed(() => {
  let newCharacters = cloneDeep(props.characters);
  // 小队过滤
  if (props?.gameDataOptions?.activeTeamFilter) {
    newCharacters = newCharacters.filter((f) => {
      return f.teamId?.includes(props?.gameDataOptions?.activeTeamFilter);
    });
  }

  if (currentModeTableConfig.energySort === null) {
    return newCharacters;
  }
  return newCharacters.sort((a, b) => {
    if (currentModeTableConfig.energySort === "asc") {
      return a.energy - b.energy;
    } else {
      return b.energy - a.energy;
    }
  });
});

const charactersDefault = computed(() => {
  let newCharacters = cloneDeep(props.characters);
  // 小队过滤
  if (props?.gameDataOptions?.activeTeamFilter) {
    newCharacters = newCharacters.filter((f) => {
      return f.teamId?.includes(props?.gameDataOptions?.activeTeamFilter);
    });
  }
  if (props.config?.sort?.energySort == "asc") {
    return newCharacters.sort((a, b) => {
      if (props.config?.sort?.energySort === "asc") {
        return a.energy - b.energy;
      } else {
        return b.energy - a.energy;
      }
    });
  }

  return newCharacters;
});

// 定义 Emits（向父组件抛出所有交互事件）
const emit = defineEmits([
  "click-gameplay",
  "toggle-lock",
  "toggle-refresh",
  "toggle-task",
  "text-change",
  "delete",
  "task-click",
]);

// 3. 动态计算网格列数样式 (Tailwind 适配)
const gridColsClass = computed(() => {
  const cols = props.config?.columns || 3;
  switch (cols) {
    case 1:
      return "grid-cols-1";
    case 2:
      return "grid-cols-1 md:grid-cols-2";
    case 4:
      return "grid-cols-1 md:grid-cols-2 lg:grid-cols-4";
    case 5:
      return "grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5";
    case 3:
    default:
      return "grid-cols-1 md:grid-cols-2 lg:grid-cols-3";
  }
});
// 整体调大尺寸后的挂签样式类
const gameplayBadgeClass = computed(() => {
  const cols = Number(props.config?.columns) || 3;

  if (cols <= 2) {
    // 2列及以下：特大号！大幅加宽、加高，极具视觉冲击力与分量感
    return "px-6 py-2.5 text-sm gap-2";
  } else if (cols === 3) {
    // 3列：标准适中偏大
    return "px-5 py-2 text-[13px] gap-1.5";
  } else if (cols === 4) {
    // 4列：适中偏紧凑
    return "px-4 py-1.5 text-[11px] gap-1.5";
  } else {
    // 5列及以上：紧凑微型
    return "px-3 py-1 text-[10px] gap-1";
  }
});

// 对应各列数的图标大小（完美匹配 2/3/4/5 列的四档划分）
const gameplayIconClass = computed(() => {
  const cols = Number(props.config?.columns) || 3;

  if (cols <= 2) {
    return "w-5 h-5"; // 2列及以下：大图标
  } else if (cols === 3) {
    return "w-4 h-4"; // 3列：适中偏大
  } else if (cols === 4) {
    return "w-3.5 h-3.5"; // 4列：紧凑适中
  } else {
    return "w-3 h-3"; // 5列及以上：微型图标
  }
});
// 计算几天前的通用方法
const getDaysAgoText = (timestamp) => {
  if (!timestamp) {
    return "";
  }

  const now = Date.now();
  const diffTime = now - Number(timestamp);

  if (diffTime < 0) {
    return "刚刚";
  }

  const days = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  if (days === 0) {
    return "今天";
  }

  return `${days}天前`;
};
//  当前模式判断辅助
const currentMode = computed(() => props.config?.mode || "default");
const fields = computed(() => props.config?.customFields || {});

//================ 远征副本剩余卡片 开始================
//计算指定组内的总通关次数
const getGroupTotalRuns = (groupId, charactersList, type) => {
  if (!charactersList) return 0;
  const groupChars = charactersList.filter((c) => c.group === groupId);
  return groupChars.reduce((sum, c) => {
    if (type === "expedition") return sum + (c.runs || 0);
    if (type === "surpass") return sum + (c.transcendRuns || 0);
    return sum;
  }, 0);
};

/**
 * 根据组ID和类型（远征/超越），直接从 groups 数据中获取当前组的总次数与收益率文案
 * @param {number} groupId 角色所属的分组ID (char.group)
 * @param {string} type 'expedition' (远征) 或 'surpass' (超越)
 */
const getGroupDecayInfo = (groupId, type) => {
  const groupsList = props.gameData?.groups;

  if (!groupsList || !Array.isArray(groupsList)) {
    return "已刷 0次，基纳获得量 100%";
  }

  const group = groupsList.find((g) => g.id === groupId);
  if (!group) {
    return "已刷 0次，基纳获得量 100%";
  }

  // 严格区分类型：远征取 group.runs，超越取 group.transcendRuns
  const totalRuns = type === "expedition" ? group.runs || 0 : group.transcendRuns || 0;

  const rules = dungeonDecayRules[type] || [];

  let rateLabel = "基纳获得量 100%";
  for (const rule of rules) {
    if (totalRuns <= rule.maxCount) {
      rateLabel = rule.label;
      break;
    }
  }

  return `已刷 ${totalRuns}次，${rateLabel}`;
};

/**
 * 获取角色今天某个类型的副本已刷次数（通过 runLogs 累加计算）
 * @param {Object} char 角色对象
 * @param {string} type 'expedition' 或 'surpass'
 */
const getTodayRunCount = (char, type) => {
  if (!char.runLogs || !Array.isArray(char.runLogs)) return 0;

  // 获取当前日期的标准字符串 (格式: YYYY-MM-DD)
  const todayStr = new Date().toISOString().split("T")[0];

  // 筛选出今天且类型匹配的日志，累加 count
  return char.runLogs
    .filter((log) => log.date === todayStr && log.type === type)
    .reduce((sum, log) => sum + (log.count || 0), 0);
};

/**
 * 获取角色本周某个类型的副本已刷次数（周期：周三凌晨 05:00 ~ 下周三凌晨 05:00）
 * @param {Object} char 角色对象
 * @param {string} type 副本类型（如 'expedition', 'surpass', 'sanctuary' 等）
 */
const getThisWeekRunCount = (char, type) => {
  if (!char.runLogs || !Array.isArray(char.runLogs)) return 0;

  const now = new Date();

  // 1. 计算当前时间属于本周的哪个“周三 05:00”锚点
  const shiftedNow = new Date(now.getTime() - 5 * 60 * 60 * 1000);
  const dayOfWeek = shiftedNow.getDay(); // 0 是周日, 3 是周三

  let diffToWednesday = dayOfWeek - 3;
  if (diffToWednesday < 0) {
    diffToWednesday += 7;
  }

  // 2. 算出本周周三的 05:00:00 准确时间戳
  const currentWeekWednesday = new Date(shiftedNow);
  currentWeekWednesday.setDate(shiftedNow.getDate() - diffToWednesday);
  currentWeekWednesday.setHours(5, 0, 0, 0);

  const startTime = currentWeekWednesday.getTime();

  // 3. 下周三的 05:00:00 准确时间戳 (开始时间 + 7 天)
  const endTime = startTime + 7 * 24 * 60 * 60 * 1000;

  // 4. 筛选出日志时间在 [本周三 05:00 ~ 下周三 05:00) 之间且类型匹配的记录，累加 count
  return char.runLogs
    .filter((log) => {
      const logTimestamp = parseLogTimestamp(log);
      if (!logTimestamp) return false;

      return log.type === type && logTimestamp >= startTime && logTimestamp < endTime;
    })
    .reduce((sum, log) => sum + (log.count || 0), 0);
};

/**
 * 计算今日获取的吉纳（区分绑金与非绑）
 * @param {Array} runLogs 运行日志数组
 */
const getTodayKinaStats = (runLogs) => {
  if (!Array.isArray(runLogs)) return { unbound: 0, bound: 0 };

  // 获取当前日期的标准字符串格式 (例如 "2026-08-07")
  const todayStr = new Date().toISOString().split("T")[0];

  let unboundTotal = 0;
  let boundTotal = 0;

  runLogs.forEach((log) => {
    // 匹配日期为今天的记录
    if (log.date === todayStr) {
      unboundTotal += Number(log.kinaGain || 0);
      boundTotal += Number(log.boundKinaGain || 0);
    }
  });

  return {
    unbound: unboundTotal,
    bound: boundTotal,
  };
};
/**
 * 计算本周获取的吉纳（区分绑金与非绑）
 * 周期：从本周三凌晨 5:00 开始，到下周三凌晨 5:00 结束
 * @param {Array} runLogs 运行日志数组
 */
const getThisWeekKinaStats = (runLogs) => {
  if (!Array.isArray(runLogs)) return { unbound: 0, bound: 0 };

  // 1. 获取当前周三 5点 的时间戳（作为周期起点）
  const getWednesday5amTimestamp = (date = new Date()) => {
    const d = new Date(date);
    const day = d.getDay();
    const hour = d.getHours();
    let diffDays = day - 3; // 星期三是 3
    if (diffDays < 0 || (diffDays === 0 && hour < 5)) {
      diffDays += 7;
    }
    d.setDate(d.getDate() - diffDays);
    d.setHours(5, 0, 0, 0);
    return d.getTime();
  };

  const now = Date.now();
  const weekStart = getWednesday5amTimestamp(new Date(now));
  const weekEnd = weekStart + 7 * 24 * 3600 * 1000; // 下周三 5点（7天后的毫秒数）

  let unboundTotal = 0;
  let boundTotal = 0;

  runLogs.forEach((log) => {
    // 兼容日志里存的是数字时间戳、日期字符串或 Date 对象
    let logTime = 0;
    if (typeof log.date === "number") {
      logTime = log.date;
    } else if (typeof log.date === "string" || log.date instanceof Date) {
      logTime = new Date(log.date).getTime();
    } else if (log.timestamp) {
      logTime = log.timestamp;
    }

    // 判断日志时间是否落在 [本周三5点, 下周三5点) 这个区间内
    if (logTime >= weekStart && logTime < weekEnd) {
      unboundTotal += Number(log.kinaGain || 0);
      boundTotal += Number(log.boundKinaGain || 0);
    }
  });

  return {
    unbound: unboundTotal,
    bound: boundTotal,
  };
};
//  计算当前角色奥德能刷多少次 (基于基础能量 + 存储能量)
const calcRunsByEnergy = (char, type) => {
  const totalEnergy = (char.energy || 0) + (char.storedEnergy || 0);
  const baseCost = 40; // 单次基准消耗
  return Math.floor(totalEnergy / baseCost);
};
/**
 * 获取圣域指定 Boss 的当前状态（已刷次数与上限）
 * @param {Object} char 角色对象
 * @param {string} bossKey 圣域 Boss 的 key (例如 's1', 's2', 's3')
 */
const getSanctuaryStatus = (char, bossKey) => {
  // 1. 获取最大上限（默认给 1）
  const maxLimit = char.sanctuary?.[bossKey] || 1;
  // 2. 获取已消耗次数（默认 0）
  const usedCount = char.sanctuaryRuns?.[bossKey] || 0;

  // 3. 计算剩余可刷次数（确保不小于 0）
  const remaining = Math.max(0, maxLimit - usedCount);

  return {
    maxLimit,
    usedCount,
    remaining,
  };
};
//================ 远征副本剩余卡片 结束 =====================');
//================ 周常/日常 开始================
/**
 * 获取当前角色所在组的共享玩法数据（因为同组共享、同加同减，只需获取组内任一角色的数据即可）
 * @param {number} groupId 角色所属的分组 ID
 * @param {string} metricKey 字段名 ('dailyRuns', 'minigameCount', 'dimensionalCount' 等)
 * @param {string} storedKey 存储字段名 ('storedDailyRuns', 'storedMinigameCount', 'storedDimensionalCount' 等)
 * @param {number} maxLimit 最大上限 (默认 14)
 */
const getGroupSharedTaskData = (groupId, metricKey, storedKey, maxLimit = 14) => {
  const defaultResult = { current: 0, stored: 0, max: maxLimit };
  // 获取当前组的所有角色
  const groupTarget = props?.gameData?.groups?.find((f) => f.id === groupId);

  if (!groupTarget) {
    return defaultResult;
  }

  return {
    current: Number(groupTarget[metricKey]) || 0,
    stored: Number(groupTarget[storedKey]) || 0,
    max: maxLimit,
    total: Number(groupTarget?.[metricKey] || 0) + Number(groupTarget?.[storedKey] || 0),
  };
};
/**
 * 获取当前角色的玩法数据（因为同组共享、同加同减，只需获取组内任一角色的数据即可）
 * @param {number} groupId 角色所属的分组 ID
 * @param {string} metricKey 字段名 ('dailyRuns', 'minigameCount', 'dimensionalCount' 等)
 * @param {string} storedKey 存储字段名 ('storedDailyRuns', 'storedMinigameCount', 'storedDimensionalCount' 等)
 * @param {number} maxLimit 最大上限 (默认 14)
 */
const getCharacterSharedTaskData = (char, metricKey, storedKey, maxLimit = 14) => {
  const defaultResult = { current: 0, stored: 0, max: maxLimit };
  // 获取当前角色
  const charTarget = props?.gameData?.characters?.find((f) => f.id === char.id);

  if (!charTarget) {
    return defaultResult;
  }

  return {
    current: Number(charTarget[metricKey]) || 0,
    stored: Number(charTarget[storedKey]) || 0,
    max: maxLimit,
    total: Number(charTarget?.[metricKey] || 0) + Number(charTarget?.[storedKey] || 0),
  };
};
//================ 周常/日常 结束 =====================

let clickTimer = null;

const handleTaskClickWithDblClick = (char, field, type) => {
  if (clickTimer) {
    // ===========================
    // 触发了双击（在 250ms 内点了第二下）
    // ===========================
    clearTimeout(clickTimer);
    clickTimer = null;

    // 执行你的双击逻辑
    emit("task-click", char, field, type, "dbclick");
  } else {
    let validateClick = {
      dimensionalCount:
        getGroupSharedTaskData(
          char.group,
          "dimensionalCount",
          "storedDimensionalCount",
          14
        ).total > 0,
      dailyRuns:
        getGroupSharedTaskData(char.group, "dailyRuns", "storedDailyRuns", 14).total > 0,
      minigameCount:
        getGroupSharedTaskData(char.group, "minigameCount", "storedMinigameCount", 14)
          .total > 0,
      awakening:
        getGroupSharedTaskData(char.group, "awakening", "storedAwakening", 9).total >
        0,
      nightmareCount:
        getCharacterSharedTaskData(char, "nightmareCount", "storedNightmareCount", 14)
          .total > 0,

      battlefield: char?.battlefield != 0,
    };
    // ===========================
    // 第一次点击，启动延时等待是否会有第二次点击
    // ===========================
    clickTimer = setTimeout(() => {
      clickTimer = null;
      if (!validateClick?.[field]) {
        return;
      }
      // 延时结束后如果没有双击，则执行你的单击逻辑
      emit("task-click", char, field, type);
    }, 250); // 250毫秒是绝大多数用户的舒适双击间隔
  }
};

// 圣域双击和单击
const handleConsumeSanctuaryDblClick = (char, bossKey, field) => {
  if (clickTimer) {
    // ===========================
    // 触发了双击（在 250ms 内点了第二下）
    // ===========================
    clearTimeout(clickTimer);
    clickTimer = null;

    // 执行你的双击逻辑
    emit("task-click", char, field, field, "dbclick");
  } else {
    // ===========================
    // 第一次点击，启动延时等待是否会有第二次点击
    // ===========================
    clickTimer = setTimeout(() => {
      clickTimer = null;

      // 延时结束后如果没有双击，则执行你的单击逻辑
      emit("task-click", char, bossKey, "sanctuary");
    }, 250); // 250毫秒是绝大多数用户的舒适双击间隔
  }
};

const taskList = computed(() => [
  {
    key: "dimensionalCount",
    name: "次元袭击",
    type: "group",
    fieldKey: "showDimensionalCount",
    colorTheme: {
      activeBg:
        "bg-rose-50/30 dark:bg-rose-950/20 border-rose-200/50 dark:border-rose-900/40 hover:bg-rose-50/60 dark:hover:bg-rose-900/30",
      badge:
        "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 border-rose-100 dark:border-rose-900/80",
      text: "text-rose-600 dark:text-rose-400",
    },
    hasCount: (char) =>
      getGroupSharedTaskData(char.group, "dimensionalCount", "storedDimensionalCount", 14)
        .total > 0,
    getCountText: (char) => {
      const data = getGroupSharedTaskData(
        char.group,
        "dimensionalCount",
        "storedDimensionalCount",
        14
      );
      const group = props.getGroup(char.group);
      return `剩余${data.total}次 (${group?.dimensionalCount || 0}/${
        group?.storedDimensionalCount || 0
      })`;
    },
  },
  {
    key: "battlefield",
    name: "战场",
    type: "character-number",
    fieldKey: "showBattlefield",
    colorTheme: {
      activeBg:
        "bg-emerald-50/30 dark:bg-emerald-950/20 border-emerald-200/50 dark:border-emerald-900/40 hover:bg-emerald-50/60 dark:hover:bg-emerald-900/30",
      badge:
        "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-100 dark:border-emerald-900/80",
      text: "text-emerald-600 dark:text-emerald-400",
    },
    hasCount: (char) => char?.battlefield != 0,
    getCountText: (char) => `剩余${char.battlefield}次`,
  },
  {
    key: "isTrial",
    name: "试炼",
    type: "flag",
    fieldKey: "showTrialg",
    colorTheme: {
      activeBg:
        "bg-teal-50/50 dark:bg-teal-950/30 border-teal-200/80 dark:border-teal-900/60 hover:bg-teal-100/60 dark:hover:bg-teal-900/40",
      badge:
        "text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60 border-teal-100 dark:border-teal-900/80",
      text: "text-teal-600 dark:text-teal-400",
    },
    hasCount: (char) => !char?.isTrial,
    getCountText: (char) => (char?.isTrial ? "已完成" : "未完成"),
  },
  {
    key: "isCloister",
    name: "深渊回廊",
    type: "flag",
    fieldKey: "showCloister",
    colorTheme: {
      activeBg:
        "bg-teal-50/50 dark:bg-teal-950/30 border-teal-200/80 dark:border-teal-900/60 hover:bg-teal-100/60 dark:hover:bg-teal-900/40",
      badge:
        "text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60 border-teal-100 dark:border-teal-900/80",
      text: "text-teal-600 dark:text-teal-400",
    },
    hasCount: (char) => !char?.isCloister,
    getCountText: (char) => (char?.isCloister ? "已完成" : "未完成"),
  },
  {
    key: "dailyRuns",
    name: "成长副本",
    type: "group",
    fieldKey: "showDailyRuns",
    colorTheme: {
      activeBg:
        "bg-cyan-50/30 dark:bg-cyan-950/20 border-cyan-200/50 dark:border-cyan-900/40 hover:bg-cyan-50/60 dark:hover:bg-cyan-900/30",
      badge:
        "text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/60 border-cyan-100 dark:border-cyan-900/80",
      text: "text-cyan-600 dark:text-cyan-400",
    },
    hasCount: (char) =>
      getGroupSharedTaskData(char.group, "dailyRuns", "storedDailyRuns", 14).total > 0,
    getCountText: (char) => {
      const data = getGroupSharedTaskData(char.group, "dailyRuns", "storedDailyRuns", 14);
      const group = props.getGroup(char.group);
      return `剩余${data.total}次 (${group?.dailyRuns || 0}/${
        group?.storedDailyRuns || 0
      })`;
    },
  },
  // {
  //   key: "awakening",
  //   name: "觉醒",
  //   type: "character-stored",
  //   fieldKey: "showAwakening",
  //   colorTheme: {
  //     activeBg:
  //       "bg-indigo-50/30 dark:bg-indigo-950/20 border-indigo-200/50 dark:border-indigo-900/40 hover:bg-indigo-50/60 dark:hover:bg-indigo-900/30",
  //     badge:
  //       "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 border-indigo-100 dark:border-indigo-900/80",
  //     text: "text-indigo-600 dark:text-indigo-400",
  //   },
  //   hasCount: (char) =>
  //     getCharacterSharedTaskData(char, "awakening", "storedAwakening", 30).total > 0,
  //   getCountText: (char) => {
  //     const data = getCharacterSharedTaskData(char, "awakening", "storedAwakening", 30);
  //     return `剩余${data.total}次 (${char.awakening || 0}/${char?.storedAwakening || 0})`;
  //   },
  // },
   {
    key: "awakening",
    name: "觉醒",
    type: "group",
    fieldKey: "showAwakening",
    colorTheme: {
      activeBg:
        "bg-indigo-50/30 dark:bg-indigo-950/20 border-indigo-200/50 dark:border-indigo-900/40 hover:bg-indigo-50/60 dark:hover:bg-indigo-900/30",
      badge:
        "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 border-indigo-100 dark:border-indigo-900/80",
      text: "text-indigo-600 dark:text-indigo-400",
    },
    hasCount: (char) =>
      getGroupSharedTaskData(char.group, "awakening", "storedAwakening", 9).total > 0,
    getCountText: (char) => {
      const data = getGroupSharedTaskData(char.group, "awakening", "storedAwakening", 9);
      const group = props.getGroup(char.group);
      return `剩余${data.total}次 (${group?.awakening || 0}/${
        group?.storedAwakening || 0
      })`;
    },
  },
  {
    key: "nightmareCount",
    name: "噩梦副本",
    type: "character-stored",
    fieldKey: "showNightmareCount",
    colorTheme: {
      activeBg:
        "bg-purple-50/30 dark:bg-purple-950/20 border-purple-200/50 dark:border-purple-900/40 hover:bg-purple-50/60 dark:hover:bg-purple-900/30",
      badge:
        "text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/60 border-purple-100 dark:border-purple-900/80",
      text: "text-purple-600 dark:text-purple-400",
    },
    hasCount: (char) =>
      getCharacterSharedTaskData(char, "nightmareCount", "storedNightmareCount", 14)
        .total > 0,
    getCountText: (char) => {
      const data = getCharacterSharedTaskData(
        char,
        "nightmareCount",
        "storedNightmareCount",
        14
      );
      return `剩余${data.total}次 (${char?.nightmareCount || 0}/${
        char?.storedNightmareCount || 0
      })`;
    },
  },
  {
    key: "minigameCount",
    name: "古树庆典",
    type: "group",
    fieldKey: "showMinigameCount",
    colorTheme: {
      activeBg:
        "bg-amber-50/30 dark:bg-amber-950/20 border-amber-200/50 dark:border-amber-900/40 hover:bg-amber-50/60 dark:hover:bg-amber-900/30",
      badge:
        "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 border-amber-100 dark:border-amber-900/80",
      text: "text-amber-600 dark:text-amber-400",
    },
    hasCount: (char) =>
      getGroupSharedTaskData(char.group, "minigameCount", "storedMinigameCount", 14)
        .total > 0,
    getCountText: (char) => {
      const data = getGroupSharedTaskData(
        char.group,
        "minigameCount",
        "storedMinigameCount",
        14
      );
      const group = props.getGroup(char.group);
      return `剩余${data.total}次 (${group?.minigameCount || 0}/${
        group?.storedMinigameCount || 0
      })`;
    },
  },
]);
// 过滤可见的玩法
const visibleTasks = computed(() => {
  return taskList.value.filter((task) => {
    if (currentMode.value === "default") return true;
    return (
      (currentMode.value === "custom" || currentMode.value === "table") &&
      props.config?.customFields?.[task.fieldKey]
    );
  });
});
// 获取格式化后的会员状态信息
const getGroupVIPInfo = (groupKey) => {
  const group = props?.getGroup(groupKey);
  if (!group || !group.premiumEndTime) {
    return { text: "未开通会员", status: "none", days: 0 };
  }

  const days = calcPremiumRemainingDays(group.premiumEndTime, group.premiumMemberDay);

  if (!group.premiumMember || days <= 0) {
    return { text: "会员已到期", status: "expired", days };
  } else if (days <= 3) {
    return { text: `会员剩余 ${days} 天`, status: "urgent", days };
  } else if (days <= 7) {
    return { text: `会员剩余 ${days} 天`, status: "warning", days };
  } else {
    return { text: `会员剩余 ${days} 天`, status: "normal", days };
  }
};
</script>

<template>
  <div
    v-if="characters.length > 0 && currentMode != 'table' && charactersDefault.length > 0"
    class="grid gap-5"
    :class="gridColsClass"
  >
    <div
      v-for="char in charactersDefault"
      :key="char.characterId || char.id"
      class="relative p-2 rounded-3xl shadow-sm space-y-4 border transition-all flex flex-col"
      :class="[getCharSource(char).card, char.locked ? 'opacity-90' : '']"
    >
      <!-- 右上角“游玩消耗”挂载式精致标签按钮（自适应列数大小） -->
      <button
        type="button"
        :class="[
          gameplayBadgeClass,
          'absolute -top-[1px] -right-[1px] bg-gradient-to-r from-purple-600 to-indigo-600 dark:from-purple-500 dark:to-indigo-500 text-white font-black rounded-bl-3xl rounded-tr-3xl shadow-[0_4px_16px_-4px_rgba(147,51,234,0.6)] hover:shadow-[0_6px_20px_-4px_rgba(147,51,234,0.8)] hover:scale-105 transition-all tracking-wider z-20 flex items-center active:scale-95',
        ]"
        @click="emit('click-gameplay', char, 'consume')"
      >
        <!-- 小图标点缀 -->
        <svg
          :class="gameplayIconClass"
          class="text-purple-200 animate-pulse shrink-0"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M11.42 15.17L17.25 21A2.5 2.5 0 0021 17.25l-5.83-5.83M15 5.5l3.5 3.5m-11.5 8.5l-4-4 8.5-8.5 4 4-8.5 8.5z"
          ></path>
        </svg>
        <span>游玩消耗/补充</span>
      </button>

      <!-- 顶部标题栏（所有模式均展示，完美兼容小卡片紧凑布局） -->
      <div
        class="flex items-center justify-between border-b border-slate-100 dark:border-slate-700/80 pb-1 transition-colors"
      >
        <div class="flex items-center gap-2.5 min-w-0 flex-1">
          <!-- 锁定/解锁按钮（纯 SVG 图标版，固定尺寸防挤压） -->
          <button
            type="button"
            class="w-8 h-8 rounded-xl flex items-center justify-center border text-xs font-bold transition-all shadow-xs shrink-0"
            :class="
              char.locked
                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-900/80'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            "
            @click="emit('toggle-lock', char)"
            :title="
              char.locked
                ? '已锁定（点击解锁以允许删除）'
                : '未锁定（点击锁定以防止误删）'
            "
          >
            <!-- 已锁定：闭锁 SVG 图标 -->
            <svg
              v-if="char.locked"
              class="w-4 h-4"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
              />
            </svg>

            <!-- 未锁定：开锁 SVG 图标 -->
            <svg
              v-else
              class="w-4 h-4"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z"
              />
            </svg>
          </button>

          <!-- 头像容器 -->
          <div
            class="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-[#45a6d5] dark:text-sky-400 font-black flex items-center justify-center border border-sky-100 dark:border-sky-900/60 shadow-xs overflow-hidden shrink-0"
          >
            <img
              v-if="char.profileImage && !char._imgError"
              :src="getProfileImageUrl(char)"
              alt="avatar"
              class="w-full h-full object-cover"
              @error="char._imgError = true"
            />
            <span v-else class="text-xs">{{
              char.characterName ? char.characterName.charAt(0) : "角"
            }}</span>
          </div>

          <!-- 角色基本信息（增加 min-w-0 与 truncate 防止挤压换行） -->
          <div class="min-w-0 flex-1 cursor-pointer select-none">
            <!-- 角色名称与职业标签 -->
            <div
              class="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5"
              @click="emit('task-click', char, '', 'globalModifyCharacter')"
            >
              <span class="truncate max-w-[110px]">{{
                char.characterName || "未命名角色"
              }}</span>

              <span
                v-if="getGroup(char.group)?.primaryAccountID === char.characterId"
                class="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#45a6d5] text-white font-black text-[10px] hover:bg-[#3b95c0] transition-colors cursor-pointer shadow-sm active:scale-95"
              >
                主账号
              </span>
              <span
                class="text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700 shrink-0"
              >
                {{ char.className || "选择职业" }}
              </span>
              <!-- 角色刷新与最后更新时间显示区域 -->
              <div
                class="flex items-center gap-2"
                v-if="typeof char.characterId === 'string'"
              >
                <!-- 刷新角色按钮 -->
                <button
                  type="button"
                  class="relative w-7 h-7 rounded-lg bg-slate-100 hover:bg-sky-50 dark:bg-slate-800 dark:hover:bg-sky-950/40 text-slate-500 hover:text-[#45a6d5] dark:text-slate-400 dark:hover:text-sky-400 flex items-center justify-center transition-all cursor-pointer active:scale-95 group shadow-2xs"
                  :class="{
                    'pointer-events-none opacity-60 bg-sky-50 dark:bg-sky-950/40 text-[#45a6d5] dark:text-sky-400':
                      char.isRefreshing,
                  }"
                  :disabled="char.isRefreshing"
                  @click.stop="emit('toggle-refresh', char)"
                  :title="char.isRefreshing ? '正在刷新...' : '刷新角色数据'"
                >
                  <!-- SVG 刷新图标 -->
                  <svg
                    class="w-3.5 h-3.5 transition-transform duration-300"
                    :class="{
                      'animate-spin': char.isRefreshing,
                      'group-hover:rotate-180': !char.isRefreshing,
                    }"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                </button>
                <!-- 最后更新时间提示 -->
                <span
                  class="text-[10px] font-medium tracking-wide text-sky-600/70 dark:text-sky-400/60"
                >
                  {{ getDaysAgoText(char?.profileLastUpdatedAt) }}
                </span>
              </div>
            </div>

            <!-- 等级、种族、服务器（极简紧凑） -->
            <div
              class="text-[9px] font-bold text-slate-400 dark:text-slate-400 mt-0.5 flex items-center gap-1 truncate"
              @click="emit('task-click', char, '', 'globalModifyCharacter')"
            >
              <span
                class="shrink-0 inline-flex items-center gap-0.5 px-1 py-[1px] rounded text-[9px] font-black border"
                :class="getCharSource(char).badge"
                :title="`来源：${getCharSource(char).label}`"
              >
                <span
                  class="w-1 h-1 rounded-full"
                  :class="getCharSource(char).dot"
                ></span>
                {{ getCharSource(char).label }}
              </span>
              <span>Lv.{{ char.characterLevel || 1 }}</span>
              <span>·</span>
              <span class="truncate">{{ char.raceName || "未知种族" }}</span>
              <template v-if="char.serverName">
                <span>·</span>
                <span class="truncate">{{ char.serverName }}</span>
              </template>
              <!-- <template v-if="char.combatPower">
                <span>·</span>
                <span class="truncate"> {{ char.itemLevel || char.equipmentScore || "N/A" }}</span>
              </template> -->
              <template v-if="char.combatPower">
                <span>·</span>
                <span class="truncate"> {{ formatCombatPower(char.combatPower) }}</span>
              </template>
            </div>
          </div>
        </div>
      </div>

      <!-- 默认模式下显示的卡片 -->
      <template v-if="currentMode == 'default' || currentMode == 'custom'">
        <!-- =================  ================= -->
        <!-- @click="emit('task-click', char, '', 'globalModifyCharacter')" -->

        <div
          v-if="
            currentMode == 'default' ||
            (currentMode == 'custom' && fields.showCombatPower)
          "
          class="grid grid-cols-2 gap-3"
        >
          <div
            class="bg-white dark:bg-slate-900/80 p-3 rounded-2xl border-2 border-yellow-100 dark:border-yellow-900/40 shadow-sm flex flex-col justify-between space-y-1"
            @click="emit('task-click', char, 'kinaGain', 'globalKinaGain')"
          >
            <div
              class="text-[10px] text-slate-400 dark:text-slate-500 font-black uppercase leading-none"
            >
              角色存放吉纳（万）
            </div>
            <div class="text-yellow-600 dark:text-yellow-400 font-black text-xs">
              {{ char.kinaGain || 0 }}
            </div>
          </div>

          <div
            class="bg-white dark:bg-slate-900/80 p-3 rounded-2xl border-2 border-emerald-100 dark:border-emerald-900/40 shadow-sm flex flex-col justify-between space-y-1"
          >
            <div
              class="text-[10px] text-slate-400 dark:text-slate-500 font-black uppercase leading-none"
            >
              角色存放绑定吉纳（万）
            </div>
            <div class="text-emerald-700 dark:text-emerald-400 font-black text-xs">
              {{ char.boundKinaGain || 0 }}
            </div>
          </div>
        </div>
        <!-- ================= 奥德能量进度 ================= -->
        <div
          v-if="
            currentMode == 'default' || (currentMode == 'custom' && fields.showEnergy)
          "
          class="p-3.5 bg-gradient-to-br from-slate-50/90 to-slate-100/60 dark:from-slate-800/80 dark:to-slate-900/80 border border-slate-200 dark:border-slate-700/80 rounded-2xl space-y-2.5 shadow-sm cursor-pointer transition-all hover:shadow dark:hover:border-slate-600"
        >
          <!-- 头部：标题与数值概览 -->
          <div
            class="flex items-center justify-between text-xs"
            @click="emit('task-click', char, '', 'globalSimpleEnergy')"
          >
            <div class="flex items-center gap-3">
              <!-- 状态指示点 -->
              <span
                class="w-2 h-2 rounded-full bg-gradient-to-r from-[#45a6d5] to-amber-500 shadow-sm shrink-0"
              ></span>

              <span class="font-bold text-slate-700 dark:text-slate-200 text-sm"
                >奥德能量</span
              >

              <!-- 按钮组容器 -->
              <!-- <div
                class="flex items-center gap-2"
                 @click="emit('task-click', char, 'storehouseMaterialCharOd', 'globalStorehouseMaterialCharOd')"
              >
                <button
                  type="button"
                  class="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/70 border border-amber-200/80 dark:border-amber-800/60 text-[9px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-2xs group"
                  title="点击管理大奥德"
                >
                  <span class="text-amber-600/70 dark:text-amber-400/70 font-normal"
                    >仓库大奥德</span
                  >
                  <span class="text-slate-700 dark:text-slate-200">{{
                    char.storehouseBigOdCount || 0
                  }}</span>
                </button>

                <button
                  type="button"
                  class="px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/80 border border-sky-200/80 dark:border-sky-800/60 text-[9px] font-bold text-[#45a6d5] dark:text-sky-400 flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-2xs group"
                  title="点击管理小奥德"
                >
                  <span class="text-[#45a6d5]/70 dark:text-sky-400/70 font-normal"
                    >仓库小奥德</span
                  >
                  <span class="text-slate-700 dark:text-slate-200">{{
                    char.storehouseSmallOdCount || 0
                  }}</span>
                </button>
              </div> -->
            </div>
            <!-- 奥德条 1 -->
            <div
              class="flex items-center gap-1 text-xs font-black"
              @click="emit('task-click', char, '', 'globalSimpleEnergy')"
            >
              <span
                class="text-slate-600 dark:text-slate-200 bg-slate-100 dark:bg-slate-700/60 px-1.5 py-0.5 rounded-md border border-slate-200 dark:border-slate-600"
                title="基础奥德"
              >
                {{ char.energy || 0 }}
              </span>

              <span class="text-slate-300 dark:text-slate-600 font-normal">+</span>

              <span
                class="text-[#639fc0] dark:text-[#82b9d6] bg-[#eef7fb] dark:bg-[#193344]/70 px-1.5 py-0.5 rounded-md border border-[#d8edf6] dark:border-[#31566b]"
                title="存储奥德"
              >
                {{ char.storedEnergy || 0 }}
              </span>

              <span class="text-slate-400 dark:text-slate-500 font-medium ml-0.5">
                /
                {{
                  !config?.energy?.limitStored
                    ? "∞"
                    : getGroup(char.group).premiumMember
                    ? 840
                    : 560
                }}
              </span>
            </div>
          </div>

          <!-- 组合进度条主体 -->
          <div
            class="w-full bg-slate-50 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden flex p-0.5 border border-slate-200 dark:border-slate-600 shadow-inner"
            @click="emit('task-click', char, '', 'globalSimpleEnergy')"
          >
            <!-- 基础奥德进度条 -->
            <!-- <div
              class="bg-gradient-to-r from-[#94a3b8] to-[#cbd5e1] dark:from-[#f8fafc] dark:to-[#ffffff] h-full rounded-l-full transition-all duration-500 relative"
              :style="{
                width: `${Math.min(
                  100,
                  Math.max(
                    0,
                    ((char.energy || 0) / (char.premiumMember ? 840 : 560)) * 100
                  )
                )}%`,
              }"
              :title="`基础奥德: ${char.energy || 0}`"
            ></div> -->

            <!-- 存储奥德进度条：柔和雾蓝色 -->
            <!-- <div
              class="bg-gradient-to-r from-[#78afd0] to-[#8fc3df] dark:from-[#5f98ba] dark:to-[#72afd0] h-full rounded-r-full transition-all duration-500 relative opacity-95"
              :style="{
                width: `${Math.min(
                  100 -
                    Math.min(
                      100,
                      ((char.energy || 0) / (char.premiumMember ? 840 : 560)) * 100
                    ),
                  ((char.storedEnergy || 0) / (char.premiumMember ? 840 : 560)) * 100
                )}%`,
              }"
              :title="`存储奥德: ${char.storedEnergy || 0}`"
            ></div> -->
            <!-- 奥德统一进度条1 -->
            <!-- <div
              class="bg-gradient-to-r from-[#78afd0] to-[#8fc3df] dark:from-[#5f98ba] dark:to-[#72afd0] h-full rounded-full transition-all duration-500 relative opacity-95"
              :style="{
                width: `${Math.min(
                  100,
                  Math.max(
                    0,
                    (((char.energy || 0) + (char.storedEnergy || 0)) /
                      (char.premiumMember ? 840 : 560)) *
                      100
                  )
                )}%`,
              }"
              :title="`奥德: ${(char.energy || 0) + (char.storedEnergy || 0)}`"
            ></div> -->
            <!-- 奥德统一进度条2 -->
            <!-- 奥德统一进度条 -->
            <div
              class="h-full rounded-full transition-all duration-500 relative overflow-hidden opacity-95"
              :style="{
                width: `${Math.min(
                  100,
                  Math.max(
                    0,
                    (((char.energy || 0) + (char.storedEnergy || 0)) /
                      (char.premiumMember ? 840 : 560)) *
                      100
                  )
                )}%`,
              }"
              :title="`奥德: ${(char.energy || 0) + (char.storedEnergy || 0)}`"
            >
              <!-- 基础奥德 -->
              <div
                class="absolute left-0 top-0 bottom-0 transition-all duration-500"
                :style="{
                  width: `${
                    ((char.energy || 0) /
                      ((char.energy || 0) + (char.storedEnergy || 0) || 1)) *
                    100
                  }%`,
                  backgroundColor: config.energy.baseColor,
                }"
              ></div>

              <!-- 存储奥德 -->
              <div
                class="absolute right-0 top-0 bottom-0 transition-all duration-500"
                :style="{
                  width: `${
                    ((char.storedEnergy || 0) /
                      ((char.energy || 0) + (char.storedEnergy || 0) || 1)) *
                    100
                  }%`,
                  backgroundColor: config.energy.storedColor,
                }"
              ></div>
            </div>
          </div>

          <!-- ================= 底部：自适应弹性流式布局（变换奥德 + 商店奥德 + 总计） ================= -->
          <div
            class="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] font-semibold text-slate-400 dark:text-slate-500"
          >
            <!-- 左侧包裹区：内部卡片自适应内容宽度，空间不够时自动换行 -->
            <div class="flex items-center gap-2 flex-wrap flex-1 min-w-0">
              <!-- 1. 变换奥德 (Material Char Od) -->
              <!-- @click="emit('task-click', char, 'materialCharOd', 'exchangeCharOD')" -->

              <div
                class="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl flex items-center justify-between gap-3 shadow-xs transition-all hover:border-amber-400/50 hover:bg-amber-50/30 dark:hover:bg-amber-950/30 cursor-pointer shrink-0 select-none"
                @dblclick="emit('task-click', char, 'materialCharOd', 'exchangeCharOD')"
              >
                <div class="flex items-center gap-1.5 min-w-0">
                  <div class="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"></div>
                  <span
                    class="font-bold text-slate-700 dark:text-slate-200 text-[11px] truncate"
                    >变换奥德</span
                  >
                </div>
                <div class="flex items-center gap-1 font-black text-[11px] shrink-0">
                  <span
                    :class="
                      (char.materialCharOd || 0) >= 4
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    "
                  >
                    {{ char.materialCharOd || 0 }}
                  </span>
                  <span class="text-slate-300 dark:text-slate-600 font-normal">/ 4</span>
                  <span
                    class="w-3.5 h-3.5 rounded-full flex items-center justify-center text-[9px]"
                    :class="
                      (char.materialCharOd || 0) >= 4
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/80'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200/50 dark:border-slate-700'
                    "
                  >
                    <template v-if="(char.materialCharOd || 0) >= 4">✓</template>
                    <template v-else>
                      <svg
                        class="w-2 h-2"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="3"
                      >
                        <path
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          d="M20 12H4"
                        />
                      </svg>
                    </template>
                  </span>
                </div>
              </div>

              <!-- 商店奥德兑换 -->
              <!-- @click="emit('task-click', char, 'breezeCharOd', 'exchangeCharOD')" -->

              <div
                class="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl flex items-center justify-between gap-3 shadow-xs transition-all hover:border-[#45a6d5]/50 hover:bg-sky-50/30 dark:hover:bg-sky-950/30 cursor-pointer shrink-0 select-none"
                v-if="getGroup(char.group)?.premiumMember"
                @dblclick="emit('task-click', char, 'breezeCharOd', 'exchangeCharOD')"
              >
                <div class="flex items-center gap-1.5 min-w-0">
                  <div class="w-1.5 h-1.5 rounded-full bg-[#45a6d5] shrink-0"></div>
                  <span
                    class="font-bold text-slate-700 dark:text-slate-200 text-[11px] truncate"
                    >商店奥德</span
                  >
                </div>
                <div class="flex items-center gap-1 font-black text-[11px] shrink-0">
                  <span
                    :class="
                      (char.breezeCharOd || 0) >= 4
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[#45a6d5] dark:text-sky-400'
                    "
                  >
                    {{ char.breezeCharOd || 0 }}
                  </span>
                  <span class="text-slate-300 dark:text-slate-600 font-normal"
                    >/ {{ char.breezeCharOd || 4 }}</span
                  >
                  <span
                    class="w-3.5 h-3.5 rounded-full flex items-center justify-center text-[9px]"
                    :class="
                      (char.breezeCharOd || 0) >= 4
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/80'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200/50 dark:border-slate-700'
                    "
                  >
                    <template v-if="(char.breezeCharOd || 0) >= 4">✓</template>
                    <template v-else>
                      <svg
                        class="w-2 h-2"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="3"
                      >
                        <path
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          d="M20 12H4"
                        />
                      </svg>
                    </template>
                  </span>
                </div>
              </div>
            </div>

            <!-- 右侧：总计点数（自动靠右，绝不挤压卡片） -->
            <span class="text-slate-500 dark:text-slate-400 shrink-0">
              总计:
              <strong class="text-slate-700 dark:text-slate-200 font-bold">
                {{ (char.energy || 0) + (char.storedEnergy || 0) }}
              </strong>
              点
            </span>
          </div>
        </div>
        <!-- ================= 副本及核心进度区 ================= -->
        <div
          v-if="
            currentMode == 'default' ||
            (currentMode == 'custom' && fields.showDungeons) ||
            fields.showDungeonsKina
          "
          class="space-y-2 text-xs"
        >
          <!-- ================= 远征与超越副本卡片 ================= -->
          <div
            class="grid grid-cols-1 sm:grid-cols-2 gap-2 transition-all"
            v-if="fields.showDungeons"
          >
            <!-- 1. 远征副本 -->
            <div
              class="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/60 rounded-2xl flex flex-col gap-1.5 transition-all hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer active:scale-[0.98]"
              @click="emit('task-click', char, 'expedition', 'consumExpedition')"
            >
              <!-- 头部：标题与圆点 -->
              <div
                class="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400"
              >
                <span class="flex items-center gap-1.5">
                  <span class="w-1.5 h-1.5 rounded-full bg-[#45a6d5]"></span> 远征副本
                </span>
              </div>

              <!-- 主体数据：本周已刷 (字号加大凸显) -->
              <div class="font-black text-sm text-[#45a6d5] dark:text-sky-400 px-0.5">
                本周已刷: {{ getThisWeekRunCount(char, "expedition") }} 次
              </div>
            </div>

            <!-- 2. 超越副本 -->
            <div
              class="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/60 rounded-2xl flex flex-col gap-1.5 transition-all hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer active:scale-[0.98]"
              @click="emit('task-click', char, 'surpass', 'consumSurpass')"
            >
              <!-- 头部：标题与圆点 -->
              <div
                class="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400"
              >
                <span class="flex items-center gap-1.5">
                  <span class="w-1.5 h-1.5 rounded-full bg-purple-500"></span> 超越副本
                </span>
              </div>

              <!-- 主体数据：本周已刷 (字号加大凸显) -->
              <div class="font-black text-sm text-purple-600 dark:text-purple-400 px-0.5">
                本周已刷: {{ getThisWeekRunCount(char, "surpass") }} 次
              </div>
            </div>
          </div>
          <!-- ================= 今日获取吉纳统计卡片 ================= -->
          <div
            class="p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl flex flex-col gap-2 transition-all shadow-xs"
            v-if="fields.showDungeonsKina"
          >
            <!-- 绑/非绑分别统计展示（左右并排） -->
            <div class="grid grid-cols-2 gap-2 pt-0.5">
              <!-- 1. 非绑吉纳 -->
              <div
                class="p-2 bg-slate-50 dark:bg-slate-800/60 rounded-xl flex flex-col items-center justify-center border border-slate-100 dark:border-slate-800"
              >
                <span class="text-[10px] text-slate-400 dark:text-slate-400 mb-0.5"
                  >本周已获得非绑吉纳（万）</span
                >
                <span class="text-xs font-black text-amber-600 dark:text-amber-400">
                  {{ getThisWeekKinaStats(char.runLogs).unbound }}
                </span>
              </div>

              <!-- 2. 绑金吉纳 -->
              <div
                class="p-2 bg-slate-50 dark:bg-slate-800/60 rounded-xl flex flex-col items-center justify-center border border-slate-100 dark:border-slate-800"
              >
                <span class="text-[10px] text-slate-400 dark:text-slate-400 mb-0.5"
                  >本周已获得绑定吉纳（万）</span
                >
                <span class="text-xs font-black text-emerald-600 dark:text-emerald-400">
                  {{ getThisWeekKinaStats(char.runLogs).bound }}
                </span>
              </div>
            </div>
          </div>
          <!-- 双击提示区 -->
          <div
            class="inline-flex items-center gap-2 px-2 py-1 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 rounded-lg text-xs text-slate-500 dark:text-slate-400 select-none"
          >
            <span class="text-indigo-500 dark:text-indigo-400">💡</span>
            <span
              >提示：下方卡片支持<strong
                class="text-slate-700 dark:text-slate-200 font-medium underline decoration-indigo-400/50 underline-offset-2"
                >双击</strong
              >快捷修改内容</span
            >
          </div>
          <!-- ================= 3. 圣域副本 ================= -->
          <div
            v-if="
              currentMode !== 'simple' &&
              (currentMode !== 'custom' || fields.showSanctuary)
            "
            class="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/60 rounded-2xl flex flex-col gap-2 transition-all"
          >
            <!-- 顶栏标题提示 -->
            <!-- <div class="flex items-center justify-between px-1">
            <span class="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              圣域副本挑战
              <span class="text-[10px] font-normal opacity-75">（点击可快捷消耗）</span>
            </span>
          </div> -->

            <!-- 遍历 sanctuary 中的所有 Boss 配置 -->
            <!-- @click="emit('task-click', char, bossKey, 'globalSanctuary')" -->
            <!-- @dblclick="emit('task-click', char, bossKey, 'globalSanctuary')" -->

            <div class="grid grid-cols-4 gap-2">
              <div
                v-for="(maxLimit, bossKey) in {
                  s1: 1,
                  s2: 1,
                  s3: 1,
                  s4: 1,
                  ...char.sanctuary,
                }"
                :key="bossKey"
                class="group relative rounded-xl p-2 flex flex-col items-center justify-center gap-1.5 transition-all border cursor-pointer select-none"
                @click="handleConsumeSanctuaryDblClick(char, bossKey, 'sanctuary')"
                :class="[
                  // 根据剩余次数判断样式：如果打满了则置灰，未打满则呈现可交互的高亮样式
                  (char.sanctuaryRuns?.[bossKey] || 0) >= maxLimit
                    ? 'bg-slate-100/80 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700/40 opacity-60'
                    : 'bg-white dark:bg-slate-900/80 border-slate-200 dark:border-slate-700/50 hover:border-[#45a6d5] dark:hover:border-sky-500 hover:shadow-2xs active:scale-95',
                ]"
              >
                <!-- 上部：Boss 标题与 SVG 图标同行、剩余次数 -->
                <div class="flex flex-col items-center gap-0.5">
                  <span
                    class="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 group-hover:text-[#45a6d5] dark:group-hover:text-sky-400 transition-colors flex items-center gap-1"
                  >
                    <span>圣域 {{ bossKey }}</span>

                    <!-- 已完成状态：打勾 SVG -->
                    <template v-if="(char.sanctuaryRuns?.[bossKey] || 0) >= maxLimit">
                      <svg
                        class="w-3 h-3 shrink-0 text-emerald-600 dark:text-emerald-400"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.5"
                      >
                        <polyline points="20 6 9 17 4 12"></polyline>
                      </svg>
                    </template>

                    <!-- 可挑战状态：闪电 SVG -->
                    <template v-else>
                      <svg
                        class="w-3 h-3 shrink-0 text-[#45a6d5] dark:text-sky-400"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.5"
                      >
                        <polygon
                          points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"
                        ></polygon>
                      </svg>
                    </template>
                  </span>

                  <div
                    class="text-[11px] font-black text-slate-700 dark:text-slate-200 flex items-baseline gap-0.5"
                  >
                    <span class="text-[9px] font-normal text-slate-400">剩余</span>
                    <span
                      :class="
                        (char.sanctuaryRuns?.[bossKey] || 0) >= maxLimit
                          ? 'text-slate-400'
                          : 'text-amber-600 dark:text-amber-400'
                      "
                    >
                      {{ maxLimit - (char.sanctuaryRuns?.[bossKey] || 0) }}
                    </span>
                    <span class="text-[9px] font-normal text-slate-400"
                      >/ {{ maxLimit }}</span
                    >
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 统一的动态渲染网格：一排最多4个，超出自动换行 -->
        <div class="grid grid-cols-4 gap-2">
          <button
            v-for="task in visibleTasks"
            :key="task.key"
            type="button"
            class="p-2 border rounded-xl flex flex-col items-start gap-1.5 transition-all text-left shadow-sm group cursor-pointer active:scale-95"
            :class="[
              !task.hasCount(char)
                ? 'bg-slate-50/60 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800 opacity-75'
                : task.colorTheme.activeBg,
            ]"
            @click="
              handleTaskClickWithDblClick(
                char,
                task.key,
                task.type.includes('flag') ? task.key : 'weeklydaily'
              )
            "
          >
            <!-- 头部标签：名称与属性 -->
            <div class="w-full flex items-center justify-between">
              <span
                class="font-bold text-[10px] truncate transition-colors"
                :class="
                  !task.hasCount(char)
                    ? 'text-slate-400 dark:text-slate-500 line-through'
                    : 'text-slate-700 dark:text-slate-200'
                "
              >
                {{ task.name }}
              </span>
              <span
                class="text-[8px] px-1 rounded border transition-colors"
                :class="[
                  !task.hasCount(char)
                    ? 'text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    : task.colorTheme.badge,
                ]"
              >
                {{ task.type === "group" ? "共享" : "角色" }}
              </span>
            </div>

            <!-- 底部数值或状态文案 -->
            <div class="w-full flex items-center justify-between text-[10px] font-black">
              <span
                class="tracking-tight flex items-center gap-1"
                :class="[
                  !task.hasCount(char)
                    ? 'text-slate-400 dark:text-slate-500 font-normal'
                    : task.colorTheme.text,
                ]"
              >
                <template v-if="task.type === 'flag'">
                  <span>{{ char?.[task.key] ? "✓" : "⚡" }}</span>
                </template>
                <span>{{
                  task.hasCount(char) ? task.getCountText(char) : "暂无次数"
                }}</span>
              </span>
            </div>
          </button>
        </div>
        <!-- ================= 模式五：备注输入框 ================= -->
        <div
          v-if="currentMode == 'default' || (currentMode == 'custom' && fields.showNotes)"
        >
          <textarea
            :value="char.note || ''"
            :disabled="char.locked"
            placeholder="点击添加备注信息..."
            rows="2"
            @change="(e) => emit('text-change', char, 'note', e.target.value)"
            class="w-full bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/60 p-2.5 rounded-2xl text-xs font-bold text-slate-700 outline-none focus:border-[#45a6d5] resize-none disabled:bg-slate-100"
          ></textarea>
        </div>

        <!-- 底部操作与元信息标签（所有模式均展示） -->
        <div
          class="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700/60 text-[11px] font-bold text-slate-400"
        >
          <!-- <span>分组: {{ getGroupName(char.group) }}</span> -->

          <div class="flex items-center gap-2">
            <button
              type="button"
              class="px-3 py-1 rounded-xl transition-all font-black text-[10px] cursor-pointer"
              :class="
                char.locked
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-300 dark:text-slate-600 cursor-not-allowed'
                  : 'bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/50'
              "
              :disabled="char.locked"
              @click="emit('delete', char)"
              :title="char.locked ? '角色已锁定，无法删除（需先解锁）' : '删除角色'"
            >
              删除
            </button>
          </div>
        </div>
      </template>
      <!-- 精简模式（懒人模式）模式下显示的卡片  -->
      <template v-if="currentMode == 'simple'">
        <!-- ================= 奥德能量进度 ================= -->
        <div
          class="p-3.5 bg-gradient-to-br from-slate-50/90 to-slate-100/60 dark:from-slate-800/80 dark:to-slate-900/80 border border-slate-200 dark:border-slate-700/80 rounded-2xl space-y-2.5 shadow-sm cursor-pointer transition-all hover:shadow dark:hover:border-slate-600"
        >
          <!-- 头部：标题与数值概览 -->
          <div
            class="flex items-center justify-between text-xs"
            @click="emit('task-click', char, '', 'globalSimpleEnergy')"
          >
            <span
              class="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
            >
              <span
                class="w-2 h-2 rounded-full bg-gradient-to-r from-[#45a6d5] to-amber-500 shadow-sm"
              ></span>
              奥德能量
            </span>
            <div class="flex items-center gap-1 text-xs font-black">
              <span
                class="text-[#45a6d5] dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60 px-1.5 py-0.5 rounded-md border border-sky-100 dark:border-sky-900"
                title="基础奥德"
                >{{ char.energy || 0 }}</span
              >
              <span class="text-slate-300 dark:text-slate-600 font-normal">+</span>
              <span
                class="text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded-md border border-amber-100 dark:border-amber-900"
                title="存储奥德"
                >{{ char.storedEnergy || 0 }}</span
              >
              <span class="text-slate-400 dark:text-slate-500 font-medium ml-0.5"
                >/ {{ getGroup(char.group).premiumMember ? 840 : 560 }}</span
              >
            </div>
          </div>

          <!-- 组合进度条主体 -->
          <div
            class="w-full bg-slate-200/70 dark:bg-slate-700/80 h-2.5 rounded-full overflow-hidden flex p-0.5 border border-slate-200 dark:border-slate-600 shadow-inner"
            @click="emit('task-click', char, '', 'globalSimpleEnergy')"
          >
            <!-- 基础奥德进度条 -->
            <div
              class="bg-gradient-to-r from-[#3998c7] to-[#45a6d5] dark:from-[#2e82ab] dark:to-[#3894c2] h-full rounded-l-full transition-all duration-500 relative"
              :style="{
                width: `${Math.min(
                  100,
                  Math.max(
                    0,
                    ((char.energy || 0) / (char.premiumMember ? 840 : 560)) * 100
                  )
                )}%`,
              }"
              :title="`基础奥德: ${char.energy || 0}`"
            ></div>
            <!-- 存储奥德进度条 -->
            <div
              class="bg-gradient-to-r from-amber-400 to-amber-500 dark:from-amber-500 dark:to-amber-600 h-full rounded-r-full transition-all duration-500 relative opacity-95"
              :style="{
                width: `${Math.min(
                  100 -
                    Math.min(
                      100,
                      ((char.energy || 0) / (char.premiumMember ? 840 : 560)) * 100
                    ),
                  ((char.storedEnergy || 0) / (char.premiumMember ? 840 : 560)) * 100
                )}%`,
              }"
              :title="`存储奥德: ${char.storedEnergy || 0}`"
            ></div>
          </div>

          <!-- ================= 底部：自适应弹性流式布局（变换奥德 + 商店奥德 + 总计） ================= -->
          <div
            class="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] font-semibold text-slate-400 dark:text-slate-500"
          >
            <!-- 左侧包裹区：内部卡片自适应内容宽度，空间不够时自动换行 -->
            <div class="flex items-center gap-2 flex-wrap flex-1 min-w-0">
              <!-- 1. 变换奥德 (Material Char Od) -->
              <div
                class="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl flex items-center justify-between gap-3 shadow-xs transition-all hover:border-amber-400/50 hover:bg-amber-50/30 dark:hover:bg-amber-950/30 cursor-pointer shrink-0"
                @click="emit('task-click', char, 'materialCharOd', 'exchangeCharOD')"
              >
                <div class="flex items-center gap-1.5 min-w-0">
                  <div class="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"></div>
                  <span
                    class="font-bold text-slate-700 dark:text-slate-200 text-[11px] truncate"
                    >变换奥德</span
                  >
                </div>
                <div class="flex items-center gap-1 font-black text-[11px] shrink-0">
                  <span
                    :class="
                      (char.materialCharOd || 0) >= 4
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    "
                  >
                    {{ char.materialCharOd || 0 }}
                  </span>
                  <span class="text-slate-300 dark:text-slate-600 font-normal">/ 4</span>
                  <span
                    class="w-3.5 h-3.5 rounded-full flex items-center justify-center text-[9px]"
                    :class="
                      (char.materialCharOd || 0) >= 4
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/80'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200/50 dark:border-slate-700'
                    "
                  >
                    <template v-if="(char.materialCharOd || 0) >= 4">✓</template>
                    <template v-else>
                      <svg
                        class="w-2 h-2"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="3"
                      >
                        <path
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          d="M20 12H4"
                        />
                      </svg>
                    </template>
                  </span>
                </div>
              </div>

              <!-- 商店奥德兑换 -->
              <div
                class="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl flex items-center justify-between gap-3 shadow-xs transition-all hover:border-[#45a6d5]/50 hover:bg-sky-50/30 dark:hover:bg-sky-950/30 cursor-pointer shrink-0"
                @click="emit('task-click', char, 'breezeCharOd', 'exchangeCharOD')"
                v-if="getGroup(char.group)?.premiumMember"
              >
                <div class="flex items-center gap-1.5 min-w-0">
                  <div class="w-1.5 h-1.5 rounded-full bg-[#45a6d5] shrink-0"></div>
                  <span
                    class="font-bold text-slate-700 dark:text-slate-200 text-[11px] truncate"
                    >商店奥德</span
                  >
                </div>
                <div class="flex items-center gap-1 font-black text-[11px] shrink-0">
                  <span
                    :class="
                      (char.breezeCharOd || 0) >= 4
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[#45a6d5] dark:text-sky-400'
                    "
                  >
                    {{ char.breezeCharOd || 0 }}
                  </span>
                  <span class="text-slate-300 dark:text-slate-600 font-normal"
                    >/ {{ char.breezeCharOd || 4 }}</span
                  >
                  <span
                    class="w-3.5 h-3.5 rounded-full flex items-center justify-center text-[9px]"
                    :class="
                      (char.breezeCharOd || 0) >= 4
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/80'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200/50 dark:border-slate-700'
                    "
                  >
                    <template v-if="(char.breezeCharOd || 0) >= 4">✓</template>
                    <template v-else>
                      <svg
                        class="w-2 h-2"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="3"
                      >
                        <path
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          d="M20 12H4"
                        />
                      </svg>
                    </template>
                  </span>
                </div>
              </div>
            </div>

            <!-- 右侧：总计点数（自动靠右，绝不挤压卡片） -->
            <span class="text-slate-500 dark:text-slate-400 shrink-0">
              总计:
              <strong class="text-slate-700 dark:text-slate-200 font-bold">
                {{ (char.energy || 0) + (char.storedEnergy || 0) }}
              </strong>
              点
            </span>
          </div>
        </div>
      </template>
    </div>
  </div>
  <!-- ================= 表格模式 ================= -->
  <div
    v-if="characters.length > 0 && currentMode == 'table' && charactersTable.length > 0"
    class="w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm"
  >
    <div class="w-full overflow-x-auto">
      <table class="border-collapse text-xs table-fixed w-max">
        <thead>
          <tr
            class="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700"
          >
            <!-- 角色：锁定绝对宽度，防止缩放 -->
            <th
              class="sticky left-0 z-30 w-[100px] px-3 py-3 text-center font-black text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700"
            >
              角色
            </th>

            <!-- 奥德能量 -->
            <th
              class="w-[350px] px-3 py-3 text-left font-black text-slate-600 dark:text-slate-300"
              v-if="fields.showEnergy"
            >
              <button
                type="button"
                class="w-full flex items-center justify-between gap-2 group select-none"
                @click="
                  () => {
                    if (currentModeTableConfig.energySort === null) {
                      currentModeTableConfig.energySort = 'desc';
                    } else if (currentModeTableConfig.energySort === 'desc') {
                      currentModeTableConfig.energySort = 'asc';
                    } else {
                      currentModeTableConfig.energySort = null;
                    }
                  }
                "
              >
                <span class="flex items-center gap-1.5 truncate">
                  <span>奥德能量</span>

                  <!-- 当前排序方向 -->
                  <span
                    class="flex flex-col items-center justify-center w-5 h-5 rounded-md text-slate-400 dark:text-slate-500 group-hover:bg-slate-100 dark:group-hover:bg-slate-700 transition-all shrink-0"
                    :class="
                      currentModeTableConfig.energySort === 'asc'
                        ? 'text-[#45a6d5] bg-sky-50 dark:bg-sky-950/50'
                        : ''
                    "
                  >
                    <svg
                      class="w-2.5 h-2.5 -mb-0.5 transition-all"
                      :class="
                        currentModeTableConfig.energySort === 'asc'
                          ? 'text-[#45a6d5]'
                          : 'text-slate-300 dark:text-slate-600'
                      "
                      viewBox="0 0 12 12"
                      fill="currentColor"
                    >
                      <path d="M6 2L10 6H2L6 2Z" />
                    </svg>

                    <svg
                      class="w-2.5 h-2.5 -mt-0.5 transition-all"
                      :class="
                        currentModeTableConfig.energySort === 'desc'
                          ? 'text-[#45a6d5]'
                          : 'text-slate-300 dark:text-slate-600'
                      "
                      viewBox="0 0 12 12"
                      fill="currentColor"
                    >
                      <path d="M6 10L2 6H10L6 10Z" />
                    </svg>
                  </span>
                </span>

                <!-- 当前排序文字 -->
                <span
                  v-if="currentModeTableConfig.energySort === 'asc'"
                  class="text-[9px] font-bold text-[#45a6d5] shrink-0"
                >
                  升序
                </span>

                <span
                  v-else-if="currentModeTableConfig.energySort === 'desc'"
                  class="text-[9px] font-bold text-[#45a6d5] shrink-0"
                >
                  降序
                </span>
              </button>
            </th>

            <!-- 本周副本 -->
            <th
              class="w-[130px] px-3 py-3 text-center font-black text-slate-600 dark:text-slate-300"
              v-if="fields.showDungeons"
            >
              本周副本
            </th>

            <!-- 本周吉纳 -->
            <th
              class="w-[230px] px-3 py-3 text-center font-black text-slate-600 dark:text-slate-300"
              v-if="fields.showDungeonsKina"
            >
              本周吉纳
            </th>

            <!-- 圣域 -->
            <th
              class="w-[130px] px-3 py-3 text-center font-black text-slate-600 dark:text-slate-300"
              v-if="fields.showSanctuary"
            >
              圣域副本
            </th>

            <!-- ⭐ 动态任务：强制锁死宽度，防止因权限控制列显隐导致被拉伸 -->
            <th
              v-for="task in visibleTasks"
              :key="`head-${task.key}`"
              class="w-[70px] min-w-[70px] max-w-[70px] px-1 py-3 text-center font-black text-slate-600 dark:text-slate-300 whitespace-nowrap overflow-hidden text-ellipsis"
            >
              {{ task.name }}
            </th>

            <!-- 备注 -->
            <th
              class="w-[280px] px-3 py-3 text-center font-black text-slate-600 dark:text-slate-300"
              v-if="fields.showNotes"
            >
              备注
            </th>

            <!-- 操作：右侧固定 -->
            <th
              class="sticky right-0 z-30 w-[180px] px-3 py-3 text-center font-black text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700"
            >
              操作
            </th>
          </tr>
        </thead>

        <tbody>
          <tr
            v-for="char in charactersTable"
            :key="char.characterId || char.id"
            class="group border-b border-slate-100 dark:border-slate-800 last:border-b-0 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
            :class="char.locked ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''"
          >
            <!-- ================================================= -->
            <!-- 角色 -->
            <!-- ================================================= -->
            <td
              class="sticky left-0 z-20 px-3 py-3 bg-white dark:bg-slate-900 border-r border-slate-100 dark:border-slate-800"
              :class="char.locked ? 'bg-slate-50 dark:bg-slate-800/50' : ''"
            >
              <div class="flex items-center gap-2.5 min-w-0">
                <!-- 左侧：头像与锁（上下纵向排列） -->
                <div class="flex flex-col items-center gap-2 shrink-0">
                  <!-- 头像 -->
                  <div
                    class="w-9 h-9 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 flex items-center justify-center shrink-0 shadow-sm"
                  >
                    <img
                      v-if="char.profileImage && !char._imgError"
                      :src="getProfileImageUrl(char)"
                      alt="avatar"
                      class="w-full h-full object-cover"
                      @error="char._imgError = true"
                    />
                    <!-- 没有头像时，默认展示角色名称的第一个字 -->
                    <span
                      v-else
                      class="text-xs font-black text-slate-500 dark:text-slate-400"
                    >
                      {{ char.characterName ? char.characterName.charAt(0) : "游" }}
                    </span>
                  </div>

                  <!-- 锁按钮 -->
                  <button
                    type="button"
                    class="w-8 h-8 rounded-xl flex items-center justify-center border transition-all shrink-0"
                    :class="
                      char.locked
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 border-amber-200 dark:border-amber-800/60'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 border-slate-200 dark:border-slate-700/60'
                    "
                    @click="emit('toggle-lock', char)"
                    title="锁定/解锁状态"
                  >
                    <svg
                      v-if="char.locked"
                      class="w-4 h-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      stroke-width="2"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                      />
                    </svg>

                    <svg
                      v-else
                      class="w-4 h-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      stroke-width="2"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6v6a2 2 0 002 2z"
                      />
                    </svg>
                  </button>
                </div>

                <!-- 名称区域 -->
                <div class="min-w-0 flex-1">
                  <div
                    class="flex items-center gap-1.5 cursor-pointer"
                    @click="emit('task-click', char, '', 'globalModifyCharacter')"
                  >
                    <span
                      class="font-black text-slate-800 dark:text-slate-100 truncate max-w-[130px]"
                    >
                      {{ char.characterName || "未命名角色" }}
                    </span>

                    <span
                      v-if="getGroup(char.group)?.primaryAccountID === char.characterId"
                      class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#45a6d5] text-white shrink-0"
                    >
                      主账号
                    </span>
                    <div class="flex items-center gap-1 mt-1">
                      <button
                        v-if="typeof char.characterId === 'string'"
                        type="button"
                        class="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center"
                        :disabled="char.isRefreshing"
                        @click.stop="emit('toggle-refresh', char)"
                      >
                        <svg
                          class="w-3.5 h-3.5"
                          :class="{ 'animate-spin': char.isRefreshing }"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="2"
                          viewBox="0 0 24 24"
                        >
                          <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                          />
                        </svg>
                      </button>

                      <span class="text-[9px] text-sky-600/70">
                        {{ getDaysAgoText(char?.profileLastUpdatedAt) }}
                      </span>
                    </div>
                  </div>

                  <!-- 等级、种族、服务器（极简紧凑） -->
                  <div
                    class="text-[9px] font-bold text-slate-400 dark:text-slate-400 mt-0.5 flex items-center gap-1 truncate"
                    @click="emit('task-click', char, '', 'globalModifyCharacter')"
                  >
                    <span>Lv.{{ char.characterLevel || 1 }}</span>
                    <span>·</span>
                    <span class="truncate">{{ char.raceName || "未知种族" }}</span>
                    <template v-if="char.serverName">
                      <span>·</span>
                      <span class="truncate">{{ char.serverName }}</span>
                    </template>
                    <template v-if="char.combatPower">
                      <span>·</span>
                      <span class="truncate">
                        {{ formatCombatPower(char.combatPower) }}</span
                      >
                    </template>
                  </div>

                  <div class="flex items-center gap-1.5 mt-1 min-w-0">
                    <span
                      class="shrink-0 inline-flex items-center gap-0.5 px-1 py-[1px] rounded text-[9px] font-black border"
                      :class="getCharSource(char).badge"
                      :title="`来源：${getCharSource(char).label}`"
                    >
                      <span
                        class="w-1 h-1 rounded-full"
                        :class="getCharSource(char).dot"
                      ></span>
                      {{ getCharSource(char).label }}
                    </span>
                    <span
                      class="text-[10px] font-bold text-sky-600/90 dark:text-sky-400/90 truncate"
                    >
                      所属账号：【{{ getGroup(char.group)?.name || "未绑定分组" }}】
                    </span>
                  </div>
                  <div
                    class="inline-flex items-center gap-1.5 px-2 py-0.5 mt-1 rounded-md text-[10px] font-black border transition-all truncate"
                    :class="{
                      'bg-slate-100 dark:bg-slate-800/80 text-slate-400 border-slate-200 dark:border-slate-700/60':
                        getGroupVIPInfo(char.group).status === 'none' ||
                        getGroupVIPInfo(char.group).status === 'expired',
                      'bg-rose-50 dark:bg-rose-950/60 text-rose-500 dark:text-rose-400 border-rose-200 dark:border-rose-800/60 animate-pulse':
                        getGroupVIPInfo(char.group).status === 'urgent',
                      'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800/50':
                        getGroupVIPInfo(char.group).status === 'warning',
                      'bg-sky-50 dark:bg-sky-950/50 text-[#45a6d5] border-sky-200 dark:border-sky-800/50':
                        getGroupVIPInfo(char.group).status === 'normal',
                    }"
                  >
                    <!-- 会员图标 -->
                    <svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="currentColor">
                      <path
                        d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z"
                      />
                    </svg>

                    <span class="truncate">
                      {{ getGroupVIPInfo(char.group).text }}
                    </span>
                  </div>
                </div>
              </div>
            </td>

            <!-- ================================================= -->
            <!-- 基础信息 -->
            <!-- ================================================= -->
            <!-- <td class="px-3 py-3">
              <div
                class="cursor-pointer"
                @click="emit('task-click', char, '', 'globalModifyCharacter')"
              >
                <div class="font-black text-slate-700 dark:text-slate-200">
                  Lv.{{ char.characterLevel || 1 }}
                </div>

                <div class="text-[10px] text-slate-400 dark:text-slate-500">
                  {{ char.raceName || "未知种族" }}
                </div>

                <div
                  v-if="char.combatPower"
                  class="text-[10px] font-bold text-purple-600 dark:text-purple-400"
                >
                  战斗力 {{ formatCombatPower(char.combatPower) }}
                </div>
              </div>
            </td> -->

            <!-- ================================================= -->
            <!-- 奥德能量 -->
            <!-- ================================================= -->
            <td class="px-3 py-3 align-middle" v-if="fields.showEnergy">
              <div
                class="min-w-[150px] p-3 rounded-2xl bg-gradient-to-br from-sky-50 via-white to-cyan-50 dark:from-sky-950/60 dark:via-slate-900 dark:to-cyan-950/40 border border-sky-200/80 dark:border-sky-800/70 cursor-pointer shadow-sm hover:shadow-md hover:border-[#45a6d5] transition-all active:scale-[0.98]"
                @click="emit('task-click', char, '', 'globalSimpleEnergy')"
              >
                <!-- 总能量 -->
                <div class="mt-2 flex items-end justify-center gap-1">
                  <span
                    class="text-2xl leading-none font-black tracking-tight text-[#2389bd] dark:text-[#72c4ea]"
                  >
                    {{ (char.energy || 0) + (char.storedEnergy || 0) }}
                  </span>

                  <span class="mb-0.5 text-[10px] font-bold text-slate-400"> 奥德 </span>
                </div>

                <!-- 基础 / 存储 -->
                <div
                  class="mt-3 pt-2 border-t border-sky-100 dark:border-sky-900/60 grid grid-cols-2 gap-2"
                >
                  <div class="text-center">
                    <div class="text-[9px] text-slate-400 dark:text-slate-500">基础</div>

                    <div class="mt-0.5 text-xs font-black text-[#45a6d5]">
                      {{ char.energy || 0 }}
                    </div>
                  </div>

                  <div class="text-center border-l border-sky-100 dark:border-sky-900/60">
                    <div class="text-[9px] text-slate-400 dark:text-slate-500">存储</div>

                    <div class="mt-0.5 text-xs font-black text-amber-500">
                      {{ char.storedEnergy || 0 }}
                    </div>
                  </div>
                </div>
              </div>
            </td>

            <!-- ================================================= -->
            <!-- 本周副本 -->
            <!-- ================================================= -->
            <td class="px-3 py-3" v-if="fields.showDungeons">
              <div class="flex flex-col gap-1.5">
                <button
                  type="button"
                  class="flex items-center justify-between px-2.5 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/30"
                  @click="emit('task-click', char, 'expedition', 'consumExpedition')"
                >
                  <span>远征</span>

                  <span class="font-black text-[#45a6d5]">
                    {{ getThisWeekRunCount(char, "expedition") }}
                  </span>
                </button>

                <button
                  type="button"
                  class="flex items-center justify-between px-2.5 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/30"
                  @click="emit('task-click', char, 'surpass', 'consumSurpass')"
                >
                  <span>超越</span>

                  <span class="font-black text-purple-600">
                    {{ getThisWeekRunCount(char, "surpass") }}
                  </span>
                </button>
              </div>
            </td>

            <!-- ================================================= -->
            <!-- 本周吉纳 -->
            <!-- ================================================= -->
            <td class="px-3 py-3" v-if="fields.showDungeonsKina">
              <div class="grid grid-cols-2 gap-1.5">
                <div class="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-center">
                  <div class="text-[9px] text-slate-400">非绑</div>

                  <div class="font-black text-amber-600">
                    {{ getThisWeekKinaStats(char.runLogs).unbound }}
                  </div>
                </div>

                <div
                  class="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-center"
                >
                  <div class="text-[9px] text-slate-400">绑定</div>

                  <div class="font-black text-emerald-600">
                    {{ getThisWeekKinaStats(char.runLogs).bound }}
                  </div>
                </div>
              </div>
            </td>
            <!-- ================================================= -->
            <!-- 圣域 -->
            <!-- ================================================= -->
            <td class="px-3 py-3 align-center" v-if="fields.showSanctuary">
              <div class="flex items-center justify-center gap-1.5">
                <button
                  v-for="(maxLimit, bossKey) in {
                    s1: 1,
                    s2: 1,
                    s3: 1,
                    s4: 1,
                    ...char.sanctuary,
                  }"
                  :key="bossKey"
                  type="button"
                  class="min-w-[68px] px-2 py-2 rounded-xl border transition-all"
                  :class="
                    (char.sanctuaryRuns?.[bossKey] || 0) >= maxLimit
                      ? 'bg-slate-100/80 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 opacity-60'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-[#45a6d5] hover:shadow-sm active:scale-95'
                  "
                  @click="handleConsumeSanctuaryDblClick(char, bossKey, 'sanctuary')"
                >
                  <div
                    class="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase"
                  >
                    圣域 {{ bossKey }}
                  </div>

                  <div class="mt-1 font-black">
                    <span
                      :class="
                        (char.sanctuaryRuns?.[bossKey] || 0) >= maxLimit
                          ? 'text-slate-400 dark:text-slate-500'
                          : 'text-amber-600 dark:text-amber-400'
                      "
                    >
                      {{ Math.max(0, maxLimit - (char.sanctuaryRuns?.[bossKey] || 0)) }}
                    </span>

                    <span class="text-slate-400 font-normal"> / {{ maxLimit }} </span>
                  </div>
                </button>
              </div>
            </td>

            <!-- ================================================= -->
            <!-- ⭐ 动态任务：次元袭击 / 其他任务全部自动进入 -->
            <!-- ================================================= -->

            <td
              v-for="task in visibleTasks"
              :key="`${char.characterId}-${task.key}`"
              class="px-3 py-3"
            >
              <!-- 有数量的任务 -->
              <div v-if="task.hasCount(char)" class="min-w-[120px]">
                <button
                  type="button"
                  class="w-full min-h-[52px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#45a6d5] transition-all"
                  @click="
                    handleTaskClickWithDblClick(
                      char,
                      task.key,
                      task.type.includes('flag') ? task.key : 'weeklydaily'
                    )
                  "
                >
                  <div class="text-[10px] text-slate-400 truncate">
                    {{ task.name }}
                  </div>

                  <div class="mt-1 font-black text-slate-700 dark:text-slate-200">
                    {{ task.getCountText(char) }}
                  </div>
                </button>
              </div>

              <!-- 没有数量，按照 flag 类任务处理 -->
              <button
                v-else
                type="button"
                class="w-full min-h-[52px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-[#45a6d5] transition-all"
                @click="handleTaskClickWithDblClick(char, task)"
              >
                <div class="text-[10px] text-slate-400 truncate">
                  {{ task.name }}
                </div>

                <div class="mt-1 font-black text-slate-500">
                  {{ task.getCountText(char) }}
                </div>
              </button>
            </td>

            <!-- ================================================= -->
            <!-- 备注 -->
            <!-- ================================================= -->
            <td class="px-3 py-3" v-if="fields.showNotes">
              <textarea
                :value="char.note || ''"
                :disabled="char.locked"
                rows="2"
                placeholder="点击添加备注..."
                class="w-full min-w-[180px] bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/60 px-2.5 py-2 rounded-xl text-xs font-bold resize-none outline-none"
                @change="(e) => emit('text-change', char, 'note', e.target.value)"
              ></textarea>
            </td>

            <!-- ================================================= -->
            <!-- 操作 -->
            <!-- ================================================= -->
            <td
              class="sticky right-0 z-20 px-3 py-3 bg-white dark:bg-slate-900 border-l border-slate-100 dark:border-slate-800"
              :class="char.locked ? 'bg-slate-50 dark:bg-slate-800/50' : ''"
            >
              <div class="flex flex-col gap-1.5">
                <button
                  type="button"
                  class="w-full px-2.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-black text-[10px]"
                  @click="emit('click-gameplay', char, 'consume')"
                >
                  游玩消耗 / 补充
                </button>

                <button
                  type="button"
                  class="w-full px-2.5 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-[#45a6d5] font-black text-[10px]"
                  @click="emit('task-click', char, '', 'globalModifyCharacter')"
                >
                  编辑角色
                </button>
                <button
                  type="button"
                  class="w-full px-2.5 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-[#45a6d5] font-black text-[10px]"
                  @click="emit('task-click', char, '', 'globalVip')"
                >
                  会员管理
                </button>
                <button
                  type="button"
                  class="w-full px-2.5 py-2 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 font-black text-[10px] disabled:opacity-50 disabled:cursor-not-allowed"
                  :disabled="char.locked"
                  @click="emit('delete', char)"
                >
                  删除角色
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 横向滚动提示 -->
    <div
      class="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-50/80 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-400"
    >
      <span>↔</span>
      <span> 表格内容较多，可左右滑动查看完整信息 </span>
    </div>
  </div>
</template>
