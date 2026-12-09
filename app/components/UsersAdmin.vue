<script setup>
import { ref, computed, onMounted } from "vue";
import { useSupabaseClient, useSupabaseUser } from "#imports";
import {
  getLocalGameData,
  clearLocalGameData,
  getLocalCardConfig,
  saveLocalCardConfig,
} from "~/utils/indexedDb";
import {
  formatServerDisplay,
  getServerById,
  getServerShortNameById,
  getServersByRace,
  parseNameWithServerShort,
  hasValidBrackets,
} from "~/utils/aionServers";
import {
  getKrServersByRace,
  getKrServerById,
  getKrRealServerId,
  toKrOffsetServerId,
  formatKrServerDisplay,
  parseKrNameWithServerShort,
} from "~/utils/aionKrServers";
import {
  globalRegionList,
  getGlobalServersByRegionRace,
  getGlobalServerById,
  getGlobalRealServerId,
  toGlobalOffsetServerId,
  formatGlobalServerDisplay,
  parseGlobalNameWithServerShort,
} from "~/utils/aionGlobalServers";
import {
  getRegionByServerId,
  getRegionLabelByServerId,
  getCharRegion,
} from "~/utils/serverRegion";
import { formatCombatPower } from "~/utils/formatCombatPower";
import GroupCharacterPanel from "./components/GroupCharacterPanel.vue";
import GlobalModal from "./GlobalModal.vue";
import cloneDeep from "lodash/cloneDeep";
import { dungeonDecayRules } from "./config/userAdmin";
import { useGameRefresh } from "@/composables/useGameRefresh";
import {
  characterClasses,
  twToScMap,
  parseLogTimestamp,
  defGameData,
  updateLogs,
  localDeployPackage,
} from "./config/userAdmin";
import { useGameStore } from "@/stores/useGameStore";
import { getKinahOdSate } from "./config/userAdmin.js";
import { calcPremiumRemainingDays } from "@/utils/index.ts";
const gameStore = useGameStore();
const client = useSupabaseClient();
const user = useSupabaseUser();
// 纯本地模式（pnpm dev:nosupabase）：不登录、不访问 Supabase，仅使用 IndexedDB
const noSupabase = useNoSupabaseMode();
const { executeDataRefresh } = useGameRefresh();

// 游戏数据结构 参考 docs/多角色管理模块相关.md
// if (!gameStore.gameData) {
//   gameStore.setGameData(cloneDeep(defGameData));
// }

const groupOpen = ref(false);
const settingsOpen = ref(false);
const pickerOpen = ref(false);
const pickerOpenOther = ref({
  type: "",
});
const pickerTab = ref("search");
const { $alert, $confirm, $loading, $version, $toast } = useNuxtApp();
const isRefreshing = ref(false);

// 控制新增角色弹窗状态
const showAddCharModal = ref(false);
const saving = ref(false);
const groupCharacterPanelRef = ref(null);

//y验证规则放回返
const validationResult = ref({
  isValid: true,
  invalidFields: [],
  errors: {},
});
// 验证规则配置数组
const characterValidationRules = [
  // 1. 基础奥德能量 (energy)
  {
    field: "energy",
    label: "基础奥德能量",
    validate: (form, context) => {
      console.log(
        `🔍 [UsersAdmin:124] %c form,context: `,
        "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
        form,
        context
      );
      const val = Number(form.energy) || 0;
      const maxLimit =
        form.premiumMember ||
        newCharGroupForm.value?.premiumMember ||
        context?.groups?.premiumMember
          ? 840
          : 560;
      return val <= maxLimit;
    },
    message: () => "特级会员状态下能量上限为840，未开通上限为560，当前值超出限制",
  },
  // 2. 存储奥德能量 (storedEnergy)
  {
    field: "storedEnergy",
    label: "存储奥德能量",
    validate: (form) => (Number(form.storedEnergy) || 0) <= 2000,
    message: () => "存储/积压奥德能量不能超过2000",
  },
  //  噩梦次数 (nightmareCount)
  {
    field: "nightmareCount",
    label: "噩梦次数",
    validate: (form) => (Number(form.nightmareCount) || 0) <= 14,
    message: () => "噩梦次数不能超过14次",
  },
  //  存储噩梦次数 (storedNightmareCount)
  {
    field: "storedNightmareCount",
    label: "存储噩梦次数",
    validate: (form) => (Number(form.storedNightmareCount) || 0) <= 30,
    message: () => "存储噩梦次数不能超过30次",
  },
  //  觉醒战次数 (awakening) - 服务器共享（组内共用），配置写入分组
  {
    field: "awakening",
    label: "觉醒战次数",
    validate: (form) => (Number(form.awakening) || 0) <= 9,
    message: () => "次数不能超过9次",
  },
  //  存储觉醒战次数 (storedAwakening) - 组内共享校验
  {
    field: "storedAwakening",
    label: "存储觉醒战次数",
    validate: () => totalGroupStoredAwakening.value <= 30,
    message: () => "同组账号下存储觉醒战次数总和不能超过30次",
  },

  // 7. 圣域副本 s1
  {
    field: "sanctuary.s1", // 对应表单中的嵌套路径
    label: "圣域副本 s1",
    validate: (form) => {
      const s1 = form.sanctuary?.s1 ?? 0;
      return Number(s1) <= 10;
    },
    message: () => "圣域 s1 次数不能超过10次",
  },
  // 8. 圣域副本 s2
  {
    field: "sanctuary.s2",
    label: "圣域副本 s2",
    validate: (form) => {
      const s2 = form.sanctuary?.s2 ?? 0;
      return Number(s2) <= 10;
    },
    message: () => "圣域 s2 次数不能超过10次",
  },
  // 9. 圣域副本 s3
  {
    field: "sanctuary.s3",
    label: "圣域副本 s3",
    validate: (form) => {
      const s3 = form.sanctuary?.s3 ?? 0;
      return Number(s3) <= 10;
    },
    message: () => "圣域 s3 次数不能超过10次",
  },
  // 10. 特级会员剩余天数（前置条件：开启了特级会员 且 非同组共享）
  {
    field: "premiumMemberDay",
    label: "特级会员剩余天数",
    validate: (form) => {
      // 前置条件：必须开启了特级会员，且不是同组共享状态
      const isSelfMember = form.premiumMember && !getCharGroup.value?.premiumMember;
      if (!isSelfMember) return true; // 未开启或共享状态无需校验此项

      const days = Number(form.premiumMemberDay) || 0;
      // 必须大于0且不能超过30天
      return days > 0 && days <= 30;
    },
    message: (form) => {
      const days = Number(form.premiumMemberDay) || 0;
      if (days <= 0) return "请输入有效的特级会员剩余天数";
      return "特级会员剩余天数不能超过 30 天";
    },
  },
  //  group 的完美校验规则
  {
    field: "group",
    label: "所属分组",
    validate: (form) => {
      // 只要 group 有值（不是 null、undefined、空字符串），就判定通过！
      const val = form?.group;
      return val !== null && val !== undefined && val !== "";
    },
    message: () => "请选择所属分组",
  },

  //  战场 (battlefield)
  {
    field: "battlefield",
    label: "战场次数",
    validate: (form) => (Number(form.battlefield) || 0) <= 3,
    message: () => "战场次数不能超过3次",
  },
];

const weeklyGroupTaskList = [
  {
    key: "breezeAccountOd",
    label: "物质变换账号奥德",
    target: 16,
  },
  {
    key: "materialAccountOd",
    label: "商店奥德",
    target: 16,
  },
  {
    key: "breezeReviveStone",
    label: "周复活石",
    target: 7,
  },
  {
    key: "breezeRiftTicket",
    label: "未知缝隙",
    target: 21,
  },
  {
    key: "breezeDailyTicket",
    label: "完成卷（每日）",
    target: 21,
  },
  {
    key: "breezeNightmareTicket",
    label: "完成卷（噩梦）",
    target: 14,
  },
  {
    key: "regionACount",
    label: "地区 A 指令",
    target: 12,
  },
  {
    key: "regionBCount",
    label: "地区 B 指令",
    target: 12,
  },
];

//分组验证规则配置数据
const groupValidationRules = [
  {
    field: "premiumMemberDay",
    label: "特级会员剩余天数",
    validate: (form) => {
      // 前置条件：必须开启了特级会员，且不是同组共享状态
      const isSelfMember = form.premiumMember && !getCharGroup.value?.premiumMember;
      if (!isSelfMember) return true; // 未开启或共享状态无需校验此项

      const days = Number(form.premiumMemberDay) || 0;
      // 必须大于0且不能超30天
      return days > 0 && days <= 30;
    },
    message: (form) => {
      const days = Number(form.premiumMemberDay) || 0;
      if (days <= 0) return "请输入有效的特级会员剩余天数";
      return "特级会员剩余天数不能超过 30 天";
    },
  },
  //  成长副本次数 (dailyRuns)
  {
    field: "dailyRuns",
    label: "成长副本次数",
    validate: (form) => (Number(form.dailyRuns) || 0) <= 14,
    message: () => "成长副本次数不能超过14次",
  },
  //  存储成长副本次数 (storedDailyRuns) - 组内共享校验
  {
    field: "storedDailyRuns",
    label: "存储成长副本次数",
    validate: (form, context = {}) => {
      const total = totalGroupStoredDailyRuns.value;
      return total <= 30;
    },
    message: () => "同组账号下存储成长副本次数总和不能超过30次",
  },
  // 古树庆典小游戏挑战次数校验（组内共用）

  {
    field: "minigameCount",
    label: "古树庆典小游戏挑战次数",
    validate: (form) => (Number(form.minigameCount) || 0) <= 14,
    message: () => "古树庆典小游戏挑战次数不能超过14次",
  },

  // 古树庆典小游戏存储补充次数校验（组内共享上限 30）
  {
    field: "storedMinigameCount",
    label: "古树庆典小游戏存储补充次数",
    validate: (form, context = {}) => {
      const total = totalGroupStoredMinigameCount.value;
      return total <= 30;
    },
    message: () => "同组账号下古树庆典小游戏存储补充次数总和不能超过30次",
  },
  // 次元袭击挑战次数校验（组内共用）
  {
    field: "dimensionalCount",
    label: "次元袭击挑战次数",
    validate: (form) => (Number(form.dimensionalCount) || 0) <= 7,
    message: () => "次元袭击挑战次数不能超过7次",
  },
  // 次元袭击存储补充次数校验（组内共享上限 30）
  {
    field: "storedDimensionalCount",
    label: "次元袭击存储补充次数",
    validate: (form, context = {}) => {
      const total = totalGroupStoredDimensionalCount.value;
      return total <= 30;
    },
    message: () => "同组账号下次元袭击存储补充次数总和不能超过30次",
  },
];

// 新增角色的表单数据一角色的默认数据
const newCharForm = ref({
  nightmareCount: 14, //噩梦次数
  dailyRuns: 14, //成长副本次数
  //圣域
  sanctuary: {
    s1: 1,
    s2: 1,
    s3: 1,
  },
});
// 新增角色的表单数据组默认数据
let defGroup = {
  //成长副本刷新规则：服务器共享（既同一组内共享），每周三5点更新，固定14次

  //输入框占位
  dailyRunsInput: 0,
  storedDailyRunsInput: 0,
  /** 成长副本挑战次数 */
  dailyRuns: 0,
  /** 成长副本补充挑战次数 服务器共享（既同一组内共享），30次上限*/
  storedDailyRuns: 0,
  /** 成长副本次数最后更新时间 */
  lastDailyRunsUpdate: "",

  minigameCountInput: 0,
  storedMinigameCountInput: 0,
  //古树庆典小游戏刷新规则：服务器共享（既同一组内共享），于每天5点恢复2次 minigameCount ，上限恢复上限14次
  /** 古树庆典小游戏的次数 */
  minigameCount: 0,
  /** 补充古树庆典小游戏副本次数 */
  storedMinigameCount: 0,
  /** 补充古树庆典小游戏副本次数最后更新时间 */
  lastMinigameUpdate: "",

  dimensionalCountInput: 0,
  storedDimensionalCountInput: 0,
  //次元袭击刷新规则：服务器共享（既同一组内共享），于每天5点恢复2次 dimensionalCount ，上限恢复上限14次
  /** 次元袭击的次数 */
  dimensionalCount: 0,
  /** 补充次元袭击次数 */
  storedDimensionalCount: 0,
  /** 次元袭击次数最后更新时间 */
  lastDimensionalUpdate: "",

  awakeningInput: 0,
  storedAwakeningInput: 0,
  //觉醒战刷新规则：服务器共享（既同一组内共享），每周三5点重置/恢复9次
  /** 觉醒战的次数 */
  awakening: 0,
  /** 补充觉醒战次数 */
  storedAwakening: 0,
  /** 觉醒战次数最后更新时间 */
  lastAwakeningUpdate: "",
};
const newCharGroupForm = ref(cloneDeep(defGroup));
const gameData = computed({
  get: () => gameStore.gameData || defGameData,
  //   set: (val) => gameStore.setGameData(val, "UsersAdmin中"),
});

// 数据相关通用配置
const gameDataOptions = ref({
  activeTeamFilter: null, //小队筛选 选中
});
// 当前 Tab 下可用的小队列表
const availableTeams = computed(() => {
  if (!gameData.value.teams || !gameData.value.characters) return [];

  // 1. 如果是“全部角色”，直接返回所有小队
  if (activeTabGroup.value === "all") {
    return gameData.value.teams;
  }

  // 2. 如果是某个具体分组，找出当前分组下的所有角色
  const currentGroupCharacters = gameData.value.characters.filter(
    (c) => c.group === activeTabGroup.value
  );

  // 3. 找出包含这些角色的所有小队（或者你通过 teamId 关联）
  // 假设你的角色对象里记录了所属队伍的 ID，比如 c.teamId 或者 c.team
  return gameData.value.teams.filter((team) => {
    // 检查该小队里是否有成员属于当前分组
    return currentGroupCharacters?.some((c) => c.teamId?.includes(team.id));
  });
});
//顶部统计面板开始

// 获取当前系统日期的标准字符串格式 (例如: "2026-08-02")
const getTodayDateStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};
// 1. 总角色数计算
const totalCharacters = computed(() => gameData.value.characters?.length || 0);

// 2. 获取所有分组及其签到状态（自动过滤掉角色数量为 0 的空分组）
const allGroups = computed(() => {
  const characters = gameData.value.characters || [];
  const groups = gameData.value?.groups || [];
  const groupMap = new Map();

  // 统计每个分组下的角色数，并收集分组签到状态与会员剩余天数
  characters.forEach((char) => {
    if (char.group) {
      if (!groupMap.has(char.group)) {
        let targetGroup = groups.find((g) => g.id === char.group);

        // 调用独立方法计算精准剩余天数
        let premiumRemainingMemberDay = targetGroup?.premiumMember
          ? calcPremiumRemainingDays(
              targetGroup?.premiumEndTime,
              targetGroup?.premiumMemberDay
            )
          : 0;

        groupMap.set(char.group, {
          name: targetGroup?.name || "未命名分组",
          groupId: char.group,
          premiumMember: !!targetGroup?.premiumMember,
          premiumRemainingMemberDay, // 精准剩余天数
          dailySignIn: !!targetGroup?.dailySignIn,
          premiumMemberDay: targetGroup?.premiumMemberDay,
          dailySignIn: !!targetGroup?.dailySignIn,
          count: 0,
        });
      }
      groupMap.get(char.group).count++;
    }
  });

  // 转换为数组并过滤掉没有角色的组
  let filteredGroups = Array.from(groupMap.values()).filter((group) => group.count > 0);
  return filteredGroups;
});

// 根据分组id 获取gameData 分组对象
const getGroupById = (groupId) => {
  return gameData.value?.groups?.find((g) => g.id === groupId) || defGroup;
};

// 3. 总奥德能量计算
const totalEnergy = computed(() => {
  if (!gameData.value?.characters) return 0;
  if (activeTabGroup.value != "all") {
    return gameData.value?.characters
      ?.filter((char) => char.group === activeTabGroup.value)
      ?.reduce((acc, char) => {
        return acc + (char.energy || 0) + (char.storedEnergy || 0);
      }, 0);
  } else {
    return gameData.value?.characters?.reduce((acc, char) => {
      return acc + (char.energy || 0) + (char.storedEnergy || 0);
    }, 0);
  }
});

// 4. 今日收益吉纳数（从 runLogs 过滤当日并根据 activeTabGroup 归属分组计算）
const activeGroupKinaStats = computed(() => {
  const today = getTodayDateStr();
  let targetLogs = [];

  const chars =
    activeTabGroup.value === "all"
      ? gameData.value.characters || []
      : (gameData.value.characters || []).filter((c) => c.group === activeTabGroup.value);

  // 收集目标角色下的 runLogs
  chars.forEach((char) => {
    if (char.runLogs && Array.isArray(char.runLogs)) {
      targetLogs.push(...char.runLogs);
    }
  });

  if (gameData.value.runLogs && Array.isArray(gameData.value.runLogs)) {
    targetLogs = gameData.value.runLogs;
  }

  // 筛选出属于今天的日志
  const todayLogs = targetLogs.filter((log) => log.date === today);

  let totalGain = 0;
  let totalBound = 0;

  todayLogs.forEach((log) => {
    totalGain += Number(log.kinaGain || 0);
    totalBound += Number(log.boundKinaGain || 0);
  });

  return {
    kinaGain: totalGain.toFixed(1),
    boundKinaGain: totalBound.toFixed(1),
    total: (totalGain + totalBound).toFixed(1),
  };
});

/**
 * 判断日志是否在本周三 05:00 ~ 下周三 05:00 周期内
 */
const isLogThisWeek = (log) => {
  const logTimestamp = parseLogTimestamp(log);
  if (!logTimestamp) return false;

  const now = new Date();
  const shiftedNow = new Date(now.getTime() - 5 * 60 * 60 * 1000);
  const dayOfWeek = shiftedNow.getDay();
  let diffToWednesday = dayOfWeek - 3;
  if (diffToWednesday < 0) diffToWednesday += 7;

  const currentWeekWednesday = new Date(shiftedNow);
  currentWeekWednesday.setDate(shiftedNow.getDate() - diffToWednesday);
  currentWeekWednesday.setHours(5, 0, 0, 0);

  const startTime = currentWeekWednesday.getTime();
  const endTime = startTime + 7 * 24 * 60 * 60 * 1000;

  return logTimestamp >= startTime && logTimestamp < endTime;
};

// 4. 本周收益吉纳数（从 runLogs 过滤本周周期内并根据 activeTabGroup 归属分组计算）
const activeWeekKinaStats = computed(() => {
  let targetLogs = [];

  const chars =
    activeTabGroup.value === "all"
      ? gameData.value.characters || []
      : (gameData.value.characters || []).filter((c) => c.group === activeTabGroup.value);

  // 收集目标角色下的 runLogs
  chars.forEach((char) => {
    if (char.runLogs && Array.isArray(char.runLogs)) {
      targetLogs.push(...char.runLogs);
    }
  });

  // 如果顶层也有全局 runLogs，一并纳入过滤
  if (gameData.value.runLogs && Array.isArray(gameData.value.runLogs)) {
    targetLogs = targetLogs.concat(gameData.value.runLogs);
  }

  // 💡 修复点：这里直接把整个 log 对象传进去，而不是传独立的参数
  const weekLogs = targetLogs.filter((log) => isLogThisWeek(log));

  let totalGain = 0;
  let totalBound = 0;

  weekLogs.forEach((log) => {
    totalGain += Number(log.kinaGain || 0);
    totalBound += Number(log.boundKinaGain || 0);
  });

  return {
    kinaGain: totalGain.toFixed(1),
    boundKinaGain: totalBound.toFixed(1),
    total: (totalGain + totalBound).toFixed(1),
  };
});

// 5. 总吉纳数（按区服合并：台服 / 韩服 / 国际服，不区分具体小区，只做区服内合并）
const regionKinaMeta = [
  {
    id: "tw",
    label: "台服",
    text: "text-[#45a6d5]",
    dot: "bg-[#45a6d5]",
    chip: "border-[#45a6d5]/25 bg-[#45a6d5]/5 dark:bg-[#45a6d5]/10",
  },
  {
    id: "kr",
    label: "韩服",
    text: "text-rose-500 dark:text-rose-400",
    dot: "bg-rose-500",
    chip: "border-rose-500/25 bg-rose-500/5 dark:bg-rose-500/10",
  },
  {
    id: "global",
    label: "国际服",
    text: "text-emerald-500 dark:text-emerald-400",
    dot: "bg-emerald-500",
    chip: "border-emerald-500/25 bg-emerald-500/5 dark:bg-emerald-500/10",
  },
];

const regionKinaStats = computed(() => {
  const today = getTodayDateStr();

  const chars =
    activeTabGroup.value === "all"
      ? gameData.value?.characters || []
      : (gameData.value?.characters || []).filter((c) => c.group === activeTabGroup.value);

  // 初始化三个区服的累加器（同一区服下的所有小区合并统计）
  const buckets = {};
  regionKinaMeta.forEach((meta) => {
    buckets[meta.id] = {
      charCount: 0,
      totalGain: 0,
      totalBound: 0,
      todayGain: 0,
      todayBound: 0,
      weekGain: 0,
      weekBound: 0,
    };
  });

  chars.forEach((char) => {
    const regionId = getCharRegion(char);
    const bucket = buckets[regionId] || buckets.tw;
    bucket.charCount += 1;

    const logs = Array.isArray(char.runLogs) ? char.runLogs : [];
    logs.forEach((log) => {
      const gain = Number(log.kinaGain || 0);
      const bound = Number(log.boundKinaGain || 0);

      // 总吉纳（累计全部日志）
      bucket.totalGain += gain;
      bucket.totalBound += bound;

      // 今日
      if (log.date === today) {
        bucket.todayGain += gain;
        bucket.todayBound += bound;
      }

      // 本周（周三 05:00 周期）
      if (isLogThisWeek(log)) {
        bucket.weekGain += gain;
        bucket.weekBound += bound;
      }
    });
  });

  return regionKinaMeta.map((meta) => {
    const b = buckets[meta.id];
    return {
      ...meta,
      charCount: b.charCount,
      total: (b.totalGain + b.totalBound).toFixed(1),
      totalGain: b.totalGain.toFixed(1),
      totalBound: b.totalBound.toFixed(1),
      today: (b.todayGain + b.todayBound).toFixed(1),
      week: (b.weekGain + b.weekBound).toFixed(1),
    };
  });
});

// 6. 总奥德能量按区服拆分（台服 / 韩服 / 国际服，区服内小区合并）
const regionEnergyStats = computed(() => {
  const chars =
    activeTabGroup.value === "all"
      ? gameData.value?.characters || []
      : (gameData.value?.characters || []).filter((c) => c.group === activeTabGroup.value);

  const buckets = {};
  regionKinaMeta.forEach((meta) => {
    buckets[meta.id] = 0;
  });

  chars.forEach((char) => {
    const regionId = getCharRegion(char);
    const key = buckets[regionId] === undefined ? "tw" : regionId;
    buckets[key] += (char.energy || 0) + (char.storedEnergy || 0);
  });

  return regionKinaMeta.map((meta) => ({
    ...meta,
    value: buckets[meta.id],
  }));
});

// 顶部统计面板结束

// 打开新增角色弹窗
const openAddCharModal = () => {
  // const defaultAccount = gameData.value.accounts?.[0]?.id || "";
  newCharForm.value = {
    nightmareCount: 14, //噩梦次数
    nightmareCount: 14, //噩梦

    battlefield: 3, //战场

    locked: true,
    sanctuary: {
      s1: 1,
      s2: 1,
      s3: 1,
    },
  };
  newCharGroupForm.value = cloneDeep(defGroup);
  showAddCharModal.value = true;
};

// 数据持久化
const saveData = async (newSaveData, source) => {
  console.log(
    `🔍 [UsersAdmin:668] %c saveData来源: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    source
  );
  const data = newSaveData || gameData.value || {};

  // 如果传入新数据，更新 Vue ref
  if (newSaveData) {
    gameData.value = newSaveData;
  }

  console.log("🔍 最终保存的数据:", data);

  if (typeof saving !== "undefined") {
    saving.value = true;
  }

  // 不建议直接修改原始响应式对象
  const cleanData = cloneDeep(data);

  cleanData.exportDate = Date.now();

  try {
    // if (typeof user !== "undefined" && user.value && typeof client !== "undefined") {
    //   await client.from("user_game_data").upsert(
    //     {
    //       user_id: user.value.id,
    //       data: cleanData,
    //       updated_at: new Date(),
    //     },
    //     {
    //       onConflict: "user_id",
    //     }
    //   );
    // } else if (typeof saveLocalGameData === "function") {
    //   await saveLocalGameData(cleanData);
    //   await gameStore.setGameData(cleanData)
    // } else {
    //   localStorage.setItem("aion2_portal_game_data", JSON.stringify(cleanData));

    //   $alert("数据已成功保存！");
    // }
    await gameStore.setGameData(cleanData, "UsersAdmin--saceData");
    // $alert("数据已成功保存！");
  } catch (error) {
    console.error("保存数据失败:", error);
  } finally {
    if (typeof saving !== "undefined") {
      saving.value = false;
    }
  }
};

// 加载数据
// const loadData = async () => {
//   if (user.value) {
//     const { data } = await client
//       .from("user_game_data")
//       .select("data")
//       .eq("user_id", user.value.id)
//       .single();

//     if (data && data.data) {
//       gameData.value = data.data;
//     } else {
//       const localData = await getLocalGameData();
//       if (localData) {
//         gameData.value = localData;
//         await saveData();
//         await clearLocalGameData();
//       }
//     }
//   } else {
//     const localData = await getLocalGameData();
//     if (localData) {
//       gameData.value = localData;
//     }
//   }
// };
const loadData = async () => {};
//==========================================添加成员开始=========================================

const searchRaceId = ref(2);
const customForm = ref({});
const searchServerId = ref(2018);
const searchServerOptions = computed(() =>
  getServersByRace(
    customForm.value?.raceId || globalPopupOp.value?.data?.raceId || searchRaceId.value
  )
);
const filteredLegionMembers = computed(() => {
  const kw = legionKeyword.value.trim().toLowerCase();
  if (!kw) return legionMembers.value;
  return legionMembers.value.filter((m) =>
    String(m.name || "")
      .toLowerCase()
      .includes(kw)
  );
});
const legionLoading = ref(false);
const legionMembers = ref([]);
const legionKeyword = ref("");

const fetchLegionMembers = async () => {
  if (noSupabase) {
    legionMembers.value = [];
    return;
  }
  legionLoading.value = true;
  try {
    const { data } = await client
      .from("legion_members")
      .select(
        "character_id,name,server_id,server_name,race_id,race_name,level,class_name"
      )
      .order("updated_at", { ascending: false })
      .limit(200);
    legionMembers.value = data || [];
  } finally {
    legionLoading.value = false;
  }
};
const myKeyword = ref("");
const mySaving = ref({});
// 我的角色
const filteredMyMembers = computed(() => {
  const kw = myKeyword.value.trim().toLowerCase();
  if (!kw) return gameData.value?.characters || [];
  return gameData.value?.characters?.filter((m) => {
    const n = String(m.character_name || "").toLowerCase();
    const r = String(m.remark || "").toLowerCase();
    const s = String(m.server_short_name || "").toLowerCase();
    return n.includes(kw) || r.includes(kw) || s.includes(kw);
  });
});
const formatNameWithServerShort = (m) => {
  const name = String(m?.characterName || "").trim();
  const sid = Number(m?.serverId);
  const short = String(m?.serverShortName || getServerShortNameById(sid) || "").trim();
  if (!name) return "";
  if (!short) return name;
  return `${name}[${short}]`;
};
watch(searchRaceId, () => {
  const list = searchServerOptions.value;
  searchServerId.value = list[0]?.serverId || (searchRaceId.value === 1 ? 1001 : 2001);
});

const manualRaceId = ref(2);
const manualServerId = ref(2015);
const manualServerOptions = computed(() => getServersByRace(manualRaceId.value));
watch(manualRaceId, () => {
  const list = manualServerOptions.value;
  manualServerId.value = list[0]?.serverId || (manualRaceId.value === 1 ? 1001 : 2001);
});
const stripHtml = (v) => String(v || "").replace(/<[^>]+>/g, "");
const fetchCharacterInfo = async (characterId, serverId) => {
  const detail = await $fetch("/api/aion/info", {
    params: { characterId, serverId },
  });
  const profile = detail?.profile;
  if (!profile) throw new Error("角色信息不存在");
  const itemLevel = detail?.stat?.statList?.find((x) => x?.type === "ItemLevel")?.value;
  return { ...profile, itemLevel };
};

const buildFallbackProfile = ({
  characterId,
  characterName,
  serverId,
  raceId,
  level,
  className,
}) => {
  const sid = Number(serverId);
  const s = getServerById(sid);
  const rid = Number(raceId);
  return {
    characterId: String(characterId),
    characterName: String(characterName),
    serverId: sid,
    serverName: s?.serverName || String(serverId),
    raceId: rid,
    raceName: rid === 1 ? "天族" : "魔族",
    className: className ? String(className) : "未知",
    characterLevel: level ? Number(level) : null,
    combatPower: null,
    itemLevel: null,
    needsRefresh: true,
    remark: "",
  };
};
//新增的数据
const addMemberToTeam = (profile) => {
  console.log(
    `🔍 [UsersAdmin:346] %c profile: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    profile
  );

  const exists = gameData.value?.characters?.find(
    (x) => x.characterId === profile.characterId
  );
  if (exists) {
    $alert("提示", "该角色已存在");
    return;
  }
  newCharForm.value = {
    ...newCharForm.value,
    ...profile,
  };

  pickerOpen.value = false;
  pickerOpenOther.value = {
    type: "",
  };
};
const searchQuick = ref("");
const searchResults = ref([]);
const searchLoading = ref(false);
const searchedOnce = ref(false);
const applyQuickToSearch = () => {
  const parsed = parseNameWithServerShort(searchQuick.value);
  if (!parsed) {
    $alert("格式提示", "请正确输入简写！");
    return null;
  }
  searchRaceId.value = parsed.raceId;
  searchServerId.value = parsed.serverId;
  searchQuick.value = parsed.keyword;
  return parsed;
};

const applyQuickToSearchAndSearch = async () => {
  if (hasValidBrackets(searchQuick.value)) {
    const parsed = applyQuickToSearch();
    if (!parsed) return;
  }
  await searchCharacters();
};

const searchCharacters = async () => {
  if (!searchQuick.value.trim()) return;
  searchLoading.value = true;
  searchedOnce.value = true;
  try {
    const embedded = parseNameWithServerShort(searchQuick.value);
    if (embedded) {
      applyQuickToSearch();
    }
    const res = await $fetch("/api/aion/search", {
      query: {
        keyword: searchQuick.value,
        race: searchRaceId.value,
        serverId: searchServerId.value,
        page: 1,
        size: 30,
      },
    });
    if (res?.list?.length == 1) {
      pickFromSearch(res?.list[0]);
      return;
    }
    searchResults.value = res?.list || [];
  } catch {
    searchResults.value = [];
  } finally {
    searchLoading.value = false;
  }
};
const pickFromSearch = async (c) => {
  $loading.show("正在获取角色信息...");
  try {
    let profile;
    try {
      profile = await fetchCharacterInfo(c.characterId, c.serverId);
      profile.needsRefresh = false;
    } catch {
      profile = buildFallbackProfile({
        characterId: c.characterId,
        characterName: stripHtml(c.name),
        serverId: c.serverId,
        raceId: c.race,
        level: c.level,
        className: null,
      });
      $alert("已添加", "角色详情接口暂时不可用，已先添加占位信息，可稍后点刷新补全");
    }
    addMemberToTeam(profile);
  } catch (e) {
    $alert("添加失败", e?.message || String(e));
  } finally {
    $loading.hide();
  }
};

// ==================== 韩服角色搜索开始 ====================
const krSearchRaceId = ref(1);
const krSearchServerId = ref(11001);
const krServerOptions = computed(() => getKrServersByRace(krSearchRaceId.value));
const krSearchQuick = ref("");
const krSearchResults = ref([]);
const krSearchLoading = ref(false);
const krSearchedOnce = ref(false);

const applyQuickToKrSearch = () => {
  const parsed = parseKrNameWithServerShort(krSearchQuick.value);
  if (!parsed) {
    $alert("格式提示", "请正确输入韩服区服简写，例如：캐릭터명[메스]");
    return null;
  }
  krSearchRaceId.value = parsed.raceId;
  krSearchServerId.value = parsed.serverId;
  krSearchQuick.value = parsed.keyword;
  return parsed;
};

const applyQuickToKrSearchAndSearch = async () => {
  if (hasValidBrackets(krSearchQuick.value)) {
    const parsed = applyQuickToKrSearch();
    if (!parsed) return;
  }
  await searchKrCharacters();
};

const searchKrCharacters = async () => {
  if (!krSearchQuick.value.trim()) return;
  krSearchLoading.value = true;
  krSearchedOnce.value = true;
  try {
    const embedded = parseKrNameWithServerShort(krSearchQuick.value);
    if (embedded) {
      applyQuickToKrSearch();
    }
    const res = await $fetch("/api/aion-kr/search", {
      query: {
        keyword: krSearchQuick.value,
        race: krSearchRaceId.value,
        serverId: getKrRealServerId(krSearchServerId.value) || "",
        page: 1,
        size: 30,
      },
    });
    if (res?.list?.length == 1) {
      pickFromKrSearch(res?.list[0]);
      return;
    }
    krSearchResults.value = res?.list || [];
  } catch {
    krSearchResults.value = [];
  } finally {
    krSearchLoading.value = false;
  }
};

const fetchKrCharacterInfo = async (characterId, serverId) => {
  const detail = await $fetch("/api/aion-kr/info", {
    params: { characterId, serverId },
  });
  const profile = detail?.profile;
  if (!profile) throw new Error("角色信息不存在");
  const itemLevel = detail?.stat?.statList?.find((x) => x?.type === "ItemLevel")?.value;
  return { ...profile, itemLevel };
};

const buildKrFallbackProfile = ({
  characterId,
  characterName,
  serverId,
  raceId,
  level,
  className,
}) => {
  const sid = Number(serverId);
  const s = getKrServerById(sid);
  const rid = Number(raceId);
  return {
    characterId: String(characterId),
    characterName: String(characterName),
    serverId: sid,
    serverName: s?.serverName || String(serverId),
    raceId: rid,
    raceName: rid === 1 ? "天族" : "魔族",
    className: className ? String(className) : "未知",
    characterLevel: level ? Number(level) : null,
    combatPower: null,
    itemLevel: null,
    needsRefresh: true,
    remark: "",
  };
};

const pickFromKrSearch = async (c) => {
  $loading.show("正在获取韩服角色信息...");
  try {
    // 韩服搜索结果 serverId 为官方真实 ID，入库统一转为偏移 ID，避免与台服冲突
    const offsetServerId = toKrOffsetServerId(c.serverId) || c.serverId;
    let profile;
    try {
      profile = await fetchKrCharacterInfo(c.characterId, c.serverId);
      profile.serverId = offsetServerId;
      profile.serverName = getKrServerById(offsetServerId)?.serverName || profile.serverName;
      profile.needsRefresh = false;
    } catch {
      profile = buildKrFallbackProfile({
        characterId: c.characterId,
        characterName: stripHtml(c.name),
        serverId: offsetServerId,
        raceId: c.race,
        level: c.level,
        className: null,
      });
      $alert("已添加", "韩服角色详情接口暂时不可用，已先添加占位信息，可稍后点刷新补全");
    }
    addMemberToTeam(profile);
  } catch (e) {
    $alert("添加失败", e?.message || String(e));
  } finally {
    $loading.hide();
  }
};
// ==================== 韩服角色搜索结束 ====================

// ==================== 国际服角色搜索开始 ====================
const glSearchRegionId = ref("naw");
const glSearchRaceId = ref(1);
const glSearchServerId = ref(0); // 0 = 全区服
const glSearchQuick = ref("");
const glSearchResults = ref([]);
const glSearchLoading = ref(false);
const glSearchedOnce = ref(false);

const glServerOptions = computed(() =>
  getGlobalServersByRegionRace(glSearchRegionId.value, glSearchRaceId.value)
);

const applyQuickToGlSearch = () => {
  const parsed = parseGlobalNameWithServerShort(glSearchQuick.value);
  if (!parsed) {
    $alert("格式提示", "请正确输入国际服区服简写，例如：CharName[SIE] 或 CharName[TRI]");
    return null;
  }
  glSearchRegionId.value = parsed.regionId;
  glSearchRaceId.value = parsed.raceId;
  glSearchServerId.value = parsed.serverId;
  glSearchQuick.value = parsed.keyword;
  return parsed;
};

const applyQuickToGlSearchAndSearch = async () => {
  if (hasValidBrackets(glSearchQuick.value)) {
    const parsed = applyQuickToGlSearch();
    if (!parsed) return;
  }
  await searchGlCharacters();
};

const searchGlCharacters = async () => {
  if (!glSearchQuick.value.trim()) return;
  glSearchLoading.value = true;
  glSearchedOnce.value = true;
  try {
    const embedded = parseGlobalNameWithServerShort(glSearchQuick.value);
    if (embedded) {
      applyQuickToGlSearch();
    }
    const res = await $fetch("/api/aion-global/search", {
      query: {
        keyword: glSearchQuick.value,
        region: glSearchRegionId.value,
        localeInfo: "en-US",
        race: glSearchRaceId.value,
        serverId: getGlobalRealServerId(glSearchServerId.value) || "",
        page: 1,
        size: 30,
      },
    });
    if (res?.list?.length == 1) {
      pickFromGlSearch(res?.list[0]);
      return;
    }
    glSearchResults.value = res?.list || [];
  } catch {
    glSearchResults.value = [];
  } finally {
    glSearchLoading.value = false;
  }
};

const fetchGlCharacterInfo = async (characterId, serverId, regionId) => {
  const detail = await $fetch("/api/aion-global/info", {
    params: { characterId, serverId, region: regionId },
  });
  const profile = detail?.profile;
  if (!profile) throw new Error("角色信息不存在");
  const itemLevel = detail?.stat?.statList?.find((x) => x?.type === "ItemLevel")?.value;
  return { ...profile, itemLevel };
};

const buildGlFallbackProfile = ({
  characterId,
  characterName,
  serverId,
  raceId,
  level,
  className,
}) => {
  const sid = Number(serverId);
  const s = getGlobalServerById(sid);
  const rid = Number(raceId);
  return {
    characterId: String(characterId),
    characterName: String(characterName),
    serverId: sid,
    serverName: s?.serverName || String(serverId),
    raceId: rid,
    raceName: rid === 1 ? "天族" : "魔族",
    className: className ? String(className) : "未知",
    characterLevel: level ? Number(level) : null,
    combatPower: null,
    itemLevel: null,
    needsRefresh: true,
    remark: "",
  };
};

const pickFromGlSearch = async (c) => {
  $loading.show("正在获取国际服角色信息...");
  try {
    // 国际服搜索结果 serverId 为官方真实 ID，入库统一转为偏移 ID，避免与台服/韩服冲突
    const offsetServerId = toGlobalOffsetServerId(c.serverId) || c.serverId;
    // 通过偏移 ID 反查所属区域（搜索结果未直接返回 region 字段）
    const serverInfo = getGlobalServerById(offsetServerId);
    let profile;
    try {
      profile = await fetchGlCharacterInfo(
        c.characterId,
        c.serverId,
        serverInfo?.regionId || "naw"
      );
      profile.serverId = offsetServerId;
      profile.serverName = serverInfo?.serverName || profile.serverName;
      profile.needsRefresh = false;
    } catch {
      profile = buildGlFallbackProfile({
        characterId: c.characterId,
        characterName: stripHtml(c.name),
        serverId: offsetServerId,
        raceId: c.race,
        level: c.level,
        className: null,
      });
      $alert("已添加", "国际服角色详情接口暂时不可用，已先添加占位信息，可稍后点刷新补全");
    }
    addMemberToTeam(profile);
  } catch (e) {
    $alert("添加失败", e?.message || String(e));
  } finally {
    $loading.hide();
  }
};
// ==================== 国际服角色搜索结束 ====================

// 添加自定义角色
const confirmAddCustomCharacter = async () => {
  // 校验角色名称
  if (!customForm.value?.characterName || !customForm.value?.characterName.trim()) {
    $alert("提示", "请输入角色名称");
    return;
  }

  $loading.show("正在添加自定义角色...");
  try {
    const nowIso = getBeijingTimestamp();

    // 严格按照你提供的数据结构进行组装
    const newCustomCharacter = {
      /** 角色唯一 ID（时间戳格式） */
      id: new Date().getTime(),
      /** 角色系统加密唯一标识符（自定义角色可为空） */
      characterId: new Date().getTime(),
      /** 角色游戏昵称 */
      characterName: customForm.value?.characterName.trim(),
      /** 角色等级 */
      characterLevel: Number(customForm.value?.characterLevel) || 1,
      /** 道具/装备评分等级 */
      itemLevel: customForm.value?.itemLevel,
      /** 职业名称 */
      className: customForm.value?.className || "",
      /** 性别标识数值 */
      gender: 0,
      /** 性别文本名称 */
      genderName: "",
      /** 角色战力评分 */
      combatPower: Number(customForm.value?.combatPower) || 0,
      /** 装备评分 */
      equipmentScore: Number(customForm.value?.equipmentScore) || 0,
      /** 角色是否被锁定（防止误操作，通常为 true） */
      locked: true,
      /** 服务器id和服务器名称 */
      serverId: customForm.value?.serverId || "",
      serverName: customForm.value?.serverId
        ? formatServerDisplay(customForm.value?.serverId)
        : "",
      /** 角色种族 */
      raceId: customForm.value?.raceId || "",
      raceName: customForm.value?.raceId == 1 ? "天族" : "魔族",

      // ==================== 补充周常/副本时间戳（防止因缺失或使用 nowIso 导致卡死重置） ====================
      runs: 0,
      transcendRuns: 0,
      nightmareCount: 0,
      storedNightmareCount: 0,
      lastNightmareUpdate: nowIso, // 噩梦副本最后更新时间（使用过去时间）

      battlefield: 3,
      lastBattlefieldUpdate: nowIso, // 战场最后更新时间（使用过去时间，确保本周能正常刷新）

      sanctuary: { s1: 1, s2: 1, s3: 1 },
      lastSanctuaryRunsUpdate: nowIso, // 圣域最后更新时间

      energy: 0,
      storedEnergy: 0,
      lastEnergyUpdate: nowIso, // 能量需要从建号这一刻开始实时恢复，所以用 nowIso 没问题

      isMaterialCharOd: false,
      materialCharOdDate: nowIso,

      /** 备注信息 */
      remark: customForm.value?.remark ? customForm.value?.remark?.trim() : "",
      needsRefresh: false,
      createDate: nowIso,
    };

    console.log(
      `🔍 [UsersAdmin:825] %c newCustomCharacter11111: `,
      "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
      newCustomCharacter
    );

    // 调用你原有的添加队员/角色方法
    if (typeof addMemberToTeam === "function") {
      await addMemberToTeam(newCustomCharacter);
    }
    // 清空表单
    customForm.value = {};
    // 关闭弹窗
    pickerOpen.value = false;
  } catch (e) {
    $alert("添加失败", e?.message || String(e));
  } finally {
    $loading.hide();
  }
};

// 获取当前角色对应的已经的保存分组数据
const getCharGroup = computed(() => {
  let groupItem = gameData.value?.groups?.find((f) => f.id == newCharForm.value?.group);
  return groupItem;
});

// 获取当前分组的组对应的数据
const getAtvTabGroup = computed(() => {
  let groupItem = gameData.value?.groups?.find((f) => f.id == activeTabGroup.value);
  return groupItem;
});
// 获取当前分组的组对应的角色数据
const getAtvTabGroupChars = computed(() => {
  let characters = gameData.value?.characters?.filter(
    (f) => f.group == activeTabGroup.value
  );
  return characters;
});

// 获取同组其他角色共享的会员剩余天数（并顺便自动同步给当前表单）
const groupSharedPremiumDays = computed(() => {
  return (
    calcPremiumRemainingDays(
      newCharGroupForm.value?.premiumEndTime,
      newCharGroupForm.value?.premiumMemberDay
    ) || 0
  );
});
const groupSharedPremiumDaysAtvTab = computed(() => {
  return (
    calcPremiumRemainingDays(
      getAtvTabGroup.value?.premiumEndTime,
      getAtvTabGroup.value?.premiumMemberDay
    ) || 0
  );
});
//=========================================添加成员结束=========================================

// 监听分组切换，实时检测该分组下是否已有主账号或特级会员
const handleGroupChange = (e) => {
  const selectedGroupId = Number(e.target.value);

  newCharGroupForm.value = {
    ...cloneDeep(getCharGroup.value),
    dailyRuns: getCharGroup.value?.dailyRuns || 14, //成长副本次数
    minigameCount: getCharGroup.value?.minigameCount || 14, //古树庆典小游戏次数
    dimensionalCount: getCharGroup.value?.dimensionalCount || 7, //次元袭击次数
    awakening: getCharGroup.value?.awakening || 9, //觉醒战次数（服务器共享）
  };
};

/**
 * 校验表单数据
 * @param {Object} formData 验证的数据对象
 * @param {String} type 验证的类型 character角色，group 分组
 * @returns {Object} { isValid: boolean, invalidFields: string[], errors: Object }
 */
const validateForm = (formData, context = {}, type = "character") => {
  const invalidFields = [];
  const errors = {};

  let validateFormRules = [];

  if (type == "character") {
    validateFormRules = characterValidationRules;
  }
  if (type == "group") {
    validateFormRules = groupValidationRules;
  }

  validateFormRules.forEach((rule) => {
    try {
      const passes = rule.validate(formData, context);

      // 加上这行日志，看看究竟哪一条规则没通过
      if (!passes) {
        console.warn(`❌ 校验未通过的字段: [${rule.field}]`, formData);
        invalidFields.push(rule.field);
        errors[rule.field] =
          typeof rule.message === "function" ? rule.message(formData) : rule.message;
      }
    } catch (e) {
      console.error(`验证规则执行出错 [${rule.field}]:`, e);
    }
  });

  return {
    isValid: invalidFields.length === 0,
    invalidFields,
    errors,
  };
};

// 提交保存前的校验逻辑 确认添加角色保存触发 新增角色 新建角色
const handleSaveCharacter = async () => {
  if (!newCharForm.value.characterId) {
    $alert("提示", "请选择角色！");
    return;
  }

  const selectedGroup = newCharForm.value.group;

  // 校验重复：检查当前分组 or 全局是否已存在相同名称/ID的角色
  const isDuplicate = gameData.value?.characters?.some(
    (c) => c.characterId && c.characterId === newCharForm.value.characterId
  );

  if (isDuplicate) {
    if (typeof $alert === "function") {
      $alert("提示", "该角色已存在，请勿重复添加！");
    } else {
      $alert("该角色已存在，请勿重复添加！");
    }
    return;
  }

  // 校验分组内主账号唯一性
  if (newCharForm.value.primaryAccount) {
    const targetGroupObj = gameData.value?.groups?.find(
      (g) => g.id === selectedGroup || g.sort === selectedGroup
    );
    const groupName = targetGroupObj?.name || "当前";

    const existingPrimary = gameData.value?.characters?.find(
      (c) => c.group === selectedGroup && c.primaryAccount
    );
    if (existingPrimary) {
      const alertMsg = `当前选择的 "${groupName}" 分组下已经拥有主账号 (${existingPrimary.characterName})！`;
      if (typeof $alert === "function") {
        $alert("提示", alertMsg);
      } else {
        alert(alertMsg);
      }
      return;
    }
  }

  const nowIso = getBeijingTimestamp();

  const newChar = {
    id: Date.now(),

    // ==================== 1. 能量与物资相关时间戳 ====================
    energy: 0,
    storedEnergy: 0,
    lastEnergyUpdate: nowIso,
    isMaterialCharOd: false,
    materialCharOdDate: nowIso,

    kina: 0,
    weeklyEnergyPurchased: false,
    weeklyEnergyPurchasedDate: nowIso,
    breezeEnergyPurchased: false,
    breezeEnergyPurchasedDate: nowIso,

    // ==================== 2. 副本与次数进度及时间戳（纯数字过去时间戳） ====================
    runs: 0,
    transcendRuns: 0,

    nightmareCount: 3,
    storedNightmareCount: 0,
    lastNightmareUpdate: nowIso,

    battlefield: 0,
    lastBattlefieldUpdate: nowIso,

    // ==================== 3. 圣域及其他日常时间戳补齐 ====================
    sanctuary: { s1: 1, s2: 1, s3: 1 },

    dailySignIn: false,
    dailySignInDate: nowIso,

    dailyMission: false,
    dailyMissionDate: nowIso,
    lastDailyMissionUpdate: nowIso,

    lastBreezeShopWeeklyCharUpdate: nowIso,
    lastRegionInstructionUpdate: nowIso,
    createDate: nowIso,
    lastUpdatedAt: nowIso,

    sort: newCharForm.value.primaryAccount
      ? 0
      : gameData.value?.characters?.filter(
          (c) => Number(c.group) === Number(selectedGroup)
        ).length || 0,

    ...newCharForm.value,
  };

  if (!gameData.value.characters) {
    gameData.value.characters = [];
  }

  console.log(
    `🔍 [UsersAdmin:623] %c newCharForm提交: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    newCharForm.value
  );

  // 将新角色插入到全局角色列表头部
  gameData.value.characters.unshift(newChar);
  gameData.value.characterCount = gameData.value.characters.length;

  showAddCharModal.value = false;

  // 查找对应索引并更新分组附加数据
  if (newCharGroupForm.value?.id && Array.isArray(gameData.value?.groups)) {
    const targetId = newCharGroupForm.value.id;
    const index = gameData.value.groups.findIndex((g) => g.id === targetId);

    if (index !== -1) {
      const originalGroup = gameData.value.groups[index];
      const form = newCharGroupForm.value || {};

      const {
        storedDailyRunsInput,
        storedMinigameCountInput,
        storedDimensionalCountInput,
        storedAwakeningInput,
        primaryAccountID,
        ...formWithoutInput
      } = form;

      // 检查该分组是否已经配置过核心日常/副本次数
      const hasConfiguredBefore =
        "dimensionalCount" in originalGroup ||
        "dailyRuns" in originalGroup ||
        "minigameCount" in originalGroup ||
        "awakening" in originalGroup ||
        !!originalGroup.lastUpdatedAt;

      if (hasConfiguredBefore) {
        // 🔒 如果分组已经存在：只允许更新名称、备注等非核心基础字段，
        // 绝不合并 formWithoutInput 里的副本次数，彻底防止把消耗完的 0 又重新覆盖掉！
        gameData.value.groups[index] = {
          ...originalGroup,
          name: form.name ?? originalGroup.name,
          remark: form.remark ?? originalGroup.remark,

          // 如果还有其他需要允许修改的“非副本次数”基础字段，可以在这里手动按需更新
        };
      } else {
        // 🌟 仅在分组首次创建配置时，才初始化各项次数和纯数字时间戳
        const newStoredDailyRuns = Number(storedDailyRunsInput) || 0;
        const newStoredMinigameCount = Number(storedMinigameCountInput) || 0;
        const newStoredDimensional = Number(storedDimensionalCountInput) || 0;
        const newStoredAwakening = Number(storedAwakeningInput) || 0;

        gameData.value.groups[index] = {
          ...originalGroup,
          ...formWithoutInput,

          // 仅在首次配置时赋予纯数字时间戳
          lastDailyRunsUpdate: nowIso,
          lastMinigameUpdate: nowIso,
          lastDimensionalUpdate: nowIso,
          lastAwakeningUpdate: nowIso,
          lastUpdatedAt: nowIso,
          lastBreezeShopWeeklyUpdate: nowIso,
          lastAbyssInstructionUpdate: nowIso,
          lastUpdatedAt: nowIso,
          createDate: nowIso,
          storedDailyRuns: newStoredDailyRuns,
          storedMinigameCount: newStoredMinigameCount,
          storedDimensionalCount: newStoredDimensional,
          storedAwakening: newStoredAwakening,
        };
        if (form.premiumMember) {
          gameData.value.groups[index].premiumMemberDay = form.premiumMemberDay;
          gameData.value.groups[index].premiumStartTime = calculatedStartTime(
            form.premiumMemberDay
          );
          gameData.value.groups[index].premiumEndTime = calculatedEndTime(
            form.premiumMemberDay
          );
        }
      }

      // 主账号
      if (primaryAccountID) {
        gameData.value.groups[index].primaryAccountID = primaryAccountID
          ? newChar?.characterId
          : undefined;
        gameData.value.characters.forEach((c) => {
          if (c.characterId != newChar?.characterId) {
            c.primaryAccount = false;
          } else {
            c.primaryAccount = true;
          }
        });
      }
    }
  }

  console.log(
    `🔍 [UsersAdmin:624] %c 添加角色=====gameData 提交: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    gameData.value
  );
  console.log(
    `🔍 [UsersAdmin:624] %c 添加角色=====newCharGroupForm.value 提交: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    newCharGroupForm.value
  );

  await saveData("", "添加角色====handleSaveCharacter");
};
//============================角色管理开始============================

//会员相关处理
// 辅助函数：格式化日期为 YYYY-MM-DD HH:mm 或 YYYY-MM-DD
const formatDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

// 1. 当前角色自主输入剩余天数时，动态计算开通日期
const calculatedStartTime = (customDays) => {
  const remainingDays = Number(customDays) || 0;

  if (remainingDays < 0 || remainingDays > 30) return "剩余天数应在 0~30 之间";

  const totalDays = 30;
  const passedDays = totalDays - remainingDays;

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - passedDays);
  return formatDate(startDate);
};

// 2. 当前角色自主输入剩余天数时，动态计算结束（到期）日期
const calculatedEndTime = (customDays) => {
  const remainingDays = Number(customDays) || 0;

  if (remainingDays < 0 || remainingDays > 30) return "无效范围";

  const endDate = new Date();
  endDate.setDate(endDate.getDate() + remainingDays);
  return formatDate(endDate);
};

// 3. 如果是同组共享模式，推导共享角色的开通与结束时间（假设共享数据里存的是对应的剩余天数）
const groupSharedStartTime = computed(() => {
  const remainingDays = Number(groupSharedPremiumDays.value) || 0;
  const passedDays = 30 - remainingDays;
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - passedDays);
  return formatDate(startDate);
});

const groupSharedEndTime = computed(() => {
  const remainingDays = Number(groupSharedPremiumDays.value) || 0;
  const endDate = new Date();
  endDate.setDate(endDate.getDate() + remainingDays);
  return formatDate(endDate);
});

const groupSharedStartTimeAtvTab = computed(() => {
  const remainingDays = Number(groupSharedPremiumDaysAtvTab.value) || 0;
  const passedDays = 30 - remainingDays;
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - passedDays);
  return formatDate(startDate);
});

const groupSharedEndTimeAtvTab = computed(() => {
  const remainingDays = Number(groupSharedPremiumDaysAtvTab.value) || 0;
  const endDate = new Date();
  endDate.setDate(endDate.getDate() + remainingDays);
  return formatDate(endDate);
});

//============================角色管理结束============================

//============================分组管理开始============================

const groupEditingId = ref(null); // null 代表当前是新增状态，有值代表正在编辑该 ID 的分组
const groupInputName = ref(""); // 输入框绑定的分组名称

// 打开分组管理弹窗
const openGroupModal = () => {
  groupOpen.value = true;
  cancelGroupEdit(); // 每次打开时重置表单状态
};

// 点击“编辑”按钮：加载当前选中分组的数据到输入框
const startEditGroup = (group) => {
  groupEditingId.value = group.id;
  groupInputName.value = group.name;
};

// 点击“取消”：重置编辑状态与输入框
const cancelGroupEdit = () => {
  groupEditingId.value = null;
  groupInputName.value = "";
};

// 保存分组（兼顾新增与修改）
const saveGroup = async () => {
  const name = groupInputName.value.trim();
  if (!name) {
    alert("分组名称不能为空！");
    return;
  }

  if (groupEditingId.value !== null) {
    // 1. 修改现有分组
    const target = gameData.value.groups.find((g) => g.id === groupEditingId.value);
    if (target) {
      target.name = name;
    }
  } else {
    // 2. 新增分组（自动计算自增 ID，避免重复）
    const ids = gameData.value.groups.map((g) => g.id);
    const nextId = ids.length > 0 ? Math.max(...ids) + 1 : 1;

    gameData.value.groups.push({
      id: nextId,
      name: name,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      runs: 0,
      transcendRuns: 0,
      runLogs: [],
    });
  }
  await saveData("", "添加分组====saveGroup");
  // 保存后重置输入状态
  cancelGroupEdit();
};

// 删除分组
const deleteGroup = async (id) => {
  // 安全校验：检查该分组下是否仍有角色绑定，若有则阻止删除
  const hasCharsInGroup = gameData.value?.characters?.some((c) => c.group === id);
  if (hasCharsInGroup) {
    $alert("该分组下仍有绑定的角色，无法直接删除！请先迁移或删除对应角色。");
    return;
  }

  const target = gameData.value?.groups?.find((g) => g.id === id);
  const confirmed = await $confirm(
    "删除确认",
    `确定要删除分组 "${target?.name || id}" 吗？`
  );
  if (!confirmed) return;

  const index = gameData.value?.groups?.findIndex((g) => g.id === id);
  if (index !== -1) {
    gameData.value?.groups?.splice(index, 1);
    await saveData("", "删除分组====deleteGroup");
  }
  // 如果当前正在编辑刚好被删除的那项，则顺便重置编辑状态
  if (groupEditingId.value === id) {
    cancelGroupEdit();
  }
};

const activeTabGroup = ref("all"); // 'all' 代表全选，或者存放具体的分组 id
//============================分组管理结束============================

//================ 设置按钮 开始================");
// 用户界面偏好设置
const settings = reactive({
  compactMode: false,
  showToast: true,
});
const energyColorPresets = [
  {
    name: "天空蓝",
    base: "#78afd0",
    stored: "#8fc3df",
  },
  {
    name: "冰川蓝",
    base: "#60a5fa",
    stored: "#93c5fd",
  },
  {
    name: "青绿色",
    base: "#38bdf8",
    stored: "#67e8f9",
  },
  {
    name: "紫罗兰",
    base: "#818cf8",
    stored: "#a5b4fc",
  },
  {
    name: "翡翠绿",
    base: "#34d399",
    stored: "#6ee7b7",
  },
  {
    name: "琥珀金",
    base: "#f59e0b",
    stored: "#fbbf24",
  },
];
// 卡片布局与显示配置
const cardConfig = reactive({
  columns: 4, // 可选: 1, 2, 3, 4, 5列布局
  mode: "default", // 可选: 'default'(标准模式) | 'simple'(精简模式-懒人模式) | 'custom'(自定义模式)
  customFields: {
    showCombatPower: true, // 是否显示卡片存量吉纳
    showDungeons: true, // 是否显示副本进度 (远征/超越)
    showDungeonsKina: true, // 是否显示副本进度 (吉纳)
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

  sort: {
    energySort: "", //asc:升序,desc:降序
  },

  compactMode: false,
  showToast: true,
  // 确认按钮点击一次后背景置灰（仅视觉反馈，不影响功能），默认关闭
  confirmGreyAfterClick: false,
  // 圣域快捷完成：单击圣域卡片直接完成 1 次挑战（带二次确认），默认关闭
  sanctuaryQuickComplete: false,

  energy: {
    baseColor: "#78afd0",
    storedColor: "#F1F3F4",
    limitStored: true,
  },
});
// 打开分组管理弹窗
const openSettingsModal = () => {
  settingsOpen.value = true;
};

// ==================== 5. 设置与数据管理方法 ====================

// 导出游戏数据备份为 JSON 文件
const exportGameData = () => {
  try {
    const dataStr = JSON.stringify(gameData.value, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `aion2_backup_${getTodayDateStr()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error("导出数据失败:", error);
  }
};

// 导入游戏数据备份并存入 IndexedDB
const importGameData = (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsedData = JSON.parse(e.target.result);
      if (parsedData && typeof parsedData === "object") {
        gameData.value = parsedData;
        console.log(
          `🔍 [UsersAdmin:1569] %c 导入的数据parsedData: `,
          "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
          parsedData
        );
        await saveData(parsedData, "导入数据====importGameData");
        await handleSync(parsedData);

        $alert("数据导入并持久化成功！");
      } else {
        $alert("导入的文件格式不正确！");
        return;
      }
    } catch (error) {
      console.error("解析 JSON 文件失败:", error);
      $alert("解析文件失败，请确保是有效的 JSON 备份文件。");
    } finally {
      event.target.value = "";
    }
  };
  reader.readAsText(file);
};

//================ 设置按钮 结束 =====================");
//================ 组内角色排序 开始================
const groupCharSortOpen = ref(false);

const openSortModal = () => {
  groupCharSortOpen.value = true;
};

// 1. 获取当前组内的所有角色数组，并实现“主角色永远第一位”的复合排序
const groupCharsList = computed(() => {
  const chars = getAtvTabGroupChars.value || [];

  // 拷贝一份进行排序，不直接污染原响应式数据
  return [...chars].sort((a, b) => {
    // 优先级 1：主角色永远排在最前面 (primaryAccount 为 true 的排在前面)
    const aIsPrimary = a.primaryAccount ? 1 : 0;
    const bIsPrimary = b.primaryAccount ? 1 : 0;
    if (aIsPrimary !== bIsPrimary) {
      return bIsPrimary - aIsPrimary; // 谁是主角色谁排前面
    }

    // 优先级 2：如果主角色状态相同，则按照各自的 sort 字段升序排列
    return (a.sort ?? 0) - (b.sort ?? 0);
  });
});

// 2. 拖拽开始
const draggedIndex = ref(null);
const onDragStart = (index, event) => {
  draggedIndex.value = index;
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", index);
};

// 3. 拖拽经过
const onDragOver = (index, event) => {
  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
};

// 4. 拖拽放下并更新排序
const onDrop = (targetIndex) => {
  const sourceIndex = draggedIndex.value;
  if (sourceIndex === null || sourceIndex === targetIndex) return;

  const list = groupCharsList.value;
  const [movedItem] = list.splice(sourceIndex, 1);
  list.splice(targetIndex, 0, movedItem);

  // 重新赋予全局最新的 sort 序号（并同步确保主角色的 sort 设为 0）
  list.forEach((char, idx) => {
    if (char.primaryAccount) {
      char.sort = 0; // 主角色强制 sort 为 0
    } else {
      // 非主角色从 1 开始排，或者紧随其后
      char.sort = idx;
    }
  });

  draggedIndex.value = null;
};

const onDragEnd = () => {
  draggedIndex.value = null;
};

// 5. 设置主角色方法
const setPrimaryAccount = (targetChar) => {
  const chars = getAtvTabGroupChars.value || [];

  // 将该组内所有角色的 primaryAccount 先全部设为 false
  chars.forEach((c) => {
    c.primaryAccount = false;
  });
  // 重新触发计算属性更新，主角色会瞬间自动排到第一位
  // 将当前点击的角色设为主角色
  targetChar.primaryAccount = true;

  //保存
  let newGameData = cloneDeep(gameData?.value || null);

  if (!newGameData) return;
  newGameData.characters.forEach((c) => {
    if (c.group == targetChar?.group) {
      if (c.characterId == targetChar?.characterId) {
        c.primaryAccount = true;
      } else {
        c.primaryAccount = false;
      }
    }
  });

  newGameData.groups.forEach((c) => {
    if (c.id == targetChar?.group) {
      c.primaryAccountID = targetChar?.characterId;
    }
  });
  console.log(
    `🔍 [UsersAdmin:1585] %c newGameData: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    newGameData
  );
  console.log(
    `🔍 [UsersAdmin:1585] %c newGameData===characters: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    newGameData?.characters?.filter((c) => c.group == targetChar?.group)
  );
  console.log(
    `🔍 [UsersAdmin:1585] %c newGameData===groups: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    newGameData?.groups?.filter((c) => c.id == targetChar?.group)
  );
  debugger;
  saveData(newGameData, "设置主角色====setPrimaryAccount");
};

// 6. 保存排序并同步回全局 gameData
const saveCharacterSort = () => {
  const currentGroupId = getAtvTabGroup.value?.id;
  if (!currentGroupId) return;

  // 获取排好序的最新列表（groupCharsList 已经是根据拖拽排好序的）
  const sortedList = groupCharsList.value;

  // 1. 同步更新内存中每个角色的 sort 字段值
  sortedList.forEach((char, index) => {
    char.sort = char.primaryAccount ? 0 : index; // 确保主角色 sort 为 0，其余按顺序排列
  });

  // 2. 如果你的 gameData 是响应式对象，可以在这里直接同步更新对应组内的角色数据
  if (gameData && gameData.value && Array.isArray(gameData.value.groups)) {
    const targetGroup = gameData.value.groups.find((g) => g.id === currentGroupId);
    if (targetGroup) {
      // 替换或更新组内的角色数组
      targetGroup.characters = [...sortedList];
    }
  }

  // 3. 关闭弹窗
  groupCharSortOpen.value = false;

  console.log(
    `🔍 [UsersAdmin:1576] %c saveCharacterSort---gameData确定排序: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    gameData.value
  );
  console.log(
    `🔍 [UsersAdmin:1576] %c sortedList---gameData确定排序: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    sortedList
  );
  saveData("", "保存排序====saveCharacterSort");
};

//================ 组内角色排序 结束 =====================

// ================ 小队管理/连锁 状态与逻辑 开始 =================
const teamChainOpen = ref(false);
const teamChainOptions = ref({
  tab: "chain", // 'chain': 小队连锁 , 'team': 小队管理
  dungeonType: "expedition", // expedition / surpass / sanctuary 等
  selectedDungeonName: "", // 选中的副本名称
  selectedDifficulty: "", // 选中的难度名称
});

const newTeamName = ref("");

// 角色选择弹窗控制状态（用于点击 + 号时多选添加）
const characterSelectorModal = ref({
  visible: false,
  teamId: null,
});

const openTeamChainModal = () => {
  teamChainOpen.value = true;
};

// 【小队管理】新增小队
const handleAddTeam = () => {
  if (!newTeamName.value.trim()) return;
  if (!gameData.value.teams) gameData.value.teams = [];

  const newTeam = {
    id: Date.now(),
    name: newTeamName.value.trim(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  gameData.value.teams.push(newTeam);
  newTeamName.value = "";
  saveData();
};

// 【小队管理】删除小队
const handleDeleteTeam = (teamId) => {
  gameData.value.teams = gameData.value.teams.filter((t) => t.id !== teamId);
  gameData.value.characters?.forEach((char) => {
    if (Array.isArray(char.teamId)) {
      char.teamId = char.teamId.filter((id) => id !== teamId);
    } else if (char.teamId === teamId) {
      char.teamId = null;
    }
  });
  saveData();
};

// 获取属于指定小队的角色列表
const getCharactersByTeamId = (teamId) => {
  return (gameData.value.characters || []).filter((char) => {
    if (Array.isArray(char.teamId)) {
      return char.teamId.includes(teamId);
    }
    return char.teamId === teamId;
  });
};

// 打开角色选择弹窗（点击 + 号）
const openCharacterSelector = (teamId) => {
  characterSelectorModal.value = {
    visible: true,
    teamId: teamId,
  };
};

// 切换角色在指定小队中的勾选状态（小队最多5人限制）
const handleToggleCharacterTeam = (char, teamId) => {
  if (!Array.isArray(char.teamId)) {
    char.teamId = char.teamId ? [char.teamId] : [];
  }

  const index = char.teamId.indexOf(teamId);
  if (index > -1) {
    // 已经包含，执行移除
    char.teamId.splice(index, 1);
  } else {
    // 准备加入，先检查该小队当前人数是否已满 5 人
    const currentTeamCount = getCharactersByTeamId(teamId).length;
    if (currentTeamCount >= 5) {
      // 提示已达上限（可换成你项目中的 Toast，这里用简单的 alert 或跳过）
      return;
    }
    char.teamId.push(teamId);
  }
  saveData();
};

// 从小队中直接移除单个角色
const handleRemoveCharacterFromTeam = (char, teamId) => {
  if (Array.isArray(char.teamId)) {
    char.teamId = char.teamId.filter((id) => id !== teamId);
  } else if (char.teamId === teamId) {
    char.teamId = null;
  }
  saveData();
};

// 【连锁管理】执行连锁操作
const handleExecuteChain = () => {
  if (!gameData.value.teams || gameData.value.teams.length === 0) return;
  if (!teamChainOptions.value?.selectedChainTeamId) {
    $toast("请选择连锁操作的目标队伍");
    return;
  }
  console.log("执行连锁操作...");
};
// 0. 当前连锁队伍所属区域（台服/韩服共用一套副本数据，国际服独立一套）
const chainTeamRegion = computed(() => {
  const teamId = teamChainOptions.value?.selectedChainTeamId;
  if (!teamId) return "tw";
  const member = (gameData.value?.characters || []).find((char) =>
    Array.isArray(char.teamId)
      ? char.teamId.includes(teamId)
      : char.teamId === teamId
  );
  return getCharRegion(member);
});

// 1. 根据当前选中的大类型，获取对应的副本数组（按区域取数据）
const currentDungeonList = computed(() => {
  return getKinahOdSate(chainTeamRegion.value)[teamChainOptions.value.dungeonType] || [];
});

// 当前区域实际可用的连锁类型（国际服没有圣域，自动隐藏该项）
const chainDungeonTypeOptions = computed(() => {
  const state = getKinahOdSate(chainTeamRegion.value);
  return [
    { key: "expedition", label: "远征副本" },
    { key: "surpass", label: "超越副本" },
    { key: "sanctuary", label: "圣域" },
    { key: "nightmareCount", label: "清理噩梦" },
    { key: "battlefield", label: "清理战场" },
  ].filter((item) => {
    if (!["expedition", "surpass", "sanctuary"].includes(item.key)) return true;
    return (state?.[item.key] || []).length > 0;
  });
});

// 连锁类型按钮栅格列数（Tailwind 需静态类名，这里做映射）
const chainDungeonTypeGridClass = computed(() => {
  const map = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4" };
  return map[chainDungeonTypeOptions.value.length] || "grid-cols-5";
});

// 2. 当前选中的具体副本对象
const currentSelectedDungeon = computed(() => {
  if (!teamChainOptions.value.selectedDungeonName) return null;
  return currentDungeonList.value.find(
    (d) => d.name === teamChainOptions.value.selectedDungeonName
  );
});

// 3. 切换大类型时的重置逻辑
const handleDungeonTypeChange = (typeKey) => {
  // 当前区域未开放的类型（例如国际服没有圣域）直接忽略
  if (!chainDungeonTypeOptions.value.some((item) => item.key === typeKey)) return;
  teamChainOptions.value.dungeonType = typeKey;
  teamChainOptions.value.selectedDungeonName = "";
  teamChainOptions.value.selectedDifficulty = "";
};

// 4. 切换副本时的重置逻辑
const handleDungeonChange = () => {
  // 切换副本时，默认选中它的第一个难度，提升用户体验
  if (
    currentSelectedDungeon.value &&
    currentSelectedDungeon.value.difficulties.length > 0
  ) {
    teamChainOptions.value.selectedDifficulty =
      currentSelectedDungeon.value.difficulties[0].mode;
  } else {
    teamChainOptions.value.selectedDifficulty = "";
  }
};

// 5. 队伍切换（区域可能从台服/韩服变成国际服）时，校正副本类型与已选副本
watch(chainTeamRegion, () => {
  if (
    !chainDungeonTypeOptions.value.some(
      (item) => item.key === teamChainOptions.value.dungeonType
    )
  ) {
    teamChainOptions.value.dungeonType =
      chainDungeonTypeOptions.value[0]?.key || "expedition";
  }
  // 区域切换后原副本名可能不存在，直接清空由用户重选
  teamChainOptions.value.selectedDungeonName = "";
  teamChainOptions.value.selectedDifficulty = "";
});
// ================ 小队管理/连锁 结束 =================

// 点击刷新按钮的处理逻辑
const handleSync = async (parsedData) => {
  if (isRefreshing.value) return;
  $loading.show("正在更新角色...");
  isRefreshing.value = true;

  try {
    const updated = await executeDataRefresh(parsedData);
    if (updated) {
      console.log("数据已更新并同步");
      //   gameData.value = updated;
      // 可选：配合你的 UI 提示，例如 $alert 或 message 提示
    } else {
      console.log("当前数据已是最新");
    }
  } finally {
    // 模拟或等待一小会儿确保转圈动画顺畅展示
    setTimeout(() => {
      isRefreshing.value = false;
    }, 500);
  }
  $loading.hide();
};

//============================组角色卡片列表事件处理/开始============================
// 分组角色卡片列表切换锁定事件处理
const groupCharacterPanelHandleToggleLock = async (char) => {
  // 默认不锁定，取反切换
  char.locked = !char.locked;
  await groupCharacterPanelHandleUpdateCharacter(char);
};
//刷新角色
const groupCharacterPanelHandleToggleRefresh = async (char) => {
  $loading.show("角色更新中...");
  console.log(
    `🔍 [UsersAdmin:1623] %c 刷新角色 char: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    char
  );

  // 字符串的才是接口上的id
  if (typeof char.characterId === "string") {
    let profile;
    try {
      profile = await fetchCharacterInfo(char.characterId, char.serverId);
      console.log(
        `🔍 [UsersAdmin:1623] %c 刷新角色 profile: `,
        "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
        profile
      );
      char = {
        ...char,
        ...profile,
        profileLastUpdatedAt: Date.now(),
      };
      await groupCharacterPanelHandleUpdateCharacter(char);
    } catch (error) {}
  }
  $loading.hide();
};
// 分组签到事件处理

// 分组角色卡片列表更新角色事件处理
const groupCharacterPanelHandleUpdateCharacter = async (char) => {
  if (Array.isArray(char)) {
    // 如果子组件传过来的是一整个 characters 数组，直接整体替换
    gameData.value.characters = char;
  } else if (char && char.id) {
    const targetId = char.id ?? char.characterId;
    gameData.value.characters = gameData.value.characters.map((c) => {
      const cId = c.id ?? c.characterId;
      if (cId === targetId) {
        return { ...c, ...char };
      }
      return c;
    });
  }

  console.log(
    `🔍 [UsersAdmin:734] %c gameData保存签前groupCharacterPanelHandleUpdateCharacter: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    gameData.value
  );
  await saveData("", "更新角色====updateCharacter");
};
// 分组角色卡片列表更新分组事件处理（兼容传入单个分组或整个分组数组）
const groupCharacterPanelHandleUpdateGroup = async (updatedGroupsOrSingleGroup) => {
  if (Array.isArray(updatedGroupsOrSingleGroup)) {
    // 如果子组件传过来的是一整个 groups 数组，直接整体替换
    gameData.value.groups = updatedGroupsOrSingleGroup;
  } else if (updatedGroupsOrSingleGroup && updatedGroupsOrSingleGroup.id) {
    // 如果传过来的是单个分组对象
    gameData.value.groups = gameData.value.groups.map((g) => {
      if (g.id === updatedGroupsOrSingleGroup.id) {
        return { ...g, ...updatedGroupsOrSingleGroup };
      }
      return g;
    });
  }

  console.log(
    `🔍 [UsersAdmin] %c gameData保存前 groupCharacterPanelHandleUpdateGroup: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    gameData.value.groups
  );

  await saveData("", "更新分组====updateGroup");
};
// 分组角色卡片列表删除角色事件处理
// 分组角色卡片列表删除角色事件处理
const groupCharacterPanelHandleDeleteCharacter = async (delChar) => {
  if (!delChar || !gameData.value) return;

  const charId = delChar.id;

  //  从全局 characters 数组中移除
  if (Array.isArray(gameData.value.characters)) {
    gameData.value.characters = gameData.value.characters.filter((c) => c.id !== charId);
  }

  // 如果被删除的角色恰好是主角色，且同组内还有其他角色，自动将剩余的第一个角色设为主角色
  const currentGroupId = delChar.group;
  if (currentGroupId && Array.isArray(gameData.value.characters)) {
    const remainingGroupChars = gameData.value.characters.filter(
      (c) => Number(c.group) === Number(currentGroupId)
    );
    // 如果组内还有人，且当前没有主角色了，把第一个设为主
    const hasPrimary = remainingGroupChars.some((c) => c.primaryAccount);
    if (!hasPrimary && remainingGroupChars.length > 0) {
      remainingGroupChars[0].primaryAccount = true;
    }
  }

  //  重新校准剩余角色的 sort 顺序（保持 0, 1, 2... 连续）
  if (Array.isArray(gameData.value.characters)) {
    // 按组分类重新整理 sort
    const groupsMap = new Map();
    gameData.value.characters.forEach((c) => {
      const gId = c.group || "default";
      if (!groupsMap.has(gId)) groupsMap.set(gId, []);
      groupsMap.get(gId).push(c);
    });

    groupsMap.forEach((chars) => {
      // 内部先按原 sort 排序，主角色置顶
      chars.sort((a, b) => {
        const aPrimary = a.primaryAccount ? 1 : 0;
        const bPrimary = b.primaryAccount ? 1 : 0;
        if (aPrimary !== bPrimary) return bPrimary - aPrimary;
        return (a.sort ?? 0) - (b.sort ?? 0);
      });
      // 重新赋予连贯的 sort 值
      chars.forEach((c, idx) => {
        c.sort = c.primaryAccount ? 0 : idx;
      });
    });
  }

  // 执行持久化保存
  await saveData("", "删除角色====deleteCharacter");
};
// 分组角色卡片列表切换任务事件处理
const groupCharacterPanelHandleToggleTask = async (char, field) => {
  const updatedChar = { ...char, [field]: !char[field] };
  await groupCharacterPanelHandleUpdateCharacter(updatedChar);
};

//================ 成长副本 开始================
// 2. 检查同组是否已经配置过成长副本挑战次数
// 对应服务器共享/分组的日常时间字段，通常为 lastUpdatedAt 或专属的 lastDailyUpdate
const hasGroupDailyRuns = computed(() => {
  const group = getCharGroup.value;
  if (!group) return false;
  // 如果有专属的时间戳就用专属的，没有则退化检查通用更新时间或属性本身
  return !!group.lastDailyUpdate || "dailyRuns" in group;
});

//  成长副本补充次数：组内全员共享统计
const totalGroupStoredDailyRuns = computed(() => {
  // 加上当前表单里输入的数值
  let total =
    (Number(getCharGroup.value?.storedDailyRuns) || 0) +
    (Number(newCharGroupForm.value?.storedDailyRunsInput) || 0);
  return total;
});
//================ 成长副本 结束 =====================

// ==================== 觉醒战（服务器共享配置与统计） ====================

// 判断当前分组内是否已经有其他角色配置过“觉醒战挑战次数”
// 对应字典中的 lastTimeField: "lastAwakeningUpdate"
const hasGroupAwakening = computed(() => {
  const group = getCharGroup.value;
  if (!group) return false;
  return !!group.lastAwakeningUpdate || group.awakening !== undefined;
});

// 计算“觉醒战存储补充次数”的组内共享总和（包含当前表单实时输入的数值）
const totalGroupStoredAwakening = computed(() => {
  let total =
    (Number(getCharGroup.value?.storedAwakening) || 0) +
    (Number(newCharGroupForm.value?.storedAwakeningInput) || 0);

  return total;
});

// ==================== 古树庆典小游戏（组内共享配置与统计） ====================

// 判断当前分组内是否已经有其他角色配置过“小游戏挑战次数”
const hasGroupMinigameCount = computed(() => {
  const group = getCharGroup.value;
  if (!group) return false;

  // 只要有更新时间，或者 minigameCount 属性在对象中明确存在，就说明配置过了
  // 或者直接判断 lastMinigameUpdate 是否存在
  return !!group.lastMinigameUpdate || group.minigameCount !== undefined;
});
// 计算“古树庆典存储补充次数”的组内共享总和（包含当前表单实时输入的数值）
const totalGroupStoredMinigameCount = computed(() => {
  let total =
    (Number(getCharGroup.value?.storedMinigameCount) || 0) +
    (Number(newCharGroupForm.value?.storedMinigameCountInput) || 0);

  return total;
});

// ==================== 次元袭击 组内共享配置与统计） ====================

// 判断当前分组内是否已经有其他角色配置过“次元袭击挑战次数”
// 对应字典中的 lastTimeField: "lastDimensionalUpdate"
const hasGroupDimensionalCount = computed(() => {
  const group = getCharGroup.value;
  if (!group) return false;
  // 只要有更新时间戳，或者属性在对象中已定义，就说明已经配置/初始化过
  return !!group.lastDimensionalUpdate || "dimensionalCount" in group;
});

// 计算“次元袭击存储补充次数”的组内共享总和（包含当前表单实时输入的数值）
const totalGroupStoredDimensionalCount = computed(() => {
  let total =
    (Number(getCharGroup.value?.storedDimensionalCount) || 0) +
    (Number(newCharGroupForm.value?.storedDimensionalCountInput) || 0);

  return total;
});

//============================组角色卡片列表事件处理/开结束============================

// 签到按钮点击事件处理
const handleSignInSignIn = async (gGroup) => {
  let newAtvTabGroup = { ...gGroup };
  newAtvTabGroup.dailySignIn = !newAtvTabGroup?.dailySignIn;
  newAtvTabGroup.dailySignInDate = Date.now();

  await groupCharacterPanelHandleUpdateGroup(newAtvTabGroup);
};
// 每日任务完成
const handleToggleDailyMission = async (gGroup) => {
  let newAtvTabGroup = { ...gGroup };
  newAtvTabGroup.dailyMission = !newAtvTabGroup?.dailyMission;
  newAtvTabGroup.dailyTaskCount = 5;
  newAtvTabGroup.dailyMissionDate = Date.now();

  await groupCharacterPanelHandleUpdateGroup(newAtvTabGroup);
};

onMounted(async () => {
  await loadData();
});
watch(
  () => gameData,
  (newVal) => {
    if (newVal) {
      console.log(
        `🔍 [UsersAdmin:450] %c 数据gameData: `,
        "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
        gameData.value
      );
    }
  }
);

// 辅助函数：统一执行校验并合并到全局 validationResult
const updateValidation = (form, context, type) => {
  const result = validateForm(form, context, type);

  // 核心：基于当前的 validationResult 进行合并，而不是直接整体覆盖
  const currentErrors = validationResult.value.errors || {};
  const currentInvalidFields = validationResult.value.invalidFields || [];

  // 获取当前 type 对应的规则里包含的所有字段（用于精准清理该类型旧的错误）
  const rules = type === "character" ? characterValidationRules : groupValidationRules;
  const currentTypeFields = rules.map((r) => r.field);

  // 1. 先清除属于当前 type 的旧错误
  const newErrors = { ...currentErrors };
  currentTypeFields.forEach((field) => {
    delete newErrors[field];
  });

  // 2. 注入当前最新的错误
  Object.assign(newErrors, result.errors);

  // 3. 处理 invalidFields（保留非当前 type 的错误字段，拼上当前最新的错误字段）
  const filteredFields = currentInvalidFields.filter(
    (f) => !currentTypeFields.includes(f)
  );
  const newInvalidFields = [...new Set([...filteredFields, ...result.invalidFields])];

  // 4. 更新合并后的结果
  validationResult.value = {
    isValid: newInvalidFields.length === 0,
    errors: newErrors,
    invalidFields: newInvalidFields,
  };
};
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
  const groupTarget = gameData.value?.groups?.find((f) => f.id === groupId);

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
 * 根据组ID和类型（远征/超越），聚合该组下所有角色的总次数，并获取对应的收益率文案
 * @param {number} groupId 当前组ID
 * @param {string} type 'expedition' (远征) 或 'transcend' (超越)
 */
const getGroupDecayInfo = (groupId, type) => {
  const charactersList = gameData.value?.characters?.filter(
    (f) => f.groupId === groupId || f.group === groupId
  );

  if (!charactersList || !Array.isArray(charactersList) || charactersList.length === 0) {
    return "已刷 0次，基纳获得量 100%";
  }

  // 聚合该组下所有角色的总次数（远征取 totalRuns，超越取 totalTranscendRuns）
  const totalRuns = charactersList.reduce((sum, char) => {
    const charRuns = getThisWeekRunCount(char, type);
    return sum + charRuns;
  }, 0);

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
 * 清空所有本地及云端数据
 */
const clearGameData = async () => {
  const confirmed = await $confirm(
    "删除确认",
    `确定要清空所有本地及云端数据吗？此操作不可逆！？`
  );
  if (!confirmed) return;
  // 1. 清空底层本地存储
  await clearLocalGameData();

  // 2. 将内存中的 gameData.value 重置为干净的默认初始空结构
  gameData.value = {
    characters: [],
    accounts: [],
    groups: [
      { id: 1, name: "分组1", sort: 1, runs: 0, transcendRuns: 0, runLogs: [] },
      { id: 2, name: "分组2", sort: 2, runs: 0, transcendRuns: 0, runLogs: [] },
      { id: 3, name: "分组3", sort: 3, runs: 0, transcendRuns: 0, runLogs: [] },
      { id: 4, name: "分组4", sort: 4, runs: 0, transcendRuns: 0, runLogs: [] },
      { id: 5, name: "分组5", sort: 5, runs: 0, transcendRuns: 0, runLogs: [] },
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

  // 3. 直接调用统一的 saveData()：
  await saveData("", "清空数据====clearGameData");

  // 4. 关闭设置弹窗
  settingsOpen.value = false;
};
/**
 * 处理任务点击事件
 * @param {string} taskType 任务类型
 */
const handleTaskClick = async (taskType) => {
  console.log(
    `🔍 [UsersAdmin:1715] %c handleTaskClick--当前点击的taskType: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    taskType
  );
  // $alert("设置成功")

  let newAtvTabGroup = cloneDeep(getAtvTabGroup.value);
  if (!newAtvTabGroup) return;

  // 定义各任务类型的满额上限
  const limits = {
    breezeAccountOd: 16,
    materialAccountOd: 16,
    breezeReviveStone: 7,
    breezeRiftTicket: 21,
    breezeDailyTicket: 21,
    breezeNightmareTicket: 14,
    regionACount: 12,
    regionBCount: 12,
  };

  const maxVal = limits[taskType] || 0;
  const currentVal = newAtvTabGroup[taskType] || 0;

  // 判断当前是否已达标（如果当前值小于上限，则视为未完成，点击后填满；反之清空）
  const isCompleted = currentVal >= maxVal;

  switch (taskType) {
    case "breezeAccountOd":
      newAtvTabGroup.breezeAccountOd = isCompleted ? 0 : 16;
      newAtvTabGroup.isBreezeAccountOd = !isCompleted;
      break;
    case "materialAccountOd":
      newAtvTabGroup.materialAccountOd = isCompleted ? 0 : 16;
      newAtvTabGroup.isMaterialAccountOd = !isCompleted;
      break;
    case "breezeReviveStone":
      newAtvTabGroup.breezeReviveStone = isCompleted ? 0 : 7;
      newAtvTabGroup.isBreezeReviveStone = !isCompleted;
      break;
    case "breezeRiftTicket":
      newAtvTabGroup.breezeRiftTicket = isCompleted ? 0 : 21;
      newAtvTabGroup.isBreezeRiftTicket = !isCompleted;
      break;
    case "breezeDailyTicket":
      newAtvTabGroup.breezeDailyTicket = isCompleted ? 0 : 21;
      newAtvTabGroup.isBreezeDailyTicket = !isCompleted;
      break;
    case "breezeNightmareTicket":
      newAtvTabGroup.breezeNightmareTicket = isCompleted ? 0 : 14;
      newAtvTabGroup.isBreezeNightmareTicket = !isCompleted;
      break;
    case "regionACount":
      newAtvTabGroup.regionACount = isCompleted ? 0 : 12;
      newAtvTabGroup.isRegionACount = !isCompleted;
      break;
    case "regionBCount":
      newAtvTabGroup.regionBCount = isCompleted ? 0 : 12;
      newAtvTabGroup.isRegionBCount = !isCompleted;
      break;
    default:
      console.warn(`未知任务类型: ${taskType}`);
      return;
  }

  // 提交更新
  await groupCharacterPanelHandleUpdateGroup(newAtvTabGroup);
};

//================ 通用弹框 开始================
const defaultGlobalPopupOp = {
  type: "",
  name: "",
  data: {},
};
const globalPopupOpen = ref(false);
const globalPopupOp = ref(cloneDeep(defaultGlobalPopupOp));

//打开
const handleOpenGlobalPopup = (type, name) => {
  globalPopupOpen.value = true;
  globalPopupOp.value.type = type;
  globalPopupOp.value.name = name;
};

// 定义字段与中文名称的映射字典
const keyNameMap = {
  nightmareCount: "噩梦副本当前次数",
  storedNightmareCount: "噩梦副本身存储值",
  awakening: "觉醒战当前次数",
  storedAwakening: "觉醒战存储值",
  dailyRuns: "成长副本当前次数",
  storedDailyRuns: "成长副本存储值",
  minigameCount: "小游戏当前次数",
  storedMinigameCount: "小游戏存储值",
  battlefield: "战场当前次数",
  storedBattlefield: "战场存储值",
  dimensionalCount: "次元袭击当前次数",
  storedDimensionalCount: "次元袭击存储值",
};
// 根据字段名获取中文名称
const getLabelByKey = (key) => {
  return keyNameMap[key] || key;
};
//用于通用项 点击触发事件，可随意拓展，目前只做了角色卡片内点击触发
const groupCharacterPanelHandleClickTask = async (char, gType, fieldType, clickType) => {
  console.log(
    `🔍 [UsersAdmin:2444] %c groupCharacterPanelHandleClickTask 用于通用项 点击触发事件，可随意拓展，目前只做了角色卡片内点击触发 : `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    {
      char,
      gType,
      fieldType,
      clickType,
    }
  );
  const getGlobalPopupOpName = {
    globalSimpleEnergy: "快捷奥德补充/修改",
    globalModifyCharacter: "角色信息修改",
    globalExchangeCharOD: "奥德兑换",
    globalStorehouseMaterialCharOd: "仓库奥德",
    globalSanctuary: "圣域",
    globalKinaGain: "吉纳",
  };
  switch (gType) {
    case "globalModifyCharacter": //角色信息修改

    case "globalSimpleEnergy": //简化版奥德能量设置补充
    case "globalExchangeCharOD": //角色奥德 商店和物质变换
    case "globalStorehouseMaterialCharOd": //角色奥德 仓库奥德
    case "globalSanctuary": //圣域处理
    case "globalKinaGain": //角色吉纳修改
      globalPopupOpen.value = true;
      let targetGroup = await getGroupById(char?.group);
      let newGlobalPopupOp = {
        type: gType,
        fieldType,
        name: getGlobalPopupOpName[gType],
        formData: {}, //存放附加值
        data: {
          ...cloneDeep(char),
          primaryAccount: targetGroup?.primaryAccountID == char?.characterId,
        },
        targetChar: {
          ...cloneDeep(char),
          primaryAccount: targetGroup?.primaryAccountID == char?.characterId,
        },
        targetGroup,
        clickType,
      };

      // 修改弹框默认高度
      switch (gType) {
        case "globalExchangeCharOD": //角色奥德 商店和物质变换
        case "globalStorehouseMaterialCharOd": //角色奥德 仓库奥德
        case "globalKinaGain": //角色吉纳修改
          newGlobalPopupOp.height = "40vh";
          break;
        case "globalSimpleEnergy": //简化版奥德能量设置补充
          newGlobalPopupOp.formData = {
            bigOdCount: 0,
            smallOdCount: 0,
          };
          newGlobalPopupOp.height = "80vh";
          break;

        default:
          break;
      }
      globalPopupOp.value = newGlobalPopupOp;
      break;
    case "globalDbClick": {
      globalPopupOpen.value = true;
      let targetGroup = await getGroupById(char?.group);
      let fieldMap = {
        // 角色--战场
        battlefield: {
          battlefield: char?.battlefield || 0,
        },

        // 角色--噩梦副本
        nightmareCount: {
          nightmareCount: char?.nightmareCount || 0,
          storedNightmareCount: char?.storedNightmareCount || 0,
        },
        // 账号--觉醒战（服务器共享）
        awakening: {
          awakening: targetGroup?.awakening || 0,
          storedAwakening: targetGroup?.storedAwakening || 0,
        },
        // 账号--成长副本
        dailyRuns: {
          dailyRuns: targetGroup?.dailyRuns || 0,
          storedDailyRuns: targetGroup?.storedDailyRuns || 0,
        },
        // 账号--古树庆典小游戏
        minigameCount: {
          minigameCount: targetGroup?.minigameCount || 0,
          storedMinigameCount: targetGroup?.storedMinigameCount || 0,
        },
        //账号--次元袭击
        dimensionalCount: {
          dimensionalCount: targetGroup?.dimensionalCount || 0,
          storedDimensionalCount: targetGroup?.storedDimensionalCount || 0,
        },
        //角色--圣域. sanctuary当前圣域次数，sanctuaryRuns 消耗的圣域次数
        sanctuary: {
          type: "sanctuary",
          sanctuary: {
            s1: 1,
            s2: 1,
            s3: 1,
            s4: 1,
            ...char.sanctuary,
          },
          sanctuaryRuns: {
            ...char.sanctuaryRuns,
          },
        },
      };
      const getGlobalPopupOpFieldName = {
        nightmareCount: "快捷操作噩梦副本",
        awakening: "快捷操作觉醒",
        dailyRuns: "快捷操作成长副本",
        minigameCount: "快捷操作古树庆典小游戏",
        battlefield: "快捷操作战场",
        dimensionalCount: "快捷操作次元袭击",
        sanctuary: "快捷操作圣域",
      };

      // 双击点击触发
      globalPopupOpen.value = true;
      let newGlobalPopupOp = {
        type: "globalDbClick",
        fieldType,
        name: getGlobalPopupOpFieldName[fieldType],
        formData: fieldMap[fieldType], //存放附加值
        data: {},
        targetChar: char,
        targetGroup,
        clickType,
      };
      globalPopupOp.value = newGlobalPopupOp;
      break;
    }

    // 修改会员
    case "globalVip": {
      globalPopupOpen.value = true;
      globalPopupOp.value.type = "premiumMember";
      globalPopupOp.value.type2 = "table";
      globalPopupOp.value.name = "会员管理";
      globalPopupOp.value.data = {};
      globalPopupOp.value.targetChar = char;

      break;
    }
    default:
      break;
  }

  console.log(
    `🔍 [UsersAdmin:1436] %c 用于通用项 点击触发事件:groupCharacterPanelHandleClickTask `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    {
      char,
      gType,
      fieldType,
    }
  );
};

//通用弹框按钮完成触发
const handleGlobalPopupFill = async (type) => {
  switch (type) {
    case "premiumMember": // 开通会员
      {
        if (!globalPopupOp.value.data?.premiumMemberDay) return;
        let group;
        if (globalPopupOp.value?.type2 == "table") {
          group= await getGroupById(globalPopupOp.value?.targetChar?.group)
        } else {
          group = cloneDeep(getAtvTabGroup?.value);
        }

        group.premiumMemberDay = globalPopupOp.value.data?.premiumMemberDay;
        group.premiumMember = true;
        // group.premiumMemberDay = globalPopupOp.data?.premiumMemberDay;
        group.premiumStartTime = calculatedStartTime(
          globalPopupOp.value.data?.premiumMemberDay
        );
        group.premiumEndTime = calculatedEndTime(
          globalPopupOp.value.data?.premiumMemberDay
        );
        groupCharacterPanelHandleUpdateGroup(group);
      }

      break;
    case "globalSimpleEnergy": // 简易版补充奥德直接替换
      if (
        (globalPopupOp.value?.data?.energy !== undefined &&
          globalPopupOp.value?.data?.energy !== null) ||
        (globalPopupOp.value?.data?.storedEnergy !== undefined &&
          globalPopupOp.value?.data?.storedEnergy !== null) ||
        globalPopupOp.value?.formData
      ) {
        let charItem = cloneDeep(globalPopupOp.value.targetChar);
        let formData = globalPopupOp.value.formData || {};

        let dateTime = getBeijingTimestamp();

        // 1. 更新能量与存储能量
        if (
          globalPopupOp.value.data?.energy !== undefined &&
          globalPopupOp.value.data?.energy !== null &&
          globalPopupOp.value.data?.energy !== globalPopupOp.value.targetChar?.energy
        ) {
          charItem.energy = globalPopupOp.value.data.energy;
          charItem.lastEnergyUpdate = dateTime;
        }
        if (
          totalsStoredEnergyCount.value !== undefined &&
          totalsStoredEnergyCount.value !== null
        ) {
          charItem.storedEnergy = totalsStoredEnergyCount.value;
        }

        if (formData?.isBreezeCharOdUsed) {
          charItem.isBreezeCharOd = true;
          charItem.breezeCharOd = 4;
          charItem.breezeCharOdDate = dateTime;
          charItem.isBreezeCharOdUsed = true;
        }

        if (formData?.isMaterialCharOdUsed) {
          charItem.isMaterialCharOd = true;
          charItem.materialCharOd = 4;
          charItem.materialCharOdDate = dateTime;
          charItem.isMaterialCharOdUsed = true;
        }

        // 如果你的表单里还维护了账号级的状态，也可以在这里同步更新（需要确保 groupItem 存在）
        let groupItem = cloneDeep(globalPopupOp.value.targetGroup);
        if (groupItem) {
          if (formData.isMaterialAccountOdUsed) {
            groupItem.isMaterialAccountOdUsed = formData.isMaterialAccountOdUsed;
            groupItem.isMaterialAccountOd = formData.isMaterialAccountOdUsed;
            groupItem.materialAccountOd = 16;
          }
          if (formData.isBreezeAccountOdUsed) {
            groupItem.isBreezeAccountOdUsed = formData.isBreezeAccountOdUsed;
            groupItem.isBreezeAccountOd = formData.isBreezeAccountOdUsed;
            groupItem.breezeAccountOd = 16;
          }
          groupCharacterPanelHandleUpdateGroup(groupItem); // 保存账号组
        }

        console.log(
          `🔍 [UsersAdmin:2178] %c 通用组件===快捷补充奥德能量====globalSimpleEnergy: `,
          "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
          { charItem, groupItem }
        );

        // 3. 保存角色数据
        groupCharacterPanelHandleUpdateCharacter(charItem);
      }

      break;
    case "globalModifyCharacter": // 修改角色信息
      {
        $loading.show("正在修改角色...");
        try {
          // 严格按照你提供的数据结构进行组装
          const newCustomCharacter = {
            ...cloneDeep(globalPopupOp.value?.targetChar),
            /** 角色游戏昵称 */
            characterName: globalPopupOp.value?.data?.characterName.trim(),
            /** 角色等级 */
            characterLevel: Number(globalPopupOp.value?.data?.characterLevel) || 1,
            /** 道具/装备评分等级 */
            itemLevel: globalPopupOp.value?.data?.itemLevel,
            /** 职业名称 */
            className: globalPopupOp.value?.data?.className || "",
            /** 角色战力评分 */
            combatPower: Number(globalPopupOp.value?.data?.combatPower) || 0,
            /** 装备评分 */
            equipmentScore: Number(globalPopupOp.value?.data?.equipmentScore) || 0,
            /** 服务器id和服务器名称 */
            serverId: globalPopupOp.value?.data?.serverId || "",
            serverName: globalPopupOp.value?.data?.serverId
              ? formatServerDisplay(globalPopupOp.value?.data?.serverId)
              : "",
            /** 角色种族 */
            raceId: globalPopupOp.value?.data?.raceId || "",
            raceName: globalPopupOp.value?.data?.raceId == 1 ? "天族" : "魔族",
            /** 主账号 */
            primaryAccount: globalPopupOp.value?.data?.primaryAccount,
            /** 备注信息 */
            remark: globalPopupOp.value?.data?.remark
              ? globalPopupOp.value?.data?.remark?.trim()
              : "",
          };
          //判断分组主账号有没有更改
          if (
            globalPopupOp.value?.targetChar?.primaryAccount !==
            newCustomCharacter?.primaryAccount
          ) {
            let newGroup = cloneDeep(globalPopupOp.value.targetGroup);
            newGroup.primaryAccountID = newCustomCharacter?.characterId;
            let newcharacters = cloneDeep(gameData.value?.characters || []).map((c) => {
              if (c.group == newGroup?.id) {
                if (c.characterId == newCustomCharacter?.characterId) {
                  c = {
                    ...newCustomCharacter,
                    primaryAccount: true,
                  };
                } else {
                  c.primaryAccount = false;
                }
              }
              return c;
            });
            await groupCharacterPanelHandleUpdateGroup(newGroup);

            newcharacters?.length &&
              (await groupCharacterPanelHandleUpdateCharacter(newcharacters));
          } else {
            await groupCharacterPanelHandleUpdateCharacter(newCustomCharacter);
          }
        } catch (e) {
          $alert("修改失败", e?.message || String(e));
        } finally {
          $loading.hide();
        }
      }

      break;
    case "globalExchangeCharOD": //角色奥德 商店和物质变换
      try {
        // 严格按照你提供的数据结构进行组装
        const newCharacter = {
          ...cloneDeep(globalPopupOp.value?.targetChar),
        };
        let field = globalPopupOp.value?.fieldType;

        const limits = {
          materialCharOd: 4, // 物质转换奥德
          breezeCharOd: 4, // 商店奥德
        };

        const maxVal = limits[field] || 0;
        const currentVal = globalPopupOp.value?.data[field] || 0;

        // 判断当前是否已达标（如果当前值小于上限，则视为未完成，点击后填满；反之清空）
        const isCompleted = currentVal >= maxVal;
        switch (field) {
          case "breezeCharOd":
            newCharacter.breezeCharOd = isCompleted ? 4 : currentVal;
            newCharacter.isBreezeCharOd = !!isCompleted;
            break;
          case "materialCharOd":
            newCharacter.materialCharOd = isCompleted ? 4 : currentVal;
            newCharacter.isMaterialCharOd = !!isCompleted;
            break;

          default:
            console.warn(`未知类型: ${field}`);
            return;
        }
        console.log(
          `🔍 [UsersAdmin:825] %c field====globalExchangeCharOD====角色奥德 商店和物质变换: `,
          "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
          field
        );
        console.log(
          `🔍 [UsersAdmin:825] %c newCharacter====globalExchangeCharOD====角色奥德 商店和物质变换: `,
          "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
          newCharacter
        );
        groupCharacterPanelHandleUpdateCharacter(newCharacter);
      } catch (e) {
        $alert("修改失败", e?.message || String(e));
      } finally {
      }

      break;
    case "globalStorehouseMaterialCharOd": //角色奥德 仓库奥德
      try {
        // 严格按照你提供的数据结构进行组装
        const newCharacter = {
          ...cloneDeep(globalPopupOp.value?.targetChar),
        };

        newCharacter.storehouseBigOdCount =
          globalPopupOp.value?.data?.storehouseBigOdCount || 0;
        newCharacter.storehouseSmallOdCount =
          globalPopupOp.value?.data?.storehouseSmallOdCount || 0;
        console.log(
          `🔍 [UsersAdmin:825] %c newCharacter====globalStorehouseMaterialCharOd====角色奥德 仓库奥德: `,
          "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
          newCharacter
        );
        groupCharacterPanelHandleUpdateCharacter(newCharacter);
      } catch (e) {
        $alert("修改失败", e?.message || String(e));
      } finally {
      }

      break;
    case "globalKinaGain": {
      //角色存量吉纳
      try {
        // 严格按照你提供的数据结构进行组装
        const newCharacter = {
          ...cloneDeep(globalPopupOp.value?.targetChar),
        };
        let field = globalPopupOp.value?.fieldType;
        const currentVal = globalPopupOp.value?.data[field] || 0;
        newCharacter[field] = currentVal;

        groupCharacterPanelHandleUpdateCharacter(newCharacter);
      } catch (e) {
        $alert("修改失败", e?.message || String(e));
      } finally {
      }

      break;
    }

    case "globalDbClick": {
      const fieldType = globalPopupOp.value?.fieldType;
      const formData = globalPopupOp.value?.formData || {};

      switch (fieldType) {
        case "battlefield":
        case "nightmareCount": {
          const newCharacter = cloneDeep(globalPopupOp.value?.targetChar);
          if (newCharacter) {
            for (const key in formData) {
              newCharacter[key] = formData[key];
            }
            groupCharacterPanelHandleUpdateCharacter(newCharacter);
          }
          break;
        }
        case "awakening":
        case "dailyRuns":
        case "dimensionalCount":
        case "minigameCount": {
          let newGroup = cloneDeep(globalPopupOp.value.targetGroup);
          if (newGroup) {
            for (const key in formData) {
              newGroup[key] = formData[key];
            }
            groupCharacterPanelHandleUpdateGroup(newGroup);
          }
          break;
        }

        case "sanctuary": {
          const targetChar = globalPopupOp.value?.targetChar;
          if (targetChar) {
            // 1. 克隆一份全新的角色数据，避免直接修改引用
            const newCharacter = cloneDeep(targetChar);

            // 2. 如果 formData 中带有 sanctuary 和 sanctuaryRuns，需要确保深度合并或直接覆盖
            // 如果 formData 的结构就是 { sanctuary: {...}, sanctuaryRuns: {...} }：
            if (formData.sanctuary) {
              newCharacter.sanctuary = {
                ...(newCharacter.sanctuary || {}),
                ...formData.sanctuary,
              };
            }
            if (formData.sanctuaryRuns) {
              newCharacter.sanctuaryRuns = {
                ...(newCharacter.sanctuaryRuns || {}),
                ...formData.sanctuaryRuns,
              };
            }

            // 3. 兼容其他可能需要更新的通用字段
            for (const key in formData) {
              if (key !== "sanctuary" && key !== "sanctuaryRuns") {
                newCharacter[key] = formData[key];
              }
            }

            // 4. 提交更新
            groupCharacterPanelHandleUpdateCharacter(newCharacter);
          }
          break;
        }
        default:
          $toast("暂无拓展globalDbClick====" + fieldType);
          break;
      }

      break;
    }
    default:
      break;
  }
  globalPopupOp.value = cloneDeep(defaultGlobalPopupOp);
  globalPopupOpen.value = false;
};
//关闭
const handleCloseGlobalPopup = (data) => {
  globalPopupOpen.value = false;
  globalPopupOp.value = cloneDeep(defaultGlobalPopupOp);
};

// 计算大奥德提供的总点数 (每个40点)
const bigOdTotalPoints = computed(() => {
  return (globalPopupOp.value?.formData?.bigOdCount || 0) * 40;
});

// 计算小奥德提供的总点数 (每个10点)
const smallOdTotalPoints = computed(() => {
  return (globalPopupOp.value?.formData?.smallOdCount || 0) * 10;
});

// 计算本次总共补充的奥德能量之和
const totalSupplementPoints = computed(() => {
  let total = bigOdTotalPoints.value + smallOdTotalPoints.value;
  return total;
});
//计算补充奥德和已存奥德之和
const totalsStoredEnergyCount = computed(() => {
  let total =
    (globalPopupOp.value?.data?.storedEnergy || 0) + totalSupplementPoints.value;
  return total;
});

// 计算角色仓库的奥德能量之和
// const getStorehouseOd = (field) => {

//     console.log(`🔍 [UsersAdmin:2667] %c : `,'font-size:14px; background:#26A08F; color:#fff;font-weight: bold;', );

//   return globalPopupOp.value?.targetChar?.[field] || 0;
// };

//================ 通用弹框 结束 =====================
/**
 * 处理分组点击事件
 * @param {object} group 点击的分组对象
 */
const handleGroupClick = (group) => {
  console.log(
    `🔍 [UsersAdmin:1654] %c group: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    group
  );
  activeTabGroup.value = group.groupId;
  //如果没签到触发签到
  if (!group.dailySignIn) {
    // 点击非会员分组，触发签到
    const groupItem = getGroupById(group.groupId);
    if (!groupItem) return;
    handleSignInSignIn(groupItem);
  }
};

// 面板显示模式切换触发
const handleCardConfigModeChange = async (modeType) => {
  switch (modeType) {
    case "default":
      {
        // const confirmed = await $confirm(
        //   "切换确认",
        //   `确定要切换到 <span class="text-[#45a6d5] font-black">标准模式</span> 吗？<br>
        //          <span class="text-xs text-slate-400 mt-1 inline-block">提示：该模式下内容可通过 <b class="text-slate-600 dark:text-slate-300">点击进入详情</b> 进行修改。</span>`
        // );
        // if (!confirmed) return;
        cardConfig.mode = modeType;
      }

      break;
    case "simple":
      {
        // const confirmed = await $confirm(
        //   "切换确认",
        //   `确定要切换到 <span class="text-[#f9b11d] font-black">懒人模式</span> 吗？<br>
        //          <span class="text-xs text-slate-400 mt-1 inline-block">⚡ 提示：该模式下内容可通过 <b class="text-slate-600 dark:text-slate-300">双击在当前页面</b> 进行即时修改。</span>`
        // );
        // if (!confirmed) return;
        cardConfig.mode = modeType;
      }
      break;

    default:
      cardConfig.mode = modeType;
      break;
  }
};

//================ 存储设置 开始================

// 组合式 API 或组件脚本部分对应的逻辑方法
const isStorageModalOpen = ref(false);
const isSyncing = ref(false);

const openStorageSettingsModal = () => {
  isStorageModalOpen.value = true;
};

// 1. 本地数据同步到云端
const syncLocalToCloud = async () => {
  if (noSupabase) {
    $toast("本地单机模式不支持云端同步");
    return;
  }
  if (!user.value) {
    $toast("请先登录账号");
    return;
  }
  try {
    isSyncing.value = true;
    // 获取当前内存或从 IndexedDB 获取最新数据
    const currentData = gameStore.gameData || (await getLocalGameData());
    if (!currentData) {
      $toast("本地暂无可同步的游戏数据");
      return;
    }

    const { error } = await client.from("user_game_data").upsert(
      {
        user_id: user.value.id,
        data: currentData,
        updated_at: new Date(),
      },
      {
        onConflict: "user_id",
      }
    );

    if (error) throw error;
    $toast("本地数据成功同步到云端！");
  } catch (err) {
    console.error("同步到云端失败:", err);
    $toast(`同步失败: ${err.message || "未知错误"}`);
  } finally {
    isSyncing.value = false;
  }
};

// 2. 云端数据同步到本地
const syncCloudToLocal = async () => {
  if (noSupabase) {
    $toast("本地单机模式不支持云端同步");
    return;
  }
  if (!user.value) {
    $toast("请先登录账号");
    return;
  }
  try {
    isSyncing.value = true;
    const { data: resData, error } = await client
      .from("user_game_data")
      .select("data")
      .eq("user_id", user.value.id)
      .single();

    if (error) throw error;
    if (!resData || !resData.data) {
      $toast("云端暂无备份数据");
      return;
    }

    // 更新 Pinia store 并写入本地 IndexedDB
    console.log(
      `🔍 [UsersAdmin:2854] %c 云端数据 resData: `,
      "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
      resData
    );
    // await gameStore.setGameData(resData.data);
    await handleSync(resData.data);
    $toast("云端数据成功同步到本地！");
    isStorageModalOpen.value = false;
  } catch (err) {
    console.error("从云端同步失败:", err);
    $toast(`同步失败: ${err.message || "未找到云端存档或网络异常"}`);
  } finally {
    isSyncing.value = false;
  }
};

//================ 存储设置 结束 =====================

const normalizedClassName = computed({
  get() {
    const val = globalPopupOp.value?.data?.className;
    if (!val) return "";
    // 如果是繁体，转为简体去匹配 option 的 value
    return twToScMap[val] || val;
  },
  set(newValue) {
    // 存入数据时，你可以统一存简体，或者根据业务需要存繁体
    // 这里统一存字典里的简体名
    globalPopupOp.value.data.className = newValue;
  },
});
const normalizedCustomFormClassName = computed({
  get() {
    const val = customForm.value?.className;
    if (!val) return "";
    // 如果是繁体，转为简体去匹配 option 的 value
    return twToScMap[val] || val;
  },
  set(newValue) {
    // 存入数据时，你可以统一存简体，或者根据业务需要存繁体
    // 这里统一存字典里的简体名
    customForm.value.className = newValue;
  },
});
// 1. 监听角色表单
watch(
  () => newCharForm.value,
  (newVal) => {
    if (newVal) {
      const overrideForm = { ...newVal };
      updateValidation(
        overrideForm,
        {
          allCharacters: gameData?.characters || [],
          groups: gameData?.groups || [],
        },
        "character"
      );
    }
  },
  { deep: true, immediate: true }
);

// 2. 监听分组表单
watch(
  () => newCharGroupForm.value,
  (newVal) => {
    if (newVal) {
      console.log(
        `🔍 [UsersAdmin:1309] %c 监听分组表单newCharGroupForm: `,
        "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
        newCharGroupForm
      );
      const overrideForm = { ...newVal };

      if (totalGroupStoredDailyRuns.value > 30) {
        overrideForm.storedDailyRuns = totalGroupStoredDailyRuns.value;
      }
      if (totalGroupStoredMinigameCount.value > 30) {
        overrideForm.storedMinigameCount = totalGroupStoredMinigameCount.value;
      }
      if (totalGroupStoredDimensionalCount.value > 30) {
        overrideForm.storedDimensionalCount = totalGroupStoredDimensionalCount.value;
      }
      if (totalGroupStoredAwakening.value > 30) {
        overrideForm.storedAwakening = totalGroupStoredAwakening.value;
      }

      updateValidation(overrideForm, {}, "group");
    }
  },
  { deep: true }
);
// 页面加载时从 IndexedDB 读取配置与数据
onMounted(async () => {
  const savedCardConfig = await getLocalCardConfig();
  if (savedCardConfig) {
    Object.assign(cardConfig, savedCardConfig);
  }
});

// 监听 cardConfig 任意属性变化，自动同步存入 IndexedDB
watch(
  cardConfig,
  async (newVal) => {
    await saveLocalCardConfig(JSON.parse(JSON.stringify(newVal)));
  },
  { deep: true }
);
// watch(
//   () => validationResult.value,
//   (newVal) => {
//     console.log(
//       `🔍 [UsersAdmin:1298] %c validationResulty验证: `,
//       "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
//       newVal
//     );
//   },
//   { deep: true, immediate: true }
// );
watch(
  () => gameData.value,
  (newVal) => {
    console.log(
      `🔍 [UsersAdmin:1298] %c gameData监听: `,
      "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
      newVal
    );
  },
  { deep: true, immediate: true }
);
watch(
  () => getAtvTabGroup.value,
  (newVal) => {
    console.log(
      `🔍 [UsersAdmin:1298] %c getAtvTabGroup切换后分组数据: `,
      "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
      newVal
    );
  },
  { deep: true, immediate: true }
);
watch(
  () => globalPopupOp.value,
  (newVal) => {
    console.log(
      `🔍 [UsersAdmin:1298] %c globalPopupOp通用组件数据: `,
      "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
      newVal
    );
  },
  { deep: true, immediate: true }
);
// 1. 记录当前正被拖拽的分组索引
let draggedGroupIndex = null

const onGroupDragStart = (e, index) => {
  draggedGroupIndex = index
  e.dataTransfer.effectAllowed = 'move'
}

// 2. 放置时交换位置
const onGroupDrop = (e, targetIndex) => {
  e.preventDefault()
  if (draggedGroupIndex === null || draggedGroupIndex === targetIndex) return

  // 从原位置剪切出来，插入到目标位置
  const movedItem = gameData.value.groups.splice(draggedGroupIndex, 1)[0]
  gameData.value.groups.splice(targetIndex, 0, movedItem)

  draggedGroupIndex = null
  saveData(gameData.value, "onGroupDrop1111");
}

// 3. 手动输入目标序号进行跳转（例如把第 5 个输入为 1，直接排到第一位）
const handleGroupIndexChange = (currentIndex, rawVal) => {
  let targetIndex = parseInt(rawVal) - 1 // 转成对应的数组下标 (0-based)
  
  // 边界校验
  if (isNaN(targetIndex)) return
  if (targetIndex < 0) targetIndex = 0
  if (targetIndex >= gameData.value.groups.length) targetIndex = gameData.value.groups.length - 1

  if (currentIndex === targetIndex) return

  // 重新排列数组
  const item = gameData.value.groups.splice(currentIndex, 1)[0]
  gameData.value.groups.splice(targetIndex, 0, item)
   saveData(gameData.value, "handleGroupIndexChange1111");
}

// ==========================================
// 小队上下调整与序号跳转排序逻辑（无拖拽）
// ==========================================

// 1. 点击 ▲ 或 ▼ 按钮上下移动小队
const moveTeamIndex = (currentIndex, direction) => {
  const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1
  if (targetIndex < 0 || targetIndex >= gameData.value.teams.length) return

  // 交换位置
  const temp = gameData.value.teams[currentIndex]
  gameData.value.teams[currentIndex] = gameData.value.teams[targetIndex]
  gameData.value.teams[targetIndex] = temp
  saveData(gameData.value, "moveTeamIndex22222");
}

// 2. 手动在输入框中修改数字序号跳转
const handleTeamIndexChange = (currentIndex, rawVal) => {
  let targetIndex = parseInt(rawVal) - 1 // 转换为 0-based 数组下标

  if (isNaN(targetIndex)) return
  if (targetIndex < 0) targetIndex = 0
  if (targetIndex >= gameData.value.teams.length) {
    targetIndex = gameData.value.teams.length - 1
  }

  if (currentIndex === targetIndex) return

  // 剪切并插入到目标位置
  const team = gameData.value.teams.splice(currentIndex, 1)[0]
  gameData.value.teams.splice(targetIndex, 0, team)
  saveData(gameData.value, "handleTeamIndexChange2222");
}




</script>

<template>
  <GlobalModal
    title="版本更新与公告"
    :storageKey="$version"
    :showDontShowAgain="true"
    :showFooter="false"
    widthClass="w-full max-w-xl"
  >
    <div class="space-y-4 py-1">
      <div
        class="px-2.5 py-1.5 rounded-xl bg-sky-500 text-white font-black text-xs shadow-sm shadow-sky-500/30 tracking-tight shrink-0 flex items-center justify-center"
      >
        v{{ $version }}
      </div>
      <!-- 公告头部简介 -->
      <div
        class="flex items-center gap-3.5 p-4 rounded-2xl bg-gradient-to-r from-sky-50/80 to-indigo-50/30 dark:from-sky-950/40 dark:to-slate-900/40 border border-sky-100/80 dark:border-sky-800/50 shadow-xs"
      >
        <div class="space-y-0.5">
          <div class="text-xs font-black text-slate-800 dark:text-slate-100">
            系统持续迭代升级中
          </div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            感谢大家的积极反馈与包容！以下是本次更新的核心内容与重要提示：
          </div>
        </div>
      </div>

      <!-- 一键本地部署下载 -->
      <div
        class="flex items-center gap-3 p-3 rounded-2xl bg-gradient-to-r from-emerald-50/80 to-teal-50/30 dark:from-emerald-950/40 dark:to-slate-900/40 border border-emerald-100/80 dark:border-emerald-800/50 shadow-xs"
      >
        <div class="flex-1 min-w-0 space-y-0.5">
          <div class="text-xs font-black text-slate-800 dark:text-slate-100">
            一键本地部署项目
          </div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            下载压缩包后解压，按说明即可一键完成本地部署
          </div>
        </div>
        <a
          :href="localDeployPackage.url"
          :download="localDeployPackage.fileName"
          class="px-3 py-1.5 rounded-xl bg-emerald-500 text-white font-black text-xs shadow-sm shadow-emerald-500/30 tracking-tight shrink-0 flex items-center gap-1.5 transition-all hover:bg-emerald-600 active:scale-95"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          下载
        </a>
      </div>

      <!-- 动态渲染的公告列表 -->
      <div class="space-y-2.5">
        <div
          v-for="(item, index) in updateLogs"
          :key="index"
          class="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 transition-all hover:bg-slate-100/60 dark:hover:bg-slate-800/70"
        >
          <span
            class="px-2 py-0.5 rounded-lg text-[10px] font-black shrink-0 tracking-wide uppercase"
            :class="item.tagClass"
          >
            {{ item.tag }}
          </span>
          <div class="space-y-1 flex-1 min-w-0">
            <h5 class="text-xs font-bold text-slate-800 dark:text-slate-200 leading-snug">
              {{ item.title }}
            </h5>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {{ item.desc }}
            </p>
          </div>
        </div>
      </div>
    </div>
  </GlobalModal>
  <div
    class="p-2 bg-slate-50 dark:bg-slate-800 text-slate-800 rounded-3xl shadow-sm space-y-4 mx-auto border border-slate-100 dark:border-slate-700 min-h-[90vh]"
  >
    <!-- 顶部介绍 -->
    <div
      class="w-full bg-white dark:bg-slate-900 text-slate-800 px-5 py-3 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700/80 flex flex-col md:flex-row items-center justify-between gap-3 text-xs"
    >
      <!-- 左侧：项目说明与 GitHub 源码 -->
      <div class="flex items-center gap-2 overflow-hidden flex-wrap">
        <span class="text-slate-700 dark:text-slate-200 font-bold truncate">
          ✨ Aion2 管理系统已开源
        </span>
        <span class="text-slate-300 dark:text-slate-700">|</span>
        <a
          href="https://github.com/go2fofo/aion2-portal"
          target="_blank"
          rel="noopener noreferrer"
          class="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 underline underline-offset-2 transition-colors shrink-0 text-[11px] font-medium"
        >
          GitHub 源码
        </a>
        <span class="text-slate-300 dark:text-slate-700">|</span>
        <span class="text-slate-400 dark:text-slate-500 text-[11px] font-medium shrink-0">
          支持一键本地部署
        </span>
        <a
          :href="localDeployPackage.url"
          :download="localDeployPackage.fileName"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-black text-[11px] shadow-md shadow-emerald-500/20 transition-all transform active:scale-95 cursor-pointer shrink-0"
        >
          <!-- 下载图标 -->
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="w-3.5 h-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>一键本地部署</span>
        </a>
      </div>

      <!-- 中间：独立展示的版本标签与通知栏 -->
      <div class="flex items-center justify-center shrink-0 w-full max-w-fit px-2">
        <div
          class="relative flex items-center justify-between w-full px-4 py-2 rounded-2xl bg-gradient-to-r from-sky-50/80 via-indigo-50/40 to-sky-50/80 dark:from-sky-950/40 dark:via-slate-900/40 dark:to-sky-950/40 border border-sky-100 dark:border-sky-800/50 shadow-sm overflow-hidden gap-2"
        >
          <div class="flex items-center gap-2 shrink-0">
            <span class="relative flex h-2 w-2">
              <span
                class="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"
              ></span>
              <span class="relative inline-flex rounded-full h-2 w-2 bg-sky-500"></span>
            </span>
            <div
              class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/80 dark:bg-slate-800/80 shadow-2xs border border-sky-100/80 dark:border-sky-800/40"
            >
              <span
                class="text-[11px] font-bold text-sky-600 dark:text-sky-400 tracking-wide"
                >当前版本v{{
                  $version
                }}
                每日持续更新优化中，感谢大家的反馈与包容，见谅~</span
              >
              <span class="text-[10px] text-slate-400 dark:text-slate-500">Dev</span>
            </div>
          </div>
        </div>
      </div>
      <!-- 右侧：高亮凸显的“意见反馈”核心交互按钮 -->
      <div class="flex items-center shrink-0 w-full md:w-auto justify-end">
        <a
          href="https://www.bilibili.com/opus/1232239633532715010"
          target="_blank"
          rel="noopener noreferrer"
          class="group relative inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-black text-xs shadow-md shadow-sky-500/20 transition-all transform active:scale-95 cursor-pointer"
        >
          <!-- 气泡反馈图标 -->
          <svg class="w-4 h-4 fill-current text-white animate-bounce" viewBox="0 0 24 24">
            <path
              d="M12 2C6.48 2 2 6.48 2 12c0 2.17.7 4.19 1.91 5.84L2.5 21.5l3.83-.83A9.956 9.956 0 0012 22c5.52 0 10-4.48 10-10S17.52 2 12 2zm0 18c-1.62 0-3.12-.51-4.37-1.38l-.31-.22-2.3.5.5-2.28-.21-.32A7.957 7.957 0 014 12c0-4.41 3.59-8 8-8s8 3.59 8 8-3.59 8-8 8z"
            />
          </svg>
          <span>有建议想法或是BUG？来评论区反馈一起讨论</span>
        </a>
      </div>
    </div>
    <!-- 顶部数据面板 -->
    <!-- ================= 顶部数据面板 ================= -->
    <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-6">
      <!-- 总角色数 -->
      <div
        class="lg:col-span-2 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm hover:shadow-md transition-shadow flex items-center justify-between gap-4"
      >
        <!-- 左侧：总角色数 -->
        <div class="shrink-0">
          <div
            class="text-slate-400 dark:text-slate-500 text-xs font-bold tracking-wider uppercase"
          >
            总角色数
          </div>
          <div
            class="text-3xl font-black mt-2 tracking-tight text-slate-900 dark:text-slate-100"
          >
            {{ totalCharacters }}
          </div>
        </div>

        <!-- 右侧：每一项独立成卡的分组签到与会员状态总览区 -->
        <div class="flex-1 flex flex-col items-end gap-2 min-w-0">
          <div
            class="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider"
          >
            分组账号综合状态与快捷切换 (点击切换并签到)
          </div>

          <!-- 每一项排开的独立卡片列表：改用 Grid 自动填满，限制最大高度并在超过两行时显示纵向滚动条 -->
          <div
            class="grid grid-flow-row auto-rows-max grid-cols-[repeat(auto-fill,minmax(138px,1fr))] gap-1.5 w-full max-h-[128px] overflow-y-auto custom-scroll pr-1 py-1"
          >
            <template v-for="group in allGroups" :key="group.name">
              <button
                type="button"
                @click="handleGroupClick(group)"
                class="px-3 py-2.5 rounded-2xl border transition-all cursor-pointer shadow-xs shrink-0 active:scale-95 flex flex-col justify-between gap-2 text-left w-[138px] h-[58px]"
                :class="[
                  // 依据签到状态变换底色与边กราฟ / 边框（兼顾黑夜模式下的深色微调）
                  group.dailySignIn
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/25 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/40 border-emerald-200/90 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-100/80 dark:hover:bg-rose-900/40 border-rose-200/90 dark:border-rose-800/60 text-rose-900 dark:text-rose-200',
                ]"
                :title="
                  group.name +
                  (group.dailySignIn ? ' | 【已签到】' : ' | 【未签到】') +
                  (group.premiumMember
                    ? ` | 特级会员剩余: ${group.premiumRemainingMemberDay || 0}天`
                    : ' | 未开通会员')
                "
              >
                <!-- 第一行：分组名称与签到状态文字标签 -->
                <div class="flex items-center justify-between w-full gap-1.5">
                  <span
                    class="text-xs font-black truncate max-w-[76px]"
                    :class="
                      group.dailySignIn
                        ? 'text-emerald-900 dark:text-emerald-300'
                        : 'text-rose-900 dark:text-rose-300'
                    "
                  >
                    {{ group.name }}
                  </span>
                  <span
                    class="px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 tracking-tighter"
                    :class="
                      group.dailySignIn
                        ? 'bg-emerald-200/80 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-500 text-white shadow-2xs'
                    "
                  >
                    {{ group.dailySignIn ? "已签到" : "未签到" }}
                  </span>
                </div>

                <!-- 第二行：特级会员状态显示（底部固定对齐） -->
                <div
                  class="w-full pt-1 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-[9px] font-bold"
                >
                  <template v-if="group.premiumMember">
                    <span
                      class="text-amber-700 dark:text-amber-400 flex items-center gap-0.5 font-black truncate"
                    >
                      <span class="opacity-80">剩余</span>
                      <strong class="text-amber-800 dark:text-amber-300"
                        >{{ group.premiumRemainingMemberDay || 0 }}天</strong
                      >
                    </span>
                  </template>
                  <template v-else>
                    <span class="text-slate-400 dark:text-slate-500 font-medium truncate"
                      >未开通会员</span
                    >
                  </template>
                </div>
              </button>
            </template>
          </div>
        </div>
      </div>

      <!-- 📌 吉纳收益统计卡片（支持今日与本周双维展示） -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:col-span-3">
        <!-- ================= 1. 今日收益统计卡片 ================= -->
        <div
          class="bg-white dark:bg-slate-900/90 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
        >
          <div>
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <div
                  class="w-2 h-2 rounded-full bg-[#45a6d5] shadow-xs shadow-[#45a6d5]/50"
                ></div>
                <span
                  class="text-slate-400 dark:text-slate-400 text-xs font-bold tracking-wider uppercase"
                >
                  今日收益吉纳 (万)
                </span>
              </div>
              <span
                class="text-[10px] font-black px-2.5 py-0.5 rounded-lg bg-[#45a6d5]/10 dark:bg-[#45a6d5]/20 text-[#45a6d5] border border-[#45a6d5]/20 dark:border-[#45a6d5]/30"
              >
                {{
                  activeTabGroup === "all"
                    ? "全部汇总"
                    : gameData?.groups?.find((g) => g?.id === activeTabGroup)?.name
                }}
              </span>
            </div>

            <!-- 总收益数字 -->
            <div
              class="text-3xl font-black mt-3 text-slate-800 dark:text-slate-100 tracking-tight flex items-baseline gap-1"
            >
              <span class="text-[#45a6d5]">{{ activeGroupKinaStats.total }}</span>
              <span class="text-xs font-bold text-slate-400">万吉纳</span>
            </div>

            <!-- 按区服拆分（今日，区服内小区合并） -->
            <div class="mt-3 grid grid-cols-3 gap-1.5">
              <div
                v-for="region in regionKinaStats"
                :key="region.id"
                class="rounded-lg border px-2 py-1.5"
                :class="region.chip"
              >
                <div class="flex items-center gap-1">
                  <span class="w-1 h-1 rounded-full" :class="region.dot"></span>
                  <span class="text-[9px] font-black" :class="region.text">{{
                    region.label
                  }}</span>
                </div>
                <div class="mt-0.5 text-xs font-black text-slate-700 dark:text-slate-200">
                  {{ region.today }}
                  <span class="ml-0.5 text-[9px] font-bold text-slate-400">万</span>
                </div>
              </div>
            </div>
          </div>

          <!-- 绑定与非绑定细分 -->
          <div
            class="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs"
          >
            <div class="flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
              <span class="text-slate-500 dark:text-slate-400 font-medium">
                非绑定:
                <strong class="text-slate-700 dark:text-slate-200 font-black">{{
                  activeGroupKinaStats.kinaGain
                }}</strong
                >万
              </span>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
              <span class="text-slate-500 dark:text-slate-400 font-medium">
                绑定:
                <strong class="text-slate-700 dark:text-slate-200 font-black">{{
                  activeGroupKinaStats.boundKinaGain
                }}</strong
                >万
              </span>
            </div>
          </div>
        </div>

        <!-- ================= 2. 本周收益统计卡片 ================= -->
        <div
          class="bg-white dark:bg-slate-900/90 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
        >
          <div>
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <div
                  class="w-2 h-2 rounded-full bg-amber-500 shadow-xs shadow-amber-500/50"
                ></div>
                <span
                  class="text-slate-400 dark:text-slate-400 text-xs font-bold tracking-wider uppercase"
                >
                  本周收益吉纳 (万)
                </span>
              </div>
              <span
                class="text-[10px] font-black px-2.5 py-0.5 rounded-lg bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/20 dark:border-amber-500/30"
              >
                周三周期
              </span>
            </div>

            <!-- 总收益数字 -->
            <div
              class="text-3xl font-black mt-3 text-slate-800 dark:text-slate-100 tracking-tight flex items-baseline gap-1"
            >
              <span class="text-amber-500 dark:text-amber-400">{{
                activeWeekKinaStats.total
              }}</span>
              <span class="text-xs font-bold text-slate-400">万吉纳</span>
            </div>

            <!-- 按区服拆分（本周，区服内小区合并） -->
            <div class="mt-3 grid grid-cols-3 gap-1.5">
              <div
                v-for="region in regionKinaStats"
                :key="region.id"
                class="rounded-lg border px-2 py-1.5"
                :class="region.chip"
              >
                <div class="flex items-center gap-1">
                  <span class="w-1 h-1 rounded-full" :class="region.dot"></span>
                  <span class="text-[9px] font-black" :class="region.text">{{
                    region.label
                  }}</span>
                </div>
                <div class="mt-0.5 text-xs font-black text-slate-700 dark:text-slate-200">
                  {{ region.week }}
                  <span class="ml-0.5 text-[9px] font-bold text-slate-400">万</span>
                </div>
              </div>
            </div>
          </div>

          <!-- 绑定与非绑定细分 -->
          <div
            class="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs"
          >
            <div class="flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
              <span class="text-slate-500 dark:text-slate-400 font-medium">
                非绑定:
                <strong class="text-slate-700 dark:text-slate-200 font-black">{{
                  activeWeekKinaStats.kinaGain
                }}</strong
                >万
              </span>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
              <span class="text-slate-500 dark:text-slate-400 font-medium">
                绑定:
                <strong class="text-slate-700 dark:text-slate-200 font-black">{{
                  activeWeekKinaStats.boundKinaGain
                }}</strong
                >万
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- 3. 总奥德能量 (点) -->
      <div
        class="lg:col-span-1 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
      >
        <div>
          <div class="flex flex-wrap items-center justify-between gap-1">
            <span
              class="text-slate-400 dark:text-slate-500 text-xs font-bold tracking-wider uppercase"
            >
              总奥德能量 (点)
            </span>
            <span
              class="text-[9px] font-black px-2 py-0.5 rounded-lg bg-[#45a6d5]/10 dark:bg-[#45a6d5]/20 text-[#45a6d5] border border-[#45a6d5]/20 dark:border-[#45a6d5]/30"
            >
              {{
                activeTabGroup === "all"
                  ? "全部汇总"
                  : gameData?.groups?.find((g) => g?.id === activeTabGroup)?.name
              }}
            </span>
          </div>
          <div
            class="text-2xl font-black mt-2 text-amber-600 dark:text-amber-400 tracking-tight"
          >
            {{ totalEnergy }}
          </div>

          <!-- 按区服拆分（区服内小区合并，窄卡片下改为纵向排列） -->
          <div class="mt-3 flex flex-col gap-1">
            <div
              v-for="region in regionEnergyStats"
              :key="region.id"
              class="rounded-lg border px-2 py-1 flex items-center justify-between gap-1"
              :class="region.chip"
            >
              <div class="flex items-center gap-1 min-w-0">
                <span class="w-1 h-1 rounded-full shrink-0" :class="region.dot"></span>
                <span class="text-[9px] font-black truncate" :class="region.text">{{
                  region.label
                }}</span>
              </div>
              <div class="text-[11px] font-black text-slate-700 dark:text-slate-200 shrink-0">
                {{ region.value
                }}<span class="ml-0.5 text-[9px] font-bold text-slate-400">点</span>
              </div>
            </div>
          </div>
        </div>
        <div
          class="mt-4 pt-3 border-t border-slate-100 dark:border-slate-700/80 text-[11px] text-slate-400 dark:text-slate-500 font-medium"
        >
          <!-- 包含当前账号下所有角色的实时累积能量 -->
        </div>
      </div>

      <!-- 4. 总吉纳（按区服合并：台服 / 韩服 / 国际服，不区分具体小区） -->
      <div
        class="sm:col-span-2 md:col-span-3 lg:col-span-6 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm hover:shadow-md transition-shadow"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <div
              class="w-2 h-2 rounded-full bg-emerald-500 shadow-xs shadow-emerald-500/50"
            ></div>
            <span
              class="text-slate-400 dark:text-slate-500 text-xs font-bold tracking-wider uppercase"
            >
              总吉纳 (万)
            </span>
          </div>
          <span
            class="text-[10px] font-black px-2.5 py-0.5 rounded-lg bg-[#45a6d5]/10 dark:bg-[#45a6d5]/20 text-[#45a6d5] border border-[#45a6d5]/20 dark:border-[#45a6d5]/30"
          >
            {{
              activeTabGroup === "all"
                ? "全部汇总"
                : gameData?.groups?.find((g) => g?.id === activeTabGroup)?.name
            }}
          </span>
        </div>

        <div class="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div
            v-for="region in regionKinaStats"
            :key="region.id"
            class="rounded-xl border p-3 transition-colors"
            :class="region.chip"
          >
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full" :class="region.dot"></span>
                <span class="text-xs font-black" :class="region.text">{{ region.label }}</span>
              </div>
              <span class="text-[10px] font-bold text-slate-400">
                {{ region.charCount }} 角色
              </span>
            </div>

            <div class="mt-2 flex items-baseline gap-1">
              <span class="text-3xl font-black tracking-tight" :class="region.text">
                {{ region.total }}
              </span>
              <span class="text-[10px] font-bold text-slate-400">万</span>
            </div>

            <div
              class="mt-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-[10px] font-bold"
            >
              <span class="text-slate-500 dark:text-slate-400">
                非绑 {{ region.totalGain }}万
              </span>
              <span class="text-slate-500 dark:text-slate-400">
                绑定 {{ region.totalBound }}万
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
    <!-- 操作栏 -->
    <div
      class="flex items-center justify-between bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-700/80 shadow-sm -mt-4"
    >
      <div class="flex items-center gap-3">
        <button
          @click="openAddCharModal"
          class="px-6 py-3 rounded-2xl bg-gradient-to-r from-[#45a6d5] to-[#3b95c0] text-white font-black text-sm hover:opacity-95 transition-all shadow-md shadow-sky-500/20 active:scale-95 flex items-center gap-2"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2.5"
              d="M12 4v16m8-8H4"
            />
          </svg>
          新增角色
        </button>
        <!-- 分组管理按钮 -->
        <button
          @click="openGroupModal"
          type="button"
          class="group relative px-4 py-2.5 rounded-2xl bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:border-[#45a6d5] dark:hover:border-[#45a6d5] hover:bg-slate-50 dark:hover:bg-slate-800 font-black text-xs transition-all duration-300 active:scale-95 flex items-center gap-3 shadow-sm hover:shadow-md hover:-translate-y-0.5 cursor-pointer select-none"
        >
          <div
            class="w-6 h-6 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:text-[#45a6d5] group-hover:bg-[#45a6d5]/10 transition-all duration-300"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              class="w-3.5 h-3.5 transition-transform duration-300 group-hover:scale-110"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
              />
            </svg>
          </div>
          <span class="tracking-wide">分组管理</span>
        </button>

        <!--  设置按钮 -->
        <button
          @click="openSettingsModal"
          type="button"
          class="group relative px-4 py-2.5 rounded-2xl bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:border-[#45a6d5] dark:hover:border-[#45a6d5] hover:bg-slate-50 dark:hover:bg-slate-800 font-black text-xs transition-all duration-300 active:scale-95 flex items-center gap-3 shadow-sm hover:shadow-md hover:-translate-y-0.5 cursor-pointer select-none"
        >
          <div
            class="w-6 h-6 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:text-[#45a6d5] group-hover:bg-[#45a6d5]/10 transition-all duration-300"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              class="w-3.5 h-3.5 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-45"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
              />
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
          </div>
          <span class="tracking-wide">设置</span>
        </button>
        <!-- 小队管理/连锁 -->
        <button
          type="button"
          class="group relative px-4 py-2.5 rounded-2xl bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:border-[#45a6d5] dark:hover:border-[#45a6d5] hover:bg-slate-50 dark:hover:bg-slate-800 font-black text-xs transition-all duration-300 active:scale-95 flex items-center gap-3 shadow-sm hover:shadow-md hover:-translate-y-0.5 cursor-pointer select-none"
          @click="openTeamChainModal"
        >
          <!-- 左侧图标框 (统一尺寸、圆角、悬停主题色变色) -->
          <div
            class="w-6 h-6 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:text-[#45a6d5] group-hover:bg-[#45a6d5]/10 transition-all duration-300"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              class="w-3.5 h-3.5 transition-transform duration-300 group-hover:scale-110"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
            >
              <!-- 中间节点 -->
              <circle cx="12" cy="8" r="2.5" stroke-linecap="round" />

              <!-- 左侧成员 -->
              <circle cx="5.5" cy="14.5" r="2.5" stroke-linecap="round" />

              <!-- 右侧成员 -->
              <circle cx="18.5" cy="14.5" r="2.5" stroke-linecap="round" />

              <!-- 中心 → 左侧 -->
              <path d="M10.2 9.8L7.3 12.7" stroke-linecap="round" />

              <!-- 中心 → 右侧 -->
              <path d="M13.8 9.8L16.7 12.7" stroke-linecap="round" />

              <!-- 左侧 → 右侧，表达连锁 -->
              <path
                d="M8 15.2c2.5 1.8 5.5 1.8 8 0"
                stroke-linecap="round"
                stroke-dasharray="1.5 1.5"
              />
            </svg>
          </div>

          <!-- 右侧文字 -->
          <span class="tracking-wide">小队管理/连锁</span>
        </button>
        <!--  存储设置按钮 -->
        <button
          @click="openStorageSettingsModal"
          type="button"
          class="group relative px-4 py-2.5 rounded-2xl bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:border-[#45a6d5] dark:hover:border-[#45a6d5] hover:bg-slate-50 dark:hover:bg-slate-800 font-black text-xs transition-all duration-300 active:scale-95 flex items-center gap-3 shadow-sm hover:shadow-md hover:-translate-y-0.5 cursor-pointer select-none"
        >
          <div
            class="w-6 h-6 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:text-[#45a6d5] group-hover:bg-[#45a6d5]/10 transition-all duration-300"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              class="w-3.5 h-3.5 transition-transform duration-300 group-hover:scale-110"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4"
              />
            </svg>
          </div>
          <span class="tracking-wide">存储设置</span>
        </button>

        <!-- 组内角色排序按钮 -->
        <button
          @click="openSortModal"
          v-if="activeTabGroup != 'all' && getAtvTabGroup && !cardConfig.sort?.energySort"
          type="button"
          class="group relative px-4 py-2.5 rounded-2xl bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:border-[#45a6d5] dark:hover:border-[#45a6d5] hover:bg-slate-50 dark:hover:bg-slate-800 font-black text-xs transition-all duration-300 active:scale-95 flex items-center gap-3 shadow-sm hover:shadow-md hover:-translate-y-0.5 cursor-pointer select-none"
        >
          <!-- 左侧图标框 -->
          <div
            class="w-6 h-6 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:text-[#45a6d5] group-hover:bg-[#45a6d5]/10 transition-all duration-300"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              class="w-3.5 h-3.5 transition-transform duration-300 group-hover:scale-110"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2.5"
                d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12"
              />
            </svg>
          </div>

          <!-- 右侧文字 -->
          <span class="tracking-wide">组内角色排序</span>
        </button>

        <!-- <!-奥德能量排序按钮 -->
        <button
          @click="
            () => {
              if (!cardConfig.sort?.energySort) {
                cardConfig.sort.energySort = 'asc';
              } else {
                cardConfig.sort.energySort = '';
              }
            }
          "
          v-if="cardConfig.mode != 'table'"
          type="button"
          class="group relative px-4 py-2.5 rounded-2xl font-black text-xs transition-all duration-300 active:scale-95 flex items-center gap-3 border shadow-sm hover:shadow-md hover:-translate-y-0.5 cursor-pointer select-none"
          :class="
            cardConfig.sort?.energySort
              ? 'bg-slate-900 text-white border-[#45a6d5] shadow-lg shadow-sky-500/20 ring-4 ring-sky-500/20 dark:bg-slate-900 dark:border-[#45a6d5]'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-[#45a6d5] dark:hover:border-[#45a6d5] hover:bg-slate-50 dark:hover:bg-slate-800'
          "
        >
          <!-- 左侧：动态小圆标/指示灯 -->
          <div class="relative flex items-center justify-center">
            <!-- 未选中时的普通图标框 -->
            <div
              class="w-6 h-6 rounded-lg flex items-center justify-center transition-all duration-300"
              :class="
                cardConfig.sort?.energySort
                  ? 'bg-[#45a6d5]/20 text-[#45a6d5]'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:text-[#45a6d5]'
              "
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="w-3.5 h-3.5 transition-transform duration-300"
                :class="{
                  'rotate-180': cardConfig.sort?.energySort === 'asc',
                  'rotate-0': !cardConfig.sort?.energySort,
                }"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2.5"
                  d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12"
                />
              </svg>
            </div>

            <!-- 激活时的脉冲微光点 -->
            <span
              v-if="cardConfig.sort?.energySort"
              class="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#45a6d5] animate-ping"
            ></span>
            <span
              v-if="cardConfig.sort?.energySort"
              class="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#45a6d5]"
            ></span>
          </div>

          <!-- 右侧：文字与胶囊状态 -->
          <div class="flex items-center gap-2">
            <span class="tracking-wide">奥德能量排序</span>

            <!-- 选中后显示的精美状态胶囊 -->
            <span
              v-if="cardConfig.sort?.energySort"
              class="text-[10px] px-2 py-0.5 rounded-full bg-[#45a6d5]/20 text-[#45a6d5] border border-[#45a6d5]/30 font-extrabold uppercase tracking-widest flex items-center gap-1"
            >
              <span>{{ cardConfig.sort.energySort === "asc" ? "升序" : "降序" }}</span>
              <span class="w-1 h-1 rounded-full bg-[#45a6d5]"></span>
            </span>
          </div>
        </button>

        <!-- 刷新/同步数据 -->
        <button
          @click="handleSync"
          :disabled="isRefreshing"
          class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700/80 font-bold text-xs shadow-sm transition-all transform active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          <svg
            class="w-3.5 h-3.5 text-sky-500 dark:text-[#45a6d5] transition-transform duration-500"
            :class="{ 'animate-spin': isRefreshing }"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2.5"
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          <span>{{ isRefreshing ? "同步中..." : "刷新/同步数据" }}</span>
        </button>
      </div>

      <div
        class="flex items-center gap-2 text-xs font-bold text-slate-400 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 px-4 py-2 rounded-xl border border-slate-100 dark:border-slate-700/60"
      >
        <div class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
        <!-- <span>{{ user ? "已同步到云端数据库" : "当前为本地存储模式" }}</span> -->
        <span>当前为本地存储模式</span>
      </div>
    </div>

    <!-- Tab 切换栏 -->
    <div class="flex flex-col gap-3">
      <!-- 第一层：原有的分组 Tab 切换栏 -->
      <div
        class="bg-white dark:bg-slate-900 p-3 rounded-3xl border border-slate-200 dark:border-slate-700/80 shadow-sm flex items-center gap-2 overflow-x-auto custom-scroll select-none"
      >
        <!-- 全部角色 Tab -->
        <button
          @click="
            activeTabGroup = 'all';
            gameDataOptions.activeTeamFilter = null;
          "
          class="px-5 py-2.5 rounded-2xl font-black text-xs transition-colors duration-150 whitespace-nowrap flex items-center gap-2 border"
          :class="
            activeTabGroup === 'all'
              ? 'bg-[#45a6d5] text-white border-[#45a6d5] shadow-sm shadow-sky-500/20'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/80 border-slate-200 dark:border-slate-700/60'
          "
        >
          <span>全部角色</span>
          <span
            class="min-w-[18px] text-center px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none"
            :class="
              activeTabGroup === 'all'
                ? 'bg-white/20 text-white'
                : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
            "
          >
            {{ gameData.characters.length }}
          </span>
        </button>

        <!-- 自定义分组 Tab -->
        <button
          v-for="group in gameData.groups"
          :key="group.id"
          @click="
            activeTabGroup = group.id;
            gameDataOptions.activeTeamFilter = null;
          "
          class="px-5 py-2.5 rounded-2xl font-black text-xs transition-colors duration-150 whitespace-nowrap flex items-center gap-2 border"
          :class="
            activeTabGroup === group.id
              ? 'bg-[#45a6d5] text-white border-[#45a6d5] shadow-sm shadow-sky-500/20'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/80 border-slate-200 dark:border-slate-700/60'
          "
        >
          <span>{{ group.name }}</span>
          <span
            class="min-w-[18px] text-center px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none"
            :class="
              activeTabGroup === group.id
                ? 'bg-white/20 text-white'
                : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
            "
          >
            {{ gameData.characters.filter((c) => c.group === group.id).length }}
          </span>
        </button>
      </div>

      <!-- 第二层：小队联动筛选栏（当存在可用小队时显示） -->
      <div
        v-if="availableTeams.length > 0"
        class="flex items-center gap-2 px-1 overflow-x-auto custom-scroll select-none animate-fadeIn"
      >
        <div
          class="flex items-center gap-1.5 text-slate-400 dark:text-slate-500 text-xs font-bold mr-1 shrink-0"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="w-3.5 h-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            stroke-width="2.5"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12"
            />
          </svg>
          <span>小队筛选:</span>
        </div>

        <!-- 全部小队（清除小队筛选） -->
        <button
          @click="gameDataOptions.activeTeamFilter = null"
          class="px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all duration-150 whitespace-nowrap border"
          :class="
            !gameDataOptions?.activeTeamFilter
              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100 shadow-xs'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-slate-300'
          "
        >
          全部小队
        </button>

        <!-- 各具体小队胶囊 -->
        <button
          v-for="team in availableTeams"
          :key="team.id"
          @click="gameDataOptions.activeTeamFilter = team.id"
          class="px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all duration-150 whitespace-nowrap border flex items-center gap-1.5"
          :class="
            gameDataOptions?.activeTeamFilter === team.id
              ? 'bg-sky-500 text-white border-sky-500 shadow-xs shadow-sky-500/20'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-slate-300'
          "
        >
          <span
            class="w-1.5 h-1.5 rounded-full"
            :class="
              gameDataOptions?.activeTeamFilter === team.id ? 'bg-white' : 'bg-sky-400'
            "
          ></span>
          <span>{{ team.name }}</span>
        </button>
      </div>
    </div>

    <!-- 当前分组数据下通用操作 -->
    <div
      v-if="
        activeTabGroup !== 'all' &&
        gameData.characters.filter((c) => c.group === activeTabGroup).length
      "
      class="mb-4"
    >
      <div
        class="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-xs flex flex-col lg:flex-row gap-3.5 items-stretch"
      >
        <!-- ================= 账号综合活跃与签到/任务中心 ================= -->
        <div
          class="lg:w-[420px] p-4 bg-gradient-to-br from-indigo-500/10 via-purple-500/5 to-white dark:from-indigo-950/40 dark:via-purple-950/20 dark:to-slate-900 border border-indigo-200/80 dark:border-indigo-900/60 rounded-xl flex flex-col justify-between gap-3.5 shrink-0 shadow-xs relative overflow-hidden"
        >
          <!-- 背景装饰微光 -->
          <div
            class="absolute -right-6 -bottom-6 w-28 h-28 bg-indigo-500/10 dark:bg-indigo-500/5 rounded-full blur-xl pointer-events-none"
          ></div>

          <!-- 顶栏：图标与标题 -->
          <div class="flex items-center justify-between gap-2.5">
            <div class="flex items-center gap-2.5 min-w-0">
              <div
                class="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center font-black text-xs shadow-md shadow-indigo-500/25 shrink-0"
              >
                活跃
              </div>
              <div class="min-w-0">
                <div
                  class="text-xs font-black text-slate-800 dark:text-slate-100 tracking-wide truncate"
                >
                  每日活跃/签到/周快捷操作中心
                </div>
              </div>
            </div>
          </div>

          <!-- 底栏：操作按钮组（签到按钮 + 任务快捷触发按钮） -->
          <div class="flex items-center justify-between gap-3">
            <!-- 每日任务快捷切换/完成按钮 -->
            <button
              type="button"
              class="flex-1 px-4 py-2 rounded-xl text-xs font-bold transition-all border shadow-xs active:scale-95 text-center truncate cursor-pointer"
              :class="
                getAtvTabGroup?.dailyMission
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 shadow-emerald-500/5'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white border-transparent shadow-indigo-500/25 shadow-md'
              "
              @click="
                () => handleToggleDailyMission && handleToggleDailyMission(getAtvTabGroup)
              "
            >
              {{ getAtvTabGroup?.dailyMission ? "✓ 已完成每日任务" : "完成每日任务" }}
            </button>
            <!-- 快捷操作 -->
            <!-- <button
              type="button"
              class="group flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer active:scale-95 border border-indigo-200/80 dark:border-indigo-800/70 bg-white/70 dark:bg-slate-800/60 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 hover:border-indigo-300 dark:hover:bg-indigo-950/50 dark:hover:border-indigo-700 shadow-sm hover:shadow-indigo-500/10"
              @click="
                () => {
                  globalPopupOpen = true;
                  let newGlobalPopupOp = {
                    type: 'globalQuickActions',
                    fieldType: '',
                    name: '快捷操作',
                    formData: {}, //存放附加值
                    data: {},
                    targetChar: {},
                    targetGroup: cloneDeep(getAtvTabGroup),
                    clickType,
                    height: '80vh',
                    width: '40vw',
                  };
                  globalPopupOp = newGlobalPopupOp;
                }
              "
            >
              <svg
                class="w-3.5 h-3.5 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
              </svg>

              <span>快捷操作</span>

              <svg
                class="w-3 h-3 opacity-50 transition-transform duration-200 group-hover:translate-x-0.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button> -->
            <!-- 签到按钮 -->
            <button
              type="button"
              class="flex-1 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer shadow-sm active:scale-95 text-center truncate"
              :class="
                getAtvTabGroup?.dailySignIn
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-500/25 shadow-md'
              "
              :disabled="getAtvTabGroup?.dailySignIn"
              @click="() => handleSignInSignIn(getAtvTabGroup)"
            >
              {{ getAtvTabGroup?.dailySignIn ? "✓ 已签到" : "立即签到" }}
            </button>
          </div>
        </div>

        <!-- ================= 特级会员状态管理卡片 ================= -->
        <div
          class="lg:w-80 p-4 bg-gradient-to-br from-amber-500/10 via-orange-500/5 to-white dark:from-amber-950/40 dark:via-orange-950/20 dark:to-slate-900 border border-amber-200/80 dark:border-amber-900/60 rounded-xl flex flex-col justify-between gap-3.5 shrink-0 shadow-xs relative overflow-hidden"
        >
          <!-- 背景装饰微光 -->
          <div
            class="absolute -right-6 -bottom-6 w-24 h-24 bg-amber-500/10 dark:bg-amber-500/5 rounded-full blur-xl pointer-events-none"
          ></div>

          <!-- 顶栏：图标与标题 -->
          <div class="flex items-center justify-between gap-2.5">
            <div class="flex items-center gap-2.5 min-w-0">
              <div
                class="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center font-black text-xs shadow-md shadow-amber-500/25 shrink-0"
              >
                特
              </div>
              <div class="min-w-0">
                <div
                  class="text-xs font-black text-slate-800 dark:text-slate-100 tracking-wide truncate"
                >
                  特级会员状态管理
                </div>
                <div class="text-[10px] text-slate-400 dark:text-slate-400 truncate">
                  组内特权同步与加成控制
                </div>
              </div>
            </div>

            <!-- 动态状态切换 -->
            <template v-if="getAtvTabGroup?.premiumMember">
              <span
                class="px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800"
              >
                已激活
              </span>
            </template>
            <template v-else>
              <button
                type="button"
                @click="handleOpenGlobalPopup('premiumMember', '开通会员')"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white shadow-sm shadow-amber-500/30 transition-all cursor-pointer active:scale-95 shrink-0"
              >
                <span>去开通</span>
              </button>
            </template>
          </div>

          <!-- 主体内容：根据是否开启特级会员动态展示 -->
          <div class="pt-1 border-t border-amber-100/60 dark:border-amber-900/50">
            <Transition name="fade" mode="out-in">
              <!-- 情况 A：已开启会员 -->
              <div v-if="getAtvTabGroup?.premiumMember" class="space-y-2">
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold text-amber-900 dark:text-amber-200">
                      共享剩余：<span
                        class="text-sm font-black text-amber-600 dark:text-amber-400"
                        >{{ groupSharedPremiumDaysAtvTab || 0 }}</span
                      >
                      天
                    </span>
                    <button
                      type="button"
                      class="px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-950/80 hover:bg-amber-200 dark:hover:bg-amber-900 border border-amber-300 dark:border-amber-700 rounded-md transition-all active:scale-95 cursor-pointer shadow-2xs"
                      @click="handleOpenGlobalPopup('premiumMember', '修改会员')"
                    >
                      修改
                    </button>
                  </div>
                  <!-- 起止时间展示 -->
                  <div
                    class="text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900/80 px-2.5 py-1.5 rounded-lg border border-amber-100 dark:border-amber-900/60 flex flex-col gap-0.5"
                  >
                    <div class="flex justify-between">
                      <span class="text-slate-400">开通:</span>
                      <span class="text-slate-700 dark:text-slate-200 font-bold">{{
                        groupSharedStartTimeAtvTab || "未知"
                      }}</span>
                      <span class="text-slate-400">到期:</span>
                      <span class="text-slate-700 dark:text-slate-200 font-bold">{{
                        groupSharedEndTimeAtvTab || "未知"
                      }}</span>
                    </div>
                  </div>
                </div>

                <!-- 子情况 A2：当前角色独立输入（如果适用） -->
                <div v-if="false" class="space-y-2">
                  <div class="flex items-center gap-2">
                    <input
                      v-model.number="getAtvTabGroup.premiumMemberDay"
                      min="1"
                      max="30"
                      placeholder="输入天数(最多30)"
                      class="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-black text-xs text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                      :class="
                        validationResult.invalidFields.includes('premiumMemberDay')
                          ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                          : 'border-amber-300 dark:border-amber-700 focus:border-amber-500'
                      "
                    />
                  </div>
                  <span
                    v-if="validationResult.errors.premiumMemberDay"
                    class="text-[10px] text-red-500 dark:text-red-400 font-bold block"
                  >
                    {{ validationResult.errors.premiumMemberDay }}
                  </span>

                  <div
                    v-if="
                      getAtvTabGroup.premiumMemberDay &&
                      !validationResult.errors.premiumMemberDay
                    "
                    class="text-[10px] font-bold text-amber-900 dark:text-amber-200 bg-amber-100/70 dark:bg-amber-950/60 px-2.5 py-1.5 rounded-lg border border-amber-200/60 dark:border-amber-900/80 flex flex-col gap-0.5"
                  >
                    <div class="flex justify-between">
                      <span class="text-amber-700/80 dark:text-amber-400/80"
                        >预计开通:</span
                      >
                      <span class="font-black">{{ calculatedStartTime }}</span>
                    </div>
                    <div class="flex justify-between">
                      <span class="text-amber-700/80 dark:text-amber-400/80"
                        >预计到期:</span
                      >
                      <span class="font-black">{{ calculatedEndTime }}</span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 情况 B：未开启会员时的简洁占位说明 -->
              <div v-else class="py-2 text-center">
                <span class="text-[11px] font-bold text-slate-400 dark:text-slate-500">
                  当前分组暂未开通特级会员，开启后可享受多重特权加成。
                </span>
              </div>
            </Transition>
          </div>
        </div>

        <!-- ================= 右侧：核心数据呈现区 ================= -->
        <div class="flex-1 flex flex-col justify-between space-y-3">
          <!-- 【极度凸显区】远征与超越副本当前收益 -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <!-- 1. 远征副本收益 -->
            <div
              class="relative overflow-hidden p-3 bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-white dark:from-amber-950/40 dark:via-amber-950/10 dark:to-slate-900 border-2 border-amber-400/40 dark:border-amber-700/60 rounded-xl flex items-center justify-between shadow-xs"
            >
              <div class="flex items-center gap-2 min-w-0">
                <div
                  class="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center text-[11px] font-black shrink-0 shadow-xs"
                >
                  远
                </div>
                <span
                  class="text-xs font-black text-slate-800 dark:text-slate-100 tracking-wide truncate"
                  >远征副本当前收益</span
                >
              </div>
              <span
                class="text-xs font-black text-amber-700 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-950/80 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800 shrink-0"
              >
                {{ getGroupDecayInfo(activeTabGroup, "expedition") }}
              </span>
            </div>

            <!-- 2. 超越副本收益 -->
            <div
              class="relative overflow-hidden p-3 bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-white dark:from-amber-950/40 dark:via-amber-950/10 dark:to-slate-900 border-2 border-amber-400/40 dark:border-amber-700/60 rounded-xl flex items-center justify-between shadow-xs"
            >
              <div class="flex items-center gap-2 min-w-0">
                <div
                  class="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center text-[11px] font-black shrink-0 shadow-xs"
                >
                  超
                </div>
                <span
                  class="text-xs font-black text-slate-800 dark:text-slate-100 tracking-wide truncate"
                  >超越副本当前收益</span
                >
              </div>
              <span
                class="text-xs font-black text-amber-700 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-950/80 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800 shrink-0"
              >
                {{ getGroupDecayInfo(activeTabGroup, "surpass") }}
              </span>
            </div>
          </div>

          <!-- 第二部分：周常任务指标 -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div
              v-for="task in weeklyGroupTaskList"
              :key="task.key"
              class="p-2 border rounded-xl flex items-center justify-between cursor-pointer transition-all active:scale-95"
              :class="
                (getAtvTabGroup?.[task.key] || 0) >= task.target
                  ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                  : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
              "
              @click="handleTaskClick(task.key)"
            >
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1 min-w-0">
                  <!-- 任务名称 -->
                  <div
                    class="font-bold truncate min-w-0"
                    :class="
                      (getAtvTabGroup?.[task.key] || 0) >= task.target
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-600 dark:text-slate-300'
                    "
                  >
                    {{ task.label }}
                  </div>

                  <!-- 当前 / 目标 -->
                  <div class="flex items-center gap-0.5 shrink-0">
                    <span
                      class="font-black"
                      :class="
                        (getAtvTabGroup?.[task.key] || 0) >= task.target
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-800 dark:text-slate-100'
                      "
                    >
                      {{ getAtvTabGroup?.[task.key] || 0 }}
                    </span>

                    <span class="text-slate-400 dark:text-slate-500">
                      /{{ task.target }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- 完成状态 -->
              <div
                class="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ml-2"
                :class="
                  (getAtvTabGroup?.[task.key] || 0) >= task.target
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-400 dark:text-slate-500'
                "
              >
                {{ (getAtvTabGroup?.[task.key] || 0) >= task.target ? "✓" : "-" }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <!-- 分组角色卡片列表 -->

    <GroupCharacterPanel
      ref="groupCharacterPanelRef"
      :key="activeTabGroup"
      v-if="activeTabGroup"
      :activeTabGroup="activeTabGroup"
      :gameData="gameData"
      :gameDataOptions="gameDataOptions"
      :cardConfig="cardConfig"
      @toggle-lock="groupCharacterPanelHandleToggleLock"
      @toggle-refresh="groupCharacterPanelHandleToggleRefresh"
      @update-character="groupCharacterPanelHandleUpdateCharacter"
      @update-groups="groupCharacterPanelHandleUpdateGroup"
      @toggle-task="groupCharacterPanelHandleToggleTask"
      @task-click="groupCharacterPanelHandleClickTask"
      @delete-character="groupCharacterPanelHandleDeleteCharacter"
    />
    <!-- 极宽卡片式新增角色弹窗 (蓝白色调) -->
    <Teleport to="body">
      <Transition name="modal">
        <div
          v-if="showAddCharModal"
          class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 backdrop-blur-sm"
        >
          <div
            class="relative w-full max-w-5xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-[2.5rem] shadow-2xl overflow-hidden text-slate-800 flex flex-col h-[90vh]"
          >
            <!-- 弹窗头部 -->
            <div
              class="px-8 py-6 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between bg-white dark:bg-slate-900 z-10"
            >
              <div>
                <div
                  class="text-xl font-black tracking-wide text-slate-900 dark:text-slate-100"
                >
                  新增角色
                </div>
              </div>
              <button
                @click="showAddCharModal = false"
                class="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold hover:bg-slate-200 transition-colors"
              >
                关闭
              </button>
            </div>

            <!-- 弹窗表单主体 (卡片式布局) -->
            <div
              class="p-8 space-y-6 overflow-y-auto custom-scroll flex-1 bg-slate-50 dark:bg-slate-800/50"
            >
              <template v-if="newCharForm.characterId">
                <!-- 卡片一：基础身份信息 -->
                <div
                  class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 p-6 rounded-3xl space-y-4 shadow-sm"
                >
                  <div class="flex items-center justify-between">
                    <div class="flex items-center gap-3">
                      <div class="w-2.5 h-2.5 rounded-full bg-[#45a6d5]"></div>
                      <div
                        class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                      >
                        基础身份信息
                      </div>
                    </div>
                    <button
                      type="button"
                      @click="
                        (pickerOpen = true),
                          (pickerOpenOther.type = 'add'),
                          (pickerTab = 'aion2')
                      "
                      class="px-4 py-2 rounded-xl bg-[#45a6d5] text-white font-bold text-xs hover:bg-[#3b95c0] transition-all shadow-sm shadow-sky-500/20 flex items-center gap-1.5 active:scale-95 cursor-pointer"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        class="w-4 h-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          stroke-width="2"
                          d="M12 4v16m8-8H4"
                        />
                      </svg>
                      重新添加选择角色
                    </button>
                  </div>

                  <!-- 选择完成后的角色基本信息预览展示卡片 -->
                  <div
                    v-if="newCharForm.characterId"
                    class="p-4 bg-sky-50/60 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/50 rounded-2xl flex items-center gap-4 transition-all"
                  >
                    <img
                      v-if="newCharForm.profileImage"
                      :src="newCharForm.profileImage"
                      alt="头像"
                      class="w-14 h-14 rounded-xl object-cover border border-sky-200 dark:border-sky-800 shadow-sm"
                    />
                    <div class="flex-1 min-w-0 grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div>
                        <div
                          class="text-[10px] font-bold text-slate-400 dark:text-slate-500"
                        >
                          昵称 / 职业
                        </div>
                        <div
                          class="text-sm font-black text-slate-800 dark:text-slate-100 truncate"
                        >
                          {{ newCharForm.characterName || newCharForm.name }}
                          <span class="text-xs font-bold text-[#45a6d5]"
                            >({{ newCharForm?.className || customForm?.className }})</span
                          >
                        </div>
                      </div>
                      <div>
                        <div
                          class="text-[10px] font-bold text-slate-400 dark:text-slate-500"
                        >
                          等级 / 装等 / 战力
                        </div>
                        <div
                          class="text-sm font-black text-slate-800 dark:text-slate-100"
                        >
                          Lv.{{
                            newCharForm?.characterLevel || customForm?.characterLevel
                          }}
                          <span
                            class="text-xs font-bold text-amber-600 dark:text-amber-400"
                            >({{
                              newCharForm?.itemLevel || customForm?.itemLevel || 0
                            }})</span
                          >
                        </div>
                      </div>
                      <div>
                        <div
                          class="text-[10px] font-bold text-slate-400 dark:text-slate-500"
                        >
                          服务器 / 种族
                        </div>
                        <div
                          class="text-sm font-black text-slate-800 dark:text-slate-100 truncate"
                        >
                          {{
                            newCharForm?.serverName ||
                            (customForm?.serverId
                              ? formatServerDisplay(customForm?.serverId)
                              : "") ||
                            "未知"
                          }}
                          ·
                          <span
                            class="text-xs font-bold text-purple-600 dark:text-purple-400"
                            >{{
                              newCharForm?.raceName ||
                              (customForm.raceId
                                ? customForm.raceId == 1
                                  ? "天族"
                                  : "魔族"
                                : "") ||
                              "未知"
                            }}</span
                          >
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <!-- 卡片二：所属分组配置 (独立卡片) -->
                <div
                  class="bg-white dark:bg-slate-900 border p-6 rounded-3xl space-y-5 shadow-sm transition-all"
                  :class="
                    validationResult.errors.group
                      ? 'border-red-500 bg-red-50/20 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-700/80'
                  "
                >
                  <div class="flex items-center gap-3">
                    <div class="w-2.5 h-2.5 rounded-full bg-[#45a6d5]"></div>
                    <div
                      class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                    >
                      所属分组配置
                    </div>
                  </div>
                  <p class="text-xs font-bold text-slate-400 dark:text-slate-500">
                    选择角色所属的分组，同组账号将共享远征/超越挑战次数等资源
                  </p>
                  <div class="grid grid-cols-1 gap-5 pt-1">
                    <!-- 分组选择 -->
                    <div class="flex flex-col">
                      <div class="flex items-center justify-between mb-2">
                        <!-- 标题 -->
                        <label
                          class="text-xs font-bold text-slate-500 dark:text-slate-400 block"
                          >所属分组</label
                        >

                        <!-- 错误提示（右侧对齐） -->
                        <span
                          v-if="validationResult.errors.group"
                          class="text-[10px] text-red-500 dark:text-red-400 font-bold"
                        >
                          {{ validationResult.errors.group }}
                        </span>
                      </div>

                      <div class="flex-1 flex items-center gap-2">
                        <select
                          v-model.number="newCharForm.group"
                          @change="
                            (e) => {
                              // 执行你原有的分组切换回调（如果有的话）
                              if (typeof handleGroupChange === 'function') {
                                handleGroupChange(e);
                              }
                            }
                          "
                          class="w-full h-[50px] px-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all cursor-pointer box-border"
                        >
                          <option :value="null" disabled hidden>请选择所属分组...</option>
                          <option
                            v-for="(group, key) in gameData.groups"
                            :key="key"
                            :value="group.id"
                          >
                            {{ group.name }}
                          </option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- 卡片三：账号属性配置 (独立卡片：主账号与特级会员) -->
                <div
                  class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 p-6 rounded-3xl space-y-5 shadow-sm"
                >
                  <div class="flex items-center gap-3">
                    <div class="w-2.5 h-2.5 rounded-full bg-amber-500"></div>
                    <div
                      class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                    >
                      账号属性配置
                    </div>
                  </div>

                  <div class="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1 items-stretch">
                    <!-- 是否为主账号 (带同组排他提示) -->
                    <div class="flex flex-col">
                      <label
                        class="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-2"
                        >主账号状态</label
                      >

                      <div class="flex-1 flex items-center">
                        <div
                          class="w-full h-[50px] flex items-center justify-between px-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 select-none box-border transition-all"
                          :class="[
                            getCharGroup?.primaryAccountID
                              ? 'opacity-60 cursor-not-allowed bg-slate-100/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
                              : 'cursor-pointer border-slate-200 dark:border-slate-700 hover:border-[#45a6d5]',
                          ]"
                          @click="
                            () => {
                              // 如果组内已经有主账号了，直接拦截点击，不让修改
                              if (getCharGroup?.primaryAccountID) return;
                              newCharGroupForm.primaryAccountID = !Boolean(
                                newCharGroupForm.primaryAccountID
                              );
                            }
                          "
                        >
                          <div class="flex items-center gap-2">
                            <span
                              class="text-sm font-bold text-slate-700 dark:text-slate-200"
                              >设为主账号</span
                            >
                            <!-- 提示文案：告知用户为什么被锁定 -->
                            <span
                              v-if="getCharGroup?.primaryAccountID"
                              class="text-[10px] text-amber-600 dark:text-amber-400 font-medium bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-900/50"
                            >
                              该组已有主账号
                            </span>
                          </div>

                          <!-- 开关外观 -->
                          <div
                            class="w-10 h-6 flex items-center rounded-full p-1 transition-colors duration-300"
                            :class="[
                              getCharGroup?.primaryAccountID
                                ? 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed'
                                : newCharGroupForm.primaryAccountID
                                ? 'bg-[#45a6d5]'
                                : 'bg-slate-300 dark:bg-slate-700',
                            ]"
                          >
                            <div
                              class="bg-white dark:bg-slate-900 w-4 h-4 rounded-full shadow-md transform transition-transform duration-300"
                              :class="
                                newCharGroupForm?.primaryAccountID
                                  ? 'translate-x-4'
                                  : 'translate-x-0'
                              "
                            ></div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <!-- 特级会员选择：高度与输入框/开关严格对齐 -->
                    <div class="flex flex-col">
                      <label
                        class="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-2"
                        >特级会员状态</label
                      >
                      <div class="flex-1 flex items-center">
                        <!-- 如果同组有其他角色开启了会员，则直接展示共享状态并隐藏开关 -->
                        <div
                          v-if="getCharGroup?.premiumMember"
                          class="w-full h-[50px] px-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border-2 border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center justify-between box-border"
                        >
                          <span>同组已共享特级会员</span>
                          <span
                            class="text-[10px] bg-emerald-200 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 px-2 py-0.5 rounded-full"
                            >无需重复开启</span
                          >
                        </div>

                        <!-- 否则正常显示开通开关 -->
                        <div
                          v-else
                          class="w-full h-[50px] flex items-center justify-between px-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700/80 cursor-pointer select-none transition-all hover:border-[#45a6d5] box-border"
                          @click="
                            () => {
                              newCharGroupForm.premiumMember = !newCharGroupForm.premiumMember;
                              if (!newCharGroupForm?.premiumMember) {
                                newCharGroupForm.premiumMemberDay = 0;
                                newCharGroupForm.premiumStartTime = '';
                                newCharGroupForm.premiumEndTime = '';
                                newCharForm.energy = 560;
                              } else {
                                newCharForm.energy = 840;
                              }
                            }
                          "
                        >
                          <span
                            class="text-sm font-bold text-slate-700 dark:text-slate-200"
                            >开通特级会员</span
                          >
                          <div
                            class="w-10 h-6 flex items-center rounded-full p-1 transition-colors duration-300"
                            :class="
                              newCharGroupForm.premiumMember
                                ? 'bg-amber-500'
                                : 'bg-slate-300 dark:bg-slate-700'
                            "
                          >
                            <div
                              class="bg-white dark:bg-slate-900 w-4 h-4 rounded-full shadow-md transform transition-transform duration-300"
                              :class="
                                newCharGroupForm.premiumMember
                                  ? 'translate-x-4'
                                  : 'translate-x-0'
                              "
                            ></div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- 如果开启了特级会员，动态展开剩余天数输入或展示共享天数 -->
                  <Transition name="fade">
                    <div
                      v-if="newCharGroupForm.premiumMember || getCharGroup?.premiumMember"
                      class="pt-2"
                    >
                      <div
                        class="p-4 bg-amber-50/50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/40 rounded-2xl space-y-3"
                      >
                        <label
                          class="text-xs font-bold text-amber-700 dark:text-amber-400 block"
                          >特级会员剩余天数</label
                        >

                        <!-- 情况 A：同组已有其他角色开启了会员（只展示共享天数，自动同步） -->
                        <div v-if="getCharGroup?.premiumMember" class="space-y-1 py-1">
                          <div class="flex items-center justify-between">
                            <span
                              class="text-sm font-black text-amber-900 dark:text-amber-200"
                            >
                              同组共享天数：<span
                                class="text-base text-amber-600 dark:text-amber-400"
                                >{{ groupSharedPremiumDays }}</span
                              >
                              天（已自动同步）
                            </span>
                            <span
                              class="text-[10px] bg-amber-200 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 px-2 py-0.5 rounded-full font-bold"
                              >组内一致</span
                            >
                          </div>
                          <!-- 同组共享时的起止时间展示 -->
                          <div
                            class="text-[11px] font-bold text-amber-700/80 dark:text-amber-400/80 flex items-center gap-3 pt-1"
                          >
                            <span>开通时间: {{ groupSharedStartTime || "未知" }}</span>
                            <span>|</span>
                            <span>到期时间: {{ groupSharedEndTime || "未知" }}</span>
                          </div>
                        </div>

                        <!-- 情况 B：当前角色自己是组内第一个开启会员的（允许输入天数） -->
                        <div v-else class="space-y-2">
                          <input
                            v-model.number="newCharGroupForm.premiumMemberDay"
                            min="1"
                            max="30"
                            placeholder="请输入剩余天数（最多30天）..."
                            class="w-full md:w-1/3 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                            :class="
                              validationResult.invalidFields.includes('premiumMemberDay')
                                ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                                : 'border-amber-200 dark:border-amber-800 focus:border-amber-500 dark:focus:border-amber-400'
                            "
                          />
                          <!-- 错误提示小字 -->
                          <span
                            v-if="validationResult.errors.premiumMemberDay"
                            class="text-[10px] text-red-500 dark:text-red-400 font-bold block"
                          >
                            {{ validationResult.errors.premiumMemberDay }}
                          </span>

                          <!-- 实时计算并展示：开通时间 与 结束时间 -->
                          <div
                            v-if="
                              newCharGroupForm.premiumMemberDay &&
                              !validationResult.errors.premiumMemberDay
                            "
                            class="text-xs font-bold text-amber-800 dark:text-amber-300 bg-amber-100/60 dark:bg-amber-900/30 px-3 py-2 rounded-xl flex flex-wrap items-center gap-x-4 gap-y-1"
                          >
                            <span
                              >预计开通时间：<strong
                                class="text-amber-900 dark:text-amber-200"
                                >{{
                                  calculatedStartTime(
                                    newCharGroupForm.premiumMemberDay
                                  ) || "计算中..."
                                }}</strong
                              ></span
                            >
                            <span
                              >预计到期时间：<strong
                                class="text-amber-900 dark:text-amber-200"
                                >{{
                                  calculatedEndTime(newCharGroupForm.premiumMemberDay) ||
                                  "计算中..."
                                }}</strong
                              ></span
                            >
                          </div>
                        </div>
                      </div>
                    </div>
                  </Transition>
                </div>
                <!-- 奥德能量组合卡片 (当前 + 存储补充) -->
                <div
                  class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 p-6 rounded-3xl space-y-6 shadow-sm"
                >
                  <div
                    class="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800"
                  >
                    <!-- 左侧：图标、名称与核心数值 -->
                    <div class="flex items-center gap-2.5">
                      <div
                        class="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50"
                      ></div>
                      <div class="flex items-center gap-2">
                        <span
                          class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                          >奥德能量</span
                        >
                        <span
                          class="text-xs font-black text-[#45a6d5] bg-sky-50 dark:bg-sky-950/40 px-2 py-0.5 rounded-lg border border-sky-100 dark:border-sky-900/50"
                        >
                          {{ newCharForm?.energy || 0 }}
                          <span class="text-amber-600 dark:text-amber-400 font-bold"
                            >（+{{ newCharForm?.storedEnergy || 0 }}）</span
                          >
                          <span class="text-slate-400 dark:text-slate-500 font-bold"
                            >/
                          </span>
                          <span class="text-slate-700 dark:text-slate-200">{{
                            newCharGroupForm?.premiumMember || getCharGroup?.premiumMember
                              ? 840
                              : 560
                          }}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                  <div
                    class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-3"
                  >
                    <div
                      class="flex items-center justify-between text-[11px] font-extrabold text-slate-400 uppercase tracking-wider"
                    ></div>

                    <div class="grid grid-cols-2 gap-4">
                      <!-- 基础奥德能量 -->
                      <div>
                        <div class="flex items-center justify-between mb-1.5">
                          <label
                            class="text-xs font-bold text-slate-500 dark:text-slate-400"
                            >当前能量</label
                          >
                          <span class="text-[10px] font-black text-[#45a6d5]">
                            {{ newCharForm?.energy || 0 }}
                            ({{
                              Math.max(
                                0,
                                (newCharGroupForm?.premiumMember ||
                                getCharGroup?.premiumMember
                                  ? 840
                                  : 560) - (newCharForm?.energy || 0)
                              )
                            }}) /
                            {{
                              newCharGroupForm?.premiumMember ||
                              getCharGroup?.premiumMember
                                ? 840
                                : 560
                            }}
                          </span>
                        </div>
                        <input
                          v-model.number="newCharForm.energy"
                          class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                          :class="
                            validationResult.invalidFields.includes('energy')
                              ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                              : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5]'
                          "
                        />
                        <span
                          v-if="validationResult.errors.energy"
                          class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                        >
                          {{ validationResult.errors.energy }}
                        </span>
                      </div>

                      <!-- 存储补充能量 -->
                      <div>
                        <div class="flex items-center justify-between mb-1.5">
                          <label
                            class="text-xs font-bold text-slate-500 dark:text-slate-400"
                            >存储补充能量</label
                          >
                          <span
                            class="text-[10px] font-black text-amber-600 dark:text-amber-400"
                          >
                            {{ newCharForm.storedEnergy || 0 }}
                            ({{ Math.max(0, 2000 - (newCharForm.storedEnergy || 0)) }}) /
                            2000
                          </span>
                        </div>
                        <input
                          v-model.number="newCharForm.storedEnergy"
                          class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                          :class="
                            validationResult.invalidFields.includes('storedEnergy')
                              ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                              : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5]'
                          "
                        />
                        <span
                          v-if="validationResult.errors.storedEnergy"
                          class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                        >
                          {{ validationResult.errors.storedEnergy }}
                        </span>
                      </div>
                    </div>
                    <!-- <div
                      class="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-3xl space-y-4 shadow-sm"
                    >
                      <div class="flex items-center justify-between">
                        <div class="flex items-center gap-3">
                          <div class="w-2.5 h-2.5 rounded-full bg-[#45a6d5]"></div>
                          <div
                            class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                          >
                            仓库奥德
                          </div>
                        </div>
                      </div>

                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                        <div
                          class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-3"
                        >
                          <div>
                            <div class="flex items-center justify-between mb-1.5">
                              <label
                                class="text-xs font-bold text-slate-500 dark:text-slate-400"
                                >大奥德</label
                              >
                            </div>
                            <input
                              v-model.number="newCharForm.storehouseBigOdCount"
                              max="14"
                              min="0"
                              class="w-full px-4 py-2.5 border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5] rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                            />
                          </div>
                        </div>

                        <div
                          class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-3"
                        >
                          <div>
                            <div class="flex items-center justify-between mb-1.5">
                              <label
                                class="text-xs font-bold text-slate-500 dark:text-slate-400"
                                >小奥德</label
                              >
                            </div>
                            <input
                              v-model.number="newCharForm.storehouseSmallOdCount"
                              max="14"
                              min="0"
                              class="w-full px-4 py-2.5 rounded-xl border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5] bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                            />
                          </div>
                        </div>
                      </div>
                    </div> -->
                  </div>
                </div>

                <!-- 卡片三：次数进度配置 -->
                <div
                  class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 p-6 rounded-3xl space-y-6 shadow-sm"
                >
                  <div class="flex items-center gap-3">
                    <div class="w-2.5 h-2.5 rounded-full bg-emerald-500"></div>
                    <div
                      class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                    >
                      次数进度配置
                    </div>
                  </div>
                  <!-- 战场卡片 -->
                  <div
                    class="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-3xl space-y-4 shadow-sm"
                  >
                    <div class="flex items-center justify-between">
                      <div class="flex items-center gap-3">
                        <div class="w-2.5 h-2.5 rounded-full bg-[#45a6d5]"></div>
                        <div
                          class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                        >
                          战场 (角色独立配置)
                        </div>
                      </div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      <!-- 挑战次数卡片 -->
                      <div
                        class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-3"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                        >
                          <span>挑战次数 (角色独立 / 上限3)</span>
                          <span class="text-xs font-black text-[#45a6d5]">
                            {{ newCharForm.battlefield || 0 }}
                            / 3
                          </span>
                        </div>
                        <div class="grid grid-cols-1 gap-4">
                          <div>
                            <div class="flex items-center justify-between mb-1.5">
                              <label
                                class="text-xs font-bold text-slate-500 dark:text-slate-400"
                                >当前次数</label
                              >
                            </div>
                            <input
                              v-model.number="newCharForm.battlefield"
                              max="14"
                              min="0"
                              class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                              :class="
                                validationResult.invalidFields.includes('battlefield')
                                  ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                                  : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5]'
                              "
                            />
                            <span
                              v-if="validationResult.errors.battlefield"
                              class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                            >
                              {{ validationResult.errors.battlefield }}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- 噩梦副本卡片 -->
                  <div
                    class="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-3xl space-y-4 shadow-sm"
                  >
                    <div class="flex items-center justify-between">
                      <div class="flex items-center gap-3">
                        <div class="w-2.5 h-2.5 rounded-full bg-[#45a6d5]"></div>
                        <div
                          class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                        >
                          噩梦副本 (角色独立配置)
                        </div>
                      </div>
                      <span
                        class="text-[10px] font-bold px-3 py-1 rounded-full bg-sky-50 dark:bg-sky-950/40 text-[#45a6d5] border border-sky-100 dark:border-sky-900/50"
                      >
                        当前角色独立维护
                      </span>
                    </div>

                    <p class="text-xs font-bold text-slate-400 dark:text-slate-500">
                      噩梦副本挑战次数（上限14）与存储补充次数（上限30）均为当前角色独立所有，不与其他组内角色共享。
                    </p>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      <!-- 挑战次数卡片 -->
                      <div
                        class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-3"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                        >
                          <span>挑战次数 (角色独立 / 上限14)</span>
                          <span class="text-xs font-black text-[#45a6d5]">
                            {{ newCharForm.nightmareCount || 0 }}
                            / 14
                          </span>
                        </div>
                        <div class="grid grid-cols-1 gap-4">
                          <div>
                            <div class="flex items-center justify-between mb-1.5">
                              <label
                                class="text-xs font-bold text-slate-500 dark:text-slate-400"
                                >当前次数</label
                              >
                            </div>
                            <input
                              v-model.number="newCharForm.nightmareCount"
                              max="14"
                              min="0"
                              class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                              :class="
                                validationResult.invalidFields.includes('nightmareCount')
                                  ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                                  : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5]'
                              "
                            />
                            <span
                              v-if="validationResult.errors.nightmareCount"
                              class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                            >
                              {{ validationResult.errors.nightmareCount }}
                            </span>
                          </div>
                        </div>
                      </div>

                      <!-- 存储补充次数卡片 -->
                      <div
                        class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-3"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                        >
                          <span>存储补充次数 (角色独立 / 上限30)</span>
                          <span
                            class="text-xs font-black text-amber-600 dark:text-amber-400"
                          >
                            {{ newCharForm.storedNightmareCount || 0 }}
                            / 30
                          </span>
                        </div>
                        <div class="grid grid-cols-1 gap-4">
                          <div>
                            <div class="flex items-center justify-between mb-1.5">
                              <label
                                class="text-xs font-bold text-slate-500 dark:text-slate-400"
                                >存储次数</label
                              >
                              <span
                                class="text-[10px] font-black text-amber-600 dark:text-amber-400"
                              >
                                剩余可补充:
                                {{
                                  Math.max(
                                    0,
                                    30 - (newCharForm.storedNightmareCount || 0)
                                  )
                                }}
                              </span>
                            </div>
                            <input
                              v-model.number="newCharForm.storedNightmareCount"
                              max="30"
                              min="0"
                              class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                              :class="
                                validationResult.invalidFields.includes(
                                  'storedNightmareCount'
                                )
                                  ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                                  : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5]'
                              "
                            />
                            <span
                              v-if="validationResult.errors.storedNightmareCount"
                              class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                            >
                              {{ validationResult.errors.storedNightmareCount }}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <!-- 觉醒战卡片（服务器共享） -->
                  <div
                    class="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-3xl space-y-4 shadow-sm"
                    v-if="newCharGroupForm?.id"
                  >
                    <div class="flex items-center justify-between">
                      <div class="flex items-center gap-3">
                        <div class="w-2.5 h-2.5 rounded-full bg-[#45a6d5]"></div>
                        <div
                          class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                        >
                          觉醒战 (组内共享挑战与补充)
                        </div>
                      </div>
                      <span
                        class="text-[10px] font-bold px-3 py-1 rounded-full border"
                        :class="
                          hasGroupAwakening
                            ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/50'
                            : 'bg-sky-50 dark:bg-sky-950/40 text-[#45a6d5] border-sky-100 dark:border-sky-900/50'
                        "
                      >
                        {{
                          hasGroupAwakening
                            ? "同组已有角色配置过挑战次数 (当前角色已隐藏)"
                            : "当前分组首次配置挑战次数"
                        }}
                      </span>
                    </div>

                    <p class="text-xs font-bold text-slate-400 dark:text-slate-500">
                      同一分组账号下觉醒战挑战次数（上限9）与存储补充次数（上限30）均视为组内共用（服务器共享，每周三5点重置/恢复9次）。
                    </p>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      <!-- 挑战次数卡片 -->
                      <div
                        v-if="!hasGroupAwakening"
                        class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-3"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                        >
                          <span>挑战次数 (组内共用 / 上限9)</span>
                          <span class="text-xs font-black text-[#45a6d5]">
                            {{ newCharGroupForm.awakening || 0 }}
                            / 9
                          </span>
                        </div>
                        <div class="grid grid-cols-1 gap-4">
                          <div>
                            <div class="flex items-center justify-between mb-1.5">
                              <label
                                class="text-xs font-bold text-slate-500 dark:text-slate-400"
                                >当前次数</label
                              >
                            </div>
                            <input
                              v-model.number="newCharGroupForm.awakening"
                              max="9"
                              min="0"
                              class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                              :class="
                                validationResult.invalidFields.includes('awakening')
                                  ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                                  : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5]'
                              "
                            />
                            <span
                              v-if="validationResult.errors.awakening"
                              class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                            >
                              {{ validationResult.errors.awakening }}
                            </span>
                          </div>
                        </div>
                      </div>

                      <!-- 同组已配置占位 -->
                      <div
                        v-else
                        class="p-4 bg-amber-50/50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/50 rounded-2xl flex flex-col justify-center space-y-2"
                      >
                        <div class="text-xs font-bold text-amber-800 dark:text-amber-300">
                          挑战次数已由同组角色共享设定
                        </div>
                        <div
                          class="text-xs font-medium text-amber-600 dark:text-amber-400"
                        >
                          当前分组共享挑战次数为：<span
                            class="font-black text-amber-700 dark:text-amber-200"
                            >{{ getCharGroup?.awakening || 0 }} / 9</span
                          >。当前角色无需重复配置。
                        </div>
                      </div>

                      <!-- 存储补充次数卡片 (组内共享计算) -->
                      <div
                        class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-3"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                        >
                          <span>存储补充次数 (组内共用 / 上限30)</span>
                          <span
                            class="text-xs font-black text-amber-600 dark:text-amber-400"
                          >
                            {{ totalGroupStoredAwakening }}
                            / 30
                          </span>
                        </div>
                        <div class="grid grid-cols-1 gap-4">
                          <div>
                            <div class="flex items-center justify-between mb-1.5">
                              <label
                                class="text-xs font-bold text-slate-500 dark:text-slate-400"
                                >存储次数</label
                              >
                              <span
                                class="text-[10px] font-black text-amber-600 dark:text-amber-400"
                              >
                                组内剩余可补充:
                                {{ Math.max(0, 30 - totalGroupStoredAwakening) }}
                              </span>
                            </div>
                            <input
                              v-model.number="newCharGroupForm.storedAwakeningInput"
                              max="30"
                              min="0"
                              class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                              :class="
                                validationResult.invalidFields.includes('storedAwakening')
                                  ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                                  : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5]'
                              "
                            />
                            <span
                              v-if="validationResult.errors.storedAwakening"
                              class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                            >
                              {{ validationResult.errors.storedAwakening }}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <!-- 成长副本卡片 -->
                  <div
                    class="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-3xl space-y-4 shadow-sm"
                    v-if="newCharGroupForm?.id"
                  >
                    <div class="flex items-center justify-between">
                      <div class="flex items-center gap-3">
                        <div class="w-2.5 h-2.5 rounded-full bg-[#45a6d5]"></div>
                        <div
                          class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                        >
                          成长副本 (组内共享挑战与补充)
                        </div>
                      </div>
                      <span
                        class="text-[10px] font-bold px-3 py-1 rounded-full border"
                        :class="
                          hasGroupDailyRuns
                            ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/50'
                            : 'bg-sky-50 dark:bg-sky-950/40 text-[#45a6d5] border-sky-100 dark:border-sky-900/50'
                        "
                      >
                        {{
                          hasGroupDailyRuns
                            ? "同组已有角色配置过挑战次数 (当前角色已隐藏)"
                            : "当前分组首次配置挑战次数"
                        }}
                      </span>
                    </div>

                    <p class="text-xs font-bold text-slate-400 dark:text-slate-500">
                      同一分组账号下挑战次数与存储补充次数均视为组内共用（挑战上限14，存储补充上限30）。
                    </p>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      <!-- 挑战次数卡片 -->
                      <div
                        v-if="!hasGroupDailyRuns"
                        class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-3"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                        >
                          <span>挑战次数 (组内共用 / 上限14)</span>
                          <span class="text-xs font-black text-[#45a6d5]">
                            {{ newCharGroupForm.dailyRuns || 0 }}
                            / 14
                          </span>
                        </div>
                        <div class="grid grid-cols-1 gap-4">
                          <div>
                            <div class="flex items-center justify-between mb-1.5">
                              <label
                                class="text-xs font-bold text-slate-500 dark:text-slate-400"
                                >当前次数</label
                              >
                            </div>
                            <input
                              v-model.number="newCharGroupForm.dailyRuns"
                              max="14"
                              min="0"
                              class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                              :class="
                                validationResult.invalidFields.includes('dailyRuns')
                                  ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                                  : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5]'
                              "
                            />
                            <span
                              v-if="validationResult.errors.dailyRuns"
                              class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                            >
                              {{ validationResult.errors.dailyRuns }}
                            </span>
                          </div>
                        </div>
                      </div>

                      <!-- 同组已配置占位 -->
                      <div
                        v-else
                        class="p-4 bg-amber-50/50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/50 rounded-2xl flex flex-col justify-center space-y-2"
                      >
                        <div class="text-xs font-bold text-amber-800 dark:text-amber-300">
                          挑战次数已由同组角色共享设定
                        </div>
                        <div
                          class="text-xs font-medium text-amber-600 dark:text-amber-400"
                        >
                          当前分组共享挑战次数为：<span
                            class="font-black text-amber-700 dark:text-amber-200"
                            >{{ getCharGroup?.dailyRuns || 0 }} / 7</span
                          >。当前角色无需重复配置。
                        </div>
                      </div>

                      <!-- 存储补充次数卡片 (组内共享计算) -->
                      <div
                        class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-3"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                        >
                          <span>存储补充次数 (组内共用 / 上限30)</span>
                          <span
                            class="text-xs font-black text-amber-600 dark:text-amber-400"
                          >
                            {{ totalGroupStoredDailyRuns }}
                            / 30
                          </span>
                        </div>
                        <div class="grid grid-cols-1 gap-4">
                          <div>
                            <div class="flex items-center justify-between mb-1.5">
                              <label
                                class="text-xs font-bold text-slate-500 dark:text-slate-400"
                                >存储次数</label
                              >
                              <span
                                class="text-[10px] font-black text-amber-600 dark:text-amber-400"
                              >
                                组内剩余可补充:
                                {{ Math.max(0, 30 - totalGroupStoredDailyRuns) }}
                              </span>
                            </div>
                            <input
                              v-model.number="newCharGroupForm.storedDailyRunsInput"
                              max="30"
                              min="0"
                              class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                              :class="
                                validationResult.invalidFields.includes('storedDailyRuns')
                                  ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                                  : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5]'
                              "
                            />
                            <span
                              v-if="validationResult.errors.storedDailyRuns"
                              class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                            >
                              {{ validationResult.errors.storedDailyRuns }}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <!-- 古树庆典小游戏卡片 -->
                  <div
                    class="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-3xl space-y-4 shadow-sm"
                  >
                    <div class="flex items-center justify-between">
                      <div class="flex items-center gap-3">
                        <div class="w-2.5 h-2.5 rounded-full bg-[#45a6d5]"></div>
                        <div
                          class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                        >
                          古树庆典小游戏 (组内共享挑战与补充)
                        </div>
                      </div>
                      <span
                        class="text-[10px] font-bold px-3 py-1 rounded-full border"
                        :class="
                          hasGroupMinigameCount
                            ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/50'
                            : 'bg-sky-50 dark:bg-sky-950/40 text-[#45a6d5] border-sky-100 dark:border-sky-900/50'
                        "
                      >
                        {{
                          hasGroupMinigameCount
                            ? "同组已有角色配置过挑战次数 (当前角色已隐藏)"
                            : "当前分组首次配置挑战次数"
                        }}
                      </span>
                    </div>

                    <p class="text-xs font-bold text-slate-400 dark:text-slate-500">
                      同一分组账号下小游戏挑战次数与存储补充次数均视为组内共用（挑战上限14，存储补充上限30）。
                    </p>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      <!-- 挑战次数卡片 -->
                      <div
                        v-if="!hasGroupMinigameCount"
                        class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-3"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                        >
                          <span>挑战次数 (组内共用 / 上限7)</span>
                          <span class="text-xs font-black text-[#45a6d5]">
                            {{ newCharGroupForm.minigameCount || 0 }}
                            / 7
                          </span>
                        </div>
                        <div class="grid grid-cols-1 gap-4">
                          <div>
                            <div class="flex items-center justify-between mb-1.5">
                              <label
                                class="text-xs font-bold text-slate-500 dark:text-slate-400"
                                >当前次数</label
                              >
                            </div>
                            <input
                              v-model.number="newCharGroupForm.minigameCount"
                              max="14"
                              min="0"
                              class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                              :class="
                                validationResult.invalidFields.includes('minigameCount')
                                  ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                                  : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5]'
                              "
                            />
                            <span
                              v-if="validationResult.errors.minigameCount"
                              class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                            >
                              {{ validationResult.errors.minigameCount }}
                            </span>
                          </div>
                        </div>
                      </div>

                      <!-- 同组已配置占位 -->
                      <div
                        v-else
                        class="p-4 bg-amber-50/50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/50 rounded-2xl flex flex-col justify-center space-y-2"
                      >
                        <div class="text-xs font-bold text-amber-800 dark:text-amber-300">
                          挑战次数已由同组角色共享设定
                        </div>
                        <div
                          class="text-xs font-medium text-amber-600 dark:text-amber-400"
                        >
                          当前分组共享挑战次数为：<span
                            class="font-black text-amber-700 dark:text-amber-200"
                            >{{ getCharGroup?.minigameCount || 0 }} / 14</span
                          >。当前角色无需重复配置。
                        </div>
                      </div>

                      <!-- 存储补充次数卡片 (组内共享计算) -->
                      <div
                        class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-3"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                        >
                          <span>存储补充次数 (组内共用 / 上限30)</span>
                          <span
                            class="text-xs font-black text-amber-600 dark:text-amber-400"
                          >
                            {{ totalGroupStoredMinigameCount }}
                            / 30
                          </span>
                        </div>
                        <div class="grid grid-cols-1 gap-4">
                          <div>
                            <div class="flex items-center justify-between mb-1.5">
                              <label
                                class="text-xs font-bold text-slate-500 dark:text-slate-400"
                                >存储次数</label
                              >
                              <span
                                class="text-[10px] font-black text-amber-600 dark:text-amber-400"
                              >
                                组内剩余可补充:
                                {{ Math.max(0, 30 - totalGroupStoredMinigameCount) }}
                              </span>
                            </div>
                            <input
                              v-model.number="newCharGroupForm.storedMinigameCountInput"
                              max="30"
                              min="0"
                              class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                              :class="
                                validationResult.invalidFields.includes(
                                  'storedMinigameCount'
                                )
                                  ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                                  : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5]'
                              "
                            />
                            <span
                              v-if="validationResult.errors.storedMinigameCount"
                              class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                            >
                              {{ validationResult.errors.storedMinigameCount }}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <!-- 次元袭击卡片 -->
                  <div
                    class="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-3xl space-y-4 shadow-sm"
                  >
                    <div class="flex items-center justify-between">
                      <div class="flex items-center gap-3">
                        <div class="w-2.5 h-2.5 rounded-full bg-[#45a6d5]"></div>
                        <div
                          class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                        >
                          次元袭击 (组内共享挑战与补充)
                        </div>
                      </div>
                      <span
                        class="text-[10px] font-bold px-3 py-1 rounded-full border"
                        :class="
                          hasGroupDimensionalCount
                            ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/50'
                            : 'bg-sky-50 dark:bg-sky-950/40 text-[#45a6d5] border-sky-100 dark:border-sky-900/50'
                        "
                      >
                        {{
                          hasGroupDimensionalCount
                            ? "同组已有角色配置过挑战次数 (当前角色已隐藏)"
                            : "当前分组首次配置挑战次数"
                        }}
                      </span>
                    </div>

                    <p class="text-xs font-bold text-slate-400 dark:text-slate-500">
                      同一分组账号下次元袭击挑战次数与存储补充次数均视为组内共用（挑战上限7，存储补充上限30）。
                    </p>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      <!-- 挑战次数卡片 -->
                      <div
                        v-if="!hasGroupDimensionalCount"
                        class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-3"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                        >
                          <span>挑战次数 (组内共用 / 上限14)</span>
                          <span class="text-xs font-black text-[#45a6d5]">
                            {{ newCharGroupForm.dimensionalCount || 0 }}
                            / 14
                          </span>
                        </div>
                        <div class="grid grid-cols-1 gap-4">
                          <div>
                            <div class="flex items-center justify-between mb-1.5">
                              <label
                                class="text-xs font-bold text-slate-500 dark:text-slate-400"
                                >当前次数</label
                              >
                            </div>
                            <input
                              v-model.number="newCharGroupForm.dimensionalCount"
                              max="14"
                              min="0"
                              class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                              :class="
                                validationResult.invalidFields.includes(
                                  'dimensionalCount'
                                )
                                  ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                                  : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5]'
                              "
                            />
                            <span
                              v-if="validationResult.errors.dimensionalCount"
                              class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                            >
                              {{ validationResult.errors.dimensionalCount }}
                            </span>
                          </div>
                        </div>
                      </div>

                      <!-- 同组已配置占位 -->
                      <div
                        v-else
                        class="p-4 bg-amber-50/50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/50 rounded-2xl flex flex-col justify-center space-y-2"
                      >
                        <div class="text-xs font-bold text-amber-800 dark:text-amber-300">
                          挑战次数已由同组角色共享设定
                        </div>
                        <div
                          class="text-xs font-medium text-amber-600 dark:text-amber-400"
                        >
                          当前分组共享挑战次数为：<span
                            class="font-black text-amber-700 dark:text-amber-200"
                            >{{ getCharGroup?.dimensionalCount || 0 }} / 14</span
                          >。当前角色无需重复配置。
                        </div>
                      </div>

                      <!-- 存储补充次数卡片 (组内共享计算) -->
                      <div
                        class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-3"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                        >
                          <span>存储补充次数 (组内共用 / 上限30)</span>
                          <span
                            class="text-xs font-black text-amber-600 dark:text-amber-400"
                          >
                            {{ totalGroupStoredDimensionalCount }}
                            / 30
                          </span>
                        </div>
                        <div class="grid grid-cols-1 gap-4">
                          <div>
                            <div class="flex items-center justify-between mb-1.5">
                              <label
                                class="text-xs font-bold text-slate-500 dark:text-slate-400"
                                >存储次数</label
                              >
                              <span
                                class="text-[10px] font-black text-amber-600 dark:text-amber-400"
                              >
                                组内剩余可补充:
                                {{ Math.max(0, 30 - totalGroupStoredDimensionalCount) }}
                              </span>
                            </div>
                            <input
                              v-model.number="
                                newCharGroupForm.storedDimensionalCountInput
                              "
                              max="30"
                              min="0"
                              class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                              :class="
                                validationResult.invalidFields.includes(
                                  'storedDimensionalCount'
                                )
                                  ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                                  : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5]'
                              "
                            />
                            <span
                              v-if="validationResult.errors.storedDimensionalCount"
                              class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                            >
                              {{ validationResult.errors.storedDimensionalCount }}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <!-- 圣域系列次数分组 -->
                  <div
                    class="p-5 bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-100/80 dark:border-emerald-900/40 rounded-2xl space-y-3"
                  >
                    <div
                      class="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider"
                    >
                      圣域副本次数 (每项上限10次)
                    </div>
                    <div class="grid grid-cols-3 gap-4">
                      <!-- S1 -->
                      <div>
                        <label
                          class="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1.5"
                          >深渊重铸：卢德莱-S1 次数</label
                        >
                        <input
                          v-model.number="newCharForm.sanctuary.s1"
                          max="1"
                          min="0"
                          class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                          :class="
                            validationResult.invalidFields.includes('sanctuary.s1')
                              ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                              : 'border-slate-200 dark:border-slate-700/80 focus:border-emerald-500'
                          "
                        />
                        <span
                          v-if="validationResult.errors['sanctuary.s1']"
                          class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                        >
                          {{ validationResult.errors["sanctuary.s1"] }}
                        </span>
                      </div>
                      <!-- S2 -->
                      <div>
                        <label
                          class="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1.5"
                          >侵蚀净化所-S2 次数</label
                        >
                        <input
                          v-model.number="newCharForm.sanctuary.s2"
                          max="1"
                          min="0"
                          class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                          :class="
                            validationResult.invalidFields.includes('sanctuary.s2')
                              ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                              : 'border-slate-200 dark:border-slate-700/80 focus:border-emerald-500'
                          "
                        />
                        <span
                          v-if="validationResult.errors['sanctuary.s2']"
                          class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                        >
                          {{ validationResult.errors["sanctuary.s2"] }}
                        </span>
                      </div>
                      <!-- S3 -->
                      <div>
                        <label
                          class="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1.5"
                          >穆斯费尔尔圣杯-S3 次数</label
                        >
                        <input
                          v-model.number="newCharForm.sanctuary.s3"
                          max="1"
                          min="0"
                          class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                          :class="
                            validationResult.invalidFields.includes('sanctuary.s3')
                              ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                              : 'border-slate-200 dark:border-slate-700/80 focus:border-emerald-500'
                          "
                        />
                        <span
                          v-if="validationResult.errors['sanctuary.s3']"
                          class="text-[10px] text-red-500 dark:text-red-400 font-bold mt-1 block"
                        >
                          {{ validationResult.errors["sanctuary.s3"] }}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </template>
              <template v-else>
                <div
                  class="p-8 bg-slate-50 dark:bg-slate-800/70 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-3xl flex flex-col items-center justify-center text-center space-y-3 transition-all hover:border-[#45a6d5]/50 hover:bg-sky-50/30 dark:hover:bg-sky-950/20 group cursor-pointer"
                  @click="
                    (pickerOpen = true),
                      (pickerOpenOther.type = 'add'),
                      (pickerTab = 'aion2')
                  "
                >
                  <!-- 图标外发光圆圈 -->
                  <div
                    class="w-12 h-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 shadow-sm flex items-center justify-center text-[#45a6d5] group-hover:scale-110 group-hover:border-sky-200 dark:group-hover:border-sky-700/60 group-hover:shadow-md transition-all duration-300"
                  >
                    <svg
                      class="w-6 h-6"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.5"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M12 4.5v15m7.5-7.5h-15"
                      ></path>
                    </svg>
                  </div>

                  <!-- 提示文案 -->
                  <div class="space-y-1">
                    <div
                      class="text-sm font-black text-slate-700 dark:text-slate-200 group-hover:text-[#45a6d5] transition-colors"
                    >
                      点击添加/选择角色
                    </div>
                  </div>
                </div>
              </template>
            </div>

            <!-- 弹窗底部操作按钮 -->
            <div
              class="px-8 py-5 border-t border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-end gap-4 z-10"
            >
              <button
                @click="showAddCharModal = false"
                class="px-6 py-3 rounded-xl bg-slate-100 text-slate-600 font-black text-sm hover:bg-slate-200 transition-all"
              >
                取消
              </button>
              <button
                v-if="newCharForm.characterId"
                @click="handleSaveCharacter"
                :disabled="saving || !validationResult.isValid"
                class="px-8 py-3 rounded-xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-all shadow-md shadow-sky-500/25 disabled:opacity-50"
              >
                {{ saving ? "保存中..." : "确认添加角色" }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
    <!-- 选择角色/选择其他角色 -->
    <Teleport to="body">
      <Transition name="modal2">
        <div
          v-if="pickerOpen"
          class="fixed inset-0 z-[60] flex items-center justify-center"
        >
          <div
            class="relative z-10 w-full max-w-3xl bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl border border-slate-100 dark:border-slate-700 overflow-hidden max-h-[90vh]"
          >
            <!-- 弹窗头部 -->
            <div
              class="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4"
            >
              <div class="font-black text-slate-800 dark:text-slate-100 text-lg">
                {{ pickerOpenOther.type === "add" ? "添加角色" : "选择其他角色" }}
              </div>
              <button
                class="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                @click="pickerOpen = false"
              >
                关闭
              </button>
            </div>

            <!-- 🌟 新增：Tab 切换栏 -->
            <div
              class="px-6 pt-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3"
            >
              <button
                type="button"
                @click="pickerTab = 'aion2'"
                class="px-5 py-2.5 rounded-xl font-black text-xs transition-all cursor-pointer border"
                :class="
                  pickerTab === 'aion2'
                    ? 'bg-[#45a6d5] text-white border-[#45a6d5] shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                "
              >
                永恒之塔2（台服）
              </button>
              <button
                type="button"
                @click="pickerTab = 'kr'"
                class="px-5 py-2.5 rounded-xl font-black text-xs transition-all cursor-pointer border"
                :class="
                  pickerTab === 'kr'
                    ? 'bg-[#45a6d5] text-white border-[#45a6d5] shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                "
              >
                永恒之塔2（韩服）
              </button>
              <button
                type="button"
                @click="pickerTab = 'global'"
                class="px-5 py-2.5 rounded-xl font-black text-xs transition-all cursor-pointer border"
                :class="
                  pickerTab === 'global'
                    ? 'bg-[#45a6d5] text-white border-[#45a6d5] shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                "
              >
                永恒之塔2（国际服）
              </button>
              <button
                type="button"
                @click="pickerTab = 'custom'"
                class="px-5 py-2.5 rounded-xl font-black text-xs transition-all cursor-pointer border"
                :class="
                  pickerTab === 'custom'
                    ? 'bg-[#45a6d5] text-white border-[#45a6d5] shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                "
              >
                自定义角色
              </button>
            </div>

            <div class="p-6 space-y-4 max-h-[75vh] overflow-y-auto custom-scroll">
              <!-- ==================== TAB 1: 永恒之塔2（台服） ==================== -->
              <template v-if="pickerTab === 'aion2'">
                <!-- 我的角色 -->
                <div v-if="pickerOpenOther.type == 'myroles'" class="space-y-3">
                  <div class="flex items-center gap-2">
                    <input
                      v-model="myKeyword"
                      class="flex-1 px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-bold text-slate-700 dark:text-slate-100 transition-all"
                      placeholder="搜索我的角色..."
                    />
                    <button
                      class="px-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-black text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      :disabled="myLoading"
                      @click="fetchMyMembers"
                    >
                      {{ myLoading ? "刷新中..." : "刷新" }}
                    </button>
                  </div>

                  <div
                    v-if="myLoading"
                    class="py-10 text-center text-slate-400 font-bold"
                  >
                    加载中...
                  </div>
                  <div
                    v-else
                    class="max-h-[50vh] overflow-y-auto custom-scroll space-y-2"
                  >
                    <div
                      v-for="m in filteredMyMembers"
                      :key="m.id"
                      class="p-3 rounded-2xl border border-slate-100 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors flex items-center justify-between gap-3"
                    >
                      <div class="min-w-0">
                        <div
                          class="font-black text-slate-800 dark:text-slate-100 truncate"
                        >
                          {{
                            formatNameWithServerShort({
                              characterName: m.character_name,
                              serverId: m.server_id,
                              serverShortName: m.server_short_name,
                            })
                          }}
                        </div>
                        <div
                          class="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2 flex-wrap"
                        >
                          <span>{{ formatServerDisplay(m.server_id) }}</span>
                          <span>{{ m.class_name || "—" }}</span>
                          <span v-if="m.character_level">Lv.{{ m.character_level }}</span>
                          <span>战 {{ formatCombatPower(m.combat_power) }}</span>
                          <span>评 {{ m.item_level || "-" }}</span>
                        </div>
                        <div class="mt-2">
                          <input
                            v-model="m.remark"
                            type="text"
                            class="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-[#45a6d5] outline-none font-bold text-xs text-slate-700 dark:text-slate-200 transition-all"
                            placeholder="备注（可选）"
                          />
                        </div>
                      </div>
                      <div class="flex items-center gap-2 shrink-0">
                        <button
                          class="px-3 py-2 rounded-xl bg-[#45a6d5] text-white font-black text-xs hover:bg-[#3b95c0] transition-colors cursor-pointer"
                          @click="pickFromMyMember(m)"
                        >
                          选择
                        </button>
                      </div>
                    </div>
                    <div
                      v-if="filteredMyMembers.length === 0"
                      class="py-10 text-center text-slate-400 font-bold"
                    >
                      暂无队员
                    </div>
                  </div>
                </div>

                <!-- 添加角色 / 搜索 -->
                <div v-else-if="pickerOpenOther.type === 'add'" class="space-y-3">
                  <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <select
                      v-model.number="searchRaceId"
                      class="px-5 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <option :value="1">天族</option>
                      <option :value="2">魔族</option>
                    </select>
                    <select
                      v-model.number="searchServerId"
                      class="px-5 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <option
                        v-for="s in searchServerOptions"
                        :key="s.serverId"
                        :value="s.serverId"
                      >
                        {{ formatServerDisplay(s.serverId) }}
                      </option>
                    </select>
                  </div>
                  <div class="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-2">
                    <input
                      v-model="searchQuick"
                      class="px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-100 dark:border-slate-700 focus:border-[#45a6d5] outline-none font-bold text-slate-700 dark:text-slate-100 transition-all"
                      placeholder="输入角色名关键字或者快捷粘贴：角色名[区服简写]（例如 xxx[xxx]）"
                      @keyup.enter="applyQuickToSearchAndSearch"
                    />
                  </div>
                  <div class="flex items-center justify-end">
                    <button
                      class="px-5 py-2 rounded-xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-colors disabled:opacity-50 cursor-pointer"
                      :disabled="searchLoading"
                      @click="applyQuickToSearchAndSearch"
                    >
                      {{ searchLoading ? "查询中..." : "查询" }}
                    </button>
                  </div>

                  <div
                    v-if="searchLoading"
                    class="py-10 text-center text-slate-400 font-bold"
                  >
                    查询中...
                  </div>
                  <div
                    v-else
                    class="max-h-[40vh] overflow-y-auto custom-scroll space-y-2"
                  >
                    <div
                      v-for="c in searchResults"
                      :key="c.characterId"
                      class="p-3 rounded-2xl border border-slate-100 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                    >
                      <div class="flex items-center justify-between gap-3">
                        <div class="min-w-0">
                          <div
                            class="font-black text-slate-800 dark:text-slate-100 truncate"
                            v-html="c.name"
                          ></div>
                          <div
                            class="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2 flex-wrap"
                          >
                            <span>{{ formatServerDisplay(c.serverId) }}</span>
                            <span>{{ c.race === 1 ? "天族" : "魔族" }}</span>
                            <span>Lv.{{ c.level }}</span>
                          </div>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                          <button
                            class="px-3 py-1.5 rounded-xl bg-[#45a6d5] text-white font-black text-xs hover:bg-[#3b95c0] transition-colors cursor-pointer"
                            @click.stop="pickFromSearch(c)"
                          >
                            选择
                          </button>
                        </div>
                      </div>
                    </div>
                    <div
                      v-if="searchedOnce && searchResults.length === 0"
                      class="py-8 text-center text-slate-400 font-bold"
                    >
                      暂无结果
                    </div>
                  </div>
                </div>
              </template>

              <!-- ==================== TAB 2: 永恒之塔2（韩服） ==================== -->
              <template v-else-if="pickerTab === 'kr'">
                <div
                  v-if="pickerOpenOther.type === 'myroles'"
                  class="py-10 text-center text-slate-400 font-bold"
                >
                  韩服暂不支持「我的角色」列表，请使用搜索添加
                </div>
                <!-- 添加角色 / 搜索 -->
                <div v-else class="space-y-3">
                  <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <select
                      v-model.number="krSearchRaceId"
                      class="px-5 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-700 dark:text-slate-200 cursor-pointer"
                      @change="krSearchServerId = krServerOptions[0]?.serverId || 0"
                    >
                      <option :value="1">天族</option>
                      <option :value="2">魔族</option>
                    </select>
                    <select
                      v-model.number="krSearchServerId"
                      class="px-5 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <option
                        v-for="s in krServerOptions"
                        :key="s.serverId"
                        :value="s.serverId"
                      >
                        {{ formatKrServerDisplay(s.serverId) }}
                      </option>
                    </select>
                  </div>
                  <div class="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-2">
                    <input
                      v-model="krSearchQuick"
                      class="px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-100 dark:border-slate-700 focus:border-[#45a6d5] outline-none font-bold text-slate-700 dark:text-slate-100 transition-all"
                      placeholder="输入韩服角色名关键字或快捷粘贴：角色名[区服简写]（例如 캐릭터명[메스]）"
                      @keyup.enter="applyQuickToKrSearchAndSearch"
                    />
                  </div>
                  <div class="flex items-center justify-end">
                    <button
                      class="px-5 py-2 rounded-xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-colors disabled:opacity-50 cursor-pointer"
                      :disabled="krSearchLoading"
                      @click="applyQuickToKrSearchAndSearch"
                    >
                      {{ krSearchLoading ? "查询中..." : "查询" }}
                    </button>
                  </div>

                  <div
                    v-if="krSearchLoading"
                    class="py-10 text-center text-slate-400 font-bold"
                  >
                    查询中...
                  </div>
                  <div
                    v-else
                    class="max-h-[40vh] overflow-y-auto custom-scroll space-y-2"
                  >
                    <div
                      v-for="c in krSearchResults"
                      :key="c.characterId"
                      class="p-3 rounded-2xl border border-slate-100 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                    >
                      <div class="flex items-center justify-between gap-3">
                        <div class="min-w-0">
                          <div
                            class="font-black text-slate-800 dark:text-slate-100 truncate"
                            v-html="c.name"
                          ></div>
                          <div
                            class="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2 flex-wrap"
                          >
                            <span>{{ formatKrServerDisplay(toKrOffsetServerId(c.serverId) || c.serverId) }}</span>
                            <span>{{ c.race === 1 ? "天族" : "魔族" }}</span>
                            <span>Lv.{{ c.level }}</span>
                          </div>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                          <button
                            class="px-3 py-1.5 rounded-xl bg-[#45a6d5] text-white font-black text-xs hover:bg-[#3b95c0] transition-colors cursor-pointer"
                            @click.stop="pickFromKrSearch(c)"
                          >
                            选择
                          </button>
                        </div>
                      </div>
                    </div>
                    <div
                      v-if="krSearchedOnce && krSearchResults.length === 0"
                      class="py-8 text-center text-slate-400 font-bold"
                    >
                      暂无结果
                    </div>
                  </div>
                </div>
              </template>

              <!-- ==================== TAB 3: 永恒之塔2（国际服） ==================== -->
              <template v-else-if="pickerTab === 'global'">
                <div
                  v-if="pickerOpenOther.type === 'myroles'"
                  class="py-10 text-center text-slate-400 font-bold"
                >
                  国际服暂不支持「我的角色」列表，请使用搜索添加
                </div>
                <!-- 添加角色 / 搜索 -->
                <div v-else class="space-y-3">
                  <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <select
                      v-model="glSearchRegionId"
                      class="px-5 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-700 dark:text-slate-200 cursor-pointer"
                      @change="glSearchServerId = 0"
                    >
                      <option
                        v-for="r in globalRegionList"
                        :key="r.id"
                        :value="r.id"
                      >
                        {{ r.label }}
                      </option>
                    </select>
                    <select
                      v-model.number="glSearchRaceId"
                      class="px-5 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-700 dark:text-slate-200 cursor-pointer"
                      @change="glSearchServerId = 0"
                    >
                      <option :value="1">天族</option>
                      <option :value="2">魔族</option>
                    </select>
                    <select
                      v-model.number="glSearchServerId"
                      class="px-5 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <option :value="0">全区服</option>
                      <option
                        v-for="s in glServerOptions"
                        :key="s.serverId"
                        :value="s.serverId"
                      >
                        {{ formatGlobalServerDisplay(s.serverId) }}
                      </option>
                    </select>
                  </div>
                  <div class="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-2">
                    <input
                      v-model="glSearchQuick"
                      class="px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-100 dark:border-slate-700 focus:border-[#45a6d5] outline-none font-bold text-slate-700 dark:text-slate-100 transition-all"
                      placeholder="输入国际服角色名关键字或快捷粘贴：角色名[区服简写]（例如 CharName[SIE]、CharName[TRI]）"
                      @keyup.enter="applyQuickToGlSearchAndSearch"
                    />
                  </div>
                  <div class="flex items-center justify-end">
                    <button
                      class="px-5 py-2 rounded-xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-colors disabled:opacity-50 cursor-pointer"
                      :disabled="glSearchLoading"
                      @click="applyQuickToGlSearchAndSearch"
                    >
                      {{ glSearchLoading ? "查询中..." : "查询" }}
                    </button>
                  </div>

                  <div
                    v-if="glSearchLoading"
                    class="py-10 text-center text-slate-400 font-bold"
                  >
                    查询中...
                  </div>
                  <div
                    v-else
                    class="max-h-[40vh] overflow-y-auto custom-scroll space-y-2"
                  >
                    <div
                      v-for="c in glSearchResults"
                      :key="c.characterId"
                      class="p-3 rounded-2xl border border-slate-100 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                    >
                      <div class="flex items-center justify-between gap-3">
                        <div class="min-w-0">
                          <div
                            class="font-black text-slate-800 dark:text-slate-100 truncate"
                            v-html="c.name"
                          ></div>
                          <div
                            class="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2 flex-wrap"
                          >
                            <span>{{ formatGlobalServerDisplay(toGlobalOffsetServerId(c.serverId) || c.serverId) }}</span>
                            <span>{{ c.race === 1 ? "天族" : "魔族" }}</span>
                            <span>Lv.{{ c.level }}</span>
                          </div>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                          <button
                            class="px-3 py-1.5 rounded-xl bg-[#45a6d5] text-white font-black text-xs hover:bg-[#3b95c0] transition-colors cursor-pointer"
                            @click.stop="pickFromGlSearch(c)"
                          >
                            选择
                          </button>
                        </div>
                      </div>
                    </div>
                    <div
                      v-if="glSearchedOnce && glSearchResults.length === 0"
                      class="py-8 text-center text-slate-400 font-bold"
                    >
                      暂无结果
                    </div>
                  </div>
                </div>
              </template>

              <!-- ==================== TAB 4: 自定义角色 ==================== -->
              <template v-else-if="pickerTab === 'custom'">
                <div class="space-y-4 py-2">
                  <div class="text-xs font-bold text-slate-400 dark:text-slate-500">
                    手动输入自定义角色信息，可直接添加到当前分组中。
                  </div>

                  <!-- 输入表单 -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div class="space-y-1.5">
                      <label class="text-xs font-black text-slate-700 dark:text-slate-300"
                        >角色名称 <span class="text-rose-500">*</span></label
                      >
                      <input
                        v-model="customForm.characterName"
                        class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-bold text-slate-700 dark:text-slate-100 transition-all"
                        placeholder="请输入角色名称"
                      />
                    </div>
                    <!--种族选择 -->
                    <div class="space-y-1.5">
                      <label
                        class="text-xs font-black text-slate-700 dark:text-slate-300"
                      >
                        种族
                      </label>
                      <select
                        v-model.number="customForm.raceId"
                        class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-700 dark:text-slate-200 cursor-pointer transition-all"
                      >
                        <option :value="1">天族</option>
                        <option :value="2">魔族</option>
                      </select>
                    </div>
                    <!-- 服务器选择 -->
                    <div class="space-y-1.5">
                      <label
                        class="text-xs font-black text-slate-700 dark:text-slate-300"
                      >
                        服务器
                      </label>
                      <select
                        v-model.number="customForm.serverId"
                        class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-700 dark:text-slate-200 cursor-pointer transition-all"
                      >
                        <option
                          v-for="s in searchServerOptions"
                          :key="s.serverId"
                          :value="s.serverId"
                        >
                          {{ formatServerDisplay(s.serverId) }}
                        </option>
                      </select>
                    </div>
                    <!--  职业选择下拉框 -->
                    <div class="space-y-1.5">
                      <label
                        class="text-xs font-black text-slate-700 dark:text-slate-300"
                      >
                        职业
                      </label>
                      <select
                        v-model="normalizedCustomFormClassName"
                        class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-700 dark:text-slate-200 transition-all cursor-pointer"
                      >
                        <option value="" disabled>请选择职业</option>
                        <option
                          v-for="job in characterClasses"
                          :key="job.id"
                          :value="job.name"
                        >
                          {{ job.name }}
                        </option>
                      </select>
                    </div>
                    <div class="space-y-1.5">
                      <label class="text-xs font-black text-slate-700 dark:text-slate-300"
                        >等级</label
                      >
                      <input
                        v-model.number="customForm.characterLevel"
                        class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-bold text-slate-700 dark:text-slate-100 transition-all"
                        placeholder=""
                      />
                    </div>

                    <div class="space-y-1.5">
                      <label class="text-xs font-black text-slate-700 dark:text-slate-300"
                        >装备分</label
                      >
                      <input
                        v-model.number="customForm.itemLevel"
                        class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-bold text-slate-700 dark:text-slate-100 transition-all"
                        placeholder=""
                      />
                    </div>
                    <div class="space-y-1.5">
                      <label class="text-xs font-black text-slate-700 dark:text-slate-300"
                        >战斗力</label
                      >
                      <input
                        v-model.number="customForm.combatPower"
                        class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-bold text-slate-700 dark:text-slate-100 transition-all"
                        placeholder="例如：12500"
                      />
                    </div>
                  </div>

                  <div class="space-y-1.5">
                    <label class="text-xs font-black text-slate-700 dark:text-slate-300"
                      >备注</label
                    >
                    <input
                      v-model="customForm.remark"
                      class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-bold text-slate-700 dark:text-slate-100 transition-all"
                      placeholder="可选填备注信息"
                    />
                  </div>

                  <!-- 确认添加按钮 -->
                  <div class="flex items-center justify-end pt-2">
                    <button
                      type="button"
                      class="px-6 py-3 rounded-2xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-colors cursor-pointer shadow-sm active:scale-95"
                      @click="confirmAddCustomCharacter"
                    >
                      确认添加自定义角色
                    </button>
                  </div>
                </div>
              </template>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
<!-- 分组管理 -->
    <Teleport to="body">
      <Transition name="modal3">
        <div
          v-if="groupOpen"
          class="fixed inset-0 z-[60] flex items-center justify-center"
        >
          <div
            class="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            @click="groupOpen = false"
          ></div>
          <div
            class="relative z-10 w-full max-w-3xl bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden"
          >
            <div
              class="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4"
            >
              <div
                class="font-black text-slate-800 dark:text-slate-100 text-lg flex items-center gap-2"
              >
                <div class="w-2.5 h-2.5 rounded-full bg-[#45a6d5]"></div>
                分组管理
              </div>
              <button
                class="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                @click="groupOpen = false"
              >
                关闭
              </button>
            </div>

            <div class="p-6 space-y-6 max-h-[80vh] overflow-y-auto custom-scroll">
              <!-- 增/改 输入面板 -->
              <div
                class="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div
                  class="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider"
                >
                  {{
                    groupEditingId !== null
                      ? `正在修改分组 [ID: ${groupEditingId}]`
                      : "添加新分组"
                  }}
                </div>
                <div class="flex items-center gap-3">
                  <input
                    v-model="groupInputName"
                    type="text"
                    placeholder="请输入分组名称（如：主力账号组）..."
                    class="flex-1 px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 focus:border-[#45a6d5] outline-none font-bold text-sm text-slate-800 dark:text-slate-100 transition-all shadow-sm"
                    @keyup.enter="saveGroup"
                  />
                  <button
                    @click="saveGroup"
                    class="px-6 py-3 rounded-xl bg-[#45a6d5] hover:bg-[#3b95c0] text-white font-black text-sm transition-all shadow-md shadow-sky-500/20 dark:shadow-none active:scale-95 whitespace-nowrap cursor-pointer"
                  >
                    {{ groupEditingId !== null ? "保存修改" : "确认添加" }}
                  </button>
                  <button
                    v-if="groupEditingId !== null"
                    @click="cancelGroupEdit"
                    class="px-4 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold text-sm transition-all whitespace-nowrap cursor-pointer"
                  >
                    取消
                  </button>
                </div>
              </div>

              <!-- 现有分组列表 -->
              <div class="space-y-3">
                <div
                  class="flex items-center justify-between text-xs font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-1"
                >
                  <span>现有分组列表 ({{ gameData.groups.length }})</span>
                  <span>💡 支持按住左侧 ⠿ 拖拽排序，或直接修改右侧序号</span>
                </div>

                <div
                  v-for="(group, index) in gameData.groups"
                  :key="group.id"
                  draggable="true"
                  @dragstart="onGroupDragStart($event, index)"
                  @dragover.prevent
                  @drop="onGroupDrop($event, index)"
                  class="flex items-center justify-between p-3.5 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-2xl hover:border-slate-300 dark:hover:border-slate-700 transition-all shadow-sm cursor-grab active:cursor-grabbing"
                >
                  <!-- 左侧：拖拽手柄、序号与名称 -->
                  <div class="flex items-center gap-3">
                    <!-- 拖拽手柄 -->
                    <span class="text-slate-300 dark:text-slate-600 hover:text-slate-500 select-none font-bold text-base cursor-grab" title="按住拖拽排序">
                      ⠿
                    </span>

                    <!-- 手动输入序号跳转 -->
                    <div class="flex items-center">
                      <input
                        :value="index + 1"
                        @change="handleGroupIndexChange(index, $event.target.value)"
                        min="1"
                        :max="gameData.groups.length"
                        class="w-10 h-7 text-center rounded-lg bg-sky-50 dark:bg-sky-950/60 text-[#45a6d5] dark:text-sky-400 text-xs font-black border border-sky-100 dark:border-sky-900/80 outline-none focus:border-[#45a6d5]"
                        title="输入序号可直接调整位置"
                      />
                    </div>

                    <span class="text-sm font-black text-slate-800 dark:text-slate-100 truncate max-w-[240px] sm:max-w-xs">{{
                      group.name
                    }}</span>
                  </div>

                  <!-- 右侧：操作按钮 -->
                  <div class="flex items-center gap-2">
                    <button
                      @click="startEditGroup(group)"
                      class="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition-colors cursor-pointer"
                    >
                      编辑
                    </button>
                    <button
                      @click="deleteGroup(group.id)"
                      :disabled="gameData?.groups?.length === 1"
                      class="px-4 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-600 dark:text-rose-400 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      删除
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
    <!-- 设置管理 -->
    <Teleport to="body">
      <Transition name="modal3">
        <div
          v-if="settingsOpen"
          class="fixed inset-0 z-[60] flex items-center justify-center p-4"
        >
          <div
            class="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            @click="settingsOpen = false"
          ></div>
          <div
            class="relative z-10 w-full max-w-3xl bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden flex flex-col max-h-[85vh]"
          >
            <!-- 弹窗头部 -->
            <div
              class="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0"
            >
              <div
                class="font-black text-slate-800 dark:text-slate-100 text-lg flex items-center gap-2"
              >
                <div class="w-2.5 h-2.5 rounded-full bg-[#45a6d5]"></div>
                系统设置与数据管理
              </div>
              <button
                class="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                @click="settingsOpen = false"
              >
                关闭
              </button>
            </div>

            <!-- 弹窗主体内容 -->
            <div class="p-6 space-y-6 overflow-y-auto custom-scroll flex-1">
              <!-- 1. 卡片布局与展示配置 -->
              <div class="space-y-3">
                <h3
                  class="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                >
                  卡片布局与展示
                </h3>
                <div
                  class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 space-y-4"
                >
                  <!-- 列数选择 -->
                  <div class="flex items-center justify-between gap-4">
                    <div>
                      <div class="text-sm font-black text-slate-800 dark:text-slate-200">
                        卡片网格列数
                      </div>
                      <div class="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                        调整每行展示的卡片数量
                      </div>
                    </div>
                    <div
                      class="flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs"
                    >
                      <button
                        v-for="col in [1, 2, 3, 4, 5]"
                        :key="col"
                        @click="cardConfig.columns = col"
                        class="w-8 h-8 rounded-lg font-black text-xs transition-all cursor-pointer flex items-center justify-center"
                        :class="
                          cardConfig.columns === col
                            ? 'bg-[#45a6d5] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        "
                      >
                        {{ col }}
                      </button>
                    </div>
                  </div>

                  <!-- 展示模式 -->
                  <div
                    class="flex items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800"
                  >
                    <div>
                      <div class="text-sm font-black text-slate-800 dark:text-slate-200">
                        面板显示模式
                      </div>
                      <div class="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                        切换卡片的信息精简程度,同时也会改变操作模式。
                      </div>
                    </div>
                    <div
                      class="flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs"
                    >
                      <button
                        @click="handleCardConfigModeChange('default')"
                        class="px-3 py-1.5 rounded-lg font-black text-xs transition-all cursor-pointer"
                        :class="
                          cardConfig.mode === 'default'
                            ? 'bg-[#45a6d5] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        "
                      >
                        标准
                      </button>
                      <button
                        @click="handleCardConfigModeChange('simple')"
                        class="px-3 py-1.5 rounded-lg font-black text-xs transition-all cursor-pointer"
                        :class="
                          cardConfig.mode === 'simple'
                            ? 'bg-[#45a6d5] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        "
                      >
                        精简
                      </button>
                      <button
                        @click="handleCardConfigModeChange('table')"
                        class="px-3 py-1.5 rounded-lg font-black text-xs transition-all cursor-pointer"
                        :class="
                          cardConfig.mode === 'table'
                            ? 'bg-[#45a6d5] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        "
                      >
                        表格
                      </button>
                      <button
                        @click="handleCardConfigModeChange('custom')"
                        class="px-3 py-1.5 rounded-lg font-black text-xs transition-all cursor-pointer"
                        :class="
                          cardConfig.mode === 'custom'
                            ? 'bg-[#45a6d5] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        "
                      >
                        自定义
                      </button>
                    </div>
                  </div>

                  <!-- 自定义模式下的字段开关 (仅在 mode === 'custom' 时展开) -->
                  <div
                    v-if="cardConfig.mode === 'custom' || cardConfig.mode === 'table'"
                    class="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3 pl-2"
                  >
                    <div class="text-xs font-bold text-slate-500 dark:text-slate-400">
                      自定义显示字段项：
                    </div>
                    <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      <label
                        class="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          v-model="cardConfig.customFields.showCombatPower"
                          class="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#45a6d5] focus:ring-[#45a6d5]"
                        />
                        显示存量吉纳
                      </label>
                      <label
                        class="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          v-model="cardConfig.customFields.showDungeons"
                          class="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#45a6d5] focus:ring-[#45a6d5]"
                        />
                        显示副本次数
                      </label>
                      <label
                        class="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          v-model="cardConfig.customFields.showDungeonsKina"
                          class="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#45a6d5] focus:ring-[#45a6d5]"
                        />
                        显示副本吉纳
                      </label>
                      <label
                        class="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          v-model="cardConfig.customFields.showSanctuary"
                          class="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#45a6d5] focus:ring-[#45a6d5]"
                        />
                        显示圣域
                      </label>
                      <label
                        class="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          v-model="cardConfig.customFields.showEnergy"
                          class="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#45a6d5] focus:ring-[#45a6d5]"
                        />
                        显示能量
                      </label>

                      <label
                        class="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          v-model="cardConfig.customFields.showDailyRuns"
                          class="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#45a6d5] focus:ring-[#45a6d5]"
                        />
                        显示成长副本
                      </label>
                      <label
                        class="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          v-model="cardConfig.customFields.showMinigameCount"
                          class="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#45a6d5] focus:ring-[#45a6d5]"
                        />
                        显示小游戏
                      </label>
                      <label
                        class="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          v-model="cardConfig.customFields.showDimensionalCount"
                          class="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#45a6d5] focus:ring-[#45a6d5]"
                        />
                        显示次元袭击
                      </label>
                      <label
                        class="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          v-model="cardConfig.customFields.showBattlefield"
                          class="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#45a6d5] focus:ring-[#45a6d5]"
                        />
                        显示战场
                      </label>
                      <label
                        class="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          v-model="cardConfig.customFields.showAwakening"
                          class="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#45a6d5] focus:ring-[#45a6d5]"
                        />
                        显示觉醒
                      </label>
                      <label
                        class="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          v-model="cardConfig.customFields.showNightmareCount"
                          class="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#45a6d5] focus:ring-[#45a6d5]"
                        />
                        显示噩梦
                      </label>
                      <label
                        class="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          v-model="cardConfig.customFields.showCloister"
                          class="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#45a6d5] focus:ring-[#45a6d5]"
                        />
                        显示深渊回廊
                      </label>
                      <label
                        class="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          v-model="cardConfig.customFields.showTrial"
                          class="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#45a6d5] focus:ring-[#45a6d5]"
                        />
                        显示试炼
                      </label>

                      <label
                        class="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          v-model="cardConfig.customFields.showNotes"
                          class="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#45a6d5] focus:ring-[#45a6d5]"
                        />
                        显示备注
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 2. 数据与存储管理 -->
              <div class="space-y-3">
                <h3
                  class="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                >
                  数据与存储
                </h3>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <!-- 导出备份 -->
                  <div
                    class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div class="text-sm font-black text-slate-800 dark:text-slate-200">
                        导出数据备份
                      </div>
                      <div class="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                        将全部游戏数据导出为 JSON 文件
                      </div>
                    </div>
                    <button
                      @click="exportGameData"
                      class="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs shadow-2xs transition-all shrink-0 cursor-pointer"
                    >
                      导出
                    </button>
                  </div>

                  <!-- 导入备份 -->
                  <div
                    class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div class="text-sm font-black text-slate-800 dark:text-slate-200">
                        导入数据恢复
                      </div>
                      <div class="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                        从本地 JSON 备份文件恢复数据
                      </div>
                    </div>
                    <label
                      class="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs shadow-2xs transition-all shrink-0 cursor-pointer"
                    >
                      导入
                      <input
                        type="file"
                        accept=".json"
                        class="hidden"
                        @change="importGameData"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <!-- 3. 界面偏好 -->
              <div class="space-y-3">
                <h3
                  class="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                >
                  界面偏好
                </h3>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <!-- 紧凑模式 -->
                  <div
                    class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div class="text-sm font-black text-slate-800 dark:text-slate-200">
                        表格紧凑模式
                      </div>
                      <div class="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                        减小行高，同屏展示更多角色信息
                      </div>
                    </div>
                    <button
                      @click="settings.compactMode = !settings?.compactMode"
                      class="w-12 h-6 rounded-full transition-colors relative p-1 cursor-pointer"
                      :class="
                        settings?.compactMode
                          ? 'bg-[#45a6d5]'
                          : 'bg-slate-300 dark:bg-slate-700'
                      "
                    >
                      <div
                        class="w-4 h-4 rounded-full bg-white dark:bg-slate-900 transition-transform shadow-sm"
                        :class="settings?.compactMode ? 'translate-x-6' : 'translate-x-0'"
                      ></div>
                    </button>
                  </div>

                  <!-- 自动保存提示 -->
                  <div
                    class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div class="text-sm font-black text-slate-800 dark:text-slate-200">
                        操作成功轻提示
                      </div>
                      <div class="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                        签到或修改数据时弹出 Toast 提示
                      </div>
                    </div>
                    <button
                      @click="settings.showToast = !settings?.showToast"
                      class="w-12 h-6 rounded-full transition-colors relative p-1 cursor-pointer"
                      :class="
                        settings?.showToast
                          ? 'bg-[#45a6d5]'
                          : 'bg-slate-300 dark:bg-slate-700'
                      "
                    >
                      <div
                        class="w-4 h-4 rounded-full bg-white dark:bg-slate-900 transition-transform shadow-sm"
                        :class="settings.showToast ? 'translate-x-6' : 'translate-x-0'"
                      ></div>
                    </button>
                  </div>
                </div>
              </div>
              <!-- ================================================= -->
              <!-- 功能设置 -->
              <!-- ================================================= -->
              <div class="space-y-3">
                <h3
                  class="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider"
                >
                  功能设置
                </h3>

                <!-- ================================================= -->
                <!-- 奥德能量显示 -->
                <!-- ================================================= -->
                <div
                  class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 space-y-4"
                >
                  <div>
                    <div class="text-sm font-black text-slate-800 dark:text-slate-200">
                      奥德能量显示
                      <button
                        type="button"
                        class="shrink-0 px-2.5 py-1 rounded-lg text-xs font-bold text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:text-[#45a6d5] hover:border-[#45a6d5] transition-colors"
                        @click="
                          () => {
                            cardConfig.energy.baseColor = '#78afd0';
                            cardConfig.energy.storedColor = '#F1F3F4';
                          }
                        "
                      >
                        点击恢复默认颜色
                      </button>
                    </div>

                    <div class="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                      自定义角色卡片中奥德能量的颜色和显示方式
                    </div>
                  </div>

                  <!-- ================================================= -->
                  <!-- 颜色设置 -->
                  <!-- ================================================= -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <!-- 基础奥德 -->
                    <div
                      class="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/40"
                    >
                      <div class="flex items-center justify-between gap-3 mb-3">
                        <div>
                          <div
                            class="text-sm font-bold text-slate-700 dark:text-slate-200"
                          >
                            基础奥德颜色
                          </div>

                          <div class="text-xs text-slate-400 mt-0.5">
                            能量条左侧的基础奥德
                          </div>
                        </div>

                        <label
                          class="relative w-10 h-10 rounded-xl overflow-hidden cursor-pointer border-2 border-white dark:border-slate-700 shadow-sm shrink-0"
                          :style="{
                            backgroundColor: cardConfig.energy.baseColor,
                          }"
                        >
                          <input
                            v-model="cardConfig.energy.baseColor"
                            type="color"
                            class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                        </label>
                      </div>

                      <div class="flex items-center gap-2">
                        <div
                          class="w-8 h-8 rounded-lg shrink-0 border border-slate-200 dark:border-slate-700 relative cursor-pointer"
                          :style="{
                            backgroundColor: cardConfig.energy.baseColor,
                          }"
                        >
                          <input
                            v-model="cardConfig.energy.baseColor"
                            type="color"
                            class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                        </div>

                        <input
                          v-model="cardConfig.energy.baseColor"
                          type="text"
                          maxlength="7"
                          class="flex-1 min-w-0 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-[#45a6d5]/30"
                          placeholder="#78afd0"
                        />
                      </div>
                    </div>

                    <!-- 存储奥德 -->
                    <div
                      class="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/40"
                    >
                      <div class="flex items-center justify-between gap-3 mb-3">
                        <div>
                          <div
                            class="text-sm font-bold text-slate-700 dark:text-slate-200"
                          >
                            存储奥德颜色
                          </div>

                          <div class="text-xs text-slate-400 mt-0.5">
                            能量条右侧的存储奥德
                          </div>
                        </div>

                        <label
                          class="relative w-10 h-10 rounded-xl overflow-hidden cursor-pointer border-2 border-white dark:border-slate-700 shadow-sm shrink-0"
                          :style="{
                            backgroundColor: cardConfig.energy.storedColor,
                          }"
                        >
                          <input
                            v-model="cardConfig.energy.storedColor"
                            type="color"
                            class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                        </label>
                      </div>

                      <div class="flex items-center gap-2">
                        <div
                          class="w-8 h-8 rounded-lg shrink-0 border border-slate-200 dark:border-slate-700 relative cursor-pointer"
                          :style="{
                            backgroundColor: cardConfig.energy.storedColor,
                          }"
                        >
                          <input
                            v-model="cardConfig.energy.storedColor"
                            type="color"
                            class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                        </div>

                        <input
                          v-model="cardConfig.energy.storedColor"
                          type="text"
                          maxlength="7"
                          class="flex-1 min-w-0 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-[#45a6d5]/30"
                          placeholder="#8fc3df"
                        />
                      </div>
                    </div>
                  </div>

                  <!-- ================================================= -->
                  <!-- 快速颜色预设 -->
                  <!-- ================================================= -->
                  <div>
                    <div
                      class="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2"
                    >
                      快速预设
                    </div>

                    <div class="flex flex-wrap gap-2">
                      <button
                        v-for="preset in energyColorPresets"
                        :key="preset.name"
                        type="button"
                        class="group flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#45a6d5] transition-colors"
                        @click="
                          cardConfig.energy.baseColor = preset.base;
                          cardConfig.energy.storedColor = preset.stored;
                        "
                      >
                        <span
                          class="w-4 h-4 rounded-full border border-white/80 shadow-sm"
                          :style="{ backgroundColor: preset.base }"
                        ></span>

                        <span
                          class="w-4 h-4 rounded-full border border-white/80 shadow-sm"
                          :style="{ backgroundColor: preset.stored }"
                        ></span>

                        <span
                          class="text-xs text-slate-500 dark:text-slate-400 group-hover:text-[#45a6d5]"
                        >
                          {{ preset.name }}
                        </span>
                      </button>
                    </div>
                  </div>
                  <!-- ================================================= -->
                  <!-- 实时预览 -->
                  <!-- ================================================= -->
                  <div
                    class="relative h-6 w-full rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700"
                  >
                    <!-- 基础奥德 -->
                    <div
                      class="absolute left-0 top-0 bottom-0 transition-all duration-500"
                      :style="{
                        width: `30%`,
                        backgroundColor: cardConfig.energy.baseColor,
                      }"
                    ></div>

                    <!-- 存储奥德 -->
                    <div
                      class="absolute top-0 bottom-0 transition-all duration-500"
                      :style="{
                        left: `30%`,
                        width: `70%`,
                        backgroundColor: cardConfig.energy.storedColor,
                      }"
                    ></div>
                  </div>
                </div>

                <!-- ================================================= -->
                <!-- 存储奥德 -->
                <!-- ================================================= -->
                <div
                  class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50"
                >
                  <div class="flex items-center justify-between gap-3">
                    <div>
                      <div class="text-sm font-black text-slate-800 dark:text-slate-200">
                        存储奥德上限控制
                      </div>

                      <div class="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                        限制存储奥德的最大容量，关闭后存储奥德不设置上限
                      </div>
                    </div>

                    <button
                      type="button"
                      @click="
                        cardConfig.energy.limitStored = !cardConfig.energy.limitStored
                      "
                      class="w-12 h-6 rounded-full transition-colors relative p-1 cursor-pointer shrink-0"
                      :class="
                        cardConfig.energy.limitStored
                          ? 'bg-[#45a6d5]'
                          : 'bg-slate-300 dark:bg-slate-700'
                      "
                    >
                      <div
                        class="w-4 h-4 rounded-full bg-white dark:bg-slate-900 transition-transform shadow-sm"
                        :class="
                          cardConfig.energy.limitStored
                            ? 'translate-x-6'
                            : 'translate-x-0'
                        "
                      ></div>
                    </button>
                  </div>
                </div>

                <!-- ================================================= -->
                <!-- 确认按钮点击后置灰 -->
                <!-- ================================================= -->
                <div
                  class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50"
                >
                  <div class="flex items-center justify-between gap-3">
                    <div>
                      <div class="text-sm font-black text-slate-800 dark:text-slate-200">
                        确认按钮点击后置灰
                      </div>

                      <div class="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                        仅把按钮背景变成灰色作为点击反馈，不影响实际功能，默认关闭
                      </div>
                    </div>

                    <button
                      type="button"
                      @click="
                        cardConfig.confirmGreyAfterClick =
                          !cardConfig.confirmGreyAfterClick
                      "
                      class="w-12 h-6 rounded-full transition-colors relative p-1 cursor-pointer shrink-0"
                      :class="
                        cardConfig.confirmGreyAfterClick
                          ? 'bg-[#45a6d5]'
                          : 'bg-slate-300 dark:bg-slate-700'
                      "
                    >
                      <div
                        class="w-4 h-4 rounded-full bg-white dark:bg-slate-900 transition-transform shadow-sm"
                        :class="
                          cardConfig.confirmGreyAfterClick
                            ? 'translate-x-6'
                            : 'translate-x-0'
                        "
                      ></div>
                    </button>
                  </div>
                </div>

                <!-- ================================================= -->
                <!-- 圣域快捷完成 -->
                <!-- ================================================= -->
                <div
                  class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50"
                >
                  <div class="flex items-center justify-between gap-3">
                    <div>
                      <div class="text-sm font-black text-slate-800 dark:text-slate-200">
                        圣域快捷完成
                      </div>

                      <div class="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                        单击圣域卡片直接完成 1 次挑战（会弹窗二次确认），默认关闭
                      </div>
                    </div>

                    <button
                      type="button"
                      @click="
                        cardConfig.sanctuaryQuickComplete =
                          !cardConfig.sanctuaryQuickComplete
                      "
                      class="w-12 h-6 rounded-full transition-colors relative p-1 cursor-pointer shrink-0"
                      :class="
                        cardConfig.sanctuaryQuickComplete
                          ? 'bg-[#45a6d5]'
                          : 'bg-slate-300 dark:bg-slate-700'
                      "
                    >
                      <div
                        class="w-4 h-4 rounded-full bg-white dark:bg-slate-900 transition-transform shadow-sm"
                        :class="
                          cardConfig.sanctuaryQuickComplete
                            ? 'translate-x-6'
                            : 'translate-x-0'
                        "
                      ></div>
                    </button>
                  </div>
                </div>
              </div>

              <!-- 4. 数据重置与危险操作 -->
              <div class="space-y-3 pt-2">
                <h3 class="text-xs font-bold text-rose-500 uppercase tracking-wider">
                  危险区域
                </h3>
                <div
                  class="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/30 dark:bg-rose-950/20 flex items-center justify-between gap-4"
                >
                  <div>
                    <div class="text-sm font-black text-rose-700 dark:text-rose-400">
                      清空所有本地数据以及云端数据
                    </div>
                    <div class="text-xs text-rose-400/90 dark:text-rose-400/70 mt-0.5">
                      该操作将永久删除所有角色、分组、日志及缓存，无法找回。
                    </div>
                  </div>
                  <button
                    @click="clearGameData"
                    :disabled="!gameData?.groups?.length && !gameData?.characters?.length"
                    class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-sm transition-all shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    清空数据/重置数据
                  </button>
                </div>
              </div>

              <!-- 5. 关于信息 -->
              <!-- <div
                class="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400"
              >
                <div>AION2 Portal 游戏辅助面板</div>
                <div>Version 1.2.0</div>
              </div> -->
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
    <!-- 通用弹框 -->
    <Teleport to="body">
      <Transition name="TONGYONG">
        <div
          v-if="globalPopupOpen"
          class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 backdrop-blur-sm"
        >
          <div
            class="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-[2.5rem] shadow-2xl overflow-hidden text-slate-800 flex flex-col transition-all duration-300 w-[30vw]"
            :style="{
              height: 'auto',
              maxHeight: '90vh',
              width: globalPopupOp?.width || '40vw',
            }"
          >
            <!-- 弹窗头部 -->
            <div
              class="px-8 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 z-10"
            >
              <div class="flex items-center gap-3">
                <div class="w-2.5 h-2.5 rounded-full bg-sky-500"></div>
                <span
                  class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                  >{{ globalPopupOp?.name }}</span
                >
              </div>
              <button
                @click="handleCloseGlobalPopup"
                class="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold transition-colors cursor-pointer"
              >
                关闭
              </button>
            </div>
            <!-- 弹窗表单主体 -->
            <div
              class="p-2 space-y-6 overflow-y-auto custom-scroll flex-1 bg-slate-50 dark:bg-slate-800/50"
            >
              <!-- 开通会员 -->
              <div
                v-if="globalPopupOp.type == 'premiumMember'"
                class="space-y-2 mx-auto py-2"
              >
                <!-- 顶部门幅提示卡 -->
                <div
                  class="flex items-start gap-3.5 p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-white dark:from-amber-950/40 dark:via-orange-950/20 dark:to-slate-900 border border-amber-200/80 dark:border-amber-900/50 shadow-sm"
                >
                  <div
                    class="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center font-black text-base shadow-md shadow-amber-500/25 shrink-0"
                  >
                    ✨
                  </div>
                  <div class="space-y-1">
                    <div
                      class="text-xs font-black text-amber-900 dark:text-amber-400 tracking-wide"
                    >
                      开通特级会员特权
                    </div>
                    <div
                      class="text-[11px] font-bold text-slate-500 dark:text-slate-400 leading-relaxed"
                    >
                      开通后将为当前分组（<span
                        class="text-amber-700 dark:text-amber-400 font-black"
                        >{{ getAtvTabGroup?.name || "当前分组" }}</span
                      >）的所有角色提供统一的特权加成与共享天数管理。
                    </div>
                  </div>
                </div>

                <!-- 核心表单交互区 -->
                <div
                  class="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-4"
                >
                  <div class="flex items-center justify-between">
                    <label
                      class="text-xs font-black text-slate-700 dark:text-slate-200 tracking-wide"
                    >
                      设置会员有效天数
                    </label>
                    <span
                      class="text-[10px] text-slate-400 dark:text-slate-500 font-semibold"
                    >
                      支持范围: 1 ~ 30 天
                    </span>
                  </div>

                  <!-- 输入框 -->
                  <div class="relative">
                    <input
                      v-model.number="globalPopupOp.data.premiumMemberDay"
                      min="1"
                      max="30"
                      placeholder="请输入要开通的天数..."
                      class="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border-2 border-slate-200 dark:border-slate-700 outline-none font-black text-sm text-slate-800 dark:text-slate-100 transition-all focus:bg-white dark:focus:bg-slate-900 focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10"
                    />
                    <div
                      class="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500"
                    >
                      天
                    </div>
                  </div>

                  <!-- 实时计算的起止时间预览看板 -->
                  <div
                    v-if="
                      globalPopupOp.data?.premiumMemberDay &&
                      globalPopupOp.data?.premiumMemberDay > 0
                    "
                    class="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs font-bold text-amber-900 dark:text-amber-300 animate-fadeIn"
                  >
                    <div class="flex items-center gap-1.5">
                      <span class="text-amber-700 dark:text-amber-400">预计开通：</span>
                      <span class="font-black text-slate-800 dark:text-slate-200">{{
                        calculatedStartTime(globalPopupOp.data?.premiumMemberDay) ||
                        "今天"
                      }}</span>
                    </div>
                    <span class="hidden sm:inline text-amber-300 dark:text-amber-600"
                      >➔</span
                    >
                    <div class="flex items-center gap-1.5">
                      <span class="text-amber-700 dark:text-amber-400">预计到期：</span>
                      <span class="font-black text-amber-900 dark:text-amber-200">{{
                        calculatedEndTime(globalPopupOp.data?.premiumMemberDay) ||
                        "计算中..."
                      }}</span>
                    </div>
                  </div>
                </div>
              </div>
              <!-- 奥德能量设置，可补充可改基础值 -->
              <div
                v-if="globalPopupOp.type == 'globalSimpleEnergy'"
                class="space-y-6 mx-auto py-2"
              >
                <!-- 主体：输入参数区 -->
                <div class="space-y-4">
                  <!-- 1. 基础上限设置 -->
                  <div class="space-y-1.5">
                    <div class="flex items-center justify-between text-xs">
                      <label class="font-bold text-slate-600 dark:text-slate-300"
                        >基础能量上限</label
                      >
                      <span class="text-[11px] text-slate-400 dark:text-slate-500">
                        默认
                        {{ globalPopupOp?.targetGroup?.premiumMember ? "840" : "560" }}
                      </span>
                    </div>
                    <div class="relative">
                      <input
                        v-model.number="globalPopupOp.data.energy"
                        class="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-slate-400 dark:focus:border-slate-500 focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-800 dark:text-slate-100 text-sm transition-all"
                        placeholder="请输入上限"
                      />
                      <span
                        class="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500"
                      >
                        点
                      </span>
                    </div>
                  </div>

                  <!-- 2. 存储/补充上限设置 -->
                  <div class="space-y-1.5">
                    <div class="flex items-center justify-between text-xs">
                      <label class="font-bold text-slate-600 dark:text-slate-300"
                        >补充存储上限</label
                      >
                      <span
                        v-if="cardConfig.energy.limitStored"
                        class="text-[11px] text-slate-400 dark:text-slate-500"
                        >默认 2000</span
                      >
                    </div>
                    <div class="relative">
                      <input
                        v-model.number="globalPopupOp.data.storedEnergy"
                        class="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-slate-400 dark:focus:border-slate-500 focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-800 dark:text-slate-100 text-sm transition-all"
                        placeholder="请输入存储上限"
                      />
                      <span
                        class="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500"
                      >
                        点
                      </span>
                    </div>
                  </div>
                </div>

                <!-- 高对比渐变发光卡片 -->
                <div
                  class="rounded-2xl border transition-all duration-300 shadow-sm p-3"
                  :class="[
                    cardConfig.energy.limitStored && totalsStoredEnergyCount > 2000
                      ? 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 shadow-rose-500/10'
                      : totalsStoredEnergyCount >= 1400
                      ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800'
                      : 'bg-sky-50/90 dark:bg-sky-950/40 border-sky-300 dark:border-sky-800',
                  ]"
                >
                  <!-- 头部：标题与高亮数字徽章 -->
                  <div class="flex items-center justify-between gap-2 mb-2.5">
                    <div class="flex items-center gap-2">
                      <span class="text-base">⚡</span>
                      <span
                        class="font-extrabold text-xs text-slate-700 dark:text-slate-100 tracking-wide"
                      >
                        合计补充奥德能量
                      </span>
                    </div>

                    <!-- 强对比胶囊数值徽章 -->
                    <div
                      class="px-3 py-1 rounded-full font-black text-xs text-white shadow-md transition-all flex items-center gap-1"
                      :class="[
                        cardConfig.energy.limitStored && totalsStoredEnergyCount > 2000
                          ? 'bg-gradient-to-r from-rose-500 to-red-600 shadow-rose-500/40 animate-pulse'
                          : totalsStoredEnergyCount >= 1400
                          ? 'bg-gradient-to-r from-amber-500 to-orange-500 shadow-amber-500/30'
                          : 'bg-gradient-to-r from-sky-500 to-blue-600 shadow-sky-500/30',
                      ]"
                    >
                      <span class="text-sm font-extrabold">{{
                        totalsStoredEnergyCount
                      }}</span>
                      <span
                        v-if="cardConfig.energy.limitStored"
                        class="text-[10px] opacity-80"
                        >/ 2000 点</span
                      >
                    </div>
                  </div>

                  <!-- 进度条（高饱和度鲜艳渐变） -->
                  <div
                    class="w-full h-3 bg-slate-200/80 dark:bg-slate-800 rounded-full overflow-hidden p-0.5 border border-slate-300/40 dark:border-slate-700"
                  >
                    <div
                      class="h-full rounded-full transition-all duration-500 shadow-inner"
                      :class="[
                        cardConfig.energy.limitStored && totalsStoredEnergyCount > 2000
                          ? 'bg-gradient-to-r from-rose-500 via-red-500 to-rose-600'
                          : totalsStoredEnergyCount >= 1400
                          ? 'bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500'
                          : 'bg-gradient-to-r from-emerald-400 via-sky-400 to-blue-500',
                      ]"
                      :style="{
                        width:
                          Math.min((totalsStoredEnergyCount / 2000) * 100, 100) + '%',
                      }"
                    ></div>
                  </div>

                  <!-- 超额警告文案 -->
                  <div
                    v-if="cardConfig.energy.limitStored && totalsStoredEnergyCount > 2000"
                    class="mt-2.5 px-2 py-1 rounded-lg bg-rose-500/10 dark:bg-rose-500/20 text-[11px] font-black text-rose-600 dark:text-rose-400 flex items-center gap-1.5"
                  >
                    <span>🚨</span>
                    <span
                      >已超出存储上限
                      {{ totalsStoredEnergyCount - 2000 }} 点，请注意！</span
                    >
                  </div>
                </div>

                <!-- 快捷兑换并使用区块 -->
                <div class="space-y-3 border-t border-slate-100 dark:border-slate-800">
                  <!-- 计数器卡片网格 -->
                  <div class="grid grid-cols-2 gap-3">
                    <!-- 大奥德计数器 -->
                    <div
                      class="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl space-y-2.5 shadow-sm"
                    >
                      <div
                        class="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300"
                      >
                        <span
                          >大奥德
                          <!-- <span class="text-[10px] text-slate-400">(角色仓库+{{ getStorehouseOd('storehouseBigOdCount') || 0 }})</span> -->
                        </span>
                        <span class="text-amber-600 dark:text-amber-400 font-black"
                          >+{{ bigOdTotalPoints }}点</span
                        >
                      </div>
                      <div class="flex items-center gap-2">
                        <!-- 减号按钮：限制不能低于已勾选的快捷包总数 -->
                        <button
                          type="button"
                          class="w-4/12 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black flex items-center justify-center transition-all cursor-pointer active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
                          @click="
                            () => {
                              const minLimit =
                                (globalPopupOp.formData.isBreezeCharOdUsed ? 4 : 0) +
                                (globalPopupOp.formData.isMaterialCharOdUsed ? 4 : 0) +
                                (globalPopupOp.formData.isMaterialAccountOdUsed
                                  ? 16
                                  : 0) +
                                (globalPopupOp.formData.isBreezeAccountOdUsed ? 16 : 0);
                              globalPopupOp.formData.bigOdCount = Math.max(
                                minLimit,
                                (globalPopupOp.formData.bigOdCount || 0) - 1
                              );
                            }
                          "
                          :disabled="
                            (globalPopupOp.formData.bigOdCount || 0) <=
                            (globalPopupOp.formData.isBreezeCharOdUsed ? 4 : 0) +
                              (globalPopupOp.formData.isMaterialCharOdUsed ? 4 : 0) +
                              (globalPopupOp.formData.isMaterialAccountOdUsed ? 16 : 0) +
                              (globalPopupOp.formData.isBreezeAccountOdUsed ? 16 : 0)
                          "
                        >
                          -
                        </button>

                        <!-- 输入框：失焦或修改时自动修正，不能低于已勾选底线 -->
                        <input
                          v-model.number="globalPopupOp.formData.bigOdCount"
                          @change="
                            () => {
                              const minLimit =
                                (globalPopupOp.formData.isBreezeCharOdUsed ? 4 : 0) +
                                (globalPopupOp.formData.isMaterialCharOdUsed ? 4 : 0) +
                                (globalPopupOp.formData.isMaterialAccountOdUsed
                                  ? 16
                                  : 0) +
                                (globalPopupOp.formData.isBreezeAccountOdUsed ? 16 : 0);
                              if ((globalPopupOp.formData.bigOdCount || 0) < minLimit) {
                                globalPopupOp.formData.bigOdCount = minLimit;
                              }
                            }
                          "
                          min="0"
                          class="w-4/12 h-10 w-full min-w-0 px-2 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-black text-sm text-slate-800 dark:text-slate-200 outline-none"
                        />

                        <!-- 加号按钮 -->
                        <button
                          type="button"
                          class="w-4/12 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/80 text-amber-700 dark:text-amber-400 font-black flex items-center justify-center transition-all cursor-pointer active:scale-95 disabled:opacity-50 shrink-0"
                          @click="
                            globalPopupOp.formData.bigOdCount =
                              (globalPopupOp.formData.bigOdCount || 0) + 1
                          "
                          :disabled="totalsStoredEnergyCount >= 2000"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <!-- 小奥德计数器保持不变 -->
                    <div
                      class="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl space-y-2.5 shadow-sm"
                    >
                      <div
                        class="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300"
                      >
                        <span
                          >小奥德
                          <!-- <span class="text-[10px] text-slate-400">(角色仓库+{{ getStorehouseOd('storehouseSmallOdCount') || 0 }})</span> -->
                        </span>
                        <span class="text-sky-600 dark:text-sky-400 font-black"
                          >+{{ smallOdTotalPoints }}点</span
                        >
                      </div>
                      <div class="flex items-center gap-2">
                        <button
                          type="button"
                          class="w-4/12 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0"
                          @click="
                            globalPopupOp.formData.smallOdCount = Math.max(
                              0,
                              (globalPopupOp.formData.smallOdCount || 0) - 1
                            )
                          "
                        >
                          -
                        </button>
                        <input
                          v-model.number="globalPopupOp.formData.smallOdCount"
                          min="0"
                          class="w-4/12 h-10 w-full min-w-0 px-2 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-black text-sm text-slate-800 dark:text-slate-200 outline-none"
                        />
                        <button
                          type="button"
                          class="w-4/12 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/80 text-sky-700 dark:text-sky-400 font-black flex items-center justify-center transition-all cursor-pointer active:scale-95 disabled:opacity-50 shrink-0"
                          @click="
                            globalPopupOp.formData.smallOdCount =
                              (globalPopupOp.formData.smallOdCount || 0) + 1
                          "
                          :disabled="totalsStoredEnergyCount >= 2000"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>

                  <!-- 提示文本 -->
                  <div
                    class="p-3 bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/50 rounded-xl text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2"
                  >
                    <span class="text-sm">💡</span>
                    <div class="leading-relaxed">
                      <span class="font-bold">操作提示：</span>
                      已勾选的快捷限购项会设定数量底线，若想减少数量，请先取消对应的勾选状态。同时确定补充后默认兑换和消耗，账号奥德则不提供给其他角色使用。
                    </div>
                  </div>

                  <!-- 限购参考标签说明区：切换式追加按钮 -->
                  <div class="space-y-2 pt-1 text-[11px]">
                    <!-- 1. 角色大奥德限购组 -->
                    <div
                      class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <span class="font-bold text-slate-600 dark:text-slate-300"
                        >角色大奥德限购快捷选择</span
                      >
                      <div class="flex items-center gap-1.5 font-bold">
                        <!-- 角色商店 (4个) -->
                        <button
                          type="button"
                          v-if="globalPopupOp?.targetGroup?.premiumMember"
                          class="px-2.5 py-1.5 rounded-lg transition-all cursor-pointer active:scale-95 text-[11px] shadow-sm flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                          :class="[
                            globalPopupOp?.targetChar?.isBreezeCharOd
                              ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300/40'
                              : globalPopupOp.formData.isBreezeCharOdUsed
                              ? 'bg-amber-500 text-white shadow-amber-500/20 ring-2 ring-amber-400/40'
                              : 'bg-amber-100/70 hover:bg-amber-200 dark:bg-amber-950/60 dark:hover:bg-amber-900/80 text-amber-800 dark:text-amber-300 border border-amber-300/50',
                          ]"
                          :disabled="globalPopupOp?.targetChar?.isBreezeCharOd"
                          @click="
                            () => {
                              if (globalPopupOp?.targetChar?.isBreezeCharOd) return;

                              globalPopupOp.formData.isBreezeCharOdUsed = !globalPopupOp
                                .formData.isBreezeCharOdUsed;
                              globalPopupOp.formData.bigOdCount =
                                (globalPopupOp.formData.bigOdCount || 0) +
                                (globalPopupOp.formData.isBreezeCharOdUsed ? 4 : -4);
                              globalPopupOp.formData.bigOdCount = Math.max(
                                0,
                                globalPopupOp.formData.bigOdCount
                              );
                            }
                          "
                        >
                          <span>
                            {{
                              globalPopupOp?.targetChar?.isBreezeCharOd
                                ? "已消耗过"
                                : globalPopupOp.formData.isBreezeCharOdUsed
                                ? "✓ 已选"
                                : "+"
                            }}
                            商店 4个
                          </span>
                        </button>

                        <!-- 角色变换 (4个) -->
                        <button
                          type="button"
                          class="px-2.5 py-1.5 rounded-lg transition-all cursor-pointer active:scale-95 text-[11px] shadow-sm flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                          :class="[
                            globalPopupOp?.targetChar?.isMaterialCharOd
                              ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300/40'
                              : globalPopupOp.formData.isMaterialCharOdUsed
                              ? 'bg-amber-500 text-white shadow-amber-500/20 ring-2 ring-amber-400/40'
                              : 'bg-amber-100/70 hover:bg-amber-200 dark:bg-amber-950/60 dark:hover:bg-amber-900/80 text-amber-800 dark:text-amber-300 border border-amber-300/50',
                          ]"
                          :disabled="globalPopupOp?.targetChar?.isMaterialCharOd"
                          @click="
                            () => {
                              if (globalPopupOp?.targetChar?.isMaterialCharOd) return;

                              globalPopupOp.formData.isMaterialCharOdUsed = !globalPopupOp
                                .formData.isMaterialCharOdUsed;
                              globalPopupOp.formData.bigOdCount =
                                (globalPopupOp.formData.bigOdCount || 0) +
                                (globalPopupOp.formData.isMaterialCharOdUsed ? 4 : -4);
                              globalPopupOp.formData.bigOdCount = Math.max(
                                0,
                                globalPopupOp.formData.bigOdCount
                              );
                            }
                          "
                        >
                          <span>
                            {{
                              globalPopupOp?.targetChar?.isMaterialCharOd
                                ? "已消耗过"
                                : globalPopupOp.formData.isMaterialCharOdUsed
                                ? "✓ 已选"
                                : "+"
                            }}
                            变换 4个
                          </span>
                        </button>
                      </div>
                    </div>

                    <!-- 2. 账号大奥德限购组 -->
                    <div
                      class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <span class="font-bold text-slate-600 dark:text-slate-300"
                        >账号大奥德限购快捷选择</span
                      >
                      <div class="flex items-center gap-1.5 font-bold">
                        <!-- 账号商店 (16个) -->
                        <button
                          type="button"
                          v-if="globalPopupOp?.targetGroup?.premiumMember"
                          class="px-2.5 py-1.5 rounded-lg transition-all cursor-pointer active:scale-95 text-[11px] shadow-sm flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                          :class="[
                            globalPopupOp?.targetGroup?.isMaterialAccountOd
                              ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300/40'
                              : globalPopupOp.formData.isMaterialAccountOdUsed
                              ? 'bg-amber-500 text-white shadow-amber-500/20 ring-2 ring-amber-400/40'
                              : 'bg-amber-100/70 hover:bg-amber-200 dark:bg-amber-950/60 dark:hover:bg-amber-900/80 text-amber-800 dark:text-amber-300 border border-amber-300/50',
                          ]"
                          :disabled="globalPopupOp?.targetGroup?.isMaterialAccountOd"
                          @click="
                            () => {
                              if (globalPopupOp?.targetGroup?.isMaterialAccountOd) return;

                              globalPopupOp.formData.isMaterialAccountOdUsed = !globalPopupOp
                                .formData.isMaterialAccountOdUsed;
                              globalPopupOp.formData.bigOdCount =
                                (globalPopupOp.formData.bigOdCount || 0) +
                                (globalPopupOp.formData.isMaterialAccountOdUsed
                                  ? 16
                                  : -16);
                              globalPopupOp.formData.bigOdCount = Math.max(
                                0,
                                globalPopupOp.formData.bigOdCount
                              );
                            }
                          "
                        >
                          <span>
                            {{
                              globalPopupOp?.targetGroup?.isMaterialAccountOd
                                ? "已消耗过"
                                : globalPopupOp.formData.isMaterialAccountOdUsed
                                ? "✓ 已选"
                                : "+"
                            }}
                            商店 16个
                          </span>
                        </button>

                        <!-- 账号变换 (16个) -->
                        <button
                          type="button"
                          class="px-2.5 py-1.5 rounded-lg transition-all cursor-pointer active:scale-95 text-[11px] shadow-sm flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                          :class="[
                            globalPopupOp?.targetGroup?.isBreezeAccountOd
                              ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300/40'
                              : globalPopupOp.formData.isBreezeAccountOdUsed
                              ? 'bg-amber-500 text-white shadow-amber-500/20 ring-2 ring-amber-400/40'
                              : 'bg-amber-100/70 hover:bg-amber-200 dark:bg-amber-950/60 dark:hover:bg-amber-900/80 text-amber-800 dark:text-amber-300 border border-amber-300/50',
                          ]"
                          :disabled="globalPopupOp?.targetGroup?.isBreezeAccountOd"
                          @click="
                            () => {
                              if (globalPopupOp?.targetGroup?.isBreezeAccountOd) return;

                              globalPopupOp.formData.isBreezeAccountOdUsed = !globalPopupOp
                                .formData.isBreezeAccountOdUsed;
                              globalPopupOp.formData.bigOdCount =
                                (globalPopupOp.formData.bigOdCount || 0) +
                                (globalPopupOp.formData.isBreezeAccountOdUsed ? 16 : -16);
                              globalPopupOp.formData.bigOdCount = Math.max(
                                0,
                                globalPopupOp.formData.bigOdCount
                              );
                            }
                          "
                        >
                          <span>
                            {{
                              globalPopupOp?.targetGroup?.isBreezeAccountOd
                                ? "已消耗过"
                                : globalPopupOp.formData.isBreezeAccountOdUsed
                                ? "✓ 已选"
                                : "+"
                            }}
                            变换 16个
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <!-- 修改角色信息 -->
              <div
                v-if="globalPopupOp.type == 'globalModifyCharacter'"
                class="space-y-5 mx-auto py-2"
              >
                <div class="space-y-4 py-2">
                  <!-- 输入表单 -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div class="space-y-1.5">
                      <label class="text-xs font-black text-slate-700 dark:text-slate-300"
                        >角色名称 <span class="text-rose-500">*</span></label
                      >
                      <input
                        v-model="globalPopupOp.data.characterName"
                        class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-bold text-slate-700 dark:text-slate-100 transition-all"
                        placeholder="请输入角色名称"
                      />
                    </div>
                    <!--种族选择 -->
                    <div class="space-y-1.5">
                      <label
                        class="text-xs font-black text-slate-700 dark:text-slate-300"
                      >
                        种族
                      </label>
                      <select
                        v-model.number="globalPopupOp.data.raceId"
                        class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-700 dark:text-slate-200 cursor-pointer transition-all"
                      >
                        <option :value="1">天族</option>
                        <option :value="2">魔族</option>
                      </select>
                    </div>

                    <!-- 服务器选择 -->
                    <div class="space-y-1.5">
                      <label
                        class="text-xs font-black text-slate-700 dark:text-slate-300"
                      >
                        服务器
                      </label>
                      <select
                        v-model.number="globalPopupOp.data.serverId"
                        class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-700 dark:text-slate-200 cursor-pointer transition-all"
                      >
                        <option
                          v-for="s in searchServerOptions"
                          :key="s.serverId"
                          :value="s.serverId"
                        >
                          {{ formatServerDisplay(s.serverId) }}
                        </option>
                      </select>
                    </div>
                    <!--  职业选择下拉框 -->
                    <div class="space-y-1.5">
                      <label
                        class="text-xs font-black text-slate-700 dark:text-slate-300"
                      >
                        职业
                      </label>
                      <select
                        v-model="normalizedClassName"
                        class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-700 dark:text-slate-200 transition-all cursor-pointer"
                      >
                        <option value="" disabled>请选择职业</option>
                        <option
                          v-for="job in characterClasses"
                          :key="job.id"
                          :value="job.name"
                        >
                          {{ job.name }}
                        </option>
                      </select>
                    </div>
                    <div class="space-y-1.5">
                      <label class="text-xs font-black text-slate-700 dark:text-slate-300"
                        >等级</label
                      >
                      <input
                        v-model.number="globalPopupOp.data.characterLevel"
                        class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-bold text-slate-700 dark:text-slate-100 transition-all"
                        placeholder=""
                      />
                    </div>

                    <div class="space-y-1.5">
                      <label class="text-xs font-black text-slate-700 dark:text-slate-300"
                        >装备分</label
                      >
                      <input
                        v-model.number="globalPopupOp.data.itemLevel"
                        class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-bold text-slate-700 dark:text-slate-100 transition-all"
                        placeholder=""
                      />
                    </div>
                    <div class="space-y-1.5">
                      <label class="text-xs font-black text-slate-700 dark:text-slate-300"
                        >战斗力</label
                      >
                      <input
                        v-model.number="globalPopupOp.data.combatPower"
                        class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-bold text-slate-700 dark:text-slate-100 transition-all"
                        placeholder="例如：12500"
                      />
                    </div>
                    <div class="space-y-1.5">
                      <label class="text-xs font-black text-slate-700 dark:text-slate-300"
                        >设置为主账号</label
                      >

                      <!-- 开关外观与点击交互 -->
                      <div
                        class="w-10 h-6 flex items-center rounded-full p-1 transition-colors duration-300 cursor-pointer"
                        :class="
                          globalPopupOp?.data?.primaryAccount
                            ? 'bg-[#45a6d5]'
                            : 'bg-slate-300 dark:bg-slate-700'
                        "
                        @click="
                          globalPopupOp.data.primaryAccount = !globalPopupOp.data
                            .primaryAccount
                        "
                      >
                        <div
                          class="bg-white dark:bg-slate-900 w-4 h-4 rounded-full shadow-md transform transition-transform duration-300"
                          :class="
                            globalPopupOp?.data?.primaryAccount
                              ? 'translate-x-4'
                              : 'translate-x-0'
                          "
                        ></div>
                      </div>
                    </div>
                  </div>

                  <div class="space-y-1.5">
                    <label class="text-xs font-black text-slate-700 dark:text-slate-300"
                      >备注</label
                    >
                    <input
                      v-model="globalPopupOp.data.remark"
                      class="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#45a6d5] focus:bg-white dark:focus:bg-slate-900 outline-none font-bold text-slate-700 dark:text-slate-100 transition-all"
                      placeholder="可选填备注信息"
                    />
                  </div>
                </div>
              </div>
              <!-- 奥德兑换 -->
              <div
                v-if="globalPopupOp.type == 'globalExchangeCharOD'"
                class="space-y-5 mx-auto py-2"
              >
                <!-- 商店奥德 -->
                <div v-if="globalPopupOp.fieldType == 'breezeCharOd'">
                  <div class="space-y-1.5">
                    <div class="flex items-center justify-between text-xs">
                      <label class="font-bold text-slate-600 dark:text-slate-300"
                        >商店奥德兑换上限</label
                      >
                      <span class="text-[11px] text-slate-400 dark:text-slate-500"
                        >4</span
                      >
                    </div>
                    <div class="relative">
                      <input
                        v-model.number="globalPopupOp.data.breezeCharOd"
                        class="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-slate-400 dark:focus:border-slate-500 focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-800 dark:text-slate-100 text-sm transition-all"
                        placeholder="请输入存储上限"
                      />
                      <span
                        class="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500"
                        >点</span
                      >
                    </div>
                  </div>
                </div>

                <!-- 变换奥德 -->
                <div v-if="globalPopupOp.fieldType == 'materialCharOd'">
                  <div class="space-y-1.5">
                    <div class="flex items-center justify-between text-xs">
                      <label class="font-bold text-slate-600 dark:text-slate-300"
                        >变换奥德兑换上限</label
                      >
                      <span class="text-[11px] text-slate-400 dark:text-slate-500"
                        >4</span
                      >
                    </div>
                    <div class="relative">
                      <input
                        v-model.number="globalPopupOp.data.materialCharOd"
                        class="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-slate-400 dark:focus:border-slate-500 focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-800 dark:text-slate-100 text-sm transition-all"
                        placeholder="请输入"
                      />
                      <span
                        class="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500"
                        >点</span
                      >
                    </div>
                  </div>
                </div>

                <!-- 按钮 -->
              </div>
              <!-- 仓库奥德 -->
              <div
                v-if="globalPopupOp.type == 'globalStorehouseMaterialCharOd'"
                class="space-y-5 mx-auto py-2"
              >
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between text-xs">
                    <label class="font-bold text-slate-600 dark:text-slate-300"
                      >大奥德</label
                    >
                  </div>
                  <div class="relative">
                    <input
                      v-model.number="globalPopupOp.data.storehouseBigOdCount"
                      class="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-slate-400 dark:focus:border-slate-500 focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-800 dark:text-slate-100 text-sm transition-all"
                      placeholder="请输入"
                    />
                    <span
                      class="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500"
                      >个</span
                    >
                  </div>
                </div>

                <div class="space-y-1.5">
                  <div class="flex items-center justify-between text-xs">
                    <label class="font-bold text-slate-600 dark:text-slate-300"
                      >小奥德</label
                    >
                  </div>
                  <div class="relative">
                    <input
                      v-model.number="globalPopupOp.data.storehouseSmallOdCount"
                      class="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-slate-400 dark:focus:border-slate-500 focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-800 dark:text-slate-100 text-sm transition-all"
                      placeholder="请输入"
                    />
                    <span
                      class="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500"
                      >个</span
                    >
                  </div>
                </div>
              </div>
              <!-- 吉纳 -->
              <div v-if="globalPopupOp.type == 'globalKinaGain'">
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between text-xs">
                    <label class="font-bold text-slate-600 dark:text-slate-300"
                      >角色存量吉纳(万)</label
                    >
                  </div>
                  <div class="relative">
                    <input
                      v-model.number="globalPopupOp.data.kinaGain"
                      class="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-slate-400 dark:focus:border-slate-500 focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-800 dark:text-slate-100 text-sm transition-all"
                      placeholder="请输入"
                    />
                  </div>
                </div>
              </div>

              <!-- ================= 通用双击触发================= -->
              <div
                v-if="globalPopupOp.type == 'globalDbClick'"
                class="space-y-4 mx-auto py-2 text-xs"
              >
                <div class="space-y-4" v-if="globalPopupOp.formData.type == 'sanctuary'">
                  <!-- 顶部提示卡片 -->
                  <div
                    class="p-3 bg-sky-50/80 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900/60 rounded-2xl flex items-center gap-3 text-xs text-sky-800 dark:text-sky-300"
                  >
                    <div
                      class="w-2 h-2 rounded-full bg-[#45a6d5] shrink-0 animate-pulse"
                    ></div>
                    <span class="font-bold"
                      >圣域副本数据配置：请分别维护各关卡的当前状态数值与已消耗挑战次数。</span
                    >
                  </div>

                  <!-- 关卡配置网格列表 (s1 ~ s4) -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <template v-for="key in ['s1', 's2', 's3', 's4']" :key="key">
                      <div
                        class="p-3.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 rounded-2xl space-y-3"
                      >
                        <!-- 关卡标题 -->
                        <div class="flex items-center justify-between">
                          <span
                            class="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5"
                          >
                            <span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                            圣域关卡 {{ key.toUpperCase() }} ，次数 【
                            {{
                              (globalPopupOp.formData?.sanctuary?.[key] || 0) -
                              (globalPopupOp.formData?.sanctuaryRuns?.[key] || 0)
                            }}
                            】
                          </span>
                          <span class="text-[10px] font-bold text-slate-400"
                            >ID: {{ key }}</span
                          >
                        </div>

                        <!-- 内部输入双列布局 -->
                        <div class="grid grid-cols-2 gap-2">
                          <!-- sanctuary (当前状态) 输入框 -->
                          <div class="space-y-1">
                            <label
                              class="text-[10px] font-bold text-slate-500 dark:text-slate-400"
                              >圣域次数</label
                            >
                            <div class="relative">
                              <input
                                v-model.number="globalPopupOp.formData.sanctuary[key]"
                                placeholder="0"
                                class="w-full h-9 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#45a6d5] dark:focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 font-black text-center transition-all shadow-2xs"
                              />
                            </div>
                          </div>

                          <!-- sanctuaryRuns (已用次数) 输入框 -->
                          <div class="space-y-1">
                            <label
                              class="text-[10px] font-bold text-slate-500 dark:text-slate-400"
                              >已用挑战次数（没特殊情况填0即可）</label
                            >
                            <div class="relative">
                              <input
                                v-model.number="globalPopupOp.formData.sanctuaryRuns[key]"
                                placeholder="0"
                                class="w-full h-9 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#45a6d5] dark:focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 font-black text-center transition-all shadow-2xs"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </template>
                  </div>
                </div>
                <div class="space-y-4" v-else>
                  <template v-for="(value, key) in globalPopupOp.formData" :key="key">
                    <!-- 动态渲染每个字段 -->
                    <div class="space-y-1.5">
                      <!-- 标签说明 -->
                      <div class="flex items-center justify-between text-xs">
                        <label class="font-bold text-slate-600 dark:text-slate-300">
                          {{ getLabelByKey(key) }}
                        </label>
                        <span class="text-[11px] text-slate-400 dark:text-slate-500">
                          {{ key.includes("stored") ? "存储数值" : "当前主数值" }}
                        </span>
                      </div>

                      <!-- 带后缀的输入框 -->
                      <div class="relative">
                        <input
                          v-model.number="globalPopupOp.formData[key]"
                          class="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-slate-400 dark:focus:border-slate-500 focus:bg-white dark:focus:bg-slate-900 outline-none font-black text-slate-800 dark:text-slate-100 text-sm transition-all"
                          placeholder="请输入数值"
                        />
                        <span
                          class="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500"
                        >
                          次
                        </span>
                      </div>
                    </div>
                  </template>
                </div>

                <!-- 底部温馨提示 -->
                <div
                  class="pt-2 text-right text-[11px] text-slate-400 dark:text-slate-500"
                >
                  修改后点击确定保存即可同步更新数据。
                </div>
              </div>

              <!-- ================= 圣域================= -->
              <div
                v-if="globalPopupOp.type == 'globalSanctuary'"
                class="space-y-4 max-w-2xl mx-auto py-2 text-xs"
              >
                <div></div>
              </div>
              <!-- ================= 快捷操作================= -->
              <div
                v-if="globalPopupOp.type == 'globalQuickActions'"
                class="space-y-4 max-w-2xl mx-auto py-2 text-xs"
              >
                <div>快捷操作</div>
              </div>
            </div>

            <!-- 弹窗底部操作按钮 -->
            <div
              class="px-8 py-4 border-t border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-end gap-3 z-10"
            >
              <!-- <button
                type="button"
                @click="handleCloseGlobalPopup"
                class="py-3 px-4 rounded-xl text-white font-bold text-xs transition-all cursor-pointer active:scale-95 flex items-center justify-center shadow-sm"
              >
                取消
              </button> -->

              <!-- 开通会员确认按钮 -->
              <button
                type="button"
                v-if="globalPopupOp.type === 'premiumMember'"
                class="px-7 py-2.5 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white shadow-md shadow-amber-500/25 active:scale-95 cursor-pointer"
                @click="handleGlobalPopupFill('premiumMember')"
              >
                <span>⚡ 确认开通会员</span>
              </button>
              <!-- 奥德补充 -->
              <div
                class="border-t border-slate-100 dark:border-slate-700 grid grid-cols-3 gap-2"
                v-if="globalPopupOp.type === 'globalSimpleEnergy'"
              >
                <button
                  type="button"
                  class="py-3 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs transition-all cursor-pointer active:scale-95 flex items-center justify-center truncate"
                  @click="
                    () => {
                      if (globalPopupOp?.targetGroup?.premiumMember) {
                        globalPopupOp.data.energy = 840;
                      } else {
                        globalPopupOp.data.energy = 560;
                      }
                      globalPopupOp.data.storedEnergy = 2000;
                    }
                  "
                >
                  一键补满
                </button>

                <button
                  type="button"
                  class="py-3 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs transition-all cursor-pointer active:scale-95 flex items-center justify-center truncate"
                  @click="
                    () => {
                      globalPopupOp.data = { storedEnergy: 0, energy: 0 };
                    }
                  "
                >
                  一键清空
                </button>

                <button
                  type="button"
                  class="py-3 px-3 rounded-xl bg-[#45a6d5] hover:bg-[#3b95c0] text-white font-bold text-xs transition-all cursor-pointer active:scale-95 flex items-center justify-center shadow-sm truncate"
                  :disabled="
                    (cardConfig.energy.limitStored && totalsStoredEnergyCount > 2000) ||
                    globalPopupOp.data.energy >
                      (globalPopupOp?.targetGroup?.premiumMember ? 840 : 560)
                  "
                  @click="
                    () => {
                      if (
                        (cardConfig.energy.limitStored &&
                          totalsStoredEnergyCount > 2000) ||
                        globalPopupOp.data.energy >
                          (globalPopupOp?.targetGroup?.premiumMember ? 840 : 560)
                      )
                        return;
                      handleGlobalPopupFill('globalSimpleEnergy');
                    }
                  "
                >
                  确定补充
                </button>
              </div>
              <!-- 修改角色信息 -->
              <button
                type="button"
                v-if="globalPopupOp.type === 'globalModifyCharacter'"
                class="px-6 py-2.5 rounded-2xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-colors cursor-pointer shadow-sm active:scale-95"
                @click="handleGlobalPopupFill('globalModifyCharacter')"
              >
                确认修改角色
              </button>
              <!-- 修改角色吉纳 -->
              <button
                type="button"
                v-if="globalPopupOp.type === 'globalKinaGain'"
                class="px-6 py-2.5 rounded-2xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-colors cursor-pointer shadow-sm active:scale-95"
                @click="handleGlobalPopupFill('globalKinaGain')"
              >
                确认修改
              </button>
              <!-- 奥德兑换 -->
              <div
                class="border-t border-slate-100 dark:border-slate-700 grid grid-cols-3 gap-2"
                v-if="globalPopupOp.type == 'globalExchangeCharOD'"
              >
                <button
                  type="button"
                  class="py-3 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs transition-all cursor-pointer active:scale-95 flex items-center justify-center truncate"
                  @click="
                    () => {
                      if (globalPopupOp.fieldType == 'breezeCharOd') {
                        globalPopupOp.data.breezeCharOd = 4;
                      }
                      if (globalPopupOp.fieldType == 'materialCharOd') {
                        globalPopupOp.data.materialCharOd = 4;
                      }
                    }
                  "
                >
                  一键补满
                </button>

                <button
                  type="button"
                  class="py-3 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs transition-all cursor-pointer active:scale-95 flex items-center justify-center truncate"
                  @click="
                    () => {
                      if (globalPopupOp.fieldType == 'breezeCharOd') {
                        globalPopupOp.data.breezeCharOd = 0;
                      }
                      if (globalPopupOp.fieldType == 'materialCharOd') {
                        globalPopupOp.data.materialCharOd = 0;
                      }
                    }
                  "
                >
                  一键清空
                </button>

                <button
                  type="button"
                  class="py-3 px-3 rounded-xl bg-[#45a6d5] hover:bg-[#3b95c0] text-white font-bold text-xs transition-all cursor-pointer active:scale-95 flex items-center justify-center shadow-sm truncate"
                  @click="handleGlobalPopupFill('globalExchangeCharOD')"
                >
                  确定
                </button>
              </div>
              <!-- 通用 -->
              <button
                type="button"
                v-if="globalPopupOp.type === 'globalDbClick'"
                class="px-6 py-2.5 rounded-2xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-colors cursor-pointer shadow-sm active:scale-95"
                @click="handleGlobalPopupFill('globalDbClick')"
              >
                确认修改
              </button>
              <!-- 角色仓库奥德 -->
              <button
                type="button"
                v-if="globalPopupOp.type === 'globalStorehouseMaterialCharOd'"
                class="px-6 py-2.5 rounded-2xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-colors cursor-pointer shadow-sm active:scale-95"
                @click="handleGlobalPopupFill('globalStorehouseMaterialCharOd')"
              >
                确认修改
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
    <!-- 组内角色排序 -->
    <Teleport to="body">
      <Transition name="modal4">
        <div
          v-if="groupCharSortOpen"
          class="fixed inset-0 z-[60] flex items-center justify-center p-4"
        >
          <div class="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"></div>
          <div
            class="relative z-10 w-full max-w-3xl bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden flex flex-col max-h-[85vh]"
          >
            <!-- 弹窗头部 -->
            <div
              class="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0"
            >
              <div
                class="font-black text-slate-800 dark:text-slate-100 text-lg flex items-center gap-2"
              >
                <div class="w-2.5 h-2.5 rounded-full bg-[#45a6d5]"></div>
                角色排序
              </div>
              <button
                class="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                @click="groupCharSortOpen = false"
              >
                关闭
              </button>
            </div>

            <!-- 弹窗主体内容 -->
            <div class="p-6 space-y-3 overflow-y-auto custom-scroll flex-1">
              <div
                v-if="groupCharsList.length === 0"
                class="text-center py-12 text-slate-400 font-bold text-sm"
              >
                当前组暂无角色可排序
              </div>

              <div class="text-xs text-slate-400 font-bold mb-2">
                💡 提示：按住任意角色卡片上下拖拽即可调整排序位置，或点击右侧设为主角色。
              </div>

              <!-- 可拖拽的角色卡片列表 -->
              <div
                v-for="(char, index) in groupCharsList"
                :key="char.id || index"
                draggable="true"
                @dragstart="onDragStart(index, $event)"
                @dragover="onDragOver(index, $event)"
                @drop="onDrop(index)"
                @dragend="onDragEnd"
                class="flex items-center justify-between p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600 transition-all shadow-sm cursor-grab active:cursor-grabbing select-none"
                :class="{
                  'opacity-40 border-dashed border-[#45a6d5]': draggedIndex === index,
                }"
              >
                <!-- 左侧：拖拽手柄、序号与基本信息 -->
                <div class="flex items-center gap-4">
                  <!-- 拖拽抓手图标 -->
                  <div
                    class="text-slate-400 dark:text-slate-500 hover:text-slate-600 shrink-0"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      class="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M4 8h16M4 16h16"
                      />
                    </svg>
                  </div>

                  <!-- 序号徽章 -->
                  <div
                    class="w-8 h-8 rounded-xl bg-slate-200/60 dark:bg-slate-700 flex items-center justify-center font-black text-xs text-slate-600 dark:text-slate-300 shrink-0"
                  >
                    {{ index + 1 }}
                  </div>

                  <!-- 角色名称及职业 -->
                  <div>
                    <div
                      class="font-black text-slate-800 dark:text-slate-100 text-sm flex items-center gap-2"
                    >
                      {{ char.characterName || "未命名角色" }}
                      <!-- 服务器区域标识（韩服/国际服显示，台服默认不显示） -->
                      <span
                        v-if="getRegionByServerId(char?.serverId) !== 'tw'"
                        class="px-2 py-0.5 rounded-md bg-violet-500/10 text-violet-600 dark:text-violet-400 font-black text-[10px]"
                      >
                        {{ getRegionLabelByServerId(char?.serverId) }}
                      </span>
                      <!-- 如果当前是主角色，显示一个小徽章 -->
                      <span
                        v-if="char?.primaryAccount"
                        class="px-2 py-0.5 rounded-md bg-[#45a6d5]/10 text-[#45a6d5] font-black text-[10px]"
                      >
                        主角色
                      </span>
                    </div>
                    <div class="text-xs text-slate-400 font-bold mt-0.5">
                      职业: {{ char.className || char.job || "未知" }} | 排序值 (sort):
                      {{ char.sort ?? 0 }}
                    </div>
                  </div>
                </div>

                <!-- 右侧操作区：设置为主角色按钮 或 已是主角色状态 -->
                <div class="shrink-0">
                  <button
                    v-if="!char?.primaryAccount"
                    @click.stop="setPrimaryAccount(char)"
                    class="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#45a6d5] dark:hover:text-[#45a6d5] font-black text-xs transition-all border border-slate-200 dark:border-slate-700 shadow-xs active:scale-95 cursor-pointer"
                  >
                    设为主角色
                  </button>
                  <div
                    v-else
                    class="px-3 py-1.5 rounded-xl bg-[#45a6d5]/10 text-[#45a6d5] font-black text-xs flex items-center gap-1"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      class="w-3.5 h-3.5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2.5"
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                    当前主角色
                  </div>
                </div>
              </div>
            </div>
            <!-- 弹窗底部操作按钮 -->
            <div
              class="px-8 py-5 border-t border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-end gap-4 z-10"
              @click="saveCharacterSort"
            >
              <button
                type="button"
                class="px-8 py-3 rounded-xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-all shadow-md shadow-sky-500/25 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                确定排序
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
    <!-- 存储设置弹窗 -->
    <Teleport to="body">
      <Transition name="modal5">
        <div
          v-if="isStorageModalOpen"
          class="fixed inset-0 z-[60] flex items-center justify-center p-4"
        >
          <div
            class="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            @click="isStorageModalOpen = false"
          ></div>
          <div
            class="relative z-10 w-full max-w-3xl bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden flex flex-col max-h-[85vh]"
          >
            <!-- 弹窗头部 -->
            <div
              class="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0"
            >
              <div
                class="font-black text-slate-800 dark:text-slate-100 text-lg flex items-center gap-2"
              >
                <div class="w-2.5 h-2.5 rounded-full bg-[#45a6d5]"></div>
                {{ noSupabase ? "存储设置" : "存储与云端同步设置" }}
              </div>
              <button
                class="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                @click="isStorageModalOpen = false"
              >
                关闭
              </button>
            </div>

            <!-- 弹窗主体内容 -->
            <div
              class="p-6 space-y-4 overflow-y-auto custom-scroll flex-1 text-slate-700 dark:text-slate-300 text-sm"
            >
              <div
                class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-2"
              >
                <div class="font-black text-slate-800 dark:text-slate-200">
                  数据同步说明
                </div>
                <div class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  本地数据存储在浏览器 IndexedDB
                  中，清除浏览器缓存可能会导致数据丢失。
                  <template v-if="!noSupabase">
                    您可以通过云端同步将本地游戏数据备份到 Supabase，或者从云端恢复到当前浏览器。
                  </template>
                  <template v-else>
                    当前为本地单机模式，数据仅保存在本机浏览器中，不支持云端同步。
                  </template>
                </div>
              </div>
            </div>

            <!-- 弹窗底部操作按钮（纯本地模式无云端同步） -->
            <div
              v-if="!noSupabase"
              class="px-8 py-5 border-t border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-end gap-4 z-10"
            >
              <button
                type="button"
                @click="syncLocalToCloud"
                :disabled="isSyncing"
                class="px-6 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {{ isSyncing ? "同步中..." : "本地数据同步到云端" }}
              </button>
              <button
                type="button"
                @click="syncCloudToLocal"
                :disabled="isSyncing"
                class="px-6 py-3 rounded-xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-all shadow-md shadow-sky-500/25 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {{ isSyncing ? "同步中..." : "云端数据同步到本地" }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
    <!-- 小队管理/连锁管理弹窗 -->
<!-- 小队管理/连锁管理弹窗 -->
<Teleport to="body">
  <Transition name="teamChain">
    <div
      v-if="teamChainOpen"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 backdrop-blur-sm"
    >
      <div class="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"></div>
      <div
        class="relative z-10 w-full max-w-3xl bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden flex flex-col max-h-[85vh]"
      >
        <!-- 弹窗头部 -->
        <div
          class="px-8 py-2 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between bg-white dark:bg-slate-900 z-10"
        >
          <div class="flex items-center gap-6">
            <!-- Tab 切换按钮组 -->
            <div
              class="flex items-center gap-1.5 bg-slate-200/70 dark:bg-slate-800 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700"
            >
              <button
                type="button"
                class="flex-1 px-2 py-2 rounded-xl text-xs font-black transition-all shadow-2xs whitespace-nowrap cursor-pointer"
                :class="
                  teamChainOptions.tab === 'chain'
                    ? 'bg-[#45a6d5] text-white shadow-md shadow-[#45a6d5]/30'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700/60'
                "
                @click="teamChainOptions.tab = 'chain'"
              >
                小队连锁
              </button>
              <button
                type="button"
                class="flex-1 px-2 py-2 rounded-xl text-xs font-black transition-all shadow-2xs whitespace-nowrap cursor-pointer"
                :class="
                  teamChainOptions.tab === 'team'
                    ? 'bg-[#45a6d5] text-white shadow-md shadow-[#45a6d5]/30'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700/60'
                "
                @click="teamChainOptions.tab = 'team'"
              >
                小队管理
              </button>
            </div>
          </div>
          <button
            @click="teamChainOpen = false"
            class="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            关闭
          </button>
        </div>

        <!-- 弹窗主体内容 -->
        <div
          class="p-6 space-y-4 overflow-y-auto custom-scroll flex-1 text-slate-700 dark:text-slate-300 text-sm"
        >
          <!-- 1. 小队连锁 Tab 面板 -->
          <div v-if="teamChainOptions.tab === 'chain'" class="space-y-6">
            <!-- 没有小队的空状态展位 -->
            <div
              v-if="!gameData.teams || gameData.teams.length === 0"
              class="text-center py-16 flex flex-col items-center justify-center space-y-3"
            >
              <div class="font-bold text-slate-600 dark:text-slate-300">
                暂无小队数据
              </div>
              <div class="text-xs text-slate-400 max-w-xs">
                当前还没有创建任何小队，请切换至“小队管理”标签页创建并配置小队成员。
              </div>
              <button
                type="button"
                @click="teamChainOptions.tab = 'team'"
                class="mt-2 px-4 py-2 rounded-xl bg-sky-500 text-white font-bold text-xs shadow-sm hover:bg-sky-600 transition-all cursor-pointer"
              >
                去创建小队
              </button>
            </div>

            <!-- 有小队时的连锁操作面板 -->
            <template v-else>
              <!-- 顶部：选择进行连锁操作的队伍（网格卡片式） -->
              <div
                class="p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col gap-3"
              >
                <div class="flex items-center justify-between">
                  <label class="text-xs font-bold text-slate-500 dark:text-slate-400"
                    >选择连锁操作的目标队伍：</label
                  >
                  <span
                    class="text-[10px] font-black text-[#45a6d5] px-2 py-0.5 bg-sky-50 dark:bg-sky-950/60 rounded-full border border-sky-200/60 dark:border-sky-800/60"
                  >
                    已选:
                    {{
                      gameData.teams.find(
                        (t) => t.id === teamChainOptions.selectedChainTeamId
                      )?.name || "未选择"
                    }}
                  </span>
                </div>

                <!-- 队伍网格列表 -->
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <div
                    v-for="team in gameData.teams"
                    :key="team.id"
                    @click="teamChainOptions.selectedChainTeamId = team.id"
                    class="group relative p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-1.5"
                    :class="
                      teamChainOptions.selectedChainTeamId === team.id
                        ? 'bg-sky-500/10 dark:bg-sky-500/20 border-[#45a6d5] text-[#45a6d5] shadow-sm shadow-sky-500/10'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-100/50 dark:hover:bg-slate-800'
                    "
                  >
                    <div
                      v-if="teamChainOptions?.selectedChainTeamId === team.id"
                      class="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#45a6d5] animate-pulse"
                    ></div>

                    <div class="text-xs font-black truncate pr-3">
                      {{ team.name }}
                    </div>

                    <div
                      class="flex items-center justify-between text-[10px] font-bold text-slate-400 dark:text-slate-500"
                    >
                      <span>队员</span>
                      <span
                        :class="
                          getCharactersByTeamId(team.id).length > 0
                            ? 'text-slate-600 dark:text-slate-300'
                            : 'text-slate-400'
                        "
                      >
                        {{ getCharactersByTeamId(team.id).length }} / 5
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 中间：连锁操作选项 -->
              <div class="space-y-4">
                <div class="space-y-2">
                  <label class="text-xs font-bold text-slate-500 dark:text-slate-400"
                    >选择连锁类型</label
                  >
                  <div class="grid gap-1.5" :class="chainDungeonTypeGridClass">
                    <button
                      type="button"
                      v-for="type in chainDungeonTypeOptions"
                      :key="type.key"
                      class="py-2 px-2 rounded-xl font-black text-[11px] transition-all border shadow-sm cursor-pointer truncate"
                      :class="
                        teamChainOptions.dungeonType === type.key
                          ? 'bg-[#45a6d5] text-white border-[#45a6d5] shadow-sky-500/20'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      "
                      @click="handleDungeonTypeChange(type.key)"
                    >
                      {{ type.label }}
                    </button>
                  </div>
                </div>

                <div
                  v-if="
                    ['expedition', 'surpass', 'sanctuary'].includes(
                      teamChainOptions.dungeonType
                    )
                  "
                  class="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800"
                >
                  <div class="space-y-1.5">
                    <div
                      class="text-[11px] font-bold text-slate-400 dark:text-slate-500"
                    >
                      选择目标副本
                    </div>
                    <select
                      v-model="teamChainOptions.selectedDungeonName"
                      @change="handleDungeonChange"
                      class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#45a6d5]"
                    >
                      <option value="" disabled>-- 请选择副本 --</option>
                      <option
                        v-for="dungeon in currentDungeonList"
                        :key="dungeon.name"
                        :value="dungeon.name"
                      >
                        [{{ dungeon.stars }}星] {{ dungeon.name }}
                      </option>
                    </select>
                  </div>

                  <div v-if="currentSelectedDungeon" class="space-y-1.5">
                    <div
                      class="text-[11px] font-bold text-slate-400 dark:text-slate-500"
                    >
                      选择难度 / 阶段
                    </div>
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <button
                        type="button"
                        v-for="diff in currentSelectedDungeon.difficulties"
                        :key="diff.mode"
                        @click="teamChainOptions.selectedDifficulty = diff.mode"
                        class="p-2 rounded-xl border text-left transition-all text-xs flex flex-col justify-between"
                        :class="
                          teamChainOptions.selectedDifficulty === diff.mode
                            ? 'bg-[#45a6d5]/10 border-[#45a6d5] text-[#45a6d5]'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                        "
                      >
                        <div class="font-black flex items-center justify-between">
                          <span>{{ diff.mode }}</span>
                          <span class="text-[10px] text-slate-400"
                            >奥德{{ diff.energy * 2 }}</span
                          >
                        </div>
                        <div
                          class="text-[10px] mt-1 font-bold text-amber-500 dark:text-amber-400"
                        >
                          吉纳: {{ diff.total }}
                        </div>
                      </button>
                    </div>
                  </div>
                </div>

                <div
                  v-if="teamChainOptions.dungeonType == 'nightmareCount'"
                  class="p-3 bg-slate-50 dark:bg-slate-800 rounded-2xl text-xs text-slate-500"
                >
                  清理噩梦相关配置项...
                </div>
                <div
                  v-if="teamChainOptions.dungeonType == 'battlefield'"
                  class="p-3 bg-slate-50 dark:bg-slate-800 rounded-2xl text-xs text-slate-500"
                >
                  清理战场相关配置项...
                </div>
              </div>

              <!-- 扣除次数设置 -->
              <div
                class="p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3"
              >
                <div class="flex items-center justify-between">
                  <span class="text-xs font-bold text-slate-700 dark:text-slate-300"
                    >每次连锁扣除次数：</span
                  >
                  <input
                    type="number"
                    v-model.number="chainDeductCount"
                    min="1"
                    max="10"
                    class="w-20 px-3 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-center text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div class="text-[11px] text-slate-400 leading-relaxed">
                  提示：执行连锁后，将对当前选中队伍中的所有成员统一应用该项任务的进度更新与次数扣除，操作默认角色全都是开通了会员！！！
                </div>
              </div>
            </template>
          </div>

          <!-- 2. 小队管理 Tab 面板 -->
          <div v-if="teamChainOptions.tab === 'team'" class="space-y-6">
            <!-- 新增小队输入区 -->
            <div
              class="flex items-center gap-3 p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-2xl"
            >
              <input
                v-model="newTeamName"
                type="text"
                placeholder="输入新队伍名称..."
                class="flex-1 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-sky-400"
                @keyup.enter="handleAddTeam"
              />
              <button
                type="button"
                @click="handleAddTeam"
                class="px-5 py-2 bg-sky-500 hover:bg-sky-600 text-white font-bold rounded-xl text-sm transition-all cursor-pointer shadow-sm"
              >
                新增小队
              </button>
            </div>

            <!-- 队伍列表提示文字 -->
            <div
              class="flex items-center justify-between text-xs font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-1"
            >
              <span>小队列表 ({{ gameData.teams.length }})</span>
              <span>💡 可点击上下按钮或修改序号排序，双击角色可划转小队</span>
            </div>

            <!-- 队伍及角色归属列表 -->
            <div class="space-y-4">
              <div
                v-for="(team, teamIndex) in gameData.teams"
                :key="team.id"
                class="p-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 space-y-3 shadow-xs transition-all hover:border-slate-300 dark:hover:border-slate-700"
              >
                <!-- 头部：上下排序按钮、序号输入框、名称、删除按钮 -->
                <div class="flex items-center justify-between gap-3">
                  <div class="flex items-center gap-2 flex-1">
                    <!-- 上下微调按钮组 -->
                    <div class="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700 shrink-0">
                      <button
                        type="button"
                        @click="moveTeamIndex(teamIndex, 'up')"
                        :disabled="teamIndex === 0"
                        class="w-6 h-6 flex items-center justify-center rounded text-xs font-bold text-slate-500 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                        title="上移"
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        @click="moveTeamIndex(teamIndex, 'down')"
                        :disabled="teamIndex === gameData.teams.length - 1"
                        class="w-6 h-6 flex items-center justify-center rounded text-xs font-bold text-slate-500 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                        title="下移"
                      >
                        ▼
                      </button>
                    </div>

                    <!-- 手动序号输入框 -->
                    <input
                      :value="teamIndex + 1"
                      @change="handleTeamIndexChange(teamIndex, $event.target.value)"
                      min="1"
                      :max="gameData.teams.length"
                      class="w-10 h-7 text-center rounded-lg bg-sky-50 dark:bg-sky-950/60 text-[#45a6d5] dark:text-sky-400 text-xs font-black border border-sky-100 dark:border-sky-900/80 outline-none focus:border-[#45a6d5] shrink-0"
                      title="修改数字可快速调整排位"
                    />

                    <!-- 小队名称编辑 -->
                    <input
                      v-model="team.name"
                      type="text"
                      class="font-bold text-slate-800 dark:text-slate-100 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-sky-500 focus:outline-none px-1 py-0.5 flex-1"
                    />
                  </div>

                  <button
                    type="button"
                    @click="handleDeleteTeam(team.id)"
                    class="text-xs text-rose-500 hover:text-rose-600 font-bold px-2 py-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                  >
                    删除队伍
                  </button>
                </div>

                <!-- 小队成员展示 -->
                <div class="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div class="flex items-center justify-between mb-2">
                    <span class="text-xs text-slate-400 font-medium">
                      小队成员 ({{ getCharactersByTeamId(team.id).length }}/5)：
                    </span>
                  </div>

                  <div class="flex flex-wrap gap-2 items-center">
                    <div
                      v-for="char in getCharactersByTeamId(team.id)"
                      :key="char.id || char.name"
                      @dblclick="handleSelectDBCharacter(char, team.id)"
                      class="px-3 py-2 rounded-2xl text-xs border bg-white dark:bg-slate-800/90 border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 flex items-center gap-3 shadow-xs hover:border-sky-400 dark:hover:border-sky-600 transition-all group cursor-pointer select-none"
                      title="双击将角色快速移至其他小队"
                    >
                      <div class="flex items-center gap-1.5">
                        <span
                          class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 dark:bg-slate-700/60 text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-slate-700 shrink-0"
                        >
                          {{ getGroupById(char.group)?.name || "无" }}
                          <template v-if="char.className">/{{ char.className }}</template>
                        </span>
                        <span
                          class="font-black text-xs text-slate-800 dark:text-slate-100 tracking-tight truncate"
                        >
                          {{ char.characterName || char.name }}
                        </span>
                      </div>

                      <button
                        type="button"
                        @click.stop="handleRemoveCharacterFromTeam(char, team.id)"
                        class="w-4 h-4 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-rose-500 dark:hover:bg-rose-600 transition-all cursor-pointer shrink-0"
                        title="移出小队"
                      >
                        ×
                      </button>
                    </div>

                    <button
                      v-if="getCharactersByTeamId(team.id).length < 5"
                      type="button"
                      @click="openCharacterSelector(team.id)"
                      class="px-3 py-1.5 rounded-xl text-xs font-bold border border-dashed border-slate-300 dark:border-slate-700 text-slate-400 hover:text-sky-500 hover:border-sky-400 dark:hover:border-sky-600 bg-slate-50/50 dark:bg-slate-800/40 flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <svg
                        class="w-3.5 h-3.5"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.5"
                        viewBox="0 0 24 24"
                      >
                        <path
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          d="M12 4.5v15m7.5-7.5h-15"
                        ></path>
                      </svg>
                      <span>添加角色</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 弹窗底部操作按钮 -->
        <div
          class="px-8 py-5 border-t border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-end gap-4 z-10"
        >
          <button
            type="button"
            v-if="teamChainOptions.tab === 'chain'"
            :disabled="!gameData.teams || gameData.teams.length === 0"
            @click="handleExecuteChain"
            class="px-6 py-3 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-black text-sm transition-all cursor-pointer shadow-sm active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-800"
          >
            执行连锁
          </button>
        </div>
      </div>
    </div>
  </Transition>
</Teleport>
    <!-- 内部嵌入的角色多选弹窗 (用于点击 + 号时选择角色) -->
    <Teleport to="body">
      <div
        v-if="characterSelectorModal.visible"
        class="fixed inset-0 z-[70] flex items-center justify-center p-4"
      >
        <div
          class="absolute inset-0 bg-slate-900/40 backdrop-blur-xs"
          @click="characterSelectorModal.visible = false"
        ></div>
        <div
          class="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4"
        >
          <div class="font-bold text-slate-800 dark:text-slate-100 text-base">
            选择要加入小层的角色
          </div>
          <div class="text-xs text-slate-400">
            最多可选择 5 个角色（当前已选：{{
              getCharactersByTeamId(characterSelectorModal.teamId).length
            }}/5）
          </div>

          <!-- 候选角色列表（多选勾选） -->
          <div class="max-h-60 overflow-y-auto space-y-2 pr-1">
            <div
              v-for="char in gameData.characters || []"
              :key="char.id || char.name"
              @click="handleToggleCharacterTeam(char, characterSelectorModal.teamId)"
              class="p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all"
              :class="[
                (
                  Array.isArray(char.teamId)
                    ? char.teamId.includes(characterSelectorModal.teamId)
                    : char.teamId === characterSelectorModal.teamId
                )
                  ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-800 text-sky-700 dark:text-sky-300'
                  : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300',
              ]"
            >
              <div class="flex items-center gap-2">
                <!-- 职业/组别标签 -->
                <span
                  class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-slate-700/60 shrink-0"
                >
                  {{ getGroupById(char.group)?.name || "无组别" }}
                  <template v-if="char.className"> / {{ char.className }}</template>
                </span>

                <!-- 角色名称 -->
                <span
                  class="font-black text-xs text-slate-800 dark:text-slate-100 tracking-tight truncate"
                >
                  {{ char.characterName }}
                </span>
              </div>
              <span class="text-xs font-bold">
                {{
                  (
                    Array.isArray(char.teamId)
                      ? char.teamId.includes(characterSelectorModal.teamId)
                      : char.teamId === characterSelectorModal.teamId
                  )
                    ? "✓ 已选"
                    : "+ 选择"
                }}
              </span>
            </div>
          </div>

          <div class="flex justify-end pt-2">
            <button
              type="button"
              @click="characterSelectorModal.visible = false"
              class="px-5 py-2 bg-sky-500 text-white font-bold rounded-xl text-xs shadow-sm hover:bg-sky-600 cursor-pointer"
            >
              完成
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
