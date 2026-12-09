<script setup>
import { computed, watch, defineExpose } from "vue";
import { formatCombatPower } from "~/utils/formatCombatPower";
import CharacterCard from "./CharacterCard.vue";
import cloneDeep from "lodash/cloneDeep";
import { useGameStore } from "@/stores/useGameStore";
import { defGameData } from "../config/userAdmin.js";
const gameStore = useGameStore();
import {
  dungeonDecayRules,
  parseLogTimestamp,
  getKinahOdSate,
  getDungeonListByRegion,
} from "../config/userAdmin.js";
import { getCharRegion } from "~/utils/serverRegion";
// 游玩补充验证规则配置数组
const supplementValidationRules = [
  //  奥德能量 (energy)
  {
    field: "energy",
    label: "基础奥德能量",
    validate: (form) => {
      const val = Number(form.energy) || 0;
      const maxLimit = getCharGroup.value.premiumMember ? 840 : 560;
      return val <= maxLimit;
    },
    message: () => "特级会员状态下能量上限为840，未开通上限为560，当前值超出限制",
  },
  //  存储奥德能量 (storedEnergy)
  {
    field: "storedEnergy",
    label: "补充奥德能量",
    validate: (form) => {
      return (form?.storedEnergy || 0) <= 2000;
    },
    message: () => "补充奥德能量不能超过2000",
  },
  //  存储成长副本次数 (storedDailyRuns) - 组内共享校验
  {
    field: "storedDailyRuns",
    label: "存储成长副本次数",
    validate: (form, context = {}) => {
      const currentGroupId = form?.group;
      const allCharacters = context.allCharacters || [];
      const currentFormId = form?.id;

      // 计算同组其他角色的总和
      const otherGroupSum = allCharacters
        .filter((char) => char.group === currentGroupId && char.id !== currentFormId)
        .reduce((sum, char) => sum + (Number(char?.storedDailyRuns) || 0), 0);

      // 同组总和 + 当前表单填写的值
      const total = otherGroupSum + (Number(form?.storedDailyRuns) || 0);

      return total <= 30;
    },
    message: () => "同组账号下存储成长副本次数总和不能超过30次",
  },
  // 古树庆典小游戏存储补充次数校验（组内共享上限 30）
  {
    field: "storedMinigameCount",
    label: "古树庆典存储补充次数",
    validate: (form, context = {}) => {
      const currentGroupId = form?.group;
      const allCharacters = context.allCharacters || [];
      const currentFormId = form?.characterId || form?.id;

      // 计算同组其他角色的存储补充次数总和
      const otherGroupSum = allCharacters
        .filter(
          (char) =>
            char.group === currentGroupId &&
            (char.characterId || char.id) !== currentFormId
        )
        .reduce((sum, char) => sum + (Number(char?.storedMinigameCount) || 0), 0);

      // 同组总和 + 当前表单填写的值
      const total = otherGroupSum + (Number(form?.storedMinigameCount) || 0);

      return total <= 30;
    },
    message: () => "同组账号下古树庆典存储补充次数总和不能超过30次",
  },
  // 次元袭击存储补充次数校验（组内共享上限 30）
  {
    field: "storedDimensionalCount",
    label: "次元袭击存储补充次数",
    validate: (form, context = {}) => {
      const currentGroupId = form?.group;
      const allCharacters = context.allCharacters || [];
      const currentFormId = form?.characterId || form?.id;

      // 计算同组其他角色的存储补充次数总和
      const otherGroupSum = allCharacters
        .filter(
          (char) =>
            char.group === currentGroupId &&
            (char.characterId || char.id) !== currentFormId
        )
        .reduce((sum, char) => sum + (Number(char?.storedDimensionalCount) || 0), 0);

      // 同组总和 + 当前表单填写的值
      const total = otherGroupSum + (Number(form?.storedDimensionalCount) || 0);

      return total <= 30;
    },
    message: () => "同组账号下次元袭击存储补充次数总和不能超过30次",
  },
  // 存储噩梦次数 (storedNightmareCount)
  {
    field: "storedNightmareCount",
    label: "存储噩梦次数",
    validate: (form) => (Number(form.storedNightmareCount) || 0) <= 30,
    message: () => "存储噩梦次数不能超过30次",
  },
  {
    field: "storedAwakening",
    label: "存储觉醒战次数",
    // 觉醒战为服务器共享（组内共用）：组内已有存储 + 当前表单输入 不能超过 30
    validate: () => totalStoredAwakeningRuns.value <= 30,
    message: () => "同组账号下觉醒战存储补充次数总和不能超过30次",
  },
  // // 6. 存储成长副本次数 (storedDailyRuns)
  // {
  //   field: "storedDailyRuns",
  //   label: "存储成长副本次数",
  //   validate: (form) => (Number(form.storedDailyRuns) || 0) <= 30,
  //   message: () => "存储成长副本次数不能超过30次",
  // },
  // // 7. 圣域副本 s1
  // {
  //   field: "sanctuary.s1", // 对应表单中的嵌套路径
  //   label: "圣域副本 s1",
  //   validate: (form) => {
  //     const s1 = form.sanctuary?.s1 ?? 0;
  //     return Number(s1) <= 1;
  //   },
  //   message: () => "圣域 s1 次数不能超过1次",
  // },
  // // 8. 圣域副本 s2
  // {
  //   field: "sanctuary.s2",
  //   label: "圣域副本 s2",
  //   validate: (form) => {
  //     const s2 = form.sanctuary?.s2 ?? 0;
  //     return Number(s2) <= 1;
  //   },
  //   message: () => "圣域 s2 次数不能超过1次",
  // },
  // // 9. 圣域副本 s3
  // {
  //   field: "sanctuary.s3",
  //   label: "圣域副本 s3",
  //   validate: (form) => {
  //     const s3 = form.sanctuary?.s3 ?? 0;
  //     return Number(s3) <= 1;
  //   },
  //   message: () => "圣域 s3 次数不能超过1次",
  // },
];
// 日周消耗验证规则配置数组
const weeklyDailyValidationRules = [
  // //  存储奥德能量 (storedEnergy)
  // {
  //   field: "storedEnergy",
  //   label: "补充奥德能量",
  //   validate: (form) => (Number(form?.storedEnergy) || 0) <= 2000,
  //   message: () => "补充奥德能量不能超过2000",
  // },
  // //  存储成长副本次数 (storedDailyRuns) - 组内共享校验
  // {
  //   field: "storedDailyRuns",
  //   label: "存储成长副本次数",
  //   validate: (form, context = {}) => {
  //     const currentGroupId = form?.group;
  //     const allCharacters = context.allCharacters || [];
  //     const currentFormId = form?.id;

  //     // 计算同组其他角色的总和
  //     const otherGroupSum = allCharacters
  //       .filter((char) => char.group === currentGroupId && char.id !== currentFormId)
  //       .reduce((sum, char) => sum + (Number(char?.storedDailyRuns) || 0), 0);

  //     // 同组总和 + 当前表单填写的值
  //     const total = otherGroupSum + (Number(form?.storedDailyRuns) || 0);

  //     return total <= 30;
  //   },
  //   message: () => "同组账号下存储成长副本次数总和不能超过30次",
  // },
  // // 古树庆典小游戏存储补充次数校验（组内共享上限 30）
  // {
  //   field: "storedMinigameCount",
  //   label: "古树庆典存储补充次数",
  //   validate: (form, context = {}) => {
  //     const currentGroupId = form?.group;
  //     const allCharacters = context.allCharacters || [];
  //     const currentFormId = form?.characterId || form?.id;

  //     // 计算同组其他角色的存储补充次数总和
  //     const otherGroupSum = allCharacters
  //       .filter(
  //         (char) =>
  //           char.group === currentGroupId &&
  //           (char.characterId || char.id) !== currentFormId
  //       )
  //       .reduce((sum, char) => sum + (Number(char?.storedMinigameCount) || 0), 0);

  //     // 同组总和 + 当前表单填写的值
  //     const total = otherGroupSum + (Number(form?.storedMinigameCount) || 0);

  //     return total <= 30;
  //   },
  //   message: () => "同组账号下古树庆典存储补充次数总和不能超过30次",
  // },
  // // 次元袭击存储补充次数校验（组内共享上限 30）
  // {
  //   field: "storedDimensionalCount",
  //   label: "次元袭击存储补充次数",
  //   validate: (form, context = {}) => {
  //     const currentGroupId = form?.group;
  //     const allCharacters = context.allCharacters || [];
  //     const currentFormId = form?.characterId || form?.id;

  //     // 计算同组其他角色的存储补充次数总和
  //     const otherGroupSum = allCharacters
  //       .filter(
  //         (char) =>
  //           char.group === currentGroupId &&
  //           (char.characterId || char.id) !== currentFormId
  //       )
  //       .reduce((sum, char) => sum + (Number(char?.storedDimensionalCount) || 0), 0);

  //     // 同组总和 + 当前表单填写的值
  //     const total = otherGroupSum + (Number(form?.storedDimensionalCount) || 0);

  //     return total <= 30;
  //   },
  //   message: () => "同组账号下次元袭击存储补充次数总和不能超过30次",
  // },
  // 噩梦消耗次数 (nightmareCount)
  {
    field: "nightmareCount",
    label: "噩梦消耗次数",
    validate: (form) => {
      return (form?.nightmareCount || 0) < nightmareCountSum.value;
    },
    message: (form) => {
      return `噩梦消耗次数不能超过${nightmareCountSum.value}次`;
    },
  },
  {
    field: "awakening",
    label: "觉醒战消耗次数",
    validate: (form) => {
      return (form?.awakening || 0) < awakeningCountSum.value;
    },
    message: (form) => {
      return `觉醒战消耗次数不能超过${awakeningCountSum.value}次`;
    },
  },
  {
    field: "battlefield",
    label: "战场消耗次数",
    validate: (form) => {
      return (form?.battlefield || 0) < 3;
    },
    message: (form) => {
      return `战场消耗次数不能超过3次`;
    },
  },
  // 成长副本消耗次数 (dailyRuns)
  {
    field: "dailyRuns",
    label: "成长副本消耗次数",
    validate: (form) => {
      return (form?.dailyRuns || 0) < totalGroupStoredDailyRuns.value;
    },
    message: (form) => {
      return `成长副本消耗次数不能超过${
        getCharGroup.value?.storedDailyRuns + getCharGroup.value?.dailyRuns
      }次`;
    },
  },
  // 古树庆典小游戏消耗次数 (minigameCount)
  {
    field: "minigameCount",
    label: "古树庆典小游戏消耗次数",
    validate: (form) => {
      return (form?.minigameCount || 0) < totalGroupStoredMinigameCount.value;
    },
    message: (form) => {
      return `古树庆典小游戏消耗次数不能超过${
        getCharGroup.value?.storedMinigameCount + getCharGroup.value?.minigameCount
      }次`;
    },
  },
  // 次元袭击消耗次数 (dimensionalCount)
  {
    field: "dimensionalCount",
    label: "次元袭击消耗次数",
    validate: (form) => {
      return (form?.dimensionalCount || 0) < totalGroupStoredDimensionalCount.value;
    },
    message: (form) => {
      return `次元袭击消耗次数不能超过${
        getCharGroup.value?.storedDimensionalCount + getCharGroup.value?.dimensionalCount
      }次`;
    },
  },
  // {
  //   field: "storedAwakening",
  //   label: "存储觉醒战次数",
  //   validate: (form) => (Number(form.storedAwakening) || 0) <= 30,
  //   message: () => "存储噩梦次数不能超过30次",
  // },
];
// 游玩补充 表单内的控制 默认值
const defaultSupplementFormValues = {
  energy: 0, //奥德能量 需要修改时间
  storedEnergy: 0, //当前修改后补充奥德能量 需要修改时间
  bigOdCount: 0, //大奥德数量
  smallOdCount: 0, //小奥德数量
  // 成长副本补充
  storedDailyRuns: 0,
  //噩梦补充
  storedNightmareCount: 0,
  //觉醒战补充
  storedAwakening: 0,
  // 古树庆典小游戏补充次数
  storedMinigameCount: 0,
  //次元袭击补充次数
  storedDimensionalCount: 0,
};
//赋值周兑换
const limitRules = [
  // 账号与微风商店兑换项
  { valueKey: "breezeAccountOd", flagKey: "isBreezeAccountOd", max: 16 },
  { valueKey: "materialAccountOd", flagKey: "isMaterialAccountOd", max: 16 },
  { valueKey: "breezeReviveStone", flagKey: "isBreezeReviveStone", max: 7 },
  { valueKey: "breezeRiftTicket", flagKey: "isBreezeRiftTicket", max: 21 },
  { valueKey: "breezeDailyTicket", flagKey: "isBreezeDailyTicket", max: 21 },
  {
    valueKey: "breezeNightmareTicket",
    flagKey: "isBreezeNightmareTicket",
    max: 14,
  },

  // 下层深渊指令书（上限各 5）
  { valueKey: "lowerAbyssNormal", flagKey: "isLowerAbyss", max: 5 },
  { valueKey: "lowerAbyssSkilled", flagKey: "isLowerAbyss", max: 5 },
  { valueKey: "lowerAbyssElite", flagKey: "isLowerAbyss", max: 5 },
  { valueKey: "lowerAbyssSpecial", flagKey: "isLowerAbyss", max: 5 },

  // 中层深渊指令书（上限各 5）
  { valueKey: "midAbyssSkilled", flagKey: "isMidAbyss", max: 5 },
  { valueKey: "midAbyssSpecial", flagKey: "isMidAbyss", max: 5 },

  // 地区指令书（上限各 12）
  { valueKey: "regionACount", flagKey: "isRegionACount", max: 12 },
  { valueKey: "regionBCount", flagKey: "isRegionBCount", max: 12 },
];
const validationRules = computed(() => {
  if (activeTab.value == "supplement") {
    return supplementValidationRules;
  }
  if (activeTab.value == "weeklydaily") {
    return weeklyDailyValidationRules;
  }

  return [];
});
// 日周任务 表单内的控制 默认值
const defaultWeeklydailyFormValues = {
  // 成长副本消耗
  dailyRuns: 0,
  //噩梦消耗
  nightmareCount: 0,
  //觉醒战消耗
  awakening: 0,
  // 古树庆典小游戏消耗次数
  minigameCount: 0,
  //次元袭击消耗次数
  dimensionalCount: 0,
  //战场消耗次数
  battlefield: 0,
};
// 周兑换 表单内的控制 默认值
const defaultExchangeFormValues = {
  // 角色
  /** 本周是否已购买商店周奥德能量（布尔值） */
  isBreezeCharOd: false,
  breezeCharOd: 0,
  breezeCharOdDate: "",

  /** 是否已购买物质变换角色奥德能量 */
  isMaterialCharOd: false,
  materialCharOd: 0,
  materialCharOdDate: "",

  // 物质变换账号奥德能量
  isBreezeAccountOd: false, // 是否已购买物质变换账号奥德能量（布尔值）
  breezeAccountOd: 0, // 物质变换账号奥德能量当前数量
  breezeAccountOdDate: "", // 物质变换账号奥德能量购买/重置日期

  //微风商店上限兑换管理
  isMaterialAccountOd: false, // 本周是否已购买商店周奥德能量（布尔值）
  materialAccountOd: 0, // 商店周奥德能量当前数量
  materialAccountOdDate: "", // 商店周奥德能量购买/重置日期

  isBreezeReviveStone: false, // 本周是否已购买商店周复活石（布尔值）
  breezeReviveStone: 0, // 商店周复活石当前数量
  breezeReviveStoneDate: "", // 商店周复活石购买/重置日期

  isBreezeRiftTicket: false, // 本周是否已购买商店周未知缝隙卷（布尔值）
  breezeRiftTicket: 0, // 商店周未知缝隙卷当前数量
  breezeRiftTicketDate: "", // 商店周未知缝隙卷购买/重置日期

  isBreezeDailyTicket: false, // 本周是否已购买商店周完成卷(每日)（布尔值）
  breezeDailyTicket: 0, // 商店周完成卷(每日)当前数量
  breezeDailyTicketDate: "", // 商店周完成卷(每日)购买/重置日期

  isBreezeNightmareTicket: false, // 本周是否已购买商店周完成卷(噩梦)（布尔值）
  breezeNightmareTicket: 0, // 商店周完成卷(噩梦)当前数量
  breezeNightmareTicketDate: "", // 商店周完成卷(噩梦)购买/重置日期

  // 深渊指令书管理（下层 & 中层，上限各 5）
  lowerAbyssNormal: 0, // 下层深渊指令书 - 普通数量
  lowerAbyssSkilled: 0, // 下层深渊指令书 - 熟练数量
  lowerAbyssElite: 0, // 下层深渊指令书 - 精锐数量
  lowerAbyssSpecial: 0, // 下层深渊指令书 - 特命数量

  midAbyssSkilled: 0, // 中层深渊指令书 - 熟练数量
  midAbyssSpecial: 0, // 中层深渊指令书 - 特命数量

  // 地区指令书管理（上限各 12）
  regionACount: 0, // 地区A指令书当前数量
  regionBCount: 0, // 地区B指令书当前数量
};

//默认验证规则放回返
const defaultValidationResult = {
  isValid: true, //是否符合要求
  invalidFields: [], //不符合要求的字段名集合（如 'energy', 'sanctuary.s1'）
  errors: {}, //具体的错误信息键值对
};

//验证规则放回返
const validationResult = ref(cloneDeep(defaultValidationResult));

const props = defineProps({
  activeTabGroup: {
    type: [String, Number],
    required: true,
  },
  gameData: {
    type: Object,
    required: true,
  },
  gameDataOptions: {
    type: Object,
    required: true,
  },
  cardConfig: {
    type: Object,
    required: true,
  },
});

// 是否开启特殊入口的独立聚焦展示
const isFocusedHighlightOpen = ref(false);
const focusedHighlightOption = ref({});

const emit = defineEmits([
  "update-character",
  "delete-character",
  "toggle-lock",
  "toggle-refresh",
  "sign-in-click",
  "toggle-task",
  "play-consumption",
  "open-edit",
  "update-groups",
  "task-click",
]);

const { $confirm, $alert, $toast } = useNuxtApp();

const gameData = computed({
  get: () => gameStore?.gameData || defGameData,
  set: (val) =>
    gameStore.setGameData(
      val,
      "gameData=1111==piain中setGameData保存游戏 JSON 数据到本地"
    ),
});

// 根据 activeTabGroup 过滤当前展示的角色列表，并自动应用 sort 排序及主角色置顶
const filteredCharacters = computed(() => {
  const characters = gameData.value?.characters || [];
  const groups = gameData.value?.groups || [];
  const tab = props.activeTabGroup;

  let result = [];

  if (tab === "all") {
    result = characters;
  } else if (tab === "default") {
    result = characters.filter((c) => !c.group || !groups.some((g) => g.id === c.group));
  } else {
    result = characters.filter((c) => Number(c.group) === Number(tab));
  }

  // 🎯 在过滤后的结果上统一进行排序
  let filteredResult = [...result].sort((a, b) => {
    // 优先级 1：主角色永远排在最前面
    const aIsPrimary = a.primaryAccount ? 1 : 0;
    const bIsPrimary = b.primaryAccount ? 1 : 0;
    if (aIsPrimary !== bIsPrimary) {
      return bIsPrimary - aIsPrimary;
    }

    // 优先级 2：按照各自的 sort 字段升序排列
    return (a.sort ?? 0) - (b.sort ?? 0);
  });
  console.log(
    `🔍 [GroupCharacterPanel:505] %c filteredResult===分组后的数据: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    filteredResult
  );
  return filteredResult;
});
// 获取当前 Tab 的标题名称
const currentTabTitle = computed(() => {
  const tab = props.activeTabGroup;
  if (tab === "all") return "全部角色";
  if (tab === "default") return "默认分组";
  const found = gameData.value?.groups?.find((g) => Number(g.id) === Number(tab));
  return found ? found.name : "未知分组";
});

// 根据分组 ID 获取分组名称
const getGroup = (groupId) => {
  if (!groupId) return {};
  const found = gameData.value?.groups?.find((g) => Number(g.id) === Number(groupId));
  return found ? found : {};
};
/**
 * 校验角色表单数据
 * @param {Object} formData 当前表单对象 (如 newCharForm)
 * @returns {Object} { isValid: boolean, invalidFields: string[], errors: Object }
 */
const validateCharacterForm = (formData, context = {}, doc = "") => {
  console.log(
    `🔍 [GroupCharacterPanel:874] %c 验证validateCharacterForm触发来源doc: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    doc
  );

  const invalidFields = []; // 不符合要求的字段名集合
  const errors = {}; // 具体的错误信息键值对

  validationRules?.value?.forEach((rule) => {
    try {
      // 💡 关键修改：把 context（包含 allCharacters 等数据）传给 rule.validate
      const passes = rule.validate(formData, context);
      if (!passes) {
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
// 事件抛出与处理
const handleTextChange = (char, field, value) => {
  const updatedChar = { ...char, [field]: value };
  emit("update-character", updatedChar);
};
const handleDelete = async (char) => {
  if (char.locked) return;
  try {
    const confirmed = await $confirm?.("确定要删除该角色吗？删除后不可恢复", "提示", {
      confirmButtonText: "确定",
      cancelButtonText: "取消",
      type: "warning",
    });
    if (!confirmed) return;

    emit("delete-character", char);
  } catch {
    // 取消删除
  }
};

const handleToggleTask = (char, field) => {
  const updatedChar = { ...char, [field]: !char[field] };
  emit("update-character", updatedChar);
};
const handleTaskClick = async (char, field, tab, clickType) => {
  console.log(
    `🔍 [GroupCharacterPanel:713] %c handleTaskClickk--char: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    char
  );
  console.log(
    `🔍 [GroupCharacterPanel:713] %c handleTaskClickk--field: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    field
  );
  console.log(
    `🔍 [GroupCharacterPanel:713] %c handleTaskClickk--tab: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    tab
  );
  console.log(
    `🔍 [GroupCharacterPanel:713] %c handleTaskClickk--clickType: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    clickType
  );

  switch (tab) {
    case "isCloister": //深渊回廊状态切换
      // if (char?.isCloister) return;
      const updatedCharacter = {
        ...cloneDeep(char),
      };

      updatedCharacter.isCloister = !updatedCharacter?.isCloister;
      updatedCharacter.cloisterUpdateTime = Date.now();
      // 触发父组件更新事件
      emit("update-character", updatedCharacter);
      break;
    case "isTrial": {
      //试炼状态切换
      // if (char?.isTrial) return;
      const updatedCharacter = {
        ...cloneDeep(char),
      };

      updatedCharacter.isTrial = !updatedCharacter?.isTrial;
      updatedCharacter.trialUpdateTime = Date.now();
      // 触发父组件更新事件
      emit("update-character", updatedCharacter);
      break;
    }
    case "weeklydaily": {
      const taskCardConfigs = {
        dailyRuns: {
          key: "dailyRuns",
          title: "成长副本消耗",
          color: "amber",
          // 渲染时判断是否有可用的前置条件
          hasAvailable: () =>
            (getCharGroup.value?.dailyRuns || 0) +
              (getCharGroup.value?.storedDailyRuns || 0) >
            0,
          // 剩余可消耗文案或数值计算
          getRemaining: () => totalsRemainingDailyRunsCountRuns.value || 0,
          remainingLabel: "共享可消耗",
          // 底部快捷按钮配置
          quickActions: [
            {
              label: "清空",
              type: "clear",
              action: (formValues) => (formValues.dailyRuns = 0),
            },
            {
              label: "全部",
              type: "fill-all",
              action: (formValues, extra) =>
                (formValues.dailyRuns = totalsRemainingDailyRunsCountRuns.value || 0),
            },
          ],
        },
        minigameCount: {
          key: "minigameCount",
          title: "古树庆典小游戏消耗",
          color: "amber",
          // 渲染时判断是否有可用的前置条件
          hasAvailable: () =>
            (getCharGroup.value?.minigameCount || 0) +
              (getCharGroup.value?.storedMinigameCount || 0) >
            0,
          // 剩余可消耗文案或数值计算
          getRemaining: () => totalsRemainingMinigameCountRuns.value || 0,
          remainingLabel: "共享可消耗",
          // 底部快捷按钮配置
          quickActions: [
            {
              label: "清空",
              type: "clear",
              action: (formValues) => (formValues.minigameCount = 0),
            },
            {
              label: "全部",
              type: "fill-all",
              action: (formValues, extra) =>
                (formValues.minigameCount = totalsRemainingMinigameCountRuns.value || 0),
            },
          ],
        },
        dimensionalCount: {
          key: "dimensionalCount",
          title: "次元袭击消耗",
          color: "amber",
          // 渲染时判断是否有可用的前置条件
          hasAvailable: () =>
            (getCharGroup.value?.dimensionalCount || 0) +
              (getCharGroup.value?.storedDimensionalCount || 0) >
            0,
          // 剩余可消耗文案或数值计算
          getRemaining: () => totalsRemainingDimensionalCountRuns.value || 0,
          remainingLabel: "共享可消耗",
          // 底部快捷按钮配置
          quickActions: [
            {
              label: "清空",
              type: "clear",
              action: (formValues) => (formValues.dimensionalCount = 0),
            },
            {
              label: "全部",
              type: "fill-all",
              action: (formValues, extra) =>
                (formValues.dimensionalCount =
                  totalsRemainingDimensionalCountRuns.value || 0),
            },
          ],
        },
        awakening: {
          key: "awakening",
          title: "觉醒战消耗（服务器共享）",
          color: "purple",
          hasAvailable: () =>
            (Number(getCharGroup.value?.awakening) || 0) +
              (Number(getCharGroup.value?.storedAwakening) || 0) >
            0,
          getRemaining: () => totalsRemainingAwakeningCountRuns.value || 0,
          remainingLabel: "剩余可消耗",
          quickActions: [
            {
              label: "+ 增加 2 次",
              type: "add-2",
              action: (formValues) => (formValues.awakening += 2),
            },
            {
              label: "全部",
              type: "fill-all",
              action: (formValues, extra) =>
                (formValues.awakening = extra.totalsRemainingAwakeningCountRuns || 0),
            },
          ],
        },
        battlefield: {
          key: "battlefield",
          title: "战场消耗",
          color: "purple",
          hasAvailable: () => (gameplayCharForm.value?.battlefield || 0) > 0,
          getRemaining: () =>
            (gameplayCharForm.value?.battlefield || 0) -
            (weeklydailyFormValues.battlefield || 0),
          remainingLabel: "剩余可消耗",
          quickActions: [
            {
              label: "+ 增加 2 次",
              type: "add-2",
              action: (formValues) => (formValues.battlefield += 2),
            },
            {
              label: "全部",
              type: "fill-all",
              action: (formValues, extra) =>
                (formValues.battlefield = extra.gameplayCharForm.battlefield || 0),
            },
          ],
        },
        nightmareCount: {
          key: "nightmareCount",
          title: "噩梦消耗",
          color: "purple",
          hasAvailable: () =>
            (gameplayCharForm.value?.nightmareCount || 0) +
              (gameplayCharForm.value?.storedNightmareCount || 0) >
            0,
          getRemaining: () => totalsRemainingNightmareCountRuns.value || 0,
          remainingLabel: "剩余可消耗",
          quickActions: [
            {
              label: "清空",
              type: "clear",
              action: (formValues) => (formValues.nightmareCount = 0),
            },
            {
              label: "全部",
              type: "fill-all",
              action: (formValues, extra) =>
                (formValues.nightmareCount =
                  extra.totalsRemainingNightmareCountRuns || 0),
            },
          ],
        },
      };

      isFocusedHighlightOpen.value = true;
      focusedHighlightOption.value = {
        ...taskCardConfigs[field],
      };
    }
    case "exchange":
      if (clickType == "dbclick") {
        //发送给父组件
        emit("task-click", char, "globalDbClick", field, "dbclick");
      } else {
        //tab
        handleClickGameplay(char, tab);
        nextTick(() => {
          scrollToSection(field);
        });
      }
      break;
    case "sanctuary": //消耗奥德跳转到圣域
      if (clickType == "dbclick") {
        //发送给父组件
        emit("task-click", char, "globalDbClick", "sanctuary", "dbclick");
      } else if (props.cardConfig?.sanctuaryQuickComplete) {
        // 圣域快捷完成：单击直接完成 1 次（内部有二次确认）
        await handleQuickCompleteSanctuary(char, field);
      } else {
        await handleClickGameplay(char, "consume");
        // 国际服（Steam）没有圣域副本，直接回退到该区域第一个可用的大类
        if (!getDungeonListByRegion(getCharRegion(char), "sanctuary").length) {
          handleSelectDungeonType("expedition");
          break;
        }
        consumeForm.value.dungeonType = "sanctuary";
        consumeForm.value.calcInput = 1;

        let sanctuaryMenu = {
          s1: 0,
          s2: 1,
          s3: 2,
          s4: 3,
        };
        consumeForm.value.selectedDungeonIndex = sanctuaryMenu[field];

        consumeForm.value.activeCalcTab = "runs";
      }

      break;
    case "consumExpedition": //消耗奥德跳转到远征
    case "consumSurpass": //消耗奥德跳转到超越
      await handleClickGameplay(char, "consume");
      await handleSelectDungeonType(field);

      break;

    case "globalSimpleEnergy": //通用弹框奥德修改
    case "globalModifyCharacter": //通用弹框角色信息修改
    case "globalSanctuary": //通用弹框圣域相关处理修改--双击触发
    case "globalKinaGain": //通用弹框角色吉纳点击修改
    case "globalVip": //修改会员
      //发送给父组件
      emit("task-click", char, tab, field);
      break;
    case "globalStorehouseMaterialCharOd": //角色卡片点击仓库奥德
      console.log(
        `🔍 [GroupCharacterPanel:724] %c 点击仓库奥德触发 char: `,
        "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
        char
      );
      //发送给父组件
      emit("task-click", char, "globalStorehouseMaterialCharOd", field);
      break;
    case "exchangeCharOD": //角色卡片点击奥德快捷核销
      if (props.cardConfig == "simple") {
        //单击直接修改
        let updatedChar = cloneDeep(char);
        // 定义各任务类型的满额上限
        const limits = {
          materialCharOd: 4, // 物质转换奥德
          breezeCharOd: 4, // 商店奥德
        };

        const maxVal = limits[field] || 0;
        const currentVal = updatedChar[field] || 0;

        // 判断当前是否已达标（如果当前值小于上限，则视为未完成，点击后填满；反之清空）
        const isCompleted = currentVal >= maxVal;

        switch (field) {
          case "breezeCharOd":
            updatedChar.breezeCharOd = isCompleted ? 0 : 4;
            updatedChar.isBreezeCharOd = !isCompleted;
            break;
          case "materialCharOd":
            updatedChar.materialCharOd = isCompleted ? 0 : 4;
            updatedChar.isMaterialCharOd = !isCompleted;
            break;

          default:
            console.warn(`未知类型: ${field}`);
            return;
        }

        emit("update-character", updatedChar);
      } else {
        //发送给父组件
        emit("task-click", char, "globalExchangeCharOD", field);
      }

    default:
      break;
  }
};

//========================游玩消耗/补充弹框开始========================
// 打开游玩消耗/补充，弹框
const openGameplay = ref(false);
const gameplayCharForm = ref(null); //当前点击游玩消耗/补充的角色
// 定义弹窗内部的 Tab 状态
// 'consume' -> 消耗奥德分组
// 'supplement' -> 补充内容分组
const activeTab = ref("consume");

const saving = ref(false);

// 点击游玩消耗触发
const handleClickGameplay = (char, tab, gGroup) => {
  if (tab) {
    activeTab.value = tab;
  }

  console.log(
    `🔍 [GroupCharacterPanel:724] %c 点击游玩消耗触发 char: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    char
  );
  console.log(
    `🔍 [GroupCharacterPanel:1012] %c activeTab: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    activeTab.value
  );
  console.log(
    `🔍 [GroupCharacterPanel:724] %c 点击游玩消耗触发 gameData: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    gameData.value
  );
  console.log(
    `🔍 [GroupCharacterPanel:724] %c 点击游玩消耗触发 getCharGroup11111: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    getCharGroup.value
  );

  gameplayCharForm.value = cloneDeep(char);
  openGameplay.value = true;
  //清空重置默认字段
  //补充奥德
  supplementFormValues.value = cloneDeep(defaultSupplementFormValues);

  validationResult.value = cloneDeep(defaultValidationResult);

  nextTick(() => {
    if (activeTab.value === "exchange") {
      console.log(
        `🔍 [GroupCharacterPanel:724] %c 点击游玩消耗触发 getCharGroup22222: `,
        "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
        getCharGroup.value
      );
      exchangeFormValues.value = cloneDeep(defaultExchangeFormValues);
      if (
        gameplayCharForm.value?.breezeCharOd &&
        gameplayCharForm.value?.breezeCharOd > 0
      ) {
        exchangeFormValues.value.breezeCharOd = gameplayCharForm.value?.breezeCharOd;
        if (exchangeFormValues.value.breezeCharOd >= 4) {
          exchangeFormValues.value.breezeCharOd = 4;
          exchangeFormValues.value.isBreezeCharOd = true;
        }
      }
      if (
        gameplayCharForm.value?.materialCharOd &&
        gameplayCharForm.value?.materialCharOd > 0
      ) {
        exchangeFormValues.value.materialCharOd = gameplayCharForm.value?.materialCharOd;
        if (exchangeFormValues.value.materialCharOd >= 4) {
          exchangeFormValues.value.materialCharOd = 4;
          exchangeFormValues.value.isMaterialCharOd = true;
        }
      }
      limitRules.forEach((rule) => {
        const incomingVal = getCharGroup.value?.[rule.valueKey];

        if (incomingVal && incomingVal > 0) {
          // 累加当前值
          exchangeFormValues.value[rule.valueKey] =
            (exchangeFormValues.value[rule.valueKey] || 0) + incomingVal;

          // 触顶校验与状态联动
          if (exchangeFormValues.value[rule.valueKey] >= rule.max) {
            exchangeFormValues.value[rule.valueKey] = rule.max;
            exchangeFormValues.value[rule.flagKey] = true;
          }
        }
      });
    } else {
      exchangeFormValues.value = cloneDeep(defaultExchangeFormValues);
    }

    console.log(
      `🔍 [GroupCharacterPanel:1110] %c exchangeFormValues: `,
      "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
      exchangeFormValues.value
    );
  });
};
// 关闭游玩消耗/补充弹框
const handleCloseGameplay = () => {
  weeklydailyFormValues.value = cloneDeep(defaultWeeklydailyFormValues);
  supplementFormValues.value = cloneDeep(defaultSupplementFormValues);
  validationResult.value = cloneDeep(defaultValidationResult);
  exchangeFormValues.value = cloneDeep(defaultExchangeFormValues);
  openGameplay.value = false;
};
// 奥德能量上限计算（高级会员840，普通560）
const energyLimit = computed(() => {
  const isPremium =
    getCharGroup.value?.premiumMember ||
    (gameData.value?.characters || []).some(
      (c) => Number(c.group) === Number(props.gameplayCharForm?.group) && c.premiumMember
    );
  return isPremium ? 840 : 560;
});

// 获取当前角色对应的已经的保存分组数据
const getCharGroup = computed(() => {
  let groupItem = gameData.value?.groups?.find(
    (f) => f.id == gameplayCharForm.value?.group
  );
  return groupItem;
});

// 游玩补充 表单内的控制

const supplementFormValues = ref(cloneDeep(defaultSupplementFormValues));
// 游玩补充概览卡片配置数据

const summaryItems = computed(() => {
  let suner = [];

  if (activeTab.value === "supplement") {
    suner = [
      {
        key: "nightmareCount",
        label: "噩梦",
        getValue: (form) => form?.nightmareCount || 0,
        getStoredValue: () => totalsToredNightmareCountRuns.value || 0,
        colorClass: "text-purple-600",
      },
      {
        key: "awakening",
        label: "觉醒战",
        getValue: (form, group) => group?.awakening || 0,
        getStoredValue: () => totalStoredAwakeningRuns.value || 0,
        colorClass: "text-emerald-600",
      },
      {
        key: "energy",
        label: "奥德能量",
        getValue: (form) => form?.energy || 0,
        getStoredValue: () => gameplayCharForm.value?.storedEnergy || 0,
        colorClass: "text-amber-600",
        limit: energyLimit.value, // 如果 energyLimit 是响应式变量
      },
      {
        key: "dailyRuns",
        label: "成长副本",
        getValue: (form, group) => group?.dailyRuns || 0,
        getStoredValue: () => totalGroupStoredDailyRuns.value || 0,
        colorClass: "text-purple-600",
      },

      {
        key: "minigameCount",
        label: "古树庆典小游戏",
        getValue: (form, group) => group?.minigameCount || 0,
        getStoredValue: () => totalGroupStoredMinigameCount.value || 0,
        colorClass: "text-amber-600",
      },
      {
        key: "dimensionalCount",
        label: "次元袭击",
        getValue: (form, group) => group?.dimensionalCount || 0,
        getStoredValue: () => totalGroupStoredDimensionalCount.value || 0,
        colorClass: "text-sky-600",
      },
    ];
  }

  return suner;
});

// 计算大奥德提供的总点数 (每个40点)
const bigOdTotalPoints = computed(() => {
  return (supplementFormValues.value.bigOdCount || 0) * 40;
});

// 计算小奥德提供的总点数 (每个10点)
const smallOdTotalPoints = computed(() => {
  return (supplementFormValues.value.smallOdCount || 0) * 10;
});

// 计算本次总共补充的奥德能量之和
const totalSupplementPoints = computed(() => {
  let total = bigOdTotalPoints.value + smallOdTotalPoints.value;
  return total;
});
//计算补充奥德和已存奥德之和
const totalsStoredEnergyCount = computed(() => {
  let total =
    (supplementFormValues.value?.storedEnergy || 0) + totalSupplementPoints.value;

  return total;
});
//  成长副本补充次数：组内全员共享统计
const totalGroupStoredDailyRuns = computed(() => {
  // 加上当前表单里输入的数值
  let total =
    (Number(getCharGroup.value?.storedDailyRuns) || 0) +
    (Number(supplementFormValues.value?.storedDailyRuns) || 0);
  return total;
});

// 古树庆典小游戏补充次数：组内全员共享统计
const totalGroupStoredMinigameCount = computed(() => {
  let total =
    (Number(getCharGroup.value?.storedMinigameCount) || 0) +
    (Number(supplementFormValues.value?.storedMinigameCount) || 0);
  return total;
});
// 次元袭击补充次数：组内全员共享统计
const totalGroupStoredDimensionalCount = computed(() => {
  let total =
    (Number(getCharGroup.value?.storedDimensionalCount) || 0) +
    (Number(supplementFormValues.value?.storedDimensionalCount) || 0);
  return total;
});

// 噩梦补充次数：角色统计
const totalsToredNightmareCountRuns = computed(() => {
  const otherSum = gameplayCharForm.value?.storedNightmareCount;
  // 加上当前表单里输入的数值
  let totalsToredNightmareCountNum =
    otherSum + (Number(supplementFormValues.value?.storedNightmareCount) || 0);

  return totalsToredNightmareCountNum;
});

// 觉醒战补充次数：组内（服务器共享）统计
const totalStoredAwakeningRuns = computed(() => {
  const otherSum = Number(getCharGroup.value?.storedAwakening) || 0;
  // 加上当前表单里输入的数值
  let totalstoredAwakeningCountNum =
    otherSum + (Number(supplementFormValues.value?.storedAwakening || 0) || 0);

  return totalstoredAwakeningCountNum;
});

// 计数器加减操作
const handleUpdateOdCount = (type, delta) => {
  if (type === "big") {
    supplementFormValues.value.bigOdCount = Math.max(
      0,
      (supplementFormValues.value.bigOdCount || 0) + delta
    );
  } else if (type === "small") {
    supplementFormValues.value.smallOdCount = Math.max(
      0,
      (supplementFormValues.value.smallOdCount || 0) + delta
    );
  }
};
// 执行游玩补充确认（支持奥德、成长副本、古树庆典/次元袭击等多种类型的统一扩展）
const handleExecuteSupplement = async () => {
  const currentTarget = gameplayCharForm.value;
  if (!currentTarget) return;

  let { isValid } = validateCharacterForm(
    currentTarget,
    {},
    "执行游玩补充确认--handleExecuteSupplement"
  );
  if (!isValid) return;

  // 先解构出需要用到的字段，避免反复写 supplementFormValues.value
  const {
    energy,
    storedEnergy,
    bigOdCount,
    smallOdCount,
    storedNightmareCount,
    storedDailyRuns,
    storedMinigameCount,
    storedAwakening,
    storedDimensionalCount,
  } = supplementFormValues.value || {};

  // 组装更新后的完整角色对象
  const updatedCharacter = {
    ...cloneDeep(currentTarget),
    // 奥德能量：只要有大/小 ,手动输入 Od 补充，就更新为计算后的总能量（角色）
    ...(bigOdCount || smallOdCount || storedEnergy
      ? { storedEnergy: totalsStoredEnergyCount.value }
      : {}),

    // 噩梦补充（角色）
    ...(storedNightmareCount
      ? { storedNightmareCount: totalsToredNightmareCountRuns.value }
      : {}),
  };

  // 修改了角色基础奥德能量，并且更新时间戳为当前时间
  if (energy) {
    const nowIso = getBeijingTimestamp();
    updatedCharacter.energy = energy;
    updatedCharacter.lastEnergyUpdate = nowIso;
  }

  const groupId = getCharGroup.value?.id;
  const newGroups = gameData.value?.groups?.map((g) => {
    if (g.id === groupId) {
      return {
        ...g,
        // 成长副本补充（账号共享）
        ...(storedDailyRuns ? { storedDailyRuns: totalGroupStoredDailyRuns.value } : {}),

        // 古树庆典小游戏补充，（账号共享）
        ...(storedMinigameCount
          ? { storedMinigameCount: totalGroupStoredMinigameCount.value }
          : {}),
        // 次元袭击补充，（账号共享）
        ...(storedDimensionalCount
          ? { storedDimensionalCount: totalGroupStoredDimensionalCount.value }
          : {}),

        // 觉醒战补充，（服务器共享/组内共用）
        ...(storedAwakening ? { storedAwakening: totalStoredAwakeningRuns.value } : {}),
      };
    }
    return g;
  });

  //  更新本地响应式数据
  gameplayCharForm.value = updatedCharacter;

  console.log(
    `🔍 [GroupCharacterPanel:928] %c updatedCharacter 角色补充保存: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    updatedCharacter
  );

  console.log(
    `🔍 [GroupCharacterPanel:928] %c newGroups 分组补充保存: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    newGroups
  );

  debugger;
  // 6. 触发持久化保存事件
  emit("update-character", updatedCharacter);
  emit("update-groups", newGroups);
  //清空
  supplementFormValues.value = cloneDeep(defaultSupplementFormValues);
  $alert(`成功完成补充`);
};

// ========================================副本消耗与吉纳收益计算开始========================================

// 消耗表单与挑战次数状态
const consumeForm = ref({
  dungeonType: localStorage.getItem("aion2_last_dungeon_type") || "expedition",
  selectedDungeonIndex: Number(localStorage.getItem("aion2_last_dungeon_idx")) || 0,
  selectedDiffIndex: Number(localStorage.getItem("aion2_last_diff_idx")) || 0,
  multiplier: Number(localStorage.getItem("aion2_last_multiplier")) || 1,
  activeCalcTab: Number(localStorage.getItem("aion2_last_activeCalcTab")) || "runs", //runs 根据次数计算，energy根据奥德计算
  calcInput: 1,
});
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
// 动态绑定当前角色所属分组的远征或超越通关次数
// 动态计算当前分组下所有角色的总通关次数（按组聚合）
const currentActiveRuns = computed({
  get() {
    const groupId = gameplayCharForm.value?.group;
    const characters = gameData.value?.characters || [];

    // 如果没有绑定分组，直接回退读取当前角色的独立次数
    if (groupId === null || groupId === undefined) {
      if (consumeForm.value.dungeonType === "expedition") {
        return gameplayCharForm.value?.totalRuns ?? gameplayCharForm.value?.runs ?? 0;
      } else if (consumeForm.value.dungeonType === "surpass") {
        return (
          gameplayCharForm.value?.totalTranscendRuns ??
          gameplayCharForm.value?.transcendRuns ??
          0
        );
      }
      return 0;
    }

    // 过滤出该分组下的所有角色，并累加其总通关次数
    const groupChars = characters.filter(
      (c) => c.group === groupId || c.groupId === groupId
    );
    if (groupChars.length === 0) return 0;

    return groupChars.reduce((sum, char) => {
      const charRuns =
        consumeForm.value.dungeonType === "expedition"
          ? getThisWeekRunCount(char, consumeForm.value.dungeonType)
          : getThisWeekRunCount(char, consumeForm.value.dungeonType);
      return sum + charRuns;
    }, 0);
  },
  set(val) {
    const groupId = gameplayCharForm.value?.group;
    const characters = gameData.value?.characters || [];
    const currentCharacterId = gameplayCharForm.value?.id;

    if (groupId === null || groupId === undefined) return;

    // 如果采用角色数据归集，将变动同步更新到当前角色（或根据实际业务分摊，这里以当前操作角色为准更新其累计数）
    const newCharacters = characters.map((char) => {
      if (char.id === currentCharacterId) {
        return {
          ...char,
          totalRuns:
            consumeForm.value.dungeonType === "expedition"
              ? val
              : char.totalRuns ?? char.runs ?? 0,
          totalTranscendRuns:
            consumeForm.value.dungeonType === "surpass"
              ? val
              : char.totalTranscendRuns ?? char.transcendRuns ?? 0,
          runs: consumeForm.value.dungeonType === "expedition" ? val : char.runs ?? 0,
          transcendRuns:
            consumeForm.value.dungeonType === "surpass" ? val : char.transcendRuns ?? 0,
          lastUpdatedAt: Date.now(),
        };
      }
      return char;
    });

    // 触发父组件的事件更新 characters 数据
    emit("update-characters", newCharacters);
  },
});
// 1. 当前操作角色所属区域（台服/韩服共用一套副本数据，国际服独立一套）
const currentRegion = computed(() => getCharRegion(gameplayCharForm.value));

// 当前区域对应的整套副本配置（含远征/超越/圣域）
const currentDungeonState = computed(() => getKinahOdSate(currentRegion.value));

// 当前区域实际开放的副本大类页签（国际服没有圣域，页签自动隐藏）
const dungeonTypeTabs = computed(() => {
  const state = currentDungeonState.value;
  const tabs = [
    { key: "expedition", label: "远征副本" },
    { key: "surpass", label: "超越副本" },
    { key: "sanctuary", label: "圣域" },
  ];
  return tabs.filter((tab) => (state?.[tab.key] || []).length > 0);
});

// 2. 当前大类对应的副本列表（按区域取数据）
const currentDungeonList = computed(() => {
  return currentDungeonState.value?.[consumeForm.value.dungeonType] || [];
});

// 3. 当前具体副本对应的难度/阶段列表
const currentDifficultiesList = computed(() => {
  const list = currentDungeonList.value;
  const dungeon = list[consumeForm.value.selectedDungeonIndex];
  return dungeon ? dungeon.difficulties : [];
});

// 切换副本大类时，自动把索引重置为 0 防止数组越界
const handleSelectDungeonType = (type) => {
  // 当前区域未开放的副本大类（例如国际服没有圣域）直接忽略
  if (!getDungeonListByRegion(currentRegion.value, type).length) {
    const fallback = dungeonTypeTabs.value[0]?.key;
    if (!fallback || fallback === type) return;
    type = fallback;
  }
  consumeForm.value.dungeonType = type;
  consumeForm.value.selectedDungeonIndex = 0;
  consumeForm.value.selectedDiffIndex = 0;
  consumeForm.value.calcInput = 1;
  consumeForm.value.activeCalcTab = "runs";
};

// 切换角色（区域可能变化）时，把副本大类与索引校正到该区域可用范围
watch(
  currentRegion,
  () => {
    const tabs = dungeonTypeTabs.value;
    if (!tabs.length) return;
    if (!tabs.some((tab) => tab.key === consumeForm.value.dungeonType)) {
      consumeForm.value.dungeonType = tabs[0].key;
    }
    const list = currentDungeonList.value;
    const maxIndex = Math.max(0, list.length - 1);
    if (
      consumeForm.value.selectedDungeonIndex === null ||
      consumeForm.value.selectedDungeonIndex > maxIndex
    ) {
      consumeForm.value.selectedDungeonIndex = maxIndex;
      consumeForm.value.selectedDiffIndex = 0;
    }
  },
  { immediate: true }
);

// 监听具体副本切换，自动把难度索引重置为 0
watch(
  () => consumeForm.value.selectedDungeonIndex,
  () => {
    consumeForm.value.selectedDiffIndex = 0;
  }
);
// 当前选中的难度对象
const currentSelectedDiff = computed(() => {
  if (!currentDifficultiesList.value) return null;
  return (
    currentDifficultiesList.value[consumeForm.value.selectedDiffIndex] ||
    currentDifficultiesList.value[0]
  );
});
// ==================== 1. 核心计算方法（支持阶梯衰减循环累加） ====================

/**
 * 辅助函数：根据当前的“挑战累计次数”获取对应的衰减阶梯规则
 */
const getDecayRuleByCount = (dungeonType, count) => {
  const rules = dungeonDecayRules[dungeonType] || dungeonDecayRules.expedition;
  for (const rule of rules) {
    if (count <= rule.maxCount) {
      return rule;
    }
  }
  return rules[rules.length - 1];
};

/**
 * 【模式一：根据输入的次数计算】
 * 输入：calcInput（目标打的次数）
 * 计算：总消耗奥德、总非绑吉纳、总绑定吉纳、总吉纳
 */
const calculationByRuns = computed(() => {
  if (!currentSelectedDiff.value) {
    return { totalEnergy: 0, totalKina: 0, totalBoundKina: 0, totalGain: 0 };
  }

  const targetRuns = Number(consumeForm.value.calcInput) || 0;
  if (targetRuns <= 0) {
    return { totalEnergy: 0, totalKina: 0, totalBoundKina: 0, totalGain: 0 };
  }

  const dungeonType = consumeForm.value.dungeonType;
  const baseEnergyPerRun = currentSelectedDiff.value.energy || 0;
  const isDouble = isEffectiveDoubleEnergy.value;
  const rewardMultiplier = isDouble ? 1 : 0.5; // 奖励倍率

  const baseKina = currentSelectedDiff.value.kina || 0;
  const baseBoundKina = currentSelectedDiff.value.boundKina || 0;

  let totalEnergy = 0;
  let totalKina = 0;
  let totalBoundKina = 0;

  // 从本周已通关次数之后开始模拟，使阈值（远征62/超越14）跨越判断与当前进度联动
  const startCount = Number(currentActiveRuns.value) || 0;

  // 模拟每一把的消耗与收益累加
  for (let i = 1; i <= targetRuns; i++) {
    // 获取当前第 i 把（基于本周累计进度）对应的阶梯规则
    const decayRule = getDecayRuleByCount(dungeonType, startCount + i);
    const decayRate = decayRule.rate;

    // 单把消耗奥德（考虑单双倍）
    const energyCost = isDouble ? baseEnergyPerRun * 2 : baseEnergyPerRun;
    totalEnergy += energyCost;

    // 单把吉纳产出：收益率恒为 100%（不衰减），
    // 超过阈值（allBound）后，非绑定基纳全部转为绑定吉纳
    if (decayRule.allBound) {
      totalBoundKina += (baseKina + baseBoundKina) * rewardMultiplier * decayRate;
    } else {
      totalKina += baseKina * rewardMultiplier * decayRate;
      totalBoundKina += baseBoundKina * rewardMultiplier * decayRate;
    }
  }

  return {
    totalEnergy,
    totalKina: Number(totalKina.toFixed(2)),
    totalBoundKina: Number(totalBoundKina.toFixed(2)),
    totalGain: Number((totalKina + totalBoundKina).toFixed(2)),
    kinaGain: rewardMultiplier * Number(baseKina.toFixed(2)),
    boundKinaGain: rewardMultiplier * Number(baseBoundKina.toFixed(2)),
  };
});

/**
 * 【模式二：根据输入的奥德计算】
 * 输入：calcInput（准备消耗的奥德总数）
 * 计算：可刷的最大次数、总非绑吉纳、总绑定吉纳、总吉纳、实际消耗奥德
 */
const calculationByEnergy = computed(() => {
  if (!currentSelectedDiff.value) {
    return {
      possibleRuns: 0,
      actualEnergy: 0,
      totalKina: 0,
      totalBoundKina: 0,
      totalGain: 0,
    };
  }

  const inputEnergy = Number(consumeForm.value.calcInput) || 0;
  if (inputEnergy <= 0) {
    return {
      possibleRuns: 0,
      actualEnergy: 0,
      totalKina: 0,
      totalBoundKina: 0,
      totalGain: 0,
    };
  }

  const dungeonType = consumeForm.value.dungeonType;
  const baseEnergyPerRun = currentSelectedDiff.value.energy || 0;
  const isDouble = isEffectiveDoubleEnergy.value;
  const rewardMultiplier = isDouble ? 1 : 0.5;
  const energyCostPerRun = isDouble ? baseEnergyPerRun * 2 : baseEnergyPerRun;

  if (energyCostPerRun <= 0) {
    return {
      possibleRuns: 0,
      actualEnergy: 0,
      totalKina: 0,
      totalBoundKina: 0,
      totalGain: 0,
    };
  }

  const baseKina = currentSelectedDiff.value.kina || 0;
  const baseBoundKina = currentSelectedDiff.value.boundKina || 0;

  // 从本周已通关次数之后开始模拟，使阈值（远征62/超越14）跨越判断与当前进度联动
  const startCount = Number(currentActiveRuns.value) || 0;

  let possibleRuns = 0;
  let actualEnergy = 0;
  let totalKina = 0;
  let totalBoundKina = 0;

  let currentSimulateEnergy = 0;
  let i = 1;

  // 循环扣减奥德，直到奥德不够刷下一把
  while (true) {
    const energyNeeded = energyCostPerRun;
    if (currentSimulateEnergy + energyNeeded > inputEnergy) {
      break; // 奥德不足以支撑下一把
    }

    currentSimulateEnergy += energyNeeded;
    possibleRuns++;

    // 获取当前把数（基于本周累计进度）对应的阶梯规则
    const decayRule = getDecayRuleByCount(dungeonType, startCount + i);
    const decayRate = decayRule.rate;

    // 收益率恒为 100%（不衰减），超过阈值（allBound）后基纳全部转为绑定吉纳
    if (decayRule.allBound) {
      totalBoundKina += (baseKina + baseBoundKina) * rewardMultiplier * decayRate;
    } else {
      totalKina += baseKina * rewardMultiplier * decayRate;
      totalBoundKina += baseBoundKina * rewardMultiplier * decayRate;
    }
    i++;
  }

  actualEnergy = currentSimulateEnergy;

  return {
    possibleRuns,
    actualEnergy,
    totalKina: Number(totalKina.toFixed(2)),
    totalBoundKina: Number(totalBoundKina.toFixed(2)),
    totalGain: Number((totalKina + totalBoundKina).toFixed(2)),
    kinaGain: rewardMultiplier * Number(baseKina.toFixed(2)),
    boundKinaGain: rewardMultiplier * Number(baseBoundKina.toFixed(2)),
  };
});

// 最终统一对外暴露的计算结果（包含原始收益与按新规则换算后的最终收益）
// 新规则：收益率恒为 100%（不衰减），超过阈值后非绑定基纳全部转为绑定吉纳
const currentCalculationResult = computed(() => {
  const decayRate = currentDecayRate.value ?? 1; // 收益率比例（新规则恒为 1）
  const allBound = !!currentDecayRule.value?.allBound; // 当前阶梯是否“全部转绑定吉纳”

  // 按规则换算单把收益：超阈值后 kina → boundKina，总量不变
  const applyBoundRule = (rawKina, rawBound) => {
    return {
      kinaGain: allBound ? 0 : Math.round(rawKina),
      boundKinaGain: allBound ? Math.round(rawKina + rawBound) : Math.round(rawBound),
    };
  };

  if (consumeForm.value.activeCalcTab === "runs") {
    const baseResult = calculationByRuns.value || {};

    // 独立保留的原始数值（未换算绑定）
    let rawKinaGain = baseResult.kinaGain || 0;
    let rawBoundKinaGain = baseResult.boundKinaGain || 0;
    let rawTotalGain = baseResult.totalGain || rawKinaGain + rawBoundKinaGain;

    return {
      type: "runs",
      ...baseResult,
      possibleRuns: consumeForm.value.calcInput,
      // 独立保留的原始收益字段
      rawKinaGain,
      rawBoundKinaGain,
      rawTotalGain,
      // 按规则换算后的实际收益（超阈值后全部为绑定吉纳，总量不变）
      ...applyBoundRule(rawKinaGain, rawBoundKinaGain),
      totalGain: Math.round(rawTotalGain * decayRate),

      decayRate,
      allBound,
    };
  } else {
    const baseResult = calculationByEnergy.value || {};

    // 独立保留的原始数值（未换算绑定）
    const rawKinaGain = baseResult.kinaGain || 0;
    const rawBoundKinaGain = baseResult.boundKinaGain || 0;
    const rawTotalGain = baseResult.totalGain || rawKinaGain + rawBoundKinaGain;

    return {
      type: "energy",
      ...baseResult,
      // 独立保留的原始收益字段
      rawKinaGain,
      rawBoundKinaGain,
      rawTotalGain,
      // 按规则换算后的实际收益（超阈值后全部为绑定吉纳，总量不变）
      ...applyBoundRule(rawKinaGain, rawBoundKinaGain),
      totalGain: Math.round(rawTotalGain * decayRate),

      decayRate,
      allBound,
    };
  }
});
// 根据当前类型和挑战次数获取对应衰减阶梯
const currentDecayRule = computed(() => {
  const rules =
    dungeonDecayRules[consumeForm.value.dungeonType] || dungeonDecayRules.expedition;
  const count = currentActiveRuns.value;
  for (const rule of rules) {
    if (count <= rule.maxCount) {
      return rule;
    }
  }
  return rules[rules.length - 1];
});
// 1. 单把消耗奥德（内部逻辑复用，专门用来做单次耗能判断、反推和循环累加）
const singleEnergyCost = computed(() => {
  if (!currentSelectedDiff.value) return 0;
  const base = currentSelectedDiff.value.energy || 0;
  return isEffectiveDoubleEnergy.value ? base * 2 : base;
});

// 2. 最终消耗奥德（动态绑定：根据当前选择的 Tab 实时返回对应的“总消耗”或“实际消耗”）
const calculatedEnergyCost = computed(() => {
  if (!currentSelectedDiff.value) return 0;

  // 如果当前是“消耗次数计算” Tab：返回 (单把消耗 × 输入的次数)
  if (consumeForm.value.activeCalcTab === "runs") {
    const runs = Number(consumeForm.value.calcInput) || 0;
    return singleEnergyCost.value * runs;
  }

  // 如果当前是“消耗奥德计算” Tab：返回实际会扣除的奥德数（来自前面写好的 calculationByEnergy）
  else {
    return calculationByEnergy.value.actualEnergy;
  }
});

// 当前副本是否不消耗奥德（例如圣域：energy 配置为 0）
const isFreeDungeon = computed(() => singleEnergyCost.value <= 0);

// 当前区域是否有圣域（圣域不消耗奥德，0 奥德也应允许进入消耗界面）
const hasSanctuaryDungeons = computed(
  () => (currentDungeonState.value?.sanctuary || []).length > 0
);

// 正在提交消耗（防止重复点击导致重复扣减）
const isConsumeSubmitting = ref(false);

// 确认按钮是否已经点过一次（仅用于「点击后置灰」的视觉反馈）
const confirmClickedOnce = ref(false);

// 是否启用「点击后置灰」：只改背景色，不影响按钮功能
const showConsumeClickedGrey = computed(
  () => !!props.cardConfig?.confirmGreyAfterClick && confirmClickedOnce.value
);

// 点击后保持置灰，只有关闭弹窗（页面）时才重置
watch(
  () => openGameplay.value,
  (open) => {
    if (!open) confirmClickedOnce.value = false;
  }
);

// 是否允许执行消耗：0 消耗副本允许 0 奥德，但必须选中难度并输入有效次数
const canExecuteConsume = computed(() => {
  if (isConsumeSubmitting.value) return false;
  if (!currentSelectedDiff.value) return false;

  const inputVal = Number(consumeForm.value.calcInput) || 0;
  if (inputVal <= 0) return false;

  const totalEnergy =
    (gameplayCharForm.value?.energy || 0) + (gameplayCharForm.value?.storedEnergy || 0);

  if (calculatedEnergyCost.value > totalEnergy) return false;

  // 非零消耗副本必须能实际扣到奥德，避免空输入 / 一次都刷不了时误执行
  if (calculatedEnergyCost.value <= 0 && !isFreeDungeon.value) return false;

  return true;
});
const currentDecayRate = computed(() => currentDecayRule.value.rate);
const currentDecayRuleLabel = computed(() => currentDecayRule.value.label);
// 当前阶梯是否“全部转绑定吉纳”（超过阈值：远征62 / 超越14）
const currentDecayAllBound = computed(() => !!currentDecayRule.value?.allBound);
// 收益倍率
const getRewardMultiplier = computed(() => {
  return isEffectiveDoubleEnergy.value ? 1 : 0.5;
});
// 计算基纳增益（非绑定）：超过阈值后全部转为绑定吉纳，此处归零
const calculatedKinaGain = computed(() => {
  if (!currentSelectedDiff.value) return 0;
  // 超过阈值后：收益不衰减但全部转为绑定吉纳
  if (currentDecayRule.value?.allBound) return 0;
  const base = currentSelectedDiff.value.kina || 0;
  return Number((base * getRewardMultiplier.value * currentDecayRate.value).toFixed(2));
});
// 计算绑定基纳增益：超过阈值后 = 原绑定 + 原非绑定（收益率仍为 100%）
const calculatedBoundKinaGain = computed(() => {
  if (!currentSelectedDiff.value) return 0;
  const baseBound = currentSelectedDiff.value.boundKina || 0;
  const baseKina = currentSelectedDiff.value.kina || 0;
  const boundBase = currentDecayRule.value?.allBound ? baseBound + baseKina : baseBound;
  return Number(
    (boundBase * getRewardMultiplier.value * currentDecayRate.value).toFixed(2)
  );
});

// 计算吉纳总收益
const calculatedTotalGain = computed(() => {
  return Number((calculatedKinaGain.value + calculatedBoundKinaGain.value).toFixed(2));
});
// 智能判断当前是否应该按双倍消耗计算
const isEffectiveDoubleEnergy = computed(() => {
  // 如果不是会员，绝对不允许双倍，强制为单倍
  if (!getCharGroup.value?.premiumMember) return false;
  // 如果是会员，则看用户的选择（默认情况下未定义或为 true 时即为双倍）
  return consumeForm.value.useDoubleEnergy !== false;
});
// 监听会员状态变化，动态校正消耗模式
watch(
  () => getCharGroup.value?.premiumMember,
  (isPremium) => {
    if (isPremium) {
      // 切换到会员身份时，默认勾选双倍消耗
      consumeForm.value.useDoubleEnergy = true;
    } else {
      // 切换到非会员身份时，强制切回单倍基础消耗
      consumeForm.value.useDoubleEnergy = false;
    }
  },
  { immediate: true } // 初始化时立即执行一次
);
// 6. 自动持久化记忆到 localStorage
watch(
  () => consumeForm.value.dungeonType,
  (val) => localStorage.setItem("aion2_last_dungeon_type", val)
);
watch(
  () => consumeForm.value.selectedDungeonIndex,
  (val) => localStorage.setItem("aion2_last_dungeon_idx", val)
);
watch(
  () => consumeForm.value.selectedDiffIndex,
  (val) => localStorage.setItem("aion2_last_diff_idx", val)
);
watch(
  () => consumeForm.value.multiplier,
  (val) => localStorage.setItem("aion2_last_multiplier", val)
);
watch(
  () => consumeForm.value.multiplier,
  (val) => localStorage.setItem("aion2_last_activeCalcTab", val)
);

// 7. 执行扣除奥德逻辑（全面支持批量次数/奥德输入、阶梯衰减与收益流水记录）
const executeConsume = async (ecType) => {
  // 1. 获取当前模式下实际要增加的挑战次数与奥德消耗
  // 0 消耗副本（圣域）没有“按奥德反推”的意义，统一按次数执行
  const freeDungeon = singleEnergyCost.value <= 0;
  const isRunsTab = consumeForm.value.activeCalcTab === "runs" || freeDungeon;
  const inputVal = Number(consumeForm.value.calcInput) || 0;

  if (inputVal <= 0) {
    $alert("请输入有效的计算数值（次数或奥德）！");
    return;
  }

  if (!currentSelectedDiff.value) {
    $alert("请先选择具体的副本和难度！");
    return;
  }

  let addRunsCount = 0;
  let totalCostEnergy = 0;
  let finalKinaGain = 0;
  let finalBoundKinaGain = 0;

  if (isRunsTab) {
    // 模式一：根据输入的次数
    addRunsCount = inputVal;
    totalCostEnergy = calculatedEnergyCost.value; // 前面写好的动态计算总耗能
    finalKinaGain = currentCalculationResult.value.kinaGain * addRunsCount;
    finalBoundKinaGain = currentCalculationResult.value.boundKinaGain * addRunsCount;
  } else {
    // 模式二：根据输入的奥德（反推能刷的次数）
    const result = calculationByEnergy.value;
    addRunsCount = result.possibleRuns;
    totalCostEnergy = result.actualEnergy;
    finalKinaGain = currentCalculationResult.value.kinaGain * addRunsCount;
    finalBoundKinaGain = currentCalculationResult.value.boundKinaGain * addRunsCount;
  }
  console.log(
    `🔍 [GroupCharacterPanel:1759] %c handleExecuteConsume===currentCalculationResult: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    currentCalculationResult.value
  );

  if (addRunsCount <= 0) {
    $alert("当前输入的数值不足以支撑完成哪怕 1 次挑战！");
    return;
  }

  const currentEnergy = gameplayCharForm.value?.energy || 0;
  const currentStored = gameplayCharForm.value?.storedEnergy || 0;

  // 2. 检查总奥德是否足够
  if (currentEnergy + currentStored < totalCostEnergy) {
    $alert(`当前角色的总奥德不足，本次操作需要 ${totalCostEnergy} 点奥德，无法完成！`);
    return;
  }

  // 3. 弹出确认框（展示实际要消耗的奥德、次数及预计收益）
  const consumeTip =
    totalCostEnergy > 0
      ? `确定要消耗 ${totalCostEnergy} 点奥德完成 ${addRunsCount} 次挑战吗？`
      : `本次挑战不消耗奥德，确定完成 ${addRunsCount} 次挑战吗？`;

  const confirmed = await $confirm?.(
    `${consumeTip}\n预计可获得吉纳：${(
      currentCalculationResult.value?.totalGain || 0
    ).toFixed(2)} 万`,
    "提示",
    {
      confirmButtonText: "确定",
      cancelButtonText: "取消",
      type: "warning",
    }
  );

  if (!confirmed) return;

  // 4. 扣除奥德计算
  let newEnergy = currentEnergy;
  let newStored = currentStored;

  if (currentEnergy >= totalCostEnergy) {
    newEnergy = currentEnergy - totalCostEnergy;
  } else {
    const remainingCost = totalCostEnergy - currentEnergy;
    newEnergy = 0;
    newStored = Math.max(0, currentStored - remainingCost);
  }

  // 5. 基础参数准备
  const dungeonType = consumeForm.value.dungeonType; // 'expedition' | 'surpass' | 'sanctuary'
  const currentDateStr = new Date().toISOString().split("T")[0];
  const nowStr = Date.now();

  // ==================== B. 处理分组数据更新（远征与超越共享次数和日志） ====================
  const groupId = gameplayCharForm.value?.group;
  const groups = gameData.value?.groups || [];

  const newGroups = groups.map((g) => {
    if (g.id === groupId) {
      let updatedRuns = g.runs || 0;
      let updatedTranscendRuns = g.transcendRuns || 0;

      if (dungeonType === "expedition") {
        updatedRuns += addRunsCount;
      } else if (dungeonType === "surpass") {
        updatedTranscendRuns += addRunsCount;
      }

      // 分组的每日日志流水 (runLogs)
      let groupLogs = Array.isArray(g.runLogs) ? [...g.runLogs] : [];
      const existingLogIndex = groupLogs.findIndex(
        (log) => log.date === currentDateStr && log.type === dungeonType
      );

      if (existingLogIndex !== -1) {
        groupLogs[existingLogIndex] = {
          ...groupLogs[existingLogIndex],
          count: groupLogs[existingLogIndex].count + addRunsCount,
          kinaGain: Number(
            (groupLogs[existingLogIndex].kinaGain + finalKinaGain).toFixed(2)
          ),
          boundKinaGain: Number(
            (groupLogs[existingLogIndex].boundKinaGain + finalBoundKinaGain).toFixed(2)
          ),
          updatedAt: nowStr,
        };
      } else {
        groupLogs.push({
          date: currentDateStr,
          type: dungeonType,
          count: addRunsCount,
          kinaGain: finalKinaGain,
          boundKinaGain: finalBoundKinaGain,
          createdAt: nowStr,
          updatedAt: nowStr,
        });
      }

      return {
        ...g,
        runs: updatedRuns,
        transcendRuns: updatedTranscendRuns,
        runLogs: groupLogs,
        updatedAt: nowStr,
      };
    }
    return g;
  });

  // ==================== C. 处理单角色数据更新（总次数、圣域及角色日志） ====================
  let updatedTotalRuns = gameplayCharForm.value?.totalRuns || 0;
  let updatedTotalTranscendRuns = gameplayCharForm.value?.totalTranscendRuns || 0;

  if (dungeonType === "expedition") {
    updatedTotalRuns += addRunsCount;
  } else if (dungeonType === "surpass") {
    updatedTotalTranscendRuns += addRunsCount;
  }

  // 圣域副本次数独立记录在角色上
  let updatedSanctuaryRuns = {
    ...(gameplayCharForm.value?.sanctuaryRuns || {}),
  };
  let updatedLastSanctuaryRunsUpdate =
    gameplayCharForm.value?.lastSanctuaryRunsUpdate || "";

  if (dungeonType === "sanctuary") {
    const selectedDungeon =
      currentDungeonList.value[consumeForm.value.selectedDungeonIndex];
    if (selectedDungeon && selectedDungeon.key) {
      const dungeonKey = selectedDungeon.key;
      const currentCount = updatedSanctuaryRuns[dungeonKey] || 0;
      updatedSanctuaryRuns[dungeonKey] = currentCount + addRunsCount;
      updatedLastSanctuaryRunsUpdate = nowStr;
    }
  }

  // 单角色的每日日志流水 (runLogs)
  let charLogs = Array.isArray(gameplayCharForm.value?.runLogs)
    ? [...gameplayCharForm.value.runLogs]
    : [];
  const charExistingLogIndex = charLogs.findIndex(
    (log) => log.date === currentDateStr && log.type === dungeonType
  );

  if (charExistingLogIndex !== -1) {
    charLogs[charExistingLogIndex] = {
      ...charLogs[charExistingLogIndex],
      count: charLogs[charExistingLogIndex].count + addRunsCount,
      kinaGain: Number(
        (charLogs[charExistingLogIndex].kinaGain + finalKinaGain).toFixed(2)
      ),
      boundKinaGain: Number(
        (charLogs[charExistingLogIndex].boundKinaGain + finalBoundKinaGain).toFixed(2)
      ),
      updatedAt: nowStr,
    };
  } else {
    charLogs.push({
      date: currentDateStr,
      type: dungeonType,
      count: addRunsCount,
      kinaGain: finalKinaGain,
      boundKinaGain: finalBoundKinaGain,
      createdAt: nowStr,
      updatedAt: nowStr,
    });
  }

  // 组装更新后的完整角色对象
  const updatedCharacter = {
    ...gameplayCharForm.value,
    energy: newEnergy,
    storedEnergy: newStored,
    totalRuns: updatedTotalRuns,
    totalTranscendRuns: updatedTotalTranscendRuns,
    sanctuaryRuns: updatedSanctuaryRuns,
    lastSanctuaryRunsUpdate: updatedLastSanctuaryRunsUpdate,
    runLogs: charLogs,
  };

  // 更新本地表单状态
  gameplayCharForm.value = updatedCharacter;
  consumeForm.value.calcInput = 1;

  console.log(
    `🔍 [GroupCharacterPanel] %c 批量消耗奥德与各副本类型收益计算更新: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    {
      addRunsCount,
      totalCostEnergy,
      finalKinaGain,
      finalBoundKinaGain,
      updatedCharacter,
      newGroups,
    }
  );

  // 触发父组件更新事件
  emit("update-character", updatedCharacter);
  emit("update-groups", newGroups);

  if (ecType == "clone") {
    openGameplay.value = false;
  }
};

// 对外暴露的消耗入口：提交期间置灰，避免重复点击
const handleExecuteConsume = async (ecType) => {
  if (isConsumeSubmitting.value) return;
  // 记录已点击（仅用于 cardConfig.confirmGreyAfterClick 的视觉反馈）
  confirmClickedOnce.value = true;
  isConsumeSubmitting.value = true;
  try {
    await executeConsume(ecType);
  } finally {
    isConsumeSubmitting.value = false;
  }
};

// 圣域快捷完成：单击卡片直接完成 1 次挑战（内部有二次确认）
const handleQuickCompleteSanctuary = async (char, bossKey) => {
  if (isConsumeSubmitting.value) return;

  const sanctuaryList = getDungeonListByRegion(getCharRegion(char), "sanctuary");
  const sanctuaryMenu = { s1: 0, s2: 1, s3: 2, s4: 3 };
  const dungeonIndex = sanctuaryMenu[bossKey];
  const dungeon = sanctuaryList[dungeonIndex];

  if (!dungeon) {
    $alert("当前区域暂未开放该圣域副本！");
    return;
  }

  const maxLimit = Number(char?.sanctuary?.[bossKey]) || dungeon.maxLimit || 1;
  const used = Number(char?.sanctuaryRuns?.[bossKey]) || 0;
  if (used >= maxLimit) {
    $alert("该圣域副本本周已经打完了！");
    return;
  }

  // 复用现有消耗逻辑：先准备该角色与目标副本的表单状态
  gameplayCharForm.value = cloneDeep(char);
  consumeForm.value.dungeonType = "sanctuary";
  consumeForm.value.selectedDungeonIndex = dungeonIndex;
  consumeForm.value.selectedDiffIndex = 0;
  consumeForm.value.calcInput = 1;
  consumeForm.value.activeCalcTab = "runs";

  isConsumeSubmitting.value = true;
  try {
    // executeConsume 内部会弹出二次确认
    await executeConsume("quick");
  } finally {
    isConsumeSubmitting.value = false;
  }
};

// 过滤后的具体副本列表（若圣域对应的 s1/s2/s3 次数用尽则自动隐藏该项）
const filteredDungeonList = computed(() => {
  const list = currentDungeonList.value || [];
  const newList = list.map((item) => {
    let maxLimit = 1; // 默认圣域每周通关上限为 1 次
    let consumed = 0; // 已消耗/已通关次数

    if (consumeForm.value.dungeonType === "sanctuary" && item.key) {
      // 1. 圣域的总上限通常是固定值（例如每周限通关 1 次），如果 item 里配了就取 item.maxLimit，没有就默认为 1
      maxLimit = item.maxLimit ?? 1;

      // 2. 获取该项已经通关的次数 (sanctuaryRuns)
      const sanctuaryRunsMap = gameplayCharForm.value?.sanctuaryRuns || {};
      consumed = Number(sanctuaryRunsMap[item.key]) || 0;
    } else {
      // 非圣域走你原本的逻辑
      maxLimit = item.maxLimit ?? 1;
    }

    // 剩余可用次数 = 总上限 - 已通关次数
    const remaining = Math.max(0, maxLimit - consumed);
    const isFinished = remaining <= 0; // 如果剩余 <= 0，代表本周打完了

    return {
      ...item,
      currentRuns: consumed,
      maxLimit,
      isFinished,
    };
  });

  return newList;
});

// 监听副本大类切换，安全重置默认索引
watch(
  () => consumeForm.value.dungeonType,
  () => {
    consumeForm.value.selectedDungeonIndex =
      filteredDungeonList.value.length > 0 ? 0 : null;
    consumeForm.value.selectedDiffIndex = 0;
  }
);

// 监听 filteredDungeonList 变化，如果当前选中的副本已经打完了，自动帮用户切换到第一个没打完的副本
watch(
  filteredDungeonList,
  (newList) => {
    if (consumeForm.value.dungeonType === "sanctuary") {
      const currentSelected = newList[consumeForm.value.selectedDungeonIndex];
      // 如果当前选中的项不存在或者已经打完了，就自动寻找第一个没打完的
      if (!currentSelected || currentSelected.isFinished) {
        const firstUnfinishedIndex = newList.findIndex((item) => !item.isFinished);
        if (firstUnfinishedIndex !== -1) {
          consumeForm.value.selectedDungeonIndex = firstUnfinishedIndex;
        }
      }
    }
  },
  { immediate: true, deep: true }
);

const dailyRunsSection = ref(null);
const energySection = ref(null);
const minigameSection = ref(null);
const dimensionalSection = ref(null);
const awakeningSection = ref(null);
const nightmareSection = ref(null);
const battlefieldSection = ref(null);

// 点击跳转定位方法
const scrollToSection = (key) => {
  console.log(
    `🔍 [GroupCharacterPanel:1829] %c scrollToSection--key: ${key}`,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    key
  );
  let targetElement = null;

  // 根据点击的 key 映射到对应的 DOM 元素
  switch (key) {
    case "dailyRunsCount":
    case "dailyRuns":
      targetElement = dailyRunsSection.value;
      break;
    case "energy":
      targetElement = energySection.value;
      break;
    case "minigame":
    case "minigameCount":
      targetElement = minigameSection.value;
      break;
    case "dimensionalCount":
      targetElement = dimensionalSection.value;
      break;
    case "awakening":
      targetElement = awakeningSection.value;
      break;
    case "battlefield":
      targetElement = battlefieldSection.value;
      break;
    case "nightmareCount":
      targetElement = nightmareSection.value;
      break;
  }

  console.log(
    `🔍 [GroupCharacterPanel:1855] %c 当前targetElement: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    targetElement
  );
  if (targetElement) {
    // 平滑滚动到目标位置，并让其在视口中居中或靠上
    targetElement.scrollIntoView({
      behavior: "smooth",
      block: "center", // 垂直居中展示
    });

    targetElement.classList.add(
      "ring-2",
      "ring-[#45a6d5]",
      "transition-all",
      "duration-500"
    );
    setTimeout(() => {
      targetElement.classList.remove("ring-2", "ring-[#45a6d5]");
    }, 1500);
  }
};

//========================游玩消耗/补充弹框结束========================
//================ 日周任务 开始 weeklydaily================
// 日周任务 表单内的控制
const weeklydailyFormValues = ref(cloneDeep(defaultWeeklydailyFormValues));
// 噩梦剩余次数：角色统计
const totalsRemainingNightmareCountRuns = computed(() => {
  const storedNightmareCount = gameplayCharForm.value?.storedNightmareCount || 0;
  const nightmareCount = gameplayCharForm.value?.nightmareCount || 0;
  // 当前表单里输入的数值
  const currentNightmareCount = weeklydailyFormValues.value.nightmareCount;

  let total = storedNightmareCount + nightmareCount - currentNightmareCount;

  return total;
});
// 觉醒战剩余次数：组内（服务器共享）统计
const totalsRemainingAwakeningCountRuns = computed(() => {
  const storedAwakeningCount = Number(getCharGroup.value?.storedAwakening || 0);
  const awakeningCount = Number(getCharGroup.value?.awakening || 0);
  // 当前表单里输入的数值
  const currentAwakeningCount = weeklydailyFormValues.value.awakening;

  let total = storedAwakeningCount + awakeningCount - currentAwakeningCount;

  return total;
});
// 成长副本剩余次数：角色统计
const totalsRemainingDailyRunsCountRuns = computed(() => {
  const storedDailyCount = Number(getCharGroup.value?.storedDailyRuns || 0);
  const dailyRuns = Number(getCharGroup.value?.dailyRuns || 0);

  // 当前表单里输入的数值
  const currentDailyRunsCount = weeklydailyFormValues.value.dailyRuns;

  let total = storedDailyCount + dailyRuns - currentDailyRunsCount;

  return total;
});
// 古树庆典小游戏剩余次数：角色统计
const totalsRemainingMinigameCountRuns = computed(() => {
  const storedMinigameCount = Number(getCharGroup.value?.storedMinigameCount || 0);
  const minigameCount = Number(getCharGroup.value?.minigameCount || 0);

  // 当前表单里输入的数值
  const currentMinigameCount = weeklydailyFormValues.value.minigameCount;

  let total = storedMinigameCount + minigameCount - currentMinigameCount;

  return total;
});

//次元袭击剩余次数：角色统计
const totalsRemainingDimensionalCountRuns = computed(() => {
  const storedDimensionalCount = Number(getCharGroup.value?.storedDimensionalCount || 0);
  const dimensionalCount = Number(getCharGroup.value?.dimensionalCount || 0);

  // 当前表单里输入的数值
  const currentDimensionalCount = weeklydailyFormValues.value.dimensionalCount;

  let total = storedDimensionalCount + dimensionalCount - currentDimensionalCount;

  return total;
});

const hasWeeklyDailyValues = computed(() => {
  return (
    weeklydailyFormValues.value.dailyTaskCount > 0 ||
    weeklydailyFormValues.value.dimensionalCount > 0 ||
    weeklydailyFormValues.value.minigameCount > 0 ||
    weeklydailyFormValues.value.awakening > 0 ||
    weeklydailyFormValues.value.nightmareCount > 0 ||
    weeklydailyFormValues.value.dailyRuns > 0 ||
    weeklydailyFormValues.value.battlefield > 0
  );
});

//日/周常任务 确认完成
const handleExecuteWeeklyDaily = () => {
  console.log(
    `🔍 [GroupCharacterPanel:1560] %c 点击handleExecuteWeeklyDaily: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;"
  );
  if (!hasWeeklyDailyValues.value) {
    return;
  }

  const {
    nightmareCount,
    dailyRuns,
    minigameCount,
    awakening,
    dimensionalCount,
    battlefield,
    dailyTaskCount,
  } = weeklydailyFormValues.value || {};
  const currentTarget = gameplayCharForm.value;
  // 组装更新后的完整角色对象
  const updatedCharacter = {
    ...cloneDeep(currentTarget),
  };
  // 噩梦消耗，先消耗基础的（updatedCharacter.nightmareCount），然后在消耗存储的（storedNightmareCount）
  // 噩梦消耗处理逻辑
  if (nightmareCount && nightmareCount > 0) {
    // 1. 先计算基础消耗中还能扣多少
    const currentBase = updatedCharacter.nightmareCount || 0;

    if (currentBase >= nightmareCount) {
      // 基础数量完全足够，直接在基础中扣除
      updatedCharacter.nightmareCount -= nightmareCount;
    } else {
      // 基础数量不够，先全部扣完（归零）
      const remainder = nightmareCount - currentBase;
      updatedCharacter.nightmareCount = 0;

      // 2. 剩余的量去扣减存储的 (storedNightmareCount)
      updatedCharacter.storedNightmareCount = Math.max(
        0,
        (updatedCharacter.storedNightmareCount || 0) - remainder
      );
    }
  }
  //战场没有存储只有基础
  if (battlefield && battlefield > 0) {
    updatedCharacter.battlefield -= battlefield;
  }

  const groupId = getCharGroup.value?.id;
  const newGroups = gameData.value?.groups?.map((g) => {
    if (g.id === groupId) {
      let newGroup = {
        ...g,
      };
      // 成长副本消耗 先消耗基础在消耗存储
      if (dailyRuns && dailyRuns > 0) {
        // 1. 先计算基础消耗中还能扣多少
        const currentBase = newGroup.dailyRuns || 0;

        if (currentBase >= dailyRuns) {
          // 基础数量完全足够，直接在基础中扣除
          newGroup.dailyRuns -= dailyRuns;
        } else {
          // 基础数量不够，先全部扣完（归零）
          const remainder = dailyRuns - currentBase;
          newGroup.dailyRuns = 0;

          // 2. 剩余的量去扣减存储的 (storedDailyRuns)
          newGroup.storedDailyRuns = Math.max(
            0,
            (newGroup.storedDailyRuns || 0) - remainder
          );
        }
      }

      // 古树庆典小游戏消耗，先消耗基础的（newGroup.minigameCount），然后在消耗存储的（storedMinigameCount）
      if (minigameCount && minigameCount > 0) {
        // 1. 先计算基础消耗中还能扣多少
        const currentBase = newGroup.minigameCount || 0;

        if (currentBase >= minigameCount) {
          // 基础数量完全足够，直接在基础中扣除
          newGroup.minigameCount -= minigameCount;
        } else {
          // 基础数量不够，先全部扣完（归零）
          const remainder = minigameCount - currentBase;
          newGroup.minigameCount = 0;

          // 2. 剩余的量去扣减存储的 (storedMinigameCount)
          newGroup.storedMinigameCount = Math.max(
            0,
            (newGroup.storedMinigameCount || 0) - remainder
          );
        }
      }
      // 次元袭击消耗，先消耗基础的（newGroup.dimensionalCount），然后在消耗存储的（storedDimensionalCount）
      if (dimensionalCount && dimensionalCount > 0) {
        // 1. 先计算基础消耗中还能扣多少
        const currentBase = newGroup.dimensionalCount || 0;

        if (currentBase >= dimensionalCount) {
          // 基础数量完全足够，直接在基础中扣除
          newGroup.dimensionalCount -= dimensionalCount;
        } else {
          // 基础数量不够，先全部扣完（归零）
          const remainder = dimensionalCount - currentBase;
          newGroup.dimensionalCount = 0;

          // 2. 剩余的量去扣减存储的 (storedDimensionalCount)
          newGroup.storedDimensionalCount = Math.max(
            0,
            (newGroup.storedDimensionalCount || 0) - remainder
          );
        }
      }

      // 觉醒战消耗（服务器共享/组内共用），先消耗基础的（newGroup.awakening），然后在消耗存储的（storedAwakening）
      if (awakening && awakening > 0) {
        // 1. 先计算基础消耗中还能扣多少
        const currentBase = newGroup.awakening || 0;

        if (currentBase >= awakening) {
          // 基础数量完全足够，直接在基础中扣除
          newGroup.awakening -= awakening;
        } else {
          // 基础数量不够，先全部扣完（归零）
          const remainder = awakening - currentBase;
          newGroup.awakening = 0;

          // 2. 剩余的量去扣减存储的 (storedAwakening)
          newGroup.storedAwakening = Math.max(
            0,
            (newGroup.storedAwakening || 0) - remainder
          );
        }
      }

      return newGroup;
    }
    return g;
  });

  //  更新本地响应式数据
  gameplayCharForm.value = cloneDeep(updatedCharacter);
  console.log(
    `🔍 [GroupCharacterPanel:928] %c updatedCharacter 角色消耗保存: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    updatedCharacter
  );
  console.log(
    `🔍 [GroupCharacterPanel:928] %c newGroups 分组消耗保存: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    newGroups
  );
  weeklydailyFormValues.value = cloneDeep(defaultWeeklydailyFormValues);
  debugger;

  // 触发父组件更新事件
  emit("update-character", updatedCharacter);
  emit("update-groups", newGroups);
  $toast("成功完成消耗");
};

//================ 日周任务 结束 =====================

//================ 周兑换 开始================

const exchangeFormValues = ref(cloneDeep(defaultExchangeFormValues));
const defaultExchangeFormValuesAll = {
  // 角色
  /** 本周是否已购买商店周奥德能量（布尔值） */
  isBreezeCharOd: true,
  breezeCharOd: 4,

  /** 是否已购买物质变换角色奥德能量 */
  isMaterialCharOd: true,
  materialCharOd: 4,

  //共享
  // 物质变换账号奥德能量
  isBreezeAccountOd: true, // 是否已购买物质变换账号奥德能量（布尔值）
  breezeAccountOd: 16, // 物质变换账号奥德能量当前数量

  //微风商店上限兑换管理
  isMaterialAccountOd: true, // 本周是否已购买商店周奥德能量（布尔值）
  materialAccountOd: 16, // 商店周奥德能量当前数量

  isBreezeReviveStone: true, // 本周是否已购买商店周复活石（布尔值）
  breezeReviveStone: 7, // 商店周复活石当前数量

  isBreezeRiftTicket: true, // 本周是否已购买商店周未知缝隙卷（布尔值）
  breezeRiftTicket: 21, // 商店周未知缝隙卷当前数量

  isBreezeDailyTicket: true, // 本周是否已购买商店周完成卷(每日)（布尔值）
  breezeDailyTicket: 21, // 商店周完成卷(每日)当前数量

  isBreezeNightmareTicket: true, // 本周是否已购买商店周完成卷(噩梦)（布尔值）
  breezeNightmareTicket: 14, // 商店周完成卷(噩梦)当前数量

  // 深渊指令书管理（下层 & 中层，上限各 5）
  lowerAbyssNormal: 5, // 下层深渊指令书 - 普通数量
  lowerAbyssSkilled: 5, // 下层深渊指令书 - 熟练数量
  lowerAbyssElite: 5, // 下层深渊指令书 - 精锐数量
  lowerAbyssSpecial: 5, // 下层深渊指令书 - 特命数量
  isLowerAbyss: true, // 是否已购买下层深渊指令书（布尔值）

  midAbyssSkilled: 5, // 中层深渊指令书 - 熟练数量
  midAbyssSpecial: 5, // 中层深渊指令书 - 特命数量
  isMidAbyss: true, // 是否已购买中层深渊指令书（布尔值）

  // 地区指令书管理（上限各 12）
  regionACount: 12, // 地区A指令书当前数量
  isRegionACount: true, // 是否已购买地区A指令书（布尔值）
  regionBCount: 12, // 地区B指令书当前数量
  isRegionBCount: true, // 是否已购买地区B指令书（布尔值）
};
const hasExchangeValues = computed(() => {
  return (
    exchangeFormValues.value.breezeCharOd > 0 ||
    exchangeFormValues.value.materialCharOd > 0 ||
    exchangeFormValues.value.breezeAccountOd > 0 ||
    exchangeFormValues.value.materialAccountOd > 0 ||
    exchangeFormValues.value.breezeReviveStone > 0 ||
    exchangeFormValues.value.breezeRiftTicket > 0 ||
    exchangeFormValues.value.breezeDailyTicket > 0 ||
    exchangeFormValues.value.breezeNightmareTicket > 0 ||
    exchangeFormValues.value.lowerAbyssNormal > 0 ||
    exchangeFormValues.value.lowerAbyssSkilled > 0 ||
    exchangeFormValues.value.lowerAbyssElite > 0 ||
    exchangeFormValues.value.lowerAbyssSpecial > 0 ||
    exchangeFormValues.value.midAbyssSkilled > 0 ||
    exchangeFormValues.value.midAbyssSpecial > 0 ||
    exchangeFormValues.value.regionACount > 0 ||
    exchangeFormValues.value.regionBCount > 0
  );
});
//一键全领兑换任务
const handleExecuteExchangeAll = () => {
  // 定义所有项及其最大上限的对照规则
  const maxLimits = {
    breezeCharOd: 4,
    materialCharOd: 4,

    breezeAccountOd: 16,
    materialAccountOd: 16,
    breezeReviveStone: 7,
    breezeRiftTicket: 21,
    breezeDailyTicket: 21,
    breezeNightmareTicket: 14,
    lowerAbyssNormal: 5,
    lowerAbyssSkilled: 5,
    lowerAbyssElite: 5,
    lowerAbyssSpecial: 5,
    midAbyssSkilled: 5,
    midAbyssSpecial: 5,
    regionACount: 12,
    regionBCount: 12,
  };

  Object.keys(maxLimits).forEach((key) => {
    const max = maxLimits[key];
    const currentVal = exchangeFormValues.value[key] || 0;

    // 如果没达到上限，则执行一键拉满
    if (currentVal < max) {
      exchangeFormValues.value[key] = max;
    }
  });

  exchangeFormValues.value.isBreezeCharOd = true;
  exchangeFormValues.value.isMaterialCharOd = true;
  exchangeFormValues.value.isBreezeAccountOd = true;
  exchangeFormValues.value.isMaterialAccountOd = true;
  exchangeFormValues.value.isBreezeReviveStone = true;
  exchangeFormValues.value.isBreezeRiftTicket = true;
  exchangeFormValues.value.isBreezeDailyTicket = true;
  exchangeFormValues.value.isBreezeNightmareTicket = true;
  exchangeFormValues.value.isLowerAbyss = true;
  exchangeFormValues.value.isMidAbyss = true;
  exchangeFormValues.value.isRegionACount = true;
  exchangeFormValues.value.isRegionBCount = true;
};

const handleExecuteExchange = () => {
  if (!hasExchangeValues.value) {
    $alert(`请正确填写兑换任务`);
    return;
  }
  console.log(
    `🔍 [GroupCharacterPanel:2112] %c exchangeFormValues: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    exchangeFormValues.value
  );
  const { breezeCharOd, materialCharOd } = exchangeFormValues.value || {};
  const currentTarget = gameplayCharForm.value;
  // 组装更新后的完整角色对象
  const updatedCharacter = {
    ...cloneDeep(currentTarget),
  };
  const nowStr = Date.now();
  // 赋值角色od：商店周奥德能量（上限 4）
  if (breezeCharOd && breezeCharOd > 0) {
    updatedCharacter.breezeCharOd = (updatedCharacter.breezeCharOd || 0) + breezeCharOd;
    updatedCharacter.breezeCharOdDate = nowStr;

    if (updatedCharacter.breezeCharOd >= 4) {
      updatedCharacter.breezeCharOd = 4;
      updatedCharacter.isBreezeCharOd = true;
    }
  }

  // 物质变换角色奥德能量（上限 4，兼容可能没有的情况）
  if (materialCharOd && materialCharOd > 0) {
    updatedCharacter.materialCharOd =
      (updatedCharacter.materialCharOd || 0) + materialCharOd;
    updatedCharacter.materialCharOdDate = nowStr;

    if (updatedCharacter.materialCharOd >= 4) {
      updatedCharacter.materialCharOd = 4;
      updatedCharacter.isMaterialCharOd = true;
    }
  }

  //共享组赋值
  const groupId = getCharGroup.value?.id;
  const newGroups = gameData.value?.groups?.map((g) => {
    if (g.id === groupId) {
      let newGroup = {
        ...g,
      };

      limitRules.forEach((rule) => {
        const incomingVal = exchangeFormValues.value?.[rule.valueKey];

        if (incomingVal && incomingVal > 0) {
          // 累加当前值
          newGroup[rule.valueKey] = (newGroup[rule.valueKey] || 0) + incomingVal;

          // 触顶校验与状态联动
          if (newGroup[rule.valueKey] >= rule.max) {
            newGroup[rule.valueKey] = rule.max;
            newGroup[rule.flagKey] = true;
          }
        }
      });

      return newGroup;
    }
    return g;
  });

  //  更新本地响应式数据
  gameplayCharForm.value = cloneDeep(updatedCharacter);
  // exchangeFormValues.value = cloneDeep(defaultExchangeFormValues);
  console.log(
    `🔍 [GroupCharacterPanel:928] %c handleExecuteExchange 周兑换保存: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    updatedCharacter
  );
  console.log(
    `🔍 [GroupCharacterPanel:928] %c newGroups 周兑换保存: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    newGroups
  );
  debugger;
  emit("update-character", updatedCharacter);
  emit("update-groups", newGroups);
  $alert(`成功完成周兑换`);
};

//================ 周兑换 结束 =====================

// 1. 定义一个通用的字段校验监听工厂函数
const watchFieldLimit = (sourceGetter, fieldName, extraCondition) => {
  watch(sourceGetter, (val) => {
    // if (val > maxLimit && extraCondition()) {
    if (extraCondition(val)) {
      const currentResult = validateCharacterForm(
        {
          [fieldName]: val,
        },
        {},
        "通用--watchFieldLimit触发"
      );
      validationResult.value = {
        ...validationResult.value,
        isValid: currentResult.isValid && validationResult.value.isValid,
        errors: {
          ...validationResult.value.errors,
          ...currentResult.errors,
        },
        invalidFields: Array.from(
          new Set([...validationResult.value.invalidFields, fieldName])
        ),
      };
    } else {
      // 移除当前字段的错误，保留其他字段
      const newErrors = { ...validationResult.value.errors };
      delete newErrors[fieldName];

      const newInvalidFields = validationResult.value.invalidFields.filter(
        (field) => field !== fieldName
      );

      validationResult.value = {
        ...validationResult.value,
        isValid: newInvalidFields?.length ? Object.keys(newErrors).length === 0 : true,
        errors: newInvalidFields?.length ? newErrors : [],
        invalidFields: newInvalidFields,
      };
    }
  });
};

const tabClick = (tab) => {
  activeTab.value = tab;
  switch (tab) {
    case "consume": //消耗奥德
      break;
    case "supplement": //游玩补充
      break;
    case "exchange": //周兑换
      exchangeFormValues.value = cloneDeep(defaultExchangeFormValues);

      if (
        gameplayCharForm.value?.breezeCharOd &&
        gameplayCharForm.value?.breezeCharOd > 0
      ) {
        exchangeFormValues.value.breezeCharOd = gameplayCharForm.value?.breezeCharOd;
        if (exchangeFormValues.value.breezeCharOd >= 4) {
          exchangeFormValues.value.breezeCharOd = 4;
          exchangeFormValues.value.isBreezeCharOd = true;
        }
      }
      if (
        gameplayCharForm.value?.materialCharOd &&
        gameplayCharForm.value?.materialCharOd > 0
      ) {
        exchangeFormValues.value.materialCharOd = gameplayCharForm.value?.materialCharOd;
        if (exchangeFormValues.value.materialCharOd >= 4) {
          exchangeFormValues.value.materialCharOd = 4;
          exchangeFormValues.value.isMaterialCharOd = true;
        }
      }
      limitRules.forEach((rule) => {
        const incomingVal = getCharGroup.value?.[rule.valueKey];

        if (incomingVal && incomingVal > 0) {
          // 累加当前值
          exchangeFormValues.value[rule.valueKey] =
            (exchangeFormValues.value[rule.valueKey] || 0) + incomingVal;

          // 触顶校验与状态联动
          if (exchangeFormValues.value[rule.valueKey] >= rule.max) {
            exchangeFormValues.value[rule.valueKey] = rule.max;
            exchangeFormValues.value[rule.flagKey] = true;
          }
        }
      });
      break;
  }
};

// ==================== 2. 表单整体变动的实时校验 ====================
watch(
  () => gameplayCharForm.value,
  (newVal) => {
    console.log(
      `🔍 [UsersAdmin:1250] %c 监听gameplayCharForm--校验触发: `,
      "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
      newVal
    );

    if (newVal && Object.keys(newVal).length > 0) {
      const overrideForm = { ...newVal };

      switch (activeTab.value) {
        case "supplement": //游玩补充
          if (totalGroupStoredMinigameCount.value > 30) {
            overrideForm.storedMinigameCount = totalGroupStoredMinigameCount.value;
          }

          validationResult.value = validateCharacterForm(
            overrideForm,
            {
              allCharacters: gameData.value?.characters || [],
              groups: gameData.value?.groups || [],
            },
            "gameplayCharForm.value监听触发"
          );

          break;
        case "weeklydaily": //日/周常任务
          break;
        default:
          break;
      }
    } else {
      validationResult.value = cloneDeep(defaultValidationResult);
    }
  },
  { deep: true, immediate: true }
);
// 判断是否全部任务都已做完的计算属性
const isAllExchangesCompleted = computed(() => {
  const limitsGroup = [
    { key: "breezeAccountOd", max: 16 },
    { key: "materialAccountOd", max: 16 },
    { key: "breezeReviveStone", max: 7 },
    { key: "breezeRiftTicket", max: 21 },
    { key: "breezeDailyTicket", max: 21 },
    { key: "breezeNightmareTicket", max: 14 },
    { key: "lowerAbyssNormal", max: 5 },
    { key: "lowerAbyssSkilled", max: 5 },
    { key: "lowerAbyssElite", max: 5 },
    { key: "lowerAbyssSpecial", max: 5 },
    { key: "midAbyssSkilled", max: 5 },
    { key: "midAbyssSpecial", max: 5 },
    { key: "regionACount", max: 12 },
    { key: "regionBCount", max: 12 },
  ];
  let limitsCharacter = [
    { key: "breezeCharOd", max: 4 },
    { key: "materialCharOd", max: 4 },
  ];
  // 只要有一个没达到上限，就返回 false；全部达到或超过上限才返回 true
  let isAllExchangesCompleted =
    limitsGroup.every((item) => {
      const val = getCharGroup.value?.[item.key] || 0;
      return val >= item.max;
    }) &&
    limitsCharacter.every((item) => {
      const val = gameplayCharForm.value?.[item.key] || 0;
      return val >= item.max;
    });
  console.log(
    `🔍 [GroupCharacterPanel:2512] %c isAllExchangesCompleted: `,
    "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
    isAllExchangesCompleted
  );
  return isAllExchangesCompleted;
});
// ==================== 3. 独立字段的实时校验（一句话复用） ====================
// 判断补充表单内是否有任意一个值大于 0
const hasSupplementValues = computed(() => {
  return Object.values(supplementFormValues.value).some((val) => Number(val) > 0);
});

// 补充验证
// 奥德补充校验 (> 2000)
watchFieldLimit(
  () => totalsStoredEnergyCount.value,
  "storedEnergy",
  (val) => {
    return val > 2000;
  }
);
// 奥德校验
watchFieldLimit(
  () => supplementFormValues.value.energy,
  "energy",
  (val) => {
    return val > 0 && val >= (getCharGroup.value?.premiumMember ? 840 : 560);
  }
);

// 成长副本校验 (> 30 且 补充值 > 0)
watchFieldLimit(
  () => totalGroupStoredDailyRuns.value,
  "storedDailyRuns",
  (val) => {
    return val > 30 && supplementFormValues.value.storedDailyRuns > 0;
  }
);

// 古树庆典小游戏校验 (> 30 且 补充值 > 0)
watchFieldLimit(
  () => totalGroupStoredMinigameCount.value,
  "storedMinigameCount",
  (val) => {
    return val > 30 && supplementFormValues.value.storedMinigameCount > 0;
  }
);
// 次元袭击校验 (> 30 且 补充值 > 0)
watchFieldLimit(
  () => totalGroupStoredDimensionalCount.value,
  "storedDimensionalCount",
  (val) => {
    return val > 30 && supplementFormValues.value.storedDimensionalCount > 0;
  }
);

// 噩梦校验 (> 30 且 补充值 > 0)
watchFieldLimit(
  () => totalsToredNightmareCountRuns.value,
  "storedNightmareCount",
  (val) => {
    return val > 30 && supplementFormValues.value.storedNightmareCount > 0;
  }
);
// 觉醒战校验 (> 30 且 补充值 > 0)
watchFieldLimit(
  () => totalStoredAwakeningRuns.value,
  "storedAwakening",
  (val) => {
    return val > 30 && supplementFormValues.value.storedAwakening > 0;
  }
);

//日周消耗验证
// 噩梦消耗

const nightmareCountSum = computed(() => {
  return (
    (gameplayCharForm.value?.storedNightmareCount || 0) +
    (gameplayCharForm.value?.nightmareCount || 0)
  );
});

watchFieldLimit(
  () => weeklydailyFormValues.value?.nightmareCount,
  "nightmareCount",
  (val) => {
    return val > nightmareCountSum.value;
  }
);
// 觉醒战消耗

const awakeningCountSum = computed(() => {
  return (
    (Number(getCharGroup.value?.storedAwakening) || 0) +
    (Number(getCharGroup.value?.awakening) || 0)
  );
});

watchFieldLimit(
  () => weeklydailyFormValues.value?.awakening,
  "awakening",
  (val) => {
    return val > awakeningCountSum.value;
  }
);
// 战场消耗

watchFieldLimit(
  () => weeklydailyFormValues.value?.battlefield,
  "battlefield",
  (val) => {
    return val > (gameplayCharForm.value?.battlefield || 0);
  }
);

//成长副本消耗
watchFieldLimit(
  () => weeklydailyFormValues.value?.dailyRuns,
  "dailyRuns",
  (val) => {
    let total =
      (getCharGroup.value?.storedDailyRuns || 0) + (getCharGroup.value?.dailyRuns || 0);
    return total > 0 && val > total;
  }
);
// 古树庆典小游戏消耗
watchFieldLimit(
  () => weeklydailyFormValues.value?.minigameCount,
  "minigameCount",
  (val) => {
    let total =
      (getCharGroup.value?.storedMinigameCount || 0) +
      (getCharGroup.value?.minigameCount || 0);

    return total > 0 && val > total;
  }
);
// 次元袭击消耗
watchFieldLimit(
  () => weeklydailyFormValues.value?.dimensionalCount,
  "dimensionalCount",
  (val) => {
    let total =
      (getCharGroup.value?.storedDimensionalCount || 0) +
      (getCharGroup.value?.dimensionalCount || 0);
    return total > 0 && val > total;
  }
);

watch(
  () => gameplayCharForm.value,
  (val) => {
    if (val) {
      console.log(
        `🔍 [GroupCharacterPanel:530] %c gameplayCharForm当前角色数据: `,
        "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
        val
      );
    }
  }
);
watch(
  () => filteredDungeonList.value,
  (val) => {
    if (val) {
      console.log(
        `🔍 [GroupCharacterPanel:530] %c filteredDungeonList监听数据: `,
        "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
        val
      );
    }
  }
);
watch(
  () => consumeForm.value,
  (val) => {
    if (val) {
      console.log(
        `🔍 [GroupCharacterPanel:530] %c consumeForm监听数据: `,
        "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
        val
      );
    }
  }
);

watch(
  () => validationResult.value,
  (val) => {
    if (val) {
      console.log(
        `🔍 [GroupCharacterPanel:530] %c validationResult校验: `,
        "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
        val
      );
    }
  }
);
watch(
  () => activeTab.value,
  (val) => {
    if (val) {
      console.log(
        `:] %c activeTab tab监听变化: `,
        "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
        val
      );
    }
  }
);
watch(
  () => [consumeForm.value.calcEnergy, consumeForm.value.calcsStoredEnergy],
  ([newBase, newStored]) => {
    if (!gameplayCharForm.value && consumeForm.value?.activeCalcTab !== "calcEnergyDiff")
      return;
    const initialBase = Number(gameplayCharForm.value?.energy) || 0;
    const initialStored = Number(gameplayCharForm.value?.storedEnergy) || 0;

    const targetBase =
      newBase === "" ||
      newBase === null ||
      newBase === undefined ||
      isNaN(Number(newBase))
        ? initialBase
        : Number(newBase);

    const targetStored =
      newStored === "" ||
      newStored === null ||
      newStored === undefined ||
      isNaN(Number(newStored))
        ? initialStored
        : Number(newStored);
    console.log(
      `🔍 [GroupCharacterPanel:2924] %c targetBase: ${targetBase}, targetStored: ${targetStored} `,
      "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
      targetBase,
      targetStored
    );

    // 计算各自消耗的差值
    const baseDiff = Math.max(0, initialBase - targetBase);
    const storedDiff = Math.max(0, initialStored - targetStored);

    const totalEnergy = baseDiff + storedDiff;

    console.log(
      `🔍 [GroupCharacterPanel:2931] %c 消耗奥德差值计算==totalEnergy: `,
      "font-size:14px; background:#26A08F; color:#fff;font-weight: bold;",
      totalEnergy
    );
    // 如果你想把计算结果回填到表单中，也可以在这里同步赋值：
    consumeForm.value.calcInput = totalEnergy;
  },
  { immediate: true } // 如果希望页面刚加载时就自动算一次，可以加上 immediate: true
);
defineExpose({
  handleTaskClick,
});
</script>

<template>
  <div class="space-y-2 mt-1">
    <!-- 分组头部信息展示 -->
    <!-- <div
      class="flex items-center justify-between bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-700/80 shadow-sm"
    >
      <div class="flex items-center gap-3">
        <div class="w-3 h-3 rounded-full bg-[#45a6d5]"></div>
        <div>
          <h2 class="text-base font-black text-slate-800">
            {{ currentTabTitle }}
          </h2>
          <p class="text-xs font-bold text-slate-400">
            当前分组共有 {{ filteredCharacters.length }} 个角色
          </p>
        </div>
      </div>
    </div> -->

    <!-- 角色卡片列表网格 -->

    <CharacterCard
      v-if="filteredCharacters.length > 0"
      :characters="filteredCharacters"
      :config="props.cardConfig"
      :gameDataOptions="props.gameDataOptions"
      :get-group="getGroup"
      :format-combat-power="formatCombatPower"
      @click-gameplay="handleClickGameplay"
      @toggle-lock="(char) => emit('toggle-lock', char)"
      @toggle-refresh="(char) => emit('toggle-refresh', char)"
      @toggle-task="handleToggleTask"
      @task-click="handleTaskClick"
      @text-change="handleTextChange"
      @delete="handleDelete"
      :gameData="gameData"
    />

    <!-- 空状态展示 -->
    <div
      v-else
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 p-12 rounded-3xl text-center space-y-3 shadow-sm h-[500px]"
    >
      <div
        class="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center font-black"
      >
        空
      </div>
      <div class="text-sm font-black text-slate-700">当前分组下暂无角色</div>
      <p class="text-xs font-bold text-slate-400">
        请切换其他分组或新增角色来查看详细面板~
      </p>
    </div>
  </div>

  <!-- 游玩消耗/补充弹框 -->
  <Teleport to="body">
    <Transition name="GAMEEPLAY">
      <div
        v-if="openGameplay"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 backdrop-blur-sm"
      >
        <div
          class="relative w-full max-w-5xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-[2.5rem] shadow-2xl overflow-hidden text-slate-800 flex flex-col max-h-[90vh]"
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
                    activeTab === 'consume'
                      ? 'bg-[#45a6d5] text-white shadow-md shadow-[#45a6d5]/30'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700/60'
                  "
                  @click="tabClick('consume')"
                >
                  消耗奥德
                </button>
                <button
                  type="button"
                  class="flex-1 px-2 py-2 rounded-xl text-xs font-black transition-all shadow-2xs whitespace-nowrap cursor-pointer"
                  :class="
                    activeTab === 'supplement'
                      ? 'bg-[#45a6d5] text-white shadow-md shadow-[#45a6d5]/30'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700/60'
                  "
                  @click="tabClick('supplement')"
                >
                  游玩补充
                </button>
                <button
                  type="button"
                  class="flex-1 px-2 py-2 rounded-xl text-xs font-black transition-all shadow-2xs whitespace-nowrap cursor-pointer"
                  :class="
                    activeTab === 'weeklydaily'
                      ? 'bg-[#45a6d5] text-white shadow-md shadow-[#45a6d5]/30'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700/60'
                  "
                  @click="tabClick('weeklydaily')"
                >
                  日/周常任务
                </button>
                <button
                  type="button"
                  class="flex-1 px-2 py-2 rounded-xl text-xs font-black transition-all shadow-2xs whitespace-nowrap cursor-pointer"
                  :class="
                    activeTab === 'exchange'
                      ? 'bg-[#45a6d5] text-white shadow-md shadow-[#45a6d5]/30'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700/60'
                  "
                  @click="tabClick('exchange')"
                >
                  周兑换
                </button>
              </div>
            </div>
            <button
              @click="handleCloseGameplay"
              class="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              关闭
            </button>
          </div>
          <!-- 卡片：consume 消耗奥德-->
          <div
            v-if="gameplayCharForm?.characterId && activeTab == 'consume'"
            class="bg-gradient-to-r from-sky-50 via-white to-sky-50/60 dark:from-sky-950/40 dark:via-slate-900 dark:to-sky-950/20 border border-sky-200/80 dark:border-sky-900/60 px-4 py-3 flex items-center justify-between flex-wrap gap-4 shadow-2xs"
          >
            <!-- 左侧：角色基础身份（小号紧凑显示，不抢戏） -->
            <div class="flex items-center flex-wrap gap-2 text-xs">
              <span class="font-black text-slate-800 dark:text-slate-100 text-sm">
                {{ gameplayCharForm?.characterName || gameplayCharForm?.name }}
              </span>
              <span
                class="px-1.5 py-0.5 rounded bg-[#45a6d5]/10 dark:bg-sky-950/80 text-[#45a6d5] dark:text-sky-400 font-bold text-[10px] border border-sky-200/50 dark:border-sky-900"
              >
                {{ gameplayCharForm?.className || gameplayCharForm?.class || "未知" }}
              </span>
              <span class="text-slate-300 dark:text-slate-600">|</span>
              <span class="text-slate-500 dark:text-slate-400 font-bold"
                >Lv.{{ gameplayCharForm?.characterLevel || 1 }}</span
              >
              <span class="text-slate-300 dark:text-slate-600">|</span>
              <span
                class="text-slate-500 dark:text-slate-400 font-medium truncate max-w-[250px]"
                >{{ gameplayCharForm.serverName || "未知" }}</span
              >

              <!-- 特级会员极简标 -->
              <span
                v-if="getCharGroup?.premiumMember"
                class="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/80 border border-amber-200/60 dark:border-amber-900 px-1.5 py-0.5 rounded"
              >
                已开通特级会员
              </span>
              <span
                v-else
                class="text-[10px] font-bold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded"
              >
                未开通特级会员
              </span>
            </div>

            <!-- 右侧：奥德状态 -->
            <div
              class="flex items-center gap-3 bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-sky-900/80 px-3.5 py-1.5 rounded-xl shadow-2xs"
            >
              <div class="flex items-center gap-1.5">
                <div class="w-2 h-2 rounded-full bg-[#45a6d5] animate-pulse"></div>
                <span class="text-[11px] font-black text-slate-400 dark:text-slate-400"
                  >奥德</span
                >
              </div>

              <div class="flex items-center gap-3 text-xs">
                <!-- 奥德 -->
                <div
                  class="flex items-baseline gap-0.5 text-slate-700 dark:text-slate-200"
                >
                  <strong class="text-sm font-black text-[#45a6d5] dark:text-sky-400">{{
                    gameplayCharForm?.energy || 0
                  }}</strong>
                  （
                  <strong class="text-sm font-black text-amber-600 dark:text-amber-400"
                    >+{{ gameplayCharForm?.storedEnergy || 0 }}</strong
                  >）
                  <span class="text-sm font-black">/ {{ energyLimit }}</span>
                </div>

                <div class="h-3 w-px bg-slate-200 dark:bg-slate-700"></div>
              </div>
            </div>
          </div>
          <!-- 卡片：supplement 游玩补充--->
          <div
            v-if="gameplayCharForm?.characterId && activeTab === 'supplement'"
            class="bg-gradient-to-r from-sky-50 via-white to-sky-50/60 dark:from-sky-950/40 dark:via-slate-900 dark:to-sky-950/20 border border-sky-200/80 dark:border-sky-900/60 px-4 py-3.5 shadow-2xs space-y-3 rounded-2xl"
          >
            <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <div
                v-for="item in summaryItems"
                :key="item.key"
                @click="scrollToSection && scrollToSection(item.key)"
                class="flex flex-col bg-white dark:bg-slate-900 border border-sky-100/80 dark:border-slate-800 p-2.5 rounded-xl shadow-2xs transition-all hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-sm cursor-pointer select-none group"
              >
                <!-- 标题 -->
                <span
                  class="text-[10px] font-bold text-slate-400 dark:text-slate-500 mb-1 group-hover:text-[#45a6d5] dark:group-hover:text-sky-400 transition-colors"
                >
                  {{ item.label }}
                </span>

                <!-- 数值区 -->
                <div class="flex items-baseline gap-1 text-xs">
                  <!-- 基础值 -->
                  <span class="font-black text-slate-800 dark:text-slate-200">
                    {{
                      item.getValue ? item.getValue(gameplayCharForm, getCharGroup) : 0
                    }}
                  </span>

                  <!-- 补充值（仅在有值或大于0时展示，或者安全输出） -->
                  <span
                    :class="[
                      'font-black',
                      item.colorClass || 'text-amber-600 dark:text-amber-400',
                    ]"
                  >
                    +{{
                      item.getStoredValue
                        ? item.getStoredValue(gameplayCharForm, getCharGroup)
                        : 0
                    }}
                  </span>

                  <!-- 额度上限（如果有） -->
                  <span
                    v-if="item.limit"
                    class="text-[10px] text-slate-400 dark:text-slate-500 font-medium"
                  >
                    /{{
                      typeof item.limit === "function"
                        ? item.limit(gameplayCharForm, getCharGroup)
                        : item.limit
                    }}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <!-- 卡片：weeklydaily 周常/日常任务--->
          <template v-if="gameplayCharForm?.characterId && activeTab === 'weeklydaily'">
            <div
              class="mt-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 px-4 py-3 shadow-2xs rounded-2xl flex items-center justify-between gap-4 overflow-x-auto text-xs whitespace-nowrap scrollbar-none"
            >
              <!-- 左侧极简标题 -->
              <div
                class="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-100 dark:border-slate-700"
              >
                <div class="w-2 h-2 rounded-full bg-sky-500 animate-pulse"></div>
                <span
                  class="font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider"
                  >今日消耗纵览</span
                >
              </div>

              <!-- 右侧精致微型卡片流 -->
              <div class="flex items-center gap-2 shrink-0">
                <!-- 噩梦 -->
                <div
                  class="flex items-center gap-1.5 px-2.5 py-1 border rounded-xl transition-all"
                  :class="
                    validationResult.invalidFields.includes('nightmareCount')
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-600 dark:text-red-400'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  "
                >
                  <span class="text-slate-400 dark:text-slate-500 font-medium">噩梦</span>
                  <span class="font-black"
                    >-{{ weeklydailyFormValues.nightmareCount || 0 }}</span
                  >
                </div>

                <!-- 觉醒战 -->
                <div
                  class="flex items-center gap-1.5 px-2.5 py-1 border rounded-xl transition-all"
                  :class="
                    validationResult.invalidFields.includes('awakening')
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-600 dark:text-red-400'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  "
                >
                  <span class="text-slate-400 dark:text-slate-500 font-medium">觉醒</span>
                  <span class="font-black"
                    >-{{ weeklydailyFormValues.awakening || 0 }}</span
                  >
                </div>

                <!-- 战场 -->
                <div
                  class="flex items-center gap-1.5 px-2.5 py-1 border rounded-xl transition-all"
                  :class="
                    validationResult.invalidFields.includes('battlefield')
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-600 dark:text-red-400'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  "
                >
                  <span class="text-slate-400 dark:text-slate-500 font-medium">战场</span>
                  <span class="font-black"
                    >-{{ weeklydailyFormValues.battlefield || 0 }}</span
                  >
                </div>

                <!-- 成长副本 -->
                <div
                  class="flex items-center gap-1.5 px-2.5 py-1 border rounded-xl transition-all"
                  :class="
                    validationResult.invalidFields.includes('dailyRuns')
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-600 dark:text-red-400'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  "
                >
                  <span class="text-slate-400 dark:text-slate-500 font-medium">副本</span>
                  <span class="font-black"
                    >-{{ weeklydailyFormValues.dailyRuns || 0 }}</span
                  >
                </div>

                <!-- 古树小游戏 -->
                <div
                  class="flex items-center gap-1.5 px-2.5 py-1 border rounded-xl transition-all"
                  :class="
                    validationResult.invalidFields.includes('minigameCount')
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-600 dark:text-red-400'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  "
                >
                  <span class="text-slate-400 dark:text-slate-500 font-medium"
                    >小游戏</span
                  >
                  <span class="font-black"
                    >-{{ weeklydailyFormValues.minigameCount || 0 }}</span
                  >
                </div>

                <!-- 次元袭击 -->
                <div
                  class="flex items-center gap-1.5 px-2.5 py-1 border rounded-xl transition-all"
                  :class="
                    validationResult.invalidFields.includes('dimensionalCount')
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-600 dark:text-red-400'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  "
                >
                  <span class="text-slate-400 dark:text-slate-500 font-medium">次元</span>
                  <span class="font-black"
                    >-{{ weeklydailyFormValues.dimensionalCount || 0 }}</span
                  >
                </div>
              </div>
            </div>
          </template>

          <!-- 弹窗表单主体 -->
          <div
            class="p-3 space-y-6 overflow-y-auto custom-scroll flex-1 bg-slate-50 dark:bg-slate-800/50 min-h-0"
          >
            <!-- 第一个分组：消耗奥德分组内容 -->
            <div v-if="activeTab === 'consume'" class="space-y-6">
              <template
                v-if="
                  gameplayCharForm?.energy > 0 ||
                  gameplayCharForm?.storedEnergy > 0 ||
                  isFreeDungeon ||
                  hasSanctuaryDungeons
                "
              >
                <!-- 副本类型与吉纳收益联动配置卡片 -->
                <div
                  class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 p-3 rounded-3xl space-y-5 shadow-sm"
                >
                  <div class="flex items-center justify-between">
                    <div class="flex items-center gap-3">
                      <div class="w-2.5 h-2.5 rounded-full bg-amber-500"></div>
                      <div
                        class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                      >
                        副本消耗与吉纳收益计算
                      </div>
                    </div>
                  </div>

                  <!-- 1. 选择副本大类 -->
                  <div class="space-y-2">
                    <label class="text-xs font-bold text-slate-500 dark:text-slate-400"
                      >选择副本类型</label
                    >
                    <div
                      class="grid gap-2"
                      :class="
                        dungeonTypeTabs.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                      "
                    >
                      <button
                        type="button"
                        v-for="tab in dungeonTypeTabs"
                        :key="tab.key"
                        class="py-2.5 px-3 rounded-2xl font-black text-xs transition-all border shadow-sm cursor-pointer"
                        :class="
                          consumeForm.dungeonType === tab.key
                            ? 'bg-[#45a6d5] text-white border-[#45a6d5] shadow-sky-500/20'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                        "
                        @click="handleSelectDungeonType(tab.key)"
                      >
                        {{ tab.label }}
                      </button>
                    </div>
                  </div>
                  <template
                    v-if="
                      !(
                        consumeForm.dungeonType == 'sanctuary' &&
                        filteredDungeonList[consumeForm.selectedDungeonIndex]?.isFinished
                      )
                    "
                  >
                    <!-- 2. 账号分组共享挑战次数与衰减提示联动 -->
                    <div
                      v-if="consumeForm.dungeonType !== 'sanctuary'"
                      class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-2"
                    >
                      <div class="flex items-center justify-between">
                        <label
                          class="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-2"
                        >
                          <span>
                            {{
                              consumeForm.dungeonType === "expedition"
                                ? "远征副本"
                                : "超越副本"
                            }}
                            分组共享本周已挑战次数
                          </span>
                          <span
                            class="text-[10px] font-bold text-slate-400 dark:text-slate-500"
                            >（同组账号共享）</span
                          >
                        </label>
                        <span
                          class="text-[10px] font-black px-2.5 py-0.5 rounded-full"
                          :class="
                            currentDecayAllBound
                              ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-400 border border-amber-200/60 dark:border-amber-900'
                              : 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-900'
                          "
                        >
                          当前收益率:
                          {{ currentDecayRate * 100 }}%{{
                            currentDecayAllBound ? "（全部绑定吉纳）" : ""
                          }}
                        </span>
                      </div>

                      <div class="flex items-center justify-between pt-1">
                        <div class="text-xs font-bold text-slate-600 dark:text-slate-300">
                          该组账号下累计通关:
                          <strong
                            class="text-sm font-black text-[#45a6d5] dark:text-sky-400"
                            >{{ currentActiveRuns }}</strong
                          >
                          次
                        </div>
                        <div
                          class="text-[11px] font-bold text-slate-500 dark:text-slate-400"
                        >
                          当前收益阶梯:
                          <span class="text-amber-600 dark:text-amber-400 font-black">{{
                            currentDecayRuleLabel
                          }}</span>
                        </div>
                      </div>
                    </div>

                    <!-- 3. 选择具体副本 -->
                    <div class="space-y-2">
                      <label class="text-xs font-bold text-slate-500 dark:text-slate-400"
                        >选择具体副本</label
                      >
                      <select
                        v-model="consumeForm.selectedDungeonIndex"
                        class="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-[#45a6d5] dark:focus:border-sky-500 outline-none font-bold text-xs text-slate-800 dark:text-slate-200 transition-all cursor-pointer"
                      >
                        <option
                          v-if="filteredDungeonList.length === 0"
                          :value="null"
                          disabled
                        >
                          暂无可选副本
                        </option>

                        <option
                          v-for="(item, index) in filteredDungeonList"
                          :key="item.key || index"
                          :value="index"
                          :disabled="item.isFinished"
                          class="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                        >
                          {{ "⭐".repeat(item.stars) }}
                          - {{ item.name }}
                          {{
                            consumeForm.value?.dungeonType === "sanctuary"
                              ? `(已消耗: ${item.currentRuns}/${item.maxLimit})${
                                  item.isFinished ? " 【已打完】" : ""
                                }`
                              : ""
                          }}
                        </option>
                      </select>
                    </div>
                    <!-- 4. 选择难度 / 阶段 -->
                    <div
                      class="space-y-3"
                      v-if="
                        !(
                          consumeForm.dungeonType === 'sanctuary' &&
                          filteredDungeonList[consumeForm.selectedDungeonIndex]
                            ?.isFinished
                        )
                      "
                    >
                      <label class="text-xs font-bold text-slate-500 dark:text-slate-400"
                        >选择难度 / 阶段</label
                      >

                      <div class="grid grid-cols-2 gap-2">
                        <button
                          v-for="(diff, idx) in currentDifficultiesList"
                          :key="idx"
                          type="button"
                          class="py-2.5 px-3 rounded-xl font-black text-xs transition-all border text-center flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                          :class="
                            consumeForm.selectedDiffIndex === idx
                              ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                          "
                          @click="consumeForm.selectedDiffIndex = idx"
                        >
                          <span>{{ diff.mode }}</span>
                          <span class="text-[10px] opacity-80">
                            (基础耗能:
                            {{ diff.energy }})
                          </span>
                        </button>
                      </div>
                    </div>

                    <!-- 5. 消耗模式 / 档位选择（非会员锁定单倍，会员可在“单倍/双倍”中切换选择） -->
                    <div class="space-y-2">
                      <div class="flex items-center justify-between">
                        <span class="text-xs font-bold text-slate-500 dark:text-slate-400"
                          >消耗与奖励档位</span
                        >
                        <span
                          class="text-xs font-black text-amber-600 dark:text-amber-400"
                        >
                          消耗奥德:
                          {{ singleEnergyCost }}
                          点
                        </span>
                      </div>

                      <!-- 档位选择按钮组 -->
                      <div class="grid grid-cols-2 gap-2">
                        <!-- 档位 1：标准单倍（非会员固定选这个，会员也可以主动选它来省奥德） -->
                        <button
                          type="button"
                          class="py-2.5 px-3 rounded-xl font-bold text-xs transition-all border text-center flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                          :class="
                            consumeForm.useDoubleEnergy === false
                              ? 'bg-sky-600 dark:bg-sky-500 text-white border-sky-600 dark:border-sky-500 shadow-sm'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                          "
                          @click="consumeForm.useDoubleEnergy = false"
                        >
                          <span>标准单倍消耗</span>
                          <span class="text-[10px] opacity-80">
                            耗能
                            {{ currentSelectedDiff?.energy || 0 }}
                          </span>
                        </button>

                        <!-- 档位 2：会员双倍（仅会员可选，非会员置灰加锁提示） -->
                        <button
                          type="button"
                          :disabled="!getCharGroup?.premiumMember"
                          class="py-2.5 px-3 rounded-xl font-bold text-xs transition-all border text-center flex flex-col items-center justify-center gap-0.5"
                          :class="[
                            !getCharGroup?.premiumMember
                              ? 'opacity-40 bg-slate-100 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700/80 cursor-not-allowed'
                              : consumeForm.useDoubleEnergy !== false
                              ? 'bg-amber-500 text-white border-amber-500 shadow-sm cursor-pointer'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer',
                          ]"
                          @click="
                            getCharGroup?.premiumMember &&
                              (consumeForm.useDoubleEnergy = true)
                          "
                        >
                          <span>
                            双倍消耗
                            <span
                              v-if="!getCharGroup?.premiumMember"
                              class="text-[9px] font-normal opacity-75"
                              >(需会员)</span
                            >
                          </span>
                          <span class="text-[10px] opacity-80">
                            耗能
                            {{ (currentSelectedDiff?.energy || 0) * 2 }}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div
                      class="pt-2 flex flex-col gap-2"
                      v-if="consumeForm.dungeonType != 'sanctuary'"
                    >
                      <div
                        class="flex items-start gap-2 px-3 py-2.5 rounded-xl text-[11px] font-medium transition-all"
                        :class="
                          consumeForm?.activeCalcTab === 'runs'
                            ? 'bg-sky-50/90 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900/60 text-sky-800 dark:text-sky-300 shadow-2xs'
                            : 'bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300 shadow-2xs'
                        "
                      >
                        <div class="flex flex-col gap-0.5 leading-relaxed">
                          <span
                            class="text-[10px] font-bold flex items-center gap-1 text-rose-600 dark:text-rose-400 bg-rose-50/80 dark:bg-rose-950/40 px-2 py-0.5 rounded-md border border-rose-200/60 dark:border-rose-900/50 w-fit"
                          >
                            <span
                              class="inline-block w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"
                            ></span>
                            请务必先选中对应的目标副本和难度，再进行输入计算。
                          </span>
                          <span v-if="consumeForm?.activeCalcTab === 'runs'">
                            <strong>[ 消耗次数计算 ]</strong>
                            输入或点击快捷按钮选择打怪次数，自动换算总奥德与吉纳。
                          </span>
                          <span v-else-if="consumeForm?.activeCalcTab === 'energy'">
                            <strong>[ 消耗奥德计算 ]</strong>
                            输入或点击快捷按钮选择奥德数，自动换算可刷次数与吉纳。
                          </span>
                          <span
                            v-else-if="consumeForm?.activeCalcTab === 'calcEnergyDiff'"
                          >
                            <strong>[ 消耗奥德差异计算 ]</strong>
                            输入游戏内当前奥德数，自动换算可刷次数与吉纳。
                          </span>
                          <span v-else>
                            <strong>[ 未知计算类型 ]</strong>
                            请检查计算类型是否正确。
                          </span>
                        </div>
                      </div>

                      <!-- 同一行布局：左侧 Tab，右侧输入框与快捷按钮 -->
                      <div class="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        <!-- 左侧：Tab 切换按钮组 -->
                        <div
                          class="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0"
                        >
                          <button
                            type="button"
                            class="px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer"
                            :class="
                              consumeForm?.activeCalcTab === 'runs'
                                ? 'bg-white dark:bg-slate-900 text-[#45a6d5] dark:text-sky-400 shadow-2xs'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                            "
                            @click="
                              () => {
                                consumeForm.activeCalcTab = 'runs';
                                consumeForm.calcInput = 1;
                              }
                            "
                          >
                            消耗次数计算
                          </button>

                          <button
                            type="button"
                            class="px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer"
                            :class="
                              consumeForm?.activeCalcTab === 'energy'
                                ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-2xs'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                            "
                            @click="
                              () => {
                                consumeForm.activeCalcTab = 'energy';
                                consumeForm.calcInput = singleEnergyCost;
                              }
                            "
                          >
                            消耗奥德计算
                          </button>
                          <button
                            type="button"
                            class="px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer"
                            :class="
                              consumeForm?.activeCalcTab === 'calcEnergyDiff'
                                ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-2xs'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                            "
                            @click="
                              () => {
                                consumeForm.activeCalcTab = 'calcEnergyDiff';
                                consumeForm.calcInput = 0;
                                consumeForm.calcEnergy = null;
                                consumeForm.calcsStoredEnergy = null;

                                // consumeForm.calcEnergy = gameplayCharForm?.energy || 0;
                                // consumeForm.calcsStoredEnergy =
                                //   gameplayCharForm?.storedEnergy || 0;
                              }
                            "
                          >
                            消耗奥德差值计算
                          </button>
                        </div>

                        <!-- 右侧：输入框与动态快捷增加按钮组 -->
                        <div
                          class="flex items-center gap-2 w-full min-w-0"
                          v-if="consumeForm.activeCalcTab !== 'calcEnergyDiff'"
                        >
                          <!-- 左侧：减号或递减按钮区 -->
                          <div class="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              @click="
                                () => {
                                  if (consumeForm?.activeCalcTab === 'runs') {
                                    if (Number(consumeForm.calcInput) > 1) {
                                      consumeForm.calcInput =
                                        (Number(consumeForm.calcInput) || 0) - 1;
                                    }
                                  } else {
                                    if (
                                      Number(consumeForm.calcInput) > singleEnergyCost
                                    ) {
                                      consumeForm.calcInput =
                                        (Number(consumeForm.calcInput) || 0) -
                                        singleEnergyCost;
                                    }
                                  }
                                }
                              "
                              class="w-16 h-9 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 active:scale-95 text-slate-700 dark:text-slate-200 font-black text-sm flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                            >
                              -{{
                                consumeForm?.activeCalcTab === "runs"
                                  ? 1
                                  : singleEnergyCost
                              }}
                            </button>
                          </div>

                          <!-- 中间：输入框 -->
                          <div class="relative w-28 shrink-0 group">
                            <input
                              v-model.number="consumeForm.calcInput"
                              :placeholder="
                                consumeForm?.activeCalcTab === 'runs'
                                  ? '输入次数...'
                                  : '输入奥德...'
                              "
                              class="w-full h-10 px-2 text-xs bg-white dark:bg-slate-900 border-2 border-purple-400/70 dark:border-purple-500/60 rounded-2xl text-purple-700 dark:text-purple-300 focus:outline-none focus:border-purple-600 dark:focus:border-purple-400 focus:ring-2 focus:ring-purple-500/20 transition-all text-center font-black shadow-sm"
                            />
                          </div>

                          <!-- 右侧：递增快捷按钮组（均分撑满剩余空间） -->
                          <div class="flex items-center gap-1.5 flex-1 min-w-0">
                            <!-- 状态一：次数加法按钮 -->
                            <template v-if="consumeForm?.activeCalcTab === 'runs'">
                              <button
                                v-for="inc in [1, 2, 5, 10]"
                                :key="inc"
                                type="button"
                                @click="
                                  consumeForm.calcInput =
                                    (Number(consumeForm.calcInput) || 0) + inc
                                "
                                class="flex-1 h-9 rounded-xl bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 active:scale-95 text-purple-700 dark:text-purple-300 font-black text-xs flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                              >
                                +{{ inc }}
                              </button>
                            </template>

                            <!-- 状态二：奥德加法按钮 -->
                            <template v-else>
                              <button
                                v-for="mult in [1, 2, 4, 6, 8]"
                                :key="mult"
                                type="button"
                                @click="consumeForm.calcInput = singleEnergyCost * mult"
                                class="flex-1 h-9 rounded-xl bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 active:scale-95 text-purple-700 dark:text-purple-300 font-black text-xs flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                                :title="`增加到 ${singleEnergyCost * mult} 点奥德`"
                              >
                                +{{ singleEnergyCost * mult }}
                              </button>
                            </template>
                          </div>
                        </div>
                        <div
                          v-else
                          class="bg-purple-50/40 dark:bg-purple-950/20 border border-purple-200/60 dark:border-purple-900/40 rounded-2xl flex flex-col w-full"
                        >
                          <div
                            class="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap text-xs font-bold text-slate-700 dark:text-slate-300"
                          >
                            <div class="flex items-center gap-2 flex-1 min-w-0">
                              <span class="shrink-0 text-purple-900 dark:text-purple-300"
                                >实际基础奥德:</span
                              >
                              <input
                                v-model.number="consumeForm.calcEnergy"
                                :placeholder="gameplayCharForm?.energy || 0"
                                class="w-28 h-10 px-2 text-xs bg-white dark:bg-slate-900 border-2 border-purple-400/70 dark:border-purple-500/60 rounded-xl text-purple-700 dark:text-purple-300 focus:outline-none focus:border-purple-600 dark:focus:border-purple-400 focus:ring-2 focus:ring-purple-500/20 transition-all text-center font-black shadow-xs"
                              />
                            </div>

                            <div class="flex items-center gap-2 flex-1 min-w-0">
                              <span class="shrink-0 text-purple-900 dark:text-purple-300"
                                >实际存储奥德:</span
                              >
                              <input
                                v-model.number="consumeForm.calcsStoredEnergy"
                                :placeholder="gameplayCharForm?.storedEnergy || 0"
                                class="w-28 h-10 px-2 text-xs bg-white dark:bg-slate-900 border-2 border-purple-400/70 dark:border-purple-500/60 rounded-xl text-purple-700 dark:text-purple-300 focus:outline-none focus:border-purple-600 dark:focus:border-purple-400 focus:ring-2 focus:ring-purple-500/20 transition-all text-center font-black shadow-xs"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                    <!-- 6. 收益面板展示（支持根据当前计算模式与输入数值实时联动） -->
                    <div
                      class="p-4 bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60 rounded-2xl space-y-3"
                    >
                      <div
                        class="text-xs font-black text-amber-800 dark:text-amber-300 flex items-center justify-between"
                      >
                        <span v-if="consumeForm.activeCalcTab === 'runs'">
                          预计累计基纳总收益 (基于
                          {{ consumeForm.calcInput || 0 }} 次挑战):
                        </span>
                        <span v-else>
                          预计累计基纳总收益 (消耗 {{ consumeForm.calcInput || 0 }} 点奥德
                          / 可刷 {{ currentCalculationResult.possibleRuns }} 次):
                        </span>
                        <span
                          class="text-sm font-black text-amber-700 dark:text-amber-400"
                        >
                          {{ currentCalculationResult.totalGain }} 万
                        </span>
                      </div>

                      <div
                        class="grid grid-cols-2 gap-2 text-[11px] font-bold text-amber-900/70 dark:text-amber-400/80"
                      >
                        <div>
                          非绑定基纳:
                          <span class="font-black text-amber-900 dark:text-amber-200"
                            >{{ currentCalculationResult.kinaGain }} 万</span
                          >
                          <span class="text-[10px] text-slate-400 ml-1 font-normal"
                            >(原: {{ currentCalculationResult.rawKinaGain }}万)</span
                          >
                        </div>
                        <div>
                          绑定基纳:
                          <span class="font-black text-amber-900 dark:text-amber-200"
                            >{{ currentCalculationResult.boundKinaGain }} 万</span
                          >
                          <span class="text-[10px] text-slate-400 ml-1 font-normal"
                            >(原: {{ currentCalculationResult.rawBoundKinaGain }}万)</span
                          >
                        </div>
                      </div>

                      <!-- 收益换算提示 -->
                      <div
                        class="pt-2.5 mt-1 border-t border-amber-200/60 dark:border-amber-900/40 flex items-center justify-between text-[11px]"
                      >
                        <div
                          class="flex items-center gap-1.5 text-amber-800/80 dark:text-amber-300/80"
                        >
                          <span
                            class="px-1.5 py-0.5 rounded bg-amber-500/10 font-black text-[10px]"
                          >
                            收益率:
                            {{
                              Math.round((currentCalculationResult.decayRate ?? 1) * 100)
                            }}%
                          </span>
                          <span class="text-slate-400 dark:text-slate-500">|</span>
                          <span>
                            原始总收益:
                            <span class="font-mono font-bold"
                              >{{ currentCalculationResult.rawTotalGain }} 万</span
                            >
                          </span>
                        </div>
                        <div class="text-amber-600 dark:text-amber-400 font-bold">
                          {{
                            currentCalculationResult.allBound
                              ? `超过阈值，${currentCalculationResult.rawKinaGain} 万非绑定基纳已转为绑定吉纳`
                              : "收益不衰减 (100%)"
                          }}
                        </div>
                      </div>
                    </div>
                  </template>
                </div>
              </template>
              <template v-else>
                <!-- 能量不足占位符 -->
                <div
                  class="p-8 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 rounded-3xl flex flex-col items-center justify-center text-center space-y-4 shadow-inner"
                >
                  <div
                    class="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-900 shadow-sm flex items-center justify-center text-amber-500 dark:text-amber-400"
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
                        d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                      ></path>
                    </svg>
                  </div>
                  <div class="space-y-1">
                    <div class="text-sm font-black text-slate-700 dark:text-slate-200">
                      当前角色奥德能量不足
                    </div>
                    <div class="text-xs font-bold text-slate-400 dark:text-slate-400">
                      请先前往“奥德存储补充”配置能量后，再进行副本消耗计算
                    </div>
                  </div>
                  <button
                    type="button"
                    class="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs transition-all shadow-md shadow-amber-500/20 flex items-center gap-1.5 cursor-pointer"
                    @click="activeTab = 'supplement'"
                  >
                    <span>⚡ 立即去补充奥德</span>
                  </button>
                </div>
              </template>
            </div>
            <!-- 第二个分组：补充内容 -->
            <template v-if="activeTab === 'supplement' && gameplayCharForm?.characterId">
              <!-- 奥德存储补充配置卡片 -->
              <div
                class="p-3 bg-white dark:bg-slate-900 border-2 rounded-3xl space-y-5 shadow-sm transition-all"
                ref="energySection"
                :class="
                  validationResult.invalidFields.includes('storedEnergy') ||
                  validationResult.invalidFields.includes('energy')
                    ? 'border-red-500 bg-red-50/20 dark:bg-red-950/20'
                    : 'border-slate-200 dark:border-slate-700/80'
                "
              >
                <!-- 顶栏标题 -->
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-3">
                    <div class="w-2.5 h-2.5 rounded-full bg-indigo-500"></div>
                    <div
                      class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2"
                    >
                      奥德补充
                      <span
                        class="text-[11px] px-2 py-0.5 rounded-full font-bold transition-colors"
                        :class="{
                          'bg-[#45a6d5]/10 dark:bg-sky-950/80 text-[#45a6d5] dark:text-sky-400':
                            2000 - totalsStoredEnergyCount > 200,
                          'bg-amber-500/10 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400':
                            2000 - totalsStoredEnergyCount <= 200 &&
                            2000 - totalsStoredEnergyCount > 0,
                          'bg-rose-500/10 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 animate-pulse':
                            2000 - totalsStoredEnergyCount <= 0,
                        }"
                      >
                        {{
                          2000 - totalsStoredEnergyCount > 0
                            ? `可补充 ${2000 - totalsStoredEnergyCount} 点`
                            : "已经满了不可补充"
                        }}
                      </span>
                    </div>

                    <span
                      v-if="validationResult.invalidFields.includes('storedEnergy')"
                      class="text-[10px] text-red-500 dark:text-red-400 font-bold"
                    >
                      {{ validationResult.errors.storedEnergy }}
                    </span>
                    <span
                      v-if="validationResult.invalidFields.includes('energy')"
                      class="text-[10px] text-red-500 dark:text-red-400 font-bold"
                    >
                      {{ validationResult.errors.energy }}
                    </span>
                  </div>
                  <!-- 存储上限提示 -->
                  <span class="text-[10px] font-bold text-slate-400 dark:text-slate-500">
                    存储上限: 2000 点
                  </span>
                </div>

                <!-- 🌟 核心凸显区：当前基础奥德 & 当前已补充存储奥德 -->
                <div
                  class="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gradient-to-br from-slate-50 via-indigo-50/20 to-slate-100/50 dark:from-slate-900 dark:via-indigo-950/20 dark:to-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-inner p-3"
                >
                  <!-- ==================== 左侧：基础奥德卡片 ==================== -->
                  <div
                    class="flex flex-col p-3 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700/90 shadow-sm hover:border-sky-300 dark:hover:border-sky-600 transition-all gap-2.5"
                  >
                    <!-- 顶栏：标题说明 -->
                    <div class="flex items-center justify-between">
                      <span
                        class="text-xs font-bold text-slate-500 dark:text-slate-400 tracking-wide"
                        >当前基础奥德</span
                      >
                    </div>

                    <!-- 主体：原数值与新修改值对比区 -->
                    <div
                      class="flex items-center justify-between gap-2 p-2 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-100 dark:border-slate-700"
                    >
                      <!-- 左侧：原数值 -->
                      <div class="flex flex-col">
                        <span
                          class="text-[10px] text-slate-400 dark:text-slate-500 font-semibold"
                          >原数值</span
                        >
                        <div class="flex items-baseline gap-1 mt-0.5">
                          <span
                            class="text-xl font-black text-slate-700 dark:text-slate-200 tracking-tight"
                          >
                            {{ gameplayCharForm.energy || 0 }}
                          </span>
                          <span
                            class="text-xs font-bold text-slate-400 dark:text-slate-500"
                            >点</span
                          >
                        </div>
                      </div>

                      <!-- 中间：醒目箭头指示（仅在有改动时出现） -->
                      <div
                        v-if="
                          supplementFormValues.energy !== undefined &&
                          supplementFormValues.energy !== '' &&
                          Number(supplementFormValues.energy) !==
                            Number(gameplayCharForm.energy || 0)
                        "
                        class="flex items-center text-sky-500 dark:text-sky-400 font-bold animate-pulse"
                      >
                        <svg
                          class="w-5 h-5"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="3"
                            d="M14 5l7 7m0 0l-7 7m7-7H3"
                          />
                        </svg>
                      </div>

                      <!-- 右侧：高亮修改值 -->
                      <div
                        v-if="
                          supplementFormValues.energy !== undefined &&
                          supplementFormValues.energy !== '' &&
                          Number(supplementFormValues.energy) !==
                            Number(gameplayCharForm.energy || 0)
                        "
                        class="flex flex-col items-end px-3 py-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 dark:from-sky-600 dark:to-blue-700 text-white shadow-md shadow-sky-500/30 animate-fadeIn"
                      >
                        <span class="text-[10px] text-sky-100 font-bold tracking-wider"
                          >调整为</span
                        >
                        <div class="flex items-baseline gap-1 mt-0.5">
                          <span class="text-xl font-black text-white tracking-tight">
                            {{ supplementFormValues.energy }}
                          </span>
                          <span class="text-xs font-bold text-sky-100">点</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- ==================== 右侧：补充存储奥德卡片 ==================== -->
                  <div
                    class="flex flex-col p-3 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700/90 shadow-sm hover:border-indigo-300 dark:hover:border-indigo-600 transition-all gap-2.5"
                  >
                    <!-- 顶栏：标题说明与上限百分比/状态 -->
                    <div class="flex items-center justify-between">
                      <span
                        class="text-xs font-bold text-slate-500 dark:text-slate-400 tracking-wide"
                        >当前已补充存储奥德</span
                      >
                      <!-- 上限红蓝动态告警标签 -->
                      <span
                        class="px-2 py-0.5 rounded-md text-[10px] font-bold"
                        :class="
                          (gameplayCharForm.storedEnergy || 0) + totalSupplementPoints >
                          2000
                            ? 'bg-rose-50 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 animate-pulse'
                            : 'bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 border border-indigo-200/50 dark:border-indigo-900'
                        "
                      >
                        总计: {{ totalsStoredEnergyCount }} / 2000
                      </span>
                    </div>

                    <!-- 主体：原存储值与上限进度展示区 -->
                    <div
                      class="flex items-center justify-between gap-2 p-2 bg-indigo-50/30 dark:bg-indigo-950/20 rounded-xl border border-indigo-100/60 dark:border-indigo-900/40"
                    >
                      <!-- 左侧：原存储数值 -->
                      <div class="flex flex-col">
                        <span
                          class="text-[10px] text-indigo-400 dark:text-indigo-400/80 font-semibold"
                          >原补充</span
                        >
                        <div class="flex items-baseline gap-1 mt-0.5">
                          <span
                            class="text-xl font-black text-indigo-900 dark:text-indigo-200 tracking-tight"
                          >
                            {{ gameplayCharForm.storedEnergy || 0 }}
                          </span>
                          <span
                            class="text-xs font-bold text-indigo-400 dark:text-indigo-400/80"
                            >点</span
                          >
                        </div>
                      </div>

                      <!-- 右侧：当前总计状态看板 -->
                      <div
                        class="flex flex-col items-end px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/60 shadow-sm"
                      >
                        <span
                          class="text-[10px] text-slate-400 dark:text-slate-500 font-bold tracking-wider"
                          >补充上限</span
                        >
                        <div class="flex items-baseline gap-1 mt-0.5">
                          <strong
                            class="text-base font-black tracking-tight"
                            :class="
                              (gameplayCharForm.storedEnergy || 0) +
                                totalSupplementPoints >
                              2000
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-indigo-600 dark:text-indigo-400'
                            "
                          >
                            {{ totalsStoredEnergyCount }}
                          </strong>
                          <span
                            class="text-xs font-bold text-slate-400 dark:text-slate-500"
                            >/ 2000 点</span
                          >
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-4">
                  <!-- 基础奥德能量 -->
                  <div>
                    <div class="flex items-center justify-between mb-1">
                      <label class="text-xs font-bold text-slate-500 dark:text-slate-400"
                        >修改当前奥德能量</label
                      >
                      <span
                        class="text-[10px] font-black text-[#45a6d5] dark:text-sky-400"
                      >
                        {{
                          getCharGroup?.premiumMember || getCharGroup?.premiumMember
                            ? "当前为会员上限840"
                            : "当前为非会员上限560"
                        }}
                      </span>
                    </div>
                    <input
                      v-model.number="supplementFormValues.energy"
                      class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-200 transition-all shadow-sm"
                      :class="
                        validationResult.invalidFields.includes('energy')
                          ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                          : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5] dark:focus:border-sky-500'
                      "
                    />
                  </div>

                  <!-- 存储补充能量 -->
                  <div>
                    <div class="flex items-center justify-between mb-1">
                      <label class="text-xs font-bold text-slate-500 dark:text-slate-400"
                        >修改当前补充奥德能量</label
                      >
                    </div>
                    <input
                      v-model.number="supplementFormValues.storedEnergy"
                      class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 outline-none font-bold text-sm text-slate-800 dark:text-slate-200 transition-all shadow-sm"
                      :class="
                        validationResult.invalidFields.includes('storedEnergy')
                          ? 'border-red-500 focus:border-red-600 bg-red-50/20 dark:bg-red-950/20'
                          : 'border-slate-200 dark:border-slate-700/80 focus:border-[#45a6d5] dark:focus:border-sky-500'
                      "
                    />
                  </div>
                </div>

                <!-- 计数器操作区域 -->
                <div
                  class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-4"
                >
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <!-- 大奥德计数器 -->
                    <div
                      class="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl space-y-2"
                    >
                      <div
                        class="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300"
                      >
                        <span>大奥德 (每个 +40 点)</span>
                        <span class="text-amber-600 dark:text-amber-400 font-black"
                          >+{{ bigOdTotalPoints }}点</span
                        >
                      </div>
                      <div class="flex items-center gap-2">
                        <button
                          type="button"
                          class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black flex items-center justify-center transition-all cursor-pointer"
                          @click="handleUpdateOdCount('big', -1)"
                        >
                          -
                        </button>
                        <input
                          v-model.number="supplementFormValues.bigOdCount"
                          min="0"
                          class="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-black text-sm text-slate-800 dark:text-slate-200 outline-none"
                        />
                        <button
                          type="button"
                          class="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/80 text-amber-700 dark:text-amber-400 font-black flex items-center justify-center transition-all cursor-pointer"
                          @click="handleUpdateOdCount('big', 1)"
                          :disabled="totalsStoredEnergyCount > 2000"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <!-- 小奥德计数器 -->
                    <div
                      class="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl space-y-2"
                    >
                      <div
                        class="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300"
                      >
                        <span>小奥德 (每个 +10 点)</span>
                        <span class="text-sky-600 dark:text-sky-400 font-black"
                          >+{{ smallOdTotalPoints }}点</span
                        >
                      </div>
                      <div class="flex items-center gap-2">
                        <button
                          type="button"
                          class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black flex items-center justify-center transition-all cursor-pointer"
                          @click="handleUpdateOdCount('small', -1)"
                        >
                          -
                        </button>
                        <input
                          v-model.number="supplementFormValues.smallOdCount"
                          min="0"
                          class="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-black text-sm text-slate-800 dark:text-slate-200 outline-none"
                        />
                        <button
                          type="button"
                          class="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/80 text-sky-700 dark:text-sky-400 font-black flex items-center justify-center transition-all cursor-pointer"
                          @click="handleUpdateOdCount('small', 1)"
                          :disabled="totalsStoredEnergyCount > 2000"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>

                  <!-- 🌟 底部结算实时显示：本次操作补充量 & 补充后最终总量 -->
                  <div
                    class="pt-3 border-t border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                  >
                    <span class="font-bold text-slate-500 dark:text-slate-400">
                      已选:
                      <strong class="text-slate-800 dark:text-slate-200"
                        >{{
                          (supplementFormValues.bigOdCount || 0) +
                          (supplementFormValues.smallOdCount || 0)
                        }}
                        个</strong
                      >
                      | 本次增加:
                      <strong class="text-indigo-600 dark:text-indigo-400"
                        >+{{ totalSupplementPoints }} 点</strong
                      >
                    </span>
                  </div>
                </div>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-6 gap-4 items-stretch">
                <!-- 噩梦补充卡片 -->
                <div
                  class="p-4 bg-white dark:bg-slate-900 border-2 rounded-3xl space-y-5 shadow-sm transition-all md:col-span-3 h-full flex flex-col"
                  ref="nightmareSection"
                  :class="
                    validationResult.invalidFields.includes('storedNightmareCount')
                      ? 'border-red-500 bg-red-50/20 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-700/80'
                  "
                >
                  <!-- 顶栏标题 -->
                  <div class="flex items-center justify-between">
                    <div class="flex items-center gap-3">
                      <div class="w-2.5 h-2.5 rounded-full bg-purple-500"></div>

                      <div class="flex items-center justify-between">
                        <!-- 标题与动态提示 -->
                        <div
                          class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2"
                        >
                          <span>噩梦补充</span>
                          <span
                            class="text-[11px] px-2 py-0.5 rounded-full font-bold transition-colors"
                            :class="{
                              'bg-[#45a6d5]/10 dark:bg-sky-950/80 text-[#45a6d5] dark:text-sky-400':
                                30 - totalsToredNightmareCountRuns > 5,
                              'bg-amber-500/10 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400':
                                30 - totalsToredNightmareCountRuns <= 5 &&
                                30 - totalsToredNightmareCountRuns > 0,
                              'bg-rose-500/10 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 animate-pulse':
                                30 - totalsToredNightmareCountRuns <= 0,
                            }"
                          >
                            {{
                              30 - totalsToredNightmareCountRuns > 0
                                ? `可补充 ${30 - totalsToredNightmareCountRuns} 次`
                                : "不可补充"
                            }}
                          </span>
                        </div>
                      </div>

                      <span
                        v-if="
                          validationResult.invalidFields.includes('storedNightmareCount')
                        "
                        class="text-[10px] text-red-500 dark:text-red-400 font-bold"
                      >
                        {{ validationResult.errors.storedNightmareCount }}
                      </span>
                    </div>
                    <!-- 提示标签 -->
                    <span
                      class="text-[10px] font-bold text-slate-400 dark:text-slate-500"
                    >
                      角色总上限：30次
                    </span>
                  </div>

                  <!-- 计数器操作区域 -->
                  <div
                    class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-4"
                  >
                    <div
                      class="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl space-y-2"
                    >
                      <div
                        class="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300"
                      >
                        <span>噩梦次数补充 (每次增加 1 次)</span>
                        <span class="text-purple-600 dark:text-purple-400 font-black"
                          >+{{ supplementFormValues.storedNightmareCount || 0 }} 次</span
                        >
                      </div>
                      <div class="flex items-center gap-2">
                        <button
                          type="button"
                          class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black flex items-center justify-center transition-all cursor-pointer"
                          @click="
                            supplementFormValues.storedNightmareCount = Math.max(
                              0,
                              (supplementFormValues.storedNightmareCount || 0) - 1
                            )
                          "
                        >
                          -
                        </button>
                        <input
                          v-model.number="supplementFormValues.storedNightmareCount"
                          min="0"
                          class="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-black text-sm text-slate-800 dark:text-slate-200 outline-none"
                        />
                        <button
                          type="button"
                          class="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/80 text-purple-700 dark:text-purple-400 font-black flex items-center justify-center transition-all cursor-pointer"
                          @click="
                            supplementFormValues.storedNightmareCount =
                              (supplementFormValues.storedNightmareCount || 0) + 1
                          "
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <!-- 🌟 底部结算实时显示：单角色统计 -->
                    <div
                      class="pt-3 border-t border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                    >
                      <span class="font-bold text-slate-500 dark:text-slate-400">
                        当前角色噩梦补充:
                        <strong class="text-purple-600 dark:text-purple-400"
                          >+{{
                            supplementFormValues.storedNightmareCount || 0
                          }}
                          次</strong
                        >
                      </span>
                      <span class="font-bold text-slate-500 dark:text-slate-400">
                        噩梦补充总计:
                        <strong
                          class="text-sm font-black text-purple-600 dark:text-purple-400"
                        >
                          {{ totalsToredNightmareCountRuns }}
                          / 30 次
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                <!-- 觉醒战补充卡片 -->
                <div
                  class="p-6 bg-white dark:bg-slate-900 border-2 rounded-3xl space-y-5 shadow-sm transition-all md:col-span-3 h-full flex flex-col"
                  ref="awakeningSection"
                  :class="
                    validationResult.invalidFields.includes('storedAwakening')
                      ? 'border-red-500 bg-red-50/20 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-700/80'
                  "
                >
                  <!-- 顶栏标题 -->
                  <div class="flex items-center justify-between">
                    <div class="flex items-center gap-3">
                      <div class="w-2.5 h-2.5 rounded-full bg-purple-500"></div>

                      <div class="flex items-center justify-between">
                        <!-- 标题与动态提示 -->
                        <div
                          class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2"
                        >
                          <span>觉醒战补充</span>
                          <span
                            class="text-[11px] px-2 py-0.5 rounded-full font-bold transition-colors"
                            :class="{
                              'bg-[#45a6d5]/10 dark:bg-sky-950/80 text-[#45a6d5] dark:text-sky-400':
                                30 - totalStoredAwakeningRuns > 5,
                              'bg-amber-500/10 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400':
                                30 - totalStoredAwakeningRuns <= 5 &&
                                30 - totalStoredAwakeningRuns > 0,
                              'bg-rose-500/10 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 animate-pulse':
                                30 - totalStoredAwakeningRuns <= 0,
                            }"
                          >
                            {{
                              30 - totalStoredAwakeningRuns > 0
                                ? `可补充 ${30 - totalStoredAwakeningRuns} 次`
                                : "不可补充"
                            }}
                          </span>
                        </div>
                      </div>

                      <span
                        v-if="validationResult.invalidFields.includes('storedAwakening')"
                        class="text-[10px] text-red-500 dark:text-red-400 font-bold"
                      >
                        {{ validationResult.errors.storedAwakening }}
                      </span>
                    </div>
                    <!-- 提示标签 -->
                    <span
                      class="text-[10px] font-bold text-slate-400 dark:text-slate-500"
                    >
                      账号总上限：30次
                    </span>
                  </div>

                  <!-- 计数器操作区域 -->
                  <div
                    class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-4"
                  >
                    <div
                      class="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl space-y-2"
                    >
                      <div
                        class="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300"
                      >
                        <span>觉醒战次数补充 (每次增加 1 次)</span>
                        <span class="text-purple-600 dark:text-purple-400 font-black"
                          >+{{ supplementFormValues.storedAwakening || 0 }} 次</span
                        >
                      </div>
                      <div class="flex items-center gap-2">
                        <button
                          type="button"
                          class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black flex items-center justify-center transition-all cursor-pointer"
                          @click="
                            supplementFormValues.storedAwakening = Math.max(
                              0,
                              (supplementFormValues.storedAwakening || 0) - 1
                            )
                          "
                        >
                          -
                        </button>
                        <input
                          v-model.number="supplementFormValues.storedAwakening"
                          min="0"
                          class="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-black text-sm text-slate-800 dark:text-slate-200 outline-none"
                        />
                        <button
                          type="button"
                          class="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/80 text-purple-700 dark:text-purple-400 font-black flex items-center justify-center transition-all cursor-pointer"
                          @click="
                            supplementFormValues.storedAwakening =
                              (supplementFormValues.storedAwakening || 0) + 1
                          "
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <!-- 🌟 底部结算实时显示：单角色统计 -->
                    <div
                      class="pt-3 border-t border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                    >
                      <span class="font-bold text-slate-500 dark:text-slate-400">
                        当前账号觉醒战补充（组内共享）:
                        <strong class="text-purple-600 dark:text-purple-400"
                          >+{{ supplementFormValues.storedAwakening || 0 }} 次</strong
                        >
                      </span>
                      <span class="font-bold text-slate-500 dark:text-slate-400">
                        觉醒战补充总计:
                        <strong
                          class="text-sm font-black text-purple-600 dark:text-purple-400"
                        >
                          {{ totalStoredAwakeningRuns }}
                          / 30 次
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                <!-- 成长副本补充卡片 -->
                <div
                  class="p-6 bg-white dark:bg-slate-900 border-2 rounded-3xl space-y-5 shadow-sm transition-all md:col-span-3 h-full flex flex-col"
                  ref="dailyRunsSection"
                  :class="
                    validationResult.invalidFields.includes('storedDailyRuns')
                      ? 'border-red-500 bg-red-50/20 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-700/80'
                  "
                >
                  <!-- 顶栏标题 -->
                  <div class="flex items-center justify-between">
                    <div class="flex items-center gap-3">
                      <div class="w-2.5 h-2.5 rounded-full bg-amber-500"></div>
                      <div class="flex items-center justify-between">
                        <!-- 标题与动态剩余提示 -->
                        <div
                          class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2"
                        >
                          <span>成长副本补充</span>
                          <span
                            class="text-[11px] px-2 py-0.5 rounded-full font-bold transition-colors"
                            :class="{
                              'bg-[#45a6d5]/10 dark:bg-sky-950/80 text-[#45a6d5] dark:text-sky-400':
                                30 - totalGroupStoredDailyRuns > 5,
                              'bg-amber-500/10 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400':
                                30 - totalGroupStoredDailyRuns <= 5 &&
                                30 - totalGroupStoredDailyRuns > 0,
                              'bg-rose-500/10 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 animate-pulse':
                                30 - totalGroupStoredDailyRuns <= 0,
                            }"
                          >
                            {{
                              30 - totalGroupStoredDailyRuns > 0
                                ? `该账号可补充 ${30 - totalGroupStoredDailyRuns} 次`
                                : "已耗尽不可补充"
                            }}
                          </span>
                        </div>
                      </div>

                      <span
                        v-if="validationResult.invalidFields.includes('storedDailyRuns')"
                        class="text-[10px] text-red-500 dark:text-red-400 font-bold"
                      >
                        {{ validationResult.errors.storedDailyRuns }}
                      </span>
                    </div>
                    <!-- 存储上限提示 -->

                    <span
                      class="text-[10px] font-bold text-slate-400 dark:text-slate-500"
                    >
                      组内总上限: 30 次
                    </span>
                  </div>

                  <!-- 计数器操作区域 -->
                  <div
                    class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-4"
                  >
                    <div
                      class="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl space-y-2"
                    >
                      <div
                        class="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300"
                      >
                        <span>成长副本卷 (每次增加 1 次)</span>
                        <span class="text-amber-600 dark:text-amber-400 font-black"
                          >+{{ supplementFormValues.storedDailyRuns || 0 }} 次</span
                        >
                      </div>
                      <div class="flex items-center gap-2">
                        <button
                          type="button"
                          class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black flex items-center justify-center transition-all cursor-pointer"
                          @click="
                            supplementFormValues.storedDailyRuns = Math.max(
                              0,
                              (supplementFormValues.storedDailyRuns || 0) - 1
                            )
                          "
                        >
                          -
                        </button>
                        <input
                          v-model.number="supplementFormValues.storedDailyRuns"
                          min="0"
                          class="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-black text-sm text-slate-800 dark:text-slate-200 outline-none"
                        />
                        <button
                          type="button"
                          class="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/80 text-amber-700 dark:text-amber-400 font-black flex items-center justify-center transition-all cursor-pointer"
                          @click="
                            supplementFormValues.storedDailyRuns =
                              (supplementFormValues.storedDailyRuns || 0) + 1
                          "
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <!-- 🌟 底部结算实时显示：组内共享统计 -->
                    <div
                      class="pt-3 border-t border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                    >
                      <span class="font-bold text-slate-500 dark:text-slate-400">
                        当前角色本次增加:
                        <strong class="text-amber-600 dark:text-amber-400"
                          >+{{ supplementFormValues.storedDailyRuns || 0 }} 次</strong
                        >
                      </span>
                      <span class="font-bold text-slate-500 dark:text-slate-400">
                        该账号下成长副本补充总计:
                        <strong
                          class="text-sm font-black"
                          :class="
                            totalGroupStoredDailyRuns > 30
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          "
                        >
                          {{ totalGroupStoredDailyRuns }}
                          / 30 次
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                <!-- 古树庆典小游戏补充卡片 -->
                <div
                  class="p-6 bg-white dark:bg-slate-900 border-2 rounded-3xl space-y-5 shadow-sm transition-all md:col-span-3 h-full flex flex-col"
                  ref="minigameSection"
                  :class="
                    validationResult.invalidFields.includes('storedMinigameCount')
                      ? 'border-red-500 bg-red-50/20 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-700/80'
                  "
                >
                  <!-- 顶栏标题 -->
                  <div class="flex items-center justify-between">
                    <div class="flex items-center gap-3">
                      <div class="w-2.5 h-2.5 rounded-full bg-amber-500"></div>

                      <div class="flex items-center justify-between">
                        <!-- 标题与动态剩余提示 -->
                        <div
                          class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2"
                        >
                          <span>古树庆典补充</span>
                          <span
                            class="text-[11px] px-2 py-0.5 rounded-full font-bold transition-colors"
                            :class="{
                              'bg-[#45a6d5]/10 dark:bg-sky-950/80 text-[#45a6d5] dark:text-sky-400':
                                30 - totalGroupStoredMinigameCount > 5,
                              'bg-amber-500/10 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400':
                                30 - totalGroupStoredMinigameCount <= 5 &&
                                30 - totalGroupStoredMinigameCount > 0,
                              'bg-rose-500/10 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 animate-pulse':
                                30 - totalGroupStoredMinigameCount <= 0,
                            }"
                          >
                            {{
                              30 - totalGroupStoredMinigameCount > 0
                                ? `该账号可补充 ${30 - totalGroupStoredMinigameCount} 次`
                                : "已耗尽不可补充"
                            }}
                          </span>
                        </div>
                      </div>

                      <span
                        v-if="
                          validationResult.invalidFields.includes('storedMinigameCount')
                        "
                        class="text-[10px] text-red-500 dark:text-red-400 font-bold"
                      >
                        {{ validationResult.errors.storedMinigameCount }}
                      </span>
                    </div>
                    <!-- 存储上限提示 -->
                    <span
                      class="text-[10px] font-bold text-slate-400 dark:text-slate-500"
                    >
                      组内总上限: 30 次
                    </span>
                  </div>

                  <!-- 计数器操作区域 -->
                  <div
                    class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-4"
                  >
                    <div
                      class="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl space-y-2"
                    >
                      <div
                        class="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300"
                      >
                        <span>古树庆典补充 (每次增加 1 次)</span>
                        <span class="text-amber-600 dark:text-amber-400 font-black"
                          >+{{ supplementFormValues.storedMinigameCount || 0 }} 次</span
                        >
                      </div>
                      <div class="flex items-center gap-2">
                        <button
                          type="button"
                          class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black flex items-center justify-center transition-all cursor-pointer"
                          @click="
                            supplementFormValues.storedMinigameCount = Math.max(
                              0,
                              (supplementFormValues.storedMinigameCount || 0) - 1
                            )
                          "
                        >
                          -
                        </button>
                        <input
                          v-model.number="supplementFormValues.storedMinigameCount"
                          min="0"
                          class="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-black text-sm text-slate-800 dark:text-slate-200 outline-none"
                        />
                        <button
                          type="button"
                          class="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/80 text-amber-700 dark:text-amber-400 font-black flex items-center justify-center transition-all cursor-pointer"
                          @click="
                            supplementFormValues.storedMinigameCount =
                              (supplementFormValues.storedMinigameCount || 0) + 1
                          "
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <!-- 🌟 底部结算实时显示：组内共享统计 -->
                    <div
                      class="pt-3 border-t border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                    >
                      <span class="font-bold text-slate-500 dark:text-slate-400">
                        当前角色本次增加:
                        <strong class="text-amber-600 dark:text-amber-400"
                          >+{{ supplementFormValues.storedMinigameCount || 0 }} 次</strong
                        >
                      </span>
                      <span class="font-bold text-slate-500 dark:text-slate-400">
                        该账号下古树庆典小游戏补充总计:
                        <strong
                          class="text-sm font-black"
                          :class="
                            totalGroupStoredMinigameCount > 30
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          "
                        >
                          {{ totalGroupStoredMinigameCount }}
                          / 30 次
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                <!-- 次元袭击补充卡片 -->
                <div
                  class="p-6 bg-white dark:bg-slate-900 border-2 rounded-3xl space-y-5 shadow-sm transition-all md:col-span-3 h-full flex flex-col"
                  ref="dimensionalSection"
                  :class="
                    validationResult.invalidFields.includes('storedDimensionalCount')
                      ? 'border-red-500 bg-red-50/20 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-700/80'
                  "
                >
                  <!-- 顶栏标题 -->
                  <div class="flex items-center justify-between">
                    <div class="flex items-center gap-3">
                      <div class="w-2.5 h-2.5 rounded-full bg-amber-500"></div>

                      <div class="flex items-center justify-between">
                        <!-- 标题与动态剩余提示 -->
                        <div
                          class="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2"
                        >
                          <span>次元袭击补充</span>
                          <span
                            class="text-[11px] px-2 py-0.5 rounded-full font-bold transition-colors"
                            :class="{
                              'bg-[#45a6d5]/10 dark:bg-sky-950/80 text-[#45a6d5] dark:text-sky-400':
                                30 - totalGroupStoredDimensionalCount > 5,
                              'bg-amber-500/10 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400':
                                30 - totalGroupStoredDimensionalCount <= 5 &&
                                30 - totalGroupStoredDimensionalCount > 0,
                              'bg-rose-500/10 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 animate-pulse':
                                30 - totalGroupStoredDimensionalCount <= 0,
                            }"
                          >
                            {{
                              30 - totalGroupStoredDimensionalCount > 0
                                ? `该账号可补充 ${
                                    30 - totalGroupStoredDimensionalCount
                                  } 次`
                                : "已耗尽不可补充"
                            }}
                          </span>
                        </div>
                      </div>

                      <span
                        v-if="
                          validationResult.invalidFields.includes(
                            'storedDimensionalCount'
                          )
                        "
                        class="text-[10px] text-red-500 dark:text-red-400 font-bold"
                      >
                        {{ validationResult.errors.storedDimensionalCount }}
                      </span>
                    </div>
                    <!-- 存储上限提示 -->
                    <span
                      class="text-[10px] font-bold text-slate-400 dark:text-slate-500"
                    >
                      组内总上限: 30 次
                    </span>
                  </div>

                  <!-- 计数器操作区域 -->
                  <div
                    class="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-4"
                  >
                    <div
                      class="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl space-y-2"
                    >
                      <div
                        class="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300"
                      >
                        <span>次元袭击补充 (每次增加 1 次)</span>
                        <span class="text-amber-600 dark:text-amber-400 font-black"
                          >+{{
                            supplementFormValues.storedDimensionalCount || 0
                          }}
                          次</span
                        >
                      </div>
                      <div class="flex items-center gap-2">
                        <button
                          type="button"
                          class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black flex items-center justify-center transition-all cursor-pointer"
                          @click="
                            supplementFormValues.storedDimensionalCount = Math.max(
                              0,
                              (supplementFormValues.storedDimensionalCount || 0) - 1
                            )
                          "
                        >
                          -
                        </button>
                        <input
                          v-model.number="supplementFormValues.storedDimensionalCount"
                          min="0"
                          class="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-black text-sm text-slate-800 dark:text-slate-200 outline-none"
                        />
                        <button
                          type="button"
                          class="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/80 text-amber-700 dark:text-amber-400 font-black flex items-center justify-center transition-all cursor-pointer"
                          @click="
                            supplementFormValues.storedDimensionalCount =
                              (supplementFormValues.storedDimensionalCount || 0) + 1
                          "
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <!-- 🌟 底部结算实时显示：组内共享统计 -->
                    <div
                      class="pt-3 border-t border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                    >
                      <span class="font-bold text-slate-500 dark:text-slate-400">
                        当前角色本次增加:
                        <strong class="text-amber-600 dark:text-amber-400"
                          >+{{
                            supplementFormValues.storedDimensionalCount || 0
                          }}
                          次</strong
                        >
                      </span>
                      <span class="font-bold text-slate-500 dark:text-slate-400">
                        该账号下次元袭击补充总计:
                        <strong
                          class="text-sm font-black"
                          :class="
                            totalGroupStoredDimensionalCount > 30
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          "
                        >
                          {{ totalGroupStoredDimensionalCount }}
                          / 30 次
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </template>

            <!-- 卡片：weeklydaily 日/周常任务 -->
            <div
              v-if="gameplayCharForm?.characterId && activeTab == 'weeklydaily'"
              class="space-y-6"
            >
              <!-- ================= 3. 噩梦、觉醒战、战场消耗（一行三列布局） ================= -->
              <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <!-- ================= 成长副本消耗管理 ================= -->
                <div
                  class="h-full flex flex-col justify-between p-4 bg-white dark:bg-slate-900 border-2 rounded-3xl space-y-4 shadow-sm transition-all"
                  ref="dailyRunsSection"
                  :class="
                    validationResult.invalidFields.includes('dailyRuns')
                      ? 'border-red-500 bg-red-50/20 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-800'
                  "
                >
                  <template
                    v-if="
                      (getCharGroup?.dailyRuns || 0) +
                        (getCharGroup?.storedDailyRuns || 0) >
                      0
                    "
                  >
                    <!-- 头部：标题与状态/报错展示 -->
                    <div
                      class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div class="flex items-center gap-2.5">
                        <!-- 动态呼吸圆点 -->
                        <div
                          class="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-sm shadow-amber-500/50 animate-pulse"
                        ></div>
                        <div
                          class="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100"
                        >
                          <span>成长副本消耗</span>
                        </div>
                      </div>

                      <!-- 动态错误提示或剩余次数 Badge -->
                      <span
                        v-if="validationResult.invalidFields.includes('dailyRuns')"
                        class="text-[10px] text-red-500 dark:text-red-400 font-bold bg-red-50 dark:bg-red-950/80 px-2 py-0.5 rounded-full border border-red-200 dark:border-red-900"
                      >
                        {{ validationResult.errors.dailyRuns || "异常" }}
                      </span>
                      <span
                        v-else
                        class="text-[10px] px-2.5 py-1 rounded-full font-black bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-900/60 shadow-2xs"
                      >
                        共享可消耗: {{ totalsRemainingDailyRunsCountRuns || 0 }}
                      </span>
                    </div>

                    <!-- 中部：计数输入与快捷操作区 -->
                    <div class="space-y-3 flex-1 flex flex-col justify-between">
                      <!-- 主操作面板 -->
                      <div
                        class="p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-2.5"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400 px-0.5"
                        >
                          <span>角色消耗次数</span>
                          <span
                            class="text-amber-600 dark:text-amber-400 font-black text-xs"
                            >-{{ weeklydailyFormValues.dailyRuns || 0 }}</span
                          >
                        </div>

                        <!-- 步进器输入行 -->
                        <div class="flex items-center gap-2">
                          <button
                            type="button"
                            class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 active:scale-95 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                            @click="
                              weeklydailyFormValues.dailyRuns = Math.max(
                                0,
                                (weeklydailyFormValues.dailyRuns || 0) - 1
                              )
                            "
                          >
                            -
                          </button>

                          <input
                            v-model.number="weeklydailyFormValues.dailyRuns"
                            min="0"
                            class="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none shadow-2xs focus:border-amber-400 transition-all"
                          />

                          <button
                            type="button"
                            class="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/80 active:scale-95 text-amber-700 dark:text-amber-300 font-black text-xs flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                            @click="
                              weeklydailyFormValues.dailyRuns =
                                (weeklydailyFormValues.dailyRuns || 0) + 1
                            "
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <!-- 底部：快捷操作按钮 (两列等宽排列) -->
                      <div class="grid grid-cols-2 gap-2 pt-0.5">
                        <!-- 清空 -->
                        <button
                          type="button"
                          class="py-2 px-1 bg-slate-50 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 active:scale-98 border border-slate-200 dark:border-slate-700/80 hover:border-red-200 dark:hover:border-red-800 rounded-xl text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 font-bold text-[11px] transition-all cursor-pointer text-center shadow-2xs flex items-center justify-center truncate"
                          @click="weeklydailyFormValues.dailyRuns = 0"
                        >
                          清空
                        </button>
                        <!-- 全部 -->
                        <button
                          type="button"
                          class="py-2 px-1 bg-gradient-to-r from-amber-600 to-amber-500 dark:from-amber-700 dark:to-amber-600 hover:from-amber-500 hover:to-amber-400 dark:hover:from-amber-600 dark:hover:to-amber-500 active:scale-98 text-white font-black text-[11px] transition-all cursor-pointer text-center shadow-sm shadow-amber-600/25 rounded-xl flex items-center justify-center truncate"
                          @click="
                            weeklydailyFormValues.dailyRuns =
                              totalsRemainingDailyRunsCountRuns || 0
                          "
                        >
                          全部 ({{ totalsRemainingDailyRunsCountRuns || 0 }})
                        </button>
                      </div>
                    </div>
                  </template>
                  <template v-else>
                    <div
                      class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div class="flex items-center gap-2.5">
                        <div
                          class="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700"
                        ></div>
                        <div
                          class="text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500"
                        >
                          <span>成长副本消耗</span>
                        </div>
                      </div>
                      <span
                        class="text-[10px] px-2 py-0.5 rounded-full font-bold bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500"
                      >
                        无可用
                      </span>
                    </div>

                    <!-- 内部居中的精致空状态面板 -->
                    <div
                      class="flex-1 flex flex-col items-center justify-center py-6 px-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-2xl space-y-2"
                    >
                      <div
                        class="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 font-bold text-xs"
                      >
                        —
                      </div>
                      <p class="text-xs font-bold text-slate-400 dark:text-slate-500">
                        暂无可消耗的次数
                      </p>
                    </div>
                  </template>
                </div>
                <!-- ================= 觉醒战消耗管理 ================= -->
                <div
                  class="h-full flex flex-col justify-between p-4 bg-white dark:bg-slate-900 border-2 rounded-3xl space-y-4 shadow-sm transition-all"
                  ref="awakeningSection"
                  :class="
                    validationResult.invalidFields.includes('awakening')
                      ? 'border-red-500 bg-red-50/20 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-800'
                  "
                >
                  <template
                    v-if="
                      (Number(getCharGroup?.awakening) || 0) +
                        (Number(getCharGroup?.storedAwakening) || 0) >
                      0
                    "
                  >
                    <!-- 头部：标题与状态/报错展示 -->
                    <div
                      class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div class="flex items-center gap-2.5">
                        <div
                          class="w-2.5 h-2.5 rounded-full bg-purple-500 shadow-sm shadow-purple-500/50 animate-pulse"
                        ></div>
                        <div
                          class="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100"
                        >
                          <span>觉醒战消耗</span>
                        </div>
                      </div>

                      <!-- 动态错误提示或剩余次数 Badge -->
                      <span
                        v-if="validationResult.invalidFields.includes('awakening')"
                        class="text-[10px] text-red-500 dark:text-red-400 font-bold bg-red-50 dark:bg-red-950/80 px-2 py-0.5 rounded-full border border-red-200 dark:border-red-900"
                      >
                        {{ validationResult.errors.awakening }}
                      </span>
                      <span
                        v-else
                        class="text-[10px] px-2.5 py-1 rounded-full font-black bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200/60 dark:border-purple-900/60 shadow-2xs"
                      >
                        剩余可消耗: {{ totalsRemainingAwakeningCountRuns || 0 }}
                      </span>
                    </div>

                    <!-- 中部：计数输入与快捷操作区 -->
                    <div class="space-y-3 flex-1 flex flex-col justify-between">
                      <!-- 主操作面板 -->
                      <div
                        class="p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-2.5"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400 px-0.5"
                        >
                          <span>消耗次数（组内共享）</span>
                          <span
                            class="text-purple-600 dark:text-purple-400 font-black text-xs"
                            >-{{ weeklydailyFormValues.awakening || 0 }}</span
                          >
                        </div>

                        <!-- 步进器输入行 -->
                        <div class="flex items-center gap-2">
                          <button
                            type="button"
                            class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 active:scale-95 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                            @click="
                              weeklydailyFormValues.awakening = Math.max(
                                0,
                                (weeklydailyFormValues.awakening || 0) - 1
                              )
                            "
                          >
                            -
                          </button>

                          <input
                            v-model.number="weeklydailyFormValues.awakening"
                            min="0"
                            class="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none shadow-2xs focus:border-purple-400 transition-all"
                          />

                          <button
                            type="button"
                            class="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/80 active:scale-95 text-purple-700 dark:text-purple-300 font-black text-xs flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                            @click="
                              weeklydailyFormValues.awakening =
                                (weeklydailyFormValues.awakening || 0) + 1
                            "
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <!-- 底部：快捷填充操作按钮 -->
                      <div class="grid grid-cols-2 gap-2 pt-0.5">
                        <button
                          type="button"
                          class="py-2 px-2 bg-slate-50 dark:bg-slate-800 hover:bg-purple-50 dark:hover:bg-purple-950/40 active:scale-98 border border-slate-200 dark:border-slate-700/80 hover:border-purple-200 dark:hover:border-purple-800 rounded-xl text-slate-700 dark:text-slate-300 hover:text-purple-600 dark:hover:text-purple-400 font-bold text-[11px] transition-all cursor-pointer text-center shadow-2xs flex items-center justify-center gap-1"
                          @click="weeklydailyFormValues.awakening += 2"
                        >
                          <span class="text-purple-500 font-black">+</span> 增加 2 次
                        </button>

                        <button
                          type="button"
                          class="py-2 px-2 bg-gradient-to-r from-purple-600 to-purple-500 dark:from-purple-700 dark:to-purple-600 hover:from-purple-500 hover:to-purple-400 dark:hover:from-purple-600 dark:hover:to-purple-500 active:scale-98 text-white font-black text-[11px] transition-all cursor-pointer text-center shadow-sm shadow-purple-600/25 rounded-xl flex items-center justify-center truncate"
                          @click="
                            weeklydailyFormValues.awakening =
                              totalsRemainingAwakeningCountRuns || 0
                          "
                        >
                          全部 ({{ totalsRemainingAwakeningCountRuns || 0 }})
                        </button>
                      </div>
                    </div>
                  </template>

                  <template v-else>
                    <div
                      class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div class="flex items-center gap-2.5">
                        <div
                          class="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700"
                        ></div>
                        <div
                          class="text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500"
                        >
                          <span>觉醒战消耗次数</span>
                        </div>
                      </div>
                      <span
                        class="text-[10px] px-2 py-0.5 rounded-full font-bold bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500"
                      >
                        无可用
                      </span>
                    </div>

                    <!-- 内部居中的精致空状态面板 -->
                    <div
                      class="flex-1 flex flex-col items-center justify-center py-6 px-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-2xl space-y-2"
                    >
                      <div
                        class="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 font-bold text-xs"
                      >
                        —
                      </div>
                      <p class="text-xs font-bold text-slate-400 dark:text-slate-500">
                        暂无可消耗的次数
                      </p>
                    </div>
                  </template>
                </div>

                <!-- ================= 战场消耗管理 ================= -->
                <div
                  class="h-full flex flex-col justify-between p-4 bg-white dark:bg-slate-900 border-2 rounded-3xl space-y-4 shadow-sm transition-all"
                  ref="battlefieldSection"
                  :class="
                    validationResult.invalidFields.includes('battlefield')
                      ? 'border-red-500 bg-red-50/20 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-800'
                  "
                >
                  <template v-if="(gameplayCharForm?.battlefield || 0) > 0">
                    <!-- 头部：标题与状态/报错展示 -->
                    <div
                      class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div class="flex items-center gap-2.5">
                        <div
                          class="w-2.5 h-2.5 rounded-full bg-purple-500 shadow-sm shadow-purple-500/50 animate-pulse"
                        ></div>
                        <div
                          class="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100"
                        >
                          <span>战场消耗</span>
                        </div>
                      </div>

                      <!-- 动态错误提示或剩余次数 Badge -->
                      <span
                        v-if="validationResult.invalidFields.includes('battlefield')"
                        class="text-[10px] text-red-500 dark:text-red-400 font-bold bg-red-50 dark:bg-red-950/80 px-2 py-0.5 rounded-full border border-red-200 dark:border-red-900"
                      >
                        {{ validationResult.errors.battlefield }}
                      </span>
                      <span
                        v-else
                        class="text-[10px] px-2.5 py-1 rounded-full font-black bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200/60 dark:border-purple-900/60 shadow-2xs"
                      >
                        剩余可消耗:
                        {{
                          (gameplayCharForm?.battlefield || 0) -
                          (weeklydailyFormValues?.battlefield || 0)
                        }}
                      </span>
                    </div>

                    <!-- 中部：计数输入与快捷操作区 -->
                    <div class="space-y-3 flex-1 flex flex-col justify-between">
                      <!-- 主操作面板 -->
                      <div
                        class="p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-2.5"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400 px-0.5"
                        >
                          <span>角色消耗次数</span>
                          <span
                            class="text-purple-600 dark:text-purple-400 font-black text-xs"
                            >-{{ weeklydailyFormValues.battlefield || 0 }}</span
                          >
                        </div>

                        <!-- 步进器输入行 -->
                        <div class="flex items-center gap-2">
                          <button
                            type="button"
                            class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 active:scale-95 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                            @click="
                              weeklydailyFormValues.battlefield = Math.max(
                                0,
                                (weeklydailyFormValues.battlefield || 0) - 1
                              )
                            "
                          >
                            -
                          </button>

                          <input
                            v-model.number="weeklydailyFormValues.battlefield"
                            min="0"
                            class="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none shadow-2xs focus:border-purple-400 transition-all"
                          />

                          <button
                            type="button"
                            class="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/80 active:scale-95 text-purple-700 dark:text-purple-300 font-black text-xs flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                            @click="
                              weeklydailyFormValues.battlefield =
                                (weeklydailyFormValues.battlefield || 0) + 1
                            "
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <!-- 底部：快捷填充操作按钮 -->
                      <div class="grid grid-cols-2 gap-2 pt-0.5">
                        <button
                          type="button"
                          class="py-2 px-2 bg-slate-50 dark:bg-slate-800 hover:bg-purple-50 dark:hover:bg-purple-950/40 active:scale-98 border border-slate-200 dark:border-slate-700/80 hover:border-purple-200 dark:hover:border-purple-800 rounded-xl text-slate-700 dark:text-slate-300 hover:text-purple-600 dark:hover:text-purple-400 font-bold text-[11px] transition-all cursor-pointer text-center shadow-2xs flex items-center justify-center gap-1"
                          @click="weeklydailyFormValues.battlefield += 2"
                        >
                          <span class="text-purple-500 font-black">+</span> 增加 2 次
                        </button>

                        <button
                          type="button"
                          class="py-2 px-2 bg-gradient-to-r from-purple-600 to-purple-500 dark:from-purple-700 dark:to-purple-600 hover:from-purple-500 hover:to-purple-400 dark:hover:from-purple-600 dark:hover:to-purple-500 active:scale-98 text-white font-black text-[11px] transition-all cursor-pointer text-center shadow-sm shadow-purple-600/25 rounded-xl flex items-center justify-center truncate"
                          @click="
                            weeklydailyFormValues.battlefield =
                              gameplayCharForm.battlefield || 0
                          "
                        >
                          全部 ({{ gameplayCharForm.battlefield || 0 }})
                        </button>
                      </div>
                    </div>
                  </template>

                  <template v-else>
                    <div
                      class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div class="flex items-center gap-2.5">
                        <div
                          class="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700"
                        ></div>
                        <div
                          class="text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500"
                        >
                          <span>战场消耗</span>
                        </div>
                      </div>
                      <span
                        class="text-[10px] px-2 py-0.5 rounded-full font-bold bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500"
                      >
                        无可用
                      </span>
                    </div>

                    <!-- 内部居中的精致空状态面板 -->
                    <div
                      class="flex-1 flex flex-col items-center justify-center py-6 px-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-2xl space-y-2"
                    >
                      <div
                        class="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 font-bold text-xs"
                      >
                        —
                      </div>
                      <p class="text-xs font-bold text-slate-400 dark:text-slate-500">
                        暂无可消耗的次数
                      </p>
                    </div>
                  </template>
                </div>
              </div>
              <!-- ================= 4. 成长副本、古树庆典、次元袭击（一行三列布局） ================= -->
              <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <!-- ================= 噩梦消耗管理 ================= -->
                <div
                  class="h-full flex flex-col justify-between p-4 bg-white dark:bg-slate-900 border-2 rounded-3xl space-y-4 shadow-sm transition-all"
                  ref="nightmareSection"
                  :class="
                    validationResult.invalidFields.includes('nightmareCount')
                      ? 'border-red-500 bg-red-50/20 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-800'
                  "
                >
                  <template
                    v-if="
                      (gameplayCharForm?.nightmareCount || 0) +
                        (gameplayCharForm?.storedNightmareCount || 0) >
                      0
                    "
                  >
                    <!-- 头部：标题与状态/报错展示 -->
                    <div
                      class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div class="flex items-center gap-2.5">
                        <div
                          class="w-2.5 h-2.5 rounded-full bg-purple-500 shadow-sm shadow-purple-500/50 animate-pulse"
                        ></div>
                        <div
                          class="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100"
                        >
                          <span>噩梦消耗</span>
                        </div>
                      </div>

                      <!-- 动态错误提示或剩余次数 Badge -->
                      <span
                        v-if="validationResult.invalidFields.includes('nightmareCount')"
                        class="text-[10px] text-red-500 dark:text-red-400 font-bold bg-red-50 dark:bg-red-950/80 px-2 py-0.5 rounded-full border border-red-200 dark:border-red-900"
                      >
                        {{ validationResult.errors.nightmareCount }}
                      </span>
                      <span
                        v-else
                        class="text-[10px] px-2.5 py-1 rounded-full font-black bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200/60 dark:border-purple-900/60 shadow-2xs"
                      >
                        剩余可消耗: {{ totalsRemainingNightmareCountRuns || 0 }}
                      </span>
                    </div>

                    <!-- 中部：计数输入与快捷操作区 -->
                    <div class="space-y-3 flex-1 flex flex-col justify-between">
                      <!-- 主操作面板 -->
                      <div
                        class="p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-2.5"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400 px-0.5"
                        >
                          <span>角色消耗次数</span>
                          <span
                            class="text-purple-600 dark:text-purple-400 font-black text-xs"
                            >-{{ weeklydailyFormValues.nightmareCount || 0 }}</span
                          >
                        </div>

                        <!-- 步进器输入行 -->
                        <div class="flex items-center gap-2">
                          <button
                            type="button"
                            class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 active:scale-95 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                            @click="
                              weeklydailyFormValues.nightmareCount = Math.max(
                                0,
                                (weeklydailyFormValues.nightmareCount || 0) - 1
                              )
                            "
                          >
                            -
                          </button>

                          <input
                            v-model.number="weeklydailyFormValues.nightmareCount"
                            min="0"
                            class="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none shadow-2xs focus:border-purple-400 transition-all"
                          />

                          <button
                            type="button"
                            class="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/80 active:scale-95 text-purple-700 dark:text-purple-300 font-black text-xs flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                            @click="
                              weeklydailyFormValues.nightmareCount =
                                (weeklydailyFormValues.nightmareCount || 0) + 1
                            "
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <!-- 底部：快捷填充操作按钮 -->
                      <div class="grid grid-cols-2 gap-2 pt-0.5">
                        <button
                          type="button"
                          class="py-2 px-2 bg-slate-50 dark:bg-slate-800 hover:bg-purple-50 dark:hover:bg-purple-950/40 active:scale-98 border border-slate-200 dark:border-slate-700/80 hover:border-purple-200 dark:hover:border-purple-800 rounded-xl text-slate-700 dark:text-slate-300 hover:text-purple-600 dark:hover:text-purple-400 font-bold text-[11px] transition-all cursor-pointer text-center shadow-2xs flex items-center justify-center gap-1"
                          @click="weeklydailyFormValues.nightmareCount += 2"
                        >
                          <span class="text-purple-500 font-black">+</span> 增加 2 次
                        </button>

                        <button
                          type="button"
                          class="py-2 px-2 bg-gradient-to-r from-purple-600 to-purple-500 dark:from-purple-700 dark:to-purple-600 hover:from-purple-500 hover:to-purple-400 dark:hover:from-purple-600 dark:hover:to-purple-500 active:scale-98 text-white font-black text-[11px] transition-all cursor-pointer text-center shadow-sm shadow-purple-600/25 rounded-xl flex items-center justify-center truncate"
                          @click="
                            weeklydailyFormValues.nightmareCount =
                              totalsRemainingNightmareCountRuns || 0
                          "
                        >
                          全部 ({{ totalsRemainingNightmareCountRuns || 0 }})
                        </button>
                      </div>
                    </div>
                  </template>

                  <template v-else>
                    <div
                      class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div class="flex items-center gap-2.5">
                        <div
                          class="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700"
                        ></div>
                        <div
                          class="text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500"
                        >
                          <span>噩梦消耗</span>
                        </div>
                      </div>
                      <span
                        class="text-[10px] px-2 py-0.5 rounded-full font-bold bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500"
                      >
                        无可用
                      </span>
                    </div>

                    <!-- 内部居中的精致空状态面板 -->
                    <div
                      class="flex-1 flex flex-col items-center justify-center py-6 px-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-2xl space-y-2"
                    >
                      <div
                        class="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 font-bold text-xs"
                      >
                        —
                      </div>
                      <p class="text-xs font-bold text-slate-400 dark:text-slate-500">
                        暂无可消耗的次数
                      </p>
                    </div>
                  </template>
                </div>

                <!-- ================= 古树庆典小游戏消耗管理 ================= -->
                <div
                  class="h-full flex flex-col justify-between p-4 bg-white dark:bg-slate-900 border-2 rounded-3xl space-y-4 shadow-sm transition-all"
                  ref="minigameSection"
                  :class="
                    validationResult.invalidFields.includes('minigameCount')
                      ? 'border-red-500 bg-red-50/20 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-800'
                  "
                >
                  <template
                    v-if="
                      (getCharGroup?.minigameCount || 0) +
                        (getCharGroup?.storedMinigameCount || 0) >
                      0
                    "
                  >
                    <!-- 头部：标题与状态/报错展示 -->
                    <div
                      class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div class="flex items-center gap-2.5">
                        <!-- 动态呼吸圆点 -->
                        <div
                          class="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-sm shadow-amber-500/50 animate-pulse"
                        ></div>
                        <div
                          class="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100"
                        >
                          <span>古树庆典小游戏消耗</span>
                        </div>
                      </div>

                      <!-- 动态错误提示或剩余次数 Badge -->
                      <span
                        v-if="validationResult.invalidFields.includes('minigameCount')"
                        class="text-[10px] text-red-500 dark:text-red-400 font-bold bg-red-50 dark:bg-red-950/80 px-2 py-0.5 rounded-full border border-red-200 dark:border-red-900"
                      >
                        {{ validationResult.errors.minigameCount || "异常" }}
                      </span>
                      <span
                        v-else
                        class="text-[10px] px-2.5 py-1 rounded-full font-black bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-900/60 shadow-2xs"
                      >
                        共享可消耗: {{ totalsRemainingMinigameCountRuns || 0 }}
                      </span>
                    </div>

                    <!-- 中部：计数输入与快捷操作区 -->
                    <div class="space-y-3 flex-1 flex flex-col justify-between">
                      <!-- 主操作面板 -->
                      <div
                        class="p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-2.5"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400 px-0.5"
                        >
                          <span>角色消耗次数</span>
                          <span
                            class="text-amber-600 dark:text-amber-400 font-black text-xs"
                            >-{{ weeklydailyFormValues.minigameCount || 0 }}</span
                          >
                        </div>

                        <!-- 步进器输入行 -->
                        <div class="flex items-center gap-2">
                          <button
                            type="button"
                            class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 active:scale-95 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                            @click="
                              weeklydailyFormValues.minigameCount = Math.max(
                                0,
                                (weeklydailyFormValues.minigameCount || 0) - 1
                              )
                            "
                          >
                            -
                          </button>

                          <input
                            v-model.number="weeklydailyFormValues.minigameCount"
                            min="0"
                            class="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none shadow-2xs focus:border-amber-400 transition-all"
                          />

                          <button
                            type="button"
                            class="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/80 active:scale-95 text-amber-700 dark:text-amber-300 font-black text-xs flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                            @click="
                              weeklydailyFormValues.minigameCount =
                                (weeklydailyFormValues.minigameCount || 0) + 1
                            "
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <!-- 底部：快捷操作按钮 (两列等宽排列) -->
                      <div class="grid grid-cols-2 gap-2 pt-0.5">
                        <!-- 清空 -->
                        <button
                          type="button"
                          class="py-2 px-1 bg-slate-50 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 active:scale-98 border border-slate-200 dark:border-slate-700/80 hover:border-red-200 dark:hover:border-red-800 rounded-xl text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 font-bold text-[11px] transition-all cursor-pointer text-center shadow-2xs flex items-center justify-center truncate"
                          @click="weeklydailyFormValues.minigameCount = 0"
                        >
                          清空
                        </button>
                        <!-- 全部 -->
                        <button
                          type="button"
                          class="py-2 px-1 bg-gradient-to-r from-amber-600 to-amber-500 dark:from-amber-700 dark:to-amber-600 hover:from-amber-500 hover:to-amber-400 dark:hover:from-amber-600 dark:hover:to-amber-500 active:scale-98 text-white font-black text-[11px] transition-all cursor-pointer text-center shadow-sm shadow-amber-600/25 rounded-xl flex items-center justify-center truncate"
                          @click="
                            weeklydailyFormValues.minigameCount =
                              totalsRemainingMinigameCountRuns || 0
                          "
                        >
                          全部 ({{ totalsRemainingMinigameCountRuns || 0 }})
                        </button>
                      </div>
                    </div>
                  </template>

                  <template v-else>
                    <div
                      class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div class="flex items-center gap-2.5">
                        <div
                          class="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700"
                        ></div>
                        <div
                          class="text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500"
                        >
                          <span>古树庆典小游戏消耗</span>
                        </div>
                      </div>
                      <span
                        class="text-[10px] px-2 py-0.5 rounded-full font-bold bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500"
                      >
                        无可用
                      </span>
                    </div>

                    <!-- 内部居中的精致空状态面板 -->
                    <div
                      class="flex-1 flex flex-col items-center justify-center py-6 px-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-2xl space-y-2"
                    >
                      <div
                        class="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 font-bold text-xs"
                      >
                        —
                      </div>
                      <p class="text-xs font-bold text-slate-400 dark:text-slate-500">
                        暂无可消耗的次数
                      </p>
                    </div>
                  </template>
                </div>

                <!-- ================= 次元袭击消耗管理 ================= -->
                <div
                  class="h-full flex flex-col justify-between p-4 bg-white dark:bg-slate-900 border-2 rounded-3xl space-y-4 shadow-sm transition-all"
                  ref="dimensionalSection"
                  :class="
                    validationResult.invalidFields.includes('dimensionalCount')
                      ? 'border-red-500 bg-red-50/20 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-800'
                  "
                >
                  <template
                    v-if="
                      (getCharGroup?.dimensionalCount || 0) +
                        (getCharGroup?.storedDimensionalCount || 0) >
                      0
                    "
                  >
                    <!-- 头部：标题与状态/报错展示 -->
                    <div
                      class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div class="flex items-center gap-2.5">
                        <!-- 动态呼吸圆点 -->
                        <div
                          class="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-sm shadow-amber-500/50 animate-pulse"
                        ></div>
                        <div
                          class="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100"
                        >
                          <span>次元袭击消耗</span>
                        </div>
                      </div>

                      <!-- 动态错误提示或剩余次数 Badge -->
                      <span
                        v-if="validationResult.invalidFields.includes('dimensionalCount')"
                        class="text-[10px] text-red-500 dark:text-red-400 font-bold bg-red-50 dark:bg-red-950/80 px-2 py-0.5 rounded-full border border-red-200 dark:border-red-900"
                      >
                        {{ validationResult.errors.dimensionalCount || "异常" }}
                      </span>
                      <span
                        v-else
                        class="text-[10px] px-2.5 py-1 rounded-full font-black bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-900/60 shadow-2xs"
                      >
                        共享可消耗: {{ totalsRemainingDimensionalCountRuns || 0 }}
                      </span>
                    </div>

                    <!-- 中部：计数输入与快捷操作区 -->
                    <div class="space-y-3 flex-1 flex flex-col justify-between">
                      <!-- 主操作面板 -->
                      <div
                        class="p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-2.5"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400 px-0.5"
                        >
                          <span>角色消耗次数</span>
                          <span
                            class="text-amber-600 dark:text-amber-400 font-black text-xs"
                            >-{{ weeklydailyFormValues.dimensionalCount || 0 }}</span
                          >
                        </div>

                        <!-- 步进器输入行 -->
                        <div class="flex items-center gap-2">
                          <button
                            type="button"
                            class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 active:scale-95 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                            @click="
                              weeklydailyFormValues.dimensionalCount = Math.max(
                                0,
                                (weeklydailyFormValues.dimensionalCount || 0) - 1
                              )
                            "
                          >
                            -
                          </button>

                          <input
                            v-model.number="weeklydailyFormValues.dimensionalCount"
                            min="0"
                            class="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none shadow-2xs focus:border-amber-400 transition-all"
                          />

                          <button
                            type="button"
                            class="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/80 active:scale-95 text-amber-700 dark:text-amber-300 font-black text-xs flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                            @click="
                              weeklydailyFormValues.dimensionalCount =
                                (weeklydailyFormValues.dimensionalCount || 0) + 1
                            "
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <!-- 底部：快捷操作按钮 (两列等宽排列) -->
                      <div class="grid grid-cols-2 gap-2 pt-0.5">
                        <!-- 清空 -->
                        <button
                          type="button"
                          class="py-2 px-1 bg-slate-50 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 active:scale-98 border border-slate-200 dark:border-slate-700/80 hover:border-red-200 dark:hover:border-red-800 rounded-xl text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 font-bold text-[11px] transition-all cursor-pointer text-center shadow-2xs flex items-center justify-center truncate"
                          @click="weeklydailyFormValues.dimensionalCount = 0"
                        >
                          清空
                        </button>
                        <!-- 全部 -->
                        <button
                          type="button"
                          class="py-2 px-1 bg-gradient-to-r from-amber-600 to-amber-500 dark:from-amber-700 dark:to-amber-600 hover:from-amber-500 hover:to-amber-400 dark:hover:from-amber-600 dark:hover:to-amber-500 active:scale-98 text-white font-black text-[11px] transition-all cursor-pointer text-center shadow-sm shadow-amber-600/25 rounded-xl flex items-center justify-center truncate"
                          @click="
                            weeklydailyFormValues.dimensionalCount =
                              totalsRemainingDimensionalCountRuns || 0
                          "
                        >
                          全部 ({{ totalsRemainingDimensionalCountRuns || 0 }})
                        </button>
                      </div>
                    </div>
                  </template>
                  <template v-else>
                    <div
                      class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div class="flex items-center gap-2.5">
                        <div
                          class="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700"
                        ></div>
                        <div
                          class="text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500"
                        >
                          <span>次元袭击消耗</span>
                        </div>
                      </div>
                      <span
                        class="text-[10px] px-2 py-0.5 rounded-full font-bold bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500"
                      >
                        无可用
                      </span>
                    </div>

                    <!-- 内部居中的精致空状态面板 -->
                    <div
                      class="flex-1 flex flex-col items-center justify-center py-6 px-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-2xl space-y-2"
                    >
                      <div
                        class="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 font-bold text-xs"
                      >
                        —
                      </div>
                      <p class="text-xs font-bold text-slate-400 dark:text-slate-500">
                        暂无可消耗的次数
                      </p>
                    </div>
                  </template>
                </div>
              </div>
            </div>
            <!-- ================= 特殊入口聚焦高亮蒙版 (Spotlight Overlay) ================= -->
            <div
              v-if="isFocusedHighlightOpen"
              class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md transition-all animate-fade-in"
              @click.self="isFocusedHighlightOpen = false"
            >
              <!-- 居中高亮卡片容器 -->
              <div
                class="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4"
              >
                <!-- 右上角关闭按钮 -->
                <button
                  type="button"
                  class="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 font-bold text-sm transition-all cursor-pointer"
                  @click="isFocusedHighlightOpen = false"
                >
                  ✕
                </button>

                <div
                  class="text-xs font-black text-slate-400 tracking-wider uppercase mb-1"
                >
                  ✨ 快捷专注模式
                </div>

                <div class="space-y-4">
                  <!-- 有可用次数时的面板 -->
                  <template v-if="focusedHighlightOption.hasAvailable()">
                    <!-- 头部 -->
                    <div
                      class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div class="flex items-center gap-2.5">
                        <div
                          :class="`w-2.5 h-2.5 rounded-full bg-${focusedHighlightOption.color}-500 shadow-sm animate-pulse`"
                        ></div>
                        <span
                          class="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100"
                        >
                          {{ focusedHighlightOption.title }}
                        </span>
                      </div>

                      <!-- 状态 Badge -->
                      <span
                        v-if="
                          validationResult.invalidFields.includes(
                            focusedHighlightOption.key
                          )
                        "
                        class="text-[10px] text-red-500 font-bold bg-red-50 px-2 py-0.5 rounded-full border border-red-200"
                      >
                        {{
                          validationResult.errors[focusedHighlightOption.key] || "异常"
                        }}
                      </span>
                      <span
                        v-else
                        :class="`text-[10px] px-2.5 py-1 rounded-full font-black bg-${focusedHighlightOption.color}-50 dark:bg-${focusedHighlightOption.color}-950/60 text-${focusedHighlightOption.color}-700 dark:text-${focusedHighlightOption.color}-300 border border-${focusedHighlightOption.color}-200/60 shadow-2xs`"
                      >
                        {{ focusedHighlightOption.remainingLabel }}:
                        {{ focusedHighlightOption.getRemaining() }}
                      </span>
                    </div>

                    <!-- 中部：计数输入与步进器 -->
                    <div class="space-y-3 flex-1 flex flex-col justify-between">
                      <div
                        class="p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 rounded-2xl space-y-2.5"
                      >
                        <div
                          class="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400 px-0.5"
                        >
                          <span>消耗次数</span>
                          <span
                            :class="`text-${focusedHighlightOption.color}-600 dark:text-${focusedHighlightOption.color}-400 font-black text-xs`"
                          >
                            -{{ weeklydailyFormValues[focusedHighlightOption.key] || 0 }}
                          </span>
                        </div>

                        <div class="flex items-center gap-2 w-full">
                          <button
                            type="button"
                            class="w-4/12 h-10 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 active:scale-95 text-slate-700 dark:text-slate-200 font-black text-sm flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                            @click="
                              weeklydailyFormValues[
                                focusedHighlightOption.key
                              ] = Math.max(
                                0,
                                (weeklydailyFormValues[focusedHighlightOption.key] || 0) -
                                  1
                              )
                            "
                          >
                            -
                          </button>

                          <input
                            v-model.number="
                              weeklydailyFormValues[focusedHighlightOption.key]
                            "
                            min="0"
                            :class="`w-4/12 h-10 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none shadow-2xs focus:border-${focusedHighlightOption.color}-400 transition-all`"
                          />

                          <button
                            type="button"
                            :class="`w-4/12 h-10 rounded-xl bg-${focusedHighlightOption.color}-50 dark:bg-${focusedHighlightOption.color}-950/60 hover:bg-${focusedHighlightOption.color}-100 active:scale-95 text-${focusedHighlightOption.color}-700 dark:text-${focusedHighlightOption.color}-300 font-black text-sm flex items-center justify-center transition-all cursor-pointer shadow-2xs`"
                            @click="
                              weeklydailyFormValues[focusedHighlightOption.key] =
                                (weeklydailyFormValues[focusedHighlightOption.key] || 0) +
                                1
                            "
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <!-- 底部：动态快捷操作按钮 -->
                      <div class="grid grid-cols-3 gap-2 pt-0.5">
                        <button
                          v-for="(btn, btnIndex) in focusedHighlightOption.quickActions"
                          :key="btnIndex"
                          type="button"
                          class="py-2 px-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer text-center flex items-center justify-center truncate shadow-2xs"
                          :class="
                            btn.type === 'fill-all'
                              ? `bg-gradient-to-r from-${focusedHighlightOption.color}-600 to-${focusedHighlightOption.color}-500 text-white font-black shadow-sm`
                              : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                          "
                          @click="
                            btn.action(weeklydailyFormValues, {
                              totalsRemainingDailyRunsCountRuns,
                              totalsRemainingAwakeningCountRuns,
                              totalsRemainingNightmareCountRuns,
                              gameplayCharForm,
                            })
                          "
                        >
                          {{ btn.label }}
                        </button>
                        <button
                          type="button"
                          v-if="
                            gameplayCharForm?.characterId && activeTab === 'weeklydaily'
                          "
                          @click="
                            () => {
                              handleExecuteWeeklyDaily();
                              isFocusedHighlightOpen = false;
                              focusedHighlightOption = {};
                              weeklydailyFormValues = cloneDeep(
                                defaultWeeklydailyFormValues
                              );
                              openGameplay = false;
                            }
                          "
                          :disabled="
                            saving || !validationResult.isValid || !hasWeeklyDailyValues
                          "
                          class="px-1 py-2 rounded-xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-all shadow-md shadow-sky-500/25 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {{
                            saving
                              ? "确认中..."
                              : !hasWeeklyDailyValues
                              ? "请填写"
                              : "确认完成"
                          }}
                        </button>
                      </div>
                    </div>
                  </template>

                  <!-- 无可用次数时的空状态面板 -->
                  <template v-else>
                    <div
                      class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800"
                    >
                      <div class="flex items-center gap-2.5">
                        <div
                          class="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700"
                        ></div>
                        <span
                          class="text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500"
                        >
                          {{ focusedHighlightOption.title }}
                        </span>
                      </div>
                      <span
                        class="text-[10px] px-2 py-0.5 rounded-full font-bold bg-slate-100 dark:bg-slate-800 text-slate-400"
                      >
                        无可用
                      </span>
                    </div>

                    <div
                      class="flex-1 flex flex-col items-center justify-center py-6 px-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-2xl space-y-2"
                    >
                      <div
                        class="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 font-bold text-xs"
                      >
                        —
                      </div>
                      <p class="text-xs font-bold text-slate-400 dark:text-slate-500">
                        暂无可消耗的次数
                      </p>
                    </div>
                  </template>
                </div>
              </div>
            </div>

            <!-- 卡片：exchange 兑换任务 -->
            <div
              v-if="
                (gameplayCharForm?.characterId && activeTab === 'exchange') ||
                activeTab == 'exchange'
              "
              class="space-y-6"
            >
              <!-- ================= 角色奥德综合管理模块 ================= -->
              <div
                class="p-5 bg-gradient-to-r from-amber-50/60 via-white to-sky-50/65 dark:from-amber-950/20 dark:via-slate-900 dark:to-sky-950/20 border-2 border-slate-200 dark:border-slate-700/80 rounded-3xl space-y-4 shadow-sm"
              >
                <!-- 模块标题栏 -->
                <div
                  class="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-700"
                >
                  <div class="flex items-center gap-2.5">
                    <div class="w-2.5 h-2.5 rounded-full bg-amber-500"></div>
                    <div
                      class="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                    >
                      角色奥德综合兑换管理
                    </div>
                  </div>
                </div>

                <!-- 内容网格：左右/上下自适应并排 -->
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <!-- 1. 物质变换 - 角色奥德卡片 -->
                  <div
                    class="p-3.5 border rounded-2xl space-y-2.5 transition-all"
                    :class="
                      (gameplayCharForm?.materialCharOd || 0) >= 4
                        ? 'bg-amber-50/40 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/80'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700/80'
                    "
                  >
                    <div
                      class="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      <div class="flex items-center gap-1.5">
                        <span class="w-2 h-2 rounded-full bg-amber-400"></span>
                        <span>物质变换：角色奥德</span>
                      </div>
                      <span
                        class="font-black"
                        :class="
                          (gameplayCharForm?.materialCharOd || 0) >= 4
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-amber-600 dark:text-amber-500'
                        "
                      >
                        {{ gameplayCharForm?.materialCharOd || 0 }} / 4
                      </span>
                    </div>

                    <!-- 已达成状态 -->
                    <template v-if="(gameplayCharForm?.materialCharOd || 0) >= 4">
                      <div
                        class="py-3 flex flex-col items-center justify-center space-y-0.5 bg-white dark:bg-slate-900/90 border border-amber-200/60 dark:border-amber-800/60 rounded-xl"
                      >
                        <div
                          class="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/80 flex items-center justify-center text-amber-600 dark:text-amber-400 font-black text-[10px]"
                        >
                          ✓
                        </div>
                        <span
                          class="text-[11px] font-black text-amber-800 dark:text-amber-300"
                          >已全部拉满</span
                        >
                      </div>
                    </template>

                    <!-- 未达成控制区 -->
                    <template v-else>
                      <div class="flex items-center gap-1.5">
                        <button
                          type="button"
                          class="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center justify-center cursor-pointer transition-all active:scale-95"
                          @click="
                            exchangeFormValues.materialCharOd = Math.max(
                              0,
                              (exchangeFormValues.materialCharOd || 0) - 1
                            )
                          "
                        >
                          -
                        </button>
                        <input
                          v-model.number="exchangeFormValues.materialCharOd"
                          min="0"
                          max="4"
                          class="flex-1 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-amber-400 transition-all"
                        />
                        <button
                          type="button"
                          class="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/80 text-amber-700 dark:text-amber-300 font-black text-xs flex items-center justify-center cursor-pointer transition-all active:scale-95"
                          @click="
                            exchangeFormValues.materialCharOd = Math.min(
                              4,
                              (exchangeFormValues.materialCharOd || 0) + 1
                            )
                          "
                        >
                          +
                        </button>
                      </div>
                      <div class="flex gap-1 pt-0.5">
                        <button
                          type="button"
                          class="flex-1 py-1 bg-slate-50 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-slate-200 dark:border-slate-700 rounded-lg text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 transition-all cursor-pointer"
                          @click="exchangeFormValues.materialCharOd = 0"
                        >
                          清空
                        </button>
                        <button
                          type="button"
                          class="flex-1 py-1 bg-slate-50 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-slate-200 dark:border-slate-700 rounded-lg text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 transition-all cursor-pointer"
                          @click="exchangeFormValues.materialCharOd = 4"
                        >
                          拉满 (4)
                        </button>
                      </div>
                    </template>
                  </div>

                  <!-- 2. 微风商店 - 角色奥德卡片 -->
                  <div
                    class="p-3.5 border rounded-2xl space-y-2.5 transition-all"
                    :class="
                      (gameplayCharForm?.breezeCharOd || 0) >= 4
                        ? 'bg-sky-50/40 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/80'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700/80'
                    "
                  >
                    <div
                      class="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      <div class="flex items-center gap-1.5">
                        <span class="w-2 h-2 rounded-full bg-[#45a6d5]"></span>
                        <span>微风商店：角色奥德</span>
                      </div>
                      <span
                        class="font-black"
                        :class="
                          (gameplayCharForm?.breezeCharOd || 0) >= 4
                            ? 'text-sky-700 dark:text-sky-400'
                            : 'text-[#45a6d5]'
                        "
                      >
                        {{ gameplayCharForm?.breezeCharOd || 0 }} / 4
                      </span>
                    </div>

                    <!-- 已达成状态 -->
                    <template v-if="(gameplayCharForm?.breezeCharOd || 0) >= 4">
                      <div
                        class="py-3 flex flex-col items-center justify-center space-y-0.5 bg-white dark:bg-slate-900/90 border border-sky-200/60 dark:border-sky-800/60 rounded-xl"
                      >
                        <div
                          class="w-5 h-5 rounded-full bg-sky-100 dark:bg-sky-950/80 flex items-center justify-center text-sky-600 dark:text-sky-400 font-black text-[10px]"
                        >
                          ✓
                        </div>
                        <span
                          class="text-[11px] font-black text-sky-800 dark:text-sky-300"
                          >已全部拉满</span
                        >
                      </div>
                    </template>

                    <!-- 未达成控制区 -->
                    <template v-else>
                      <div class="flex items-center gap-1.5">
                        <button
                          type="button"
                          class="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center justify-center cursor-pointer transition-all active:scale-95"
                          @click="
                            exchangeFormValues.breezeCharOd = Math.max(
                              0,
                              (exchangeFormValues.breezeCharOd || 0) - 1
                            )
                          "
                        >
                          -
                        </button>
                        <input
                          v-model.number="exchangeFormValues.breezeCharOd"
                          min="0"
                          max="4"
                          class="flex-1 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-[#45a6d5] transition-all"
                        />
                        <button
                          type="button"
                          class="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/80 text-[#45a6d5] font-black text-xs flex items-center justify-center cursor-pointer transition-all active:scale-95"
                          @click="
                            exchangeFormValues.breezeCharOd = Math.min(
                              4,
                              (exchangeFormValues.breezeCharOd || 0) + 1
                            )
                          "
                        >
                          +
                        </button>
                      </div>
                      <div class="flex gap-1 pt-0.5">
                        <button
                          type="button"
                          class="flex-1 py-1 bg-slate-50 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-950/40 border border-slate-200 dark:border-slate-700 rounded-lg text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:text-[#45a6d5] transition-all cursor-pointer"
                          @click="exchangeFormValues.breezeCharOd = 0"
                        >
                          清空
                        </button>
                        <button
                          type="button"
                          class="flex-1 py-1 bg-slate-50 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-950/40 border border-slate-200 dark:border-slate-700 rounded-lg text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:text-[#45a6d5] transition-all cursor-pointer"
                          @click="exchangeFormValues.breezeCharOd = 4"
                        >
                          拉满 (4)
                        </button>
                      </div>
                    </template>
                  </div>
                </div>
              </div>
              <!-- ================= 1. 物质变换与微风商店兑换管理（交互升级） ================= -->
              <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <!-- ================= 物质变换面板 ================= -->
                <div
                  class="p-5 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700/80 rounded-3xl space-y-4 shadow-sm"
                >
                  <div
                    class="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-700"
                  >
                    <div class="flex items-center gap-2.5">
                      <div class="w-2.5 h-2.5 rounded-full bg-amber-500"></div>
                      <div
                        class="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                      >
                        物质变换兑换管理
                      </div>
                    </div>
                    <span class="text-[10px] font-bold text-slate-400">核心材料</span>
                  </div>

                  <div class="grid grid-cols-1 gap-3">
                    <!-- 1. 账号奥德卡片 -->
                    <div
                      class="p-3.5 border rounded-2xl space-y-2 transition-all"
                      :class="
                        (getCharGroup?.materialAccountOd || 0) >= 16
                          ? 'bg-amber-50/40 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/80'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/70'
                      "
                    >
                      <div
                        class="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200"
                      >
                        <span>账号奥德</span>
                        <span
                          class="font-black"
                          :class="
                            (getCharGroup?.materialAccountOd || 0) >= 16
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-amber-600 dark:text-amber-500'
                          "
                        >
                          {{ getCharGroup?.materialAccountOd || 0 }} / 16
                        </span>
                      </div>

                      <!-- 已达成：显示清爽的成功占位样式 -->
                      <template v-if="(getCharGroup?.materialAccountOd || 0) >= 16">
                        <div
                          class="py-4 flex flex-col items-center justify-center space-y-1 bg-white dark:bg-slate-900/80 border border-amber-200/60 dark:border-amber-800/60 rounded-xl"
                        >
                          <div
                            class="w-6 h-6 rounded-full bg-amber-100 dark:bg-amber-950/80 flex items-center justify-center text-amber-600 dark:text-amber-400 font-black text-[10px] shadow-2xs"
                          >
                            ✓
                          </div>
                          <span
                            class="text-[11px] font-black text-amber-800 dark:text-amber-300"
                            >账号奥德已拉满</span
                          >
                        </div>
                      </template>

                      <!-- 未达成：显示正常的步进器与按钮 -->
                      <template v-else>
                        <div class="flex items-center gap-1.5">
                          <button
                            type="button"
                            v-if="!getCharGroup?.materialAccountOd"
                            class="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center justify-center cursor-pointer transition-all active:scale-95"
                            @click="
                              exchangeFormValues.materialAccountOd = Math.max(
                                0,
                                (exchangeFormValues.materialAccountOd || 0) - 1
                              )
                            "
                          >
                            -
                          </button>
                          <input
                            v-model.number="exchangeFormValues.materialAccountOd"
                            min="0"
                            :max="
                              getCharGroup?.materialAccountOd
                                ? 16 - getCharGroup?.materialAccountOd
                                : 16
                            "
                            class="flex-1 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-amber-400 transition-all"
                          />
                          <button
                            type="button"
                            class="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/80 text-amber-700 dark:text-amber-300 font-black text-xs flex items-center justify-center cursor-pointer transition-all active:scale-95"
                            @click="
                              exchangeFormValues.materialAccountOd = Math.min(
                                getCharGroup?.materialAccountOd
                                  ? 16 - getCharGroup?.materialAccountOd
                                  : 16,
                                (getCharGroup?.materialAccountOd || 0) + 1
                              )
                            "
                          >
                            +
                          </button>
                        </div>
                        <div class="flex gap-1 pt-1">
                          <button
                            type="button"
                            class="flex-1 py-1 bg-white dark:bg-slate-900 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-slate-200 dark:border-slate-700 rounded-lg text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 transition-all cursor-pointer"
                            @click="exchangeFormValues.materialAccountOd = 0"
                          >
                            清空
                          </button>
                          <button
                            type="button"
                            class="flex-1 py-1 bg-white dark:bg-slate-900 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-slate-200 dark:border-slate-700 rounded-lg text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 transition-all cursor-pointer"
                            @click="
                              exchangeFormValues.materialAccountOd = getCharGroup?.materialAccountOd
                                ? 16 - getCharGroup?.materialAccountOd
                                : 16
                            "
                          >
                            拉满({{
                              getCharGroup?.materialAccountOd
                                ? 16 - getCharGroup?.materialAccountOd
                                : 16
                            }})
                          </button>
                        </div>
                      </template>
                    </div>
                  </div>
                </div>

                <!-- ================= 微风商店模块 ================= -->
                <div
                  class="p-5 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700/80 rounded-3xl space-y-4 shadow-sm"
                >
                  <div
                    class="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-700"
                  >
                    <div class="flex items-center gap-2.5">
                      <div class="w-2.5 h-2.5 rounded-full bg-[#45a6d5]"></div>
                      <div
                        class="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                      >
                        微风商店上限兑换管理
                      </div>
                    </div>
                    <span class="text-[10px] font-bold text-slate-400">商店模块</span>
                  </div>

                  <div
                    class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs max-h-[190px] overflow-y-auto pr-1"
                  >
                    <!-- 1. 账号奥德 (上限 16) -->
                    <div
                      class="p-2.5 border rounded-xl space-y-1 transition-all"
                      :class="
                        (exchangeFormValues.breezeAccountOd || 0) >= 16
                          ? 'bg-sky-50/40 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/80'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/70'
                      "
                    >
                      <div
                        class="flex justify-between text-[10px] font-bold"
                        :class="
                          (exchangeFormValues.breezeAccountOd || 0) >= 16
                            ? 'text-sky-800 dark:text-sky-300'
                            : 'text-slate-500 dark:text-slate-400'
                        "
                      >
                        <span>账号奥德</span>
                        <span
                          :class="
                            (exchangeFormValues.breezeAccountOd || 0) >= 16
                              ? 'text-sky-700 dark:text-sky-400 font-black'
                              : 'text-[#45a6d5]'
                          "
                          >{{ exchangeFormValues.breezeAccountOd || 0 }}/16</span
                        >
                      </div>

                      <!-- 已达成状态占位 -->
                      <template v-if="(exchangeFormValues.breezeAccountOd || 0) >= 16">
                        <div
                          class="py-2 flex items-center justify-center gap-1 bg-white dark:bg-slate-900/90 border border-sky-200/60 dark:border-sky-800/60 rounded-lg text-sky-700 dark:text-sky-300 font-black text-[10px]"
                        >
                          <span
                            class="w-3 h-3 rounded-full bg-sky-100 dark:bg-sky-950/80 flex items-center justify-center text-[8px]"
                            >✓</span
                          >
                          <span>已拉满</span>
                        </div>
                      </template>
                      <!-- 未达成输入控制 -->
                      <template v-else>
                        <div class="flex items-center gap-1.5">
                          <input
                            v-model.number="exchangeFormValues.breezeAccountOd"
                            min="0"
                            max="16"
                            class="flex-1 w-full px-1 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-[#45a6d5]"
                          />
                          <button
                            type="button"
                            class="flex-1 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-[#45a6d5]/20 dark:hover:bg-sky-950/60 text-[10px] font-bold rounded text-center text-slate-700 dark:text-slate-300 transition-colors truncate cursor-pointer"
                            @click="exchangeFormValues.breezeAccountOd = 16"
                          >
                            最大
                          </button>
                        </div>
                      </template>
                    </div>

                    <!-- 3. 复活石 (上限 7) -->
                    <div
                      class="p-2.5 border rounded-xl space-y-1 transition-all"
                      :class="
                        (exchangeFormValues.breezeReviveStone || 0) >= 7
                          ? 'bg-sky-50/40 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/80'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/70'
                      "
                    >
                      <div
                        class="flex justify-between text-[10px] font-bold"
                        :class="
                          (exchangeFormValues.breezeReviveStone || 0) >= 7
                            ? 'text-sky-800 dark:text-sky-300'
                            : 'text-slate-500 dark:text-slate-400'
                        "
                      >
                        <span>复活石</span>
                        <span
                          :class="
                            (exchangeFormValues.breezeReviveStone || 0) >= 7
                              ? 'text-sky-700 dark:text-sky-400 font-black'
                              : 'text-[#45a6d5]'
                          "
                          >{{ exchangeFormValues.breezeReviveStone || 0 }}/7</span
                        >
                      </div>

                      <template v-if="(exchangeFormValues.breezeReviveStone || 0) >= 7">
                        <div
                          class="py-2 flex items-center justify-center gap-1 bg-white dark:bg-slate-900/90 border border-sky-200/60 dark:border-sky-800/60 rounded-lg text-sky-700 dark:text-sky-300 font-black text-[10px]"
                        >
                          <span
                            class="w-3 h-3 rounded-full bg-sky-100 dark:bg-sky-950/80 flex items-center justify-center text-[8px]"
                            >✓</span
                          >
                          <span>已拉满</span>
                        </div>
                      </template>
                      <template v-else>
                        <div class="flex items-center gap-1.5">
                          <input
                            v-model.number="exchangeFormValues.breezeReviveStone"
                            min="0"
                            max="7"
                            class="flex-1 w-full px-1 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-[#45a6d5]"
                          />
                          <button
                            type="button"
                            class="flex-1 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-[#45a6d5]/20 dark:hover:bg-sky-950/60 text-[10px] font-bold rounded text-center text-slate-700 dark:text-slate-300 transition-colors truncate cursor-pointer"
                            @click="exchangeFormValues.breezeReviveStone = 7"
                          >
                            最大
                          </button>
                        </div>
                      </template>
                    </div>

                    <!-- 4. 未知缝隙卷 (上限 21) -->
                    <div
                      class="p-2.5 border rounded-xl space-y-1 transition-all"
                      :class="
                        (exchangeFormValues.breezeRiftTicket || 0) >= 21
                          ? 'bg-sky-50/40 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/80'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/70'
                      "
                    >
                      <div
                        class="flex justify-between text-[10px] font-bold truncate"
                        :class="
                          (exchangeFormValues.breezeRiftTicket || 0) >= 21
                            ? 'text-sky-800 dark:text-sky-300'
                            : 'text-slate-500 dark:text-slate-400'
                        "
                      >
                        <span>未知缝隙卷</span>
                        <span
                          :class="
                            (exchangeFormValues.breezeRiftTicket || 0) >= 21
                              ? 'text-sky-700 dark:text-sky-400 font-black'
                              : 'text-[#45a6d5]'
                          "
                          >{{ exchangeFormValues.breezeRiftTicket || 0 }}/21</span
                        >
                      </div>

                      <template v-if="(exchangeFormValues.breezeRiftTicket || 0) >= 21">
                        <div
                          class="py-2 flex items-center justify-center gap-1 bg-white dark:bg-slate-900/90 border border-sky-200/60 dark:border-sky-800/60 rounded-lg text-sky-700 dark:text-sky-300 font-black text-[10px]"
                        >
                          <span
                            class="w-3 h-3 rounded-full bg-sky-100 dark:bg-sky-950/80 flex items-center justify-center text-[8px]"
                            >✓</span
                          >
                          <span>已拉满</span>
                        </div>
                      </template>
                      <template v-else>
                        <div class="flex items-center gap-1">
                          <input
                            v-model.number="exchangeFormValues.breezeRiftTicket"
                            min="0"
                            max="21"
                            class="flex-1 w-full px-1 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-[#45a6d5]"
                          />
                          <button
                            type="button"
                            class="flex-1 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-[#45a6d5]/20 dark:hover:bg-sky-950/60 text-[10px] font-bold rounded text-center text-slate-700 dark:text-slate-300 transition-colors truncate cursor-pointer"
                            @click="exchangeFormValues.breezeRiftTicket = 21"
                          >
                            最大
                          </button>
                        </div>
                      </template>
                    </div>

                    <!-- 5. 完成卷(每日) (上限 21) -->
                    <div
                      class="p-2.5 border rounded-xl space-y-1 transition-all"
                      :class="
                        (exchangeFormValues.breezeDailyTicket || 0) >= 21
                          ? 'bg-sky-50/40 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/80'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/70'
                      "
                    >
                      <div
                        class="flex justify-between text-[10px] font-bold truncate"
                        :class="
                          (exchangeFormValues.breezeDailyTicket || 0) >= 21
                            ? 'text-sky-800 dark:text-sky-300'
                            : 'text-slate-500 dark:text-slate-400'
                        "
                      >
                        <span>完成卷(每日)</span>
                        <span
                          :class="
                            (exchangeFormValues.breezeDailyTicket || 0) >= 21
                              ? 'text-sky-700 dark:text-sky-400 font-black'
                              : 'text-[#45a6d5]'
                          "
                          >{{ exchangeFormValues.breezeDailyTicket || 0 }}/21</span
                        >
                      </div>

                      <template v-if="(exchangeFormValues.breezeDailyTicket || 0) >= 21">
                        <div
                          class="py-2 flex items-center justify-center gap-1 bg-white dark:bg-slate-900/90 border border-sky-200/60 dark:border-sky-800/60 rounded-lg text-sky-700 dark:text-sky-300 font-black text-[10px]"
                        >
                          <span
                            class="w-3 h-3 rounded-full bg-sky-100 dark:bg-sky-950/80 flex items-center justify-center text-[8px]"
                            >✓</span
                          >
                          <span>已拉满</span>
                        </div>
                      </template>
                      <template v-else>
                        <div class="flex items-center gap-1.5">
                          <input
                            v-model.number="exchangeFormValues.breezeDailyTicket"
                            min="0"
                            max="21"
                            class="flex-1 w-full px-1 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-[#45a6d5]"
                          />
                          <button
                            type="button"
                            class="flex-1 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-[#45a6d5]/20 dark:hover:bg-sky-950/60 text-[10px] font-bold rounded text-center text-slate-700 dark:text-slate-300 transition-colors truncate cursor-pointer"
                            @click="exchangeFormValues.breezeDailyTicket = 21"
                          >
                            最大
                          </button>
                        </div>
                      </template>
                    </div>

                    <!-- 6. 完成卷(噩梦) (上限 14) -->
                    <div
                      class="p-2.5 border rounded-xl space-y-1 transition-all"
                      :class="
                        (exchangeFormValues.breezeNightmareTicket || 0) >= 14
                          ? 'bg-sky-50/40 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/80'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/70'
                      "
                    >
                      <div
                        class="flex justify-between text-[10px] font-bold truncate"
                        :class="
                          (exchangeFormValues.breezeNightmareTicket || 0) >= 14
                            ? 'text-sky-800 dark:text-sky-300'
                            : 'text-slate-500 dark:text-slate-400'
                        "
                      >
                        <span>完成卷(噩梦)</span>
                        <span
                          :class="
                            (exchangeFormValues.breezeNightmareTicket || 0) >= 14
                              ? 'text-sky-700 dark:text-sky-400 font-black'
                              : 'text-[#45a6d5]'
                          "
                          >{{ exchangeFormValues.breezeNightmareTicket || 0 }}/14</span
                        >
                      </div>

                      <template
                        v-if="(exchangeFormValues.breezeNightmareTicket || 0) >= 14"
                      >
                        <div
                          class="py-2 flex items-center justify-center gap-1 bg-white dark:bg-slate-900/90 border border-sky-200/60 dark:border-sky-800/60 rounded-lg text-sky-700 dark:text-sky-300 font-black text-[10px]"
                        >
                          <span
                            class="w-3 h-3 rounded-full bg-sky-100 dark:bg-sky-950/80 flex items-center justify-center text-[8px]"
                            >✓</span
                          >
                          <span>已拉满</span>
                        </div>
                      </template>
                      <template v-else>
                        <div class="flex items-center gap-1.5">
                          <input
                            v-model.number="exchangeFormValues.breezeNightmareTicket"
                            min="0"
                            max="14"
                            class="flex-1 w-full px-1 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-center font-black text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-[#45a6d5]"
                          />
                          <button
                            type="button"
                            class="flex-1 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-[#45a6d5]/20 dark:hover:bg-sky-950/60 text-[10px] font-bold rounded text-center text-slate-700 dark:text-slate-300 transition-colors truncate cursor-pointer"
                            @click="exchangeFormValues.breezeNightmareTicket = 14"
                          >
                            最大
                          </button>
                        </div>
                      </template>
                    </div>
                  </div>
                </div>
              </div>
              <!-- ================= 3. 地区C与地区B指令书模块（结构化紧凑交互补充） ================= -->
              <div
                class="p-5 bg-gradient-to-r from-sky-50 via-white to-sky-50/60 dark:from-slate-900/80 dark:via-slate-900 dark:to-slate-900/60 border border-sky-200/80 dark:border-slate-700/80 px-4 py-3.5 shadow-2xs space-y-4 rounded-2xl"
              >
                <div
                  class="flex items-center justify-between pb-2 border-b border-sky-100 dark:border-slate-800"
                >
                  <div class="flex items-center gap-2">
                    <div class="w-2.5 h-2.5 rounded-full bg-sky-500"></div>
                    <div
                      class="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200"
                    >
                      扩展地区指令书管理
                    </div>
                  </div>
                  <span class="text-[10px] font-bold text-slate-400 dark:text-slate-500"
                    >指令书上限控制</span
                  >
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <!-- 1. 地区A指令书 (上限12) -->
                  <div
                    class="p-3 border rounded-2xl space-y-2 transition-all"
                    :class="
                      (exchangeFormValues.regionACount || 0) >= 12
                        ? 'bg-sky-50/40 dark:bg-sky-950/20 border-sky-200 dark:border-sky-800/60'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700/80'
                    "
                  >
                    <div
                      class="flex justify-between font-black text-xs pb-1 border-b"
                      :class="
                        (exchangeFormValues.regionACount || 0) >= 12
                          ? 'text-sky-800 dark:text-sky-300 border-sky-100 dark:border-sky-900/50'
                          : 'text-slate-700 dark:text-slate-200 border-slate-100 dark:border-slate-700'
                      "
                    >
                      <span>地区A指令书</span>
                      <span
                        :class="
                          (exchangeFormValues.regionACount || 0) >= 12
                            ? 'text-sky-700 dark:text-sky-400 font-black'
                            : 'text-sky-600 dark:text-sky-400'
                        "
                        >上限 12</span
                      >
                    </div>

                    <!-- 已达成状态占位 -->
                    <template v-if="(exchangeFormValues.regionACount || 0) >= 12">
                      <div
                        class="py-4 flex flex-col items-center justify-center space-y-1 bg-white dark:bg-slate-900/90 border border-sky-200/60 dark:border-sky-900/50 rounded-xl"
                      >
                        <div
                          class="w-6 h-6 rounded-full bg-sky-100 dark:bg-sky-950 flex items-center justify-center text-sky-600 dark:text-sky-400 font-black text-[10px]"
                        >
                          ✓
                        </div>
                        <span
                          class="text-[11px] font-black text-sky-800 dark:text-sky-300"
                          >地区A指令书已拉满</span
                        >
                      </div>
                    </template>

                    <!-- 未达成控制区 -->
                    <template v-else>
                      <div class="space-y-3 pt-1">
                        <div
                          class="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400"
                        >
                          <span>当前数量</span>
                          <span class="text-sky-600 dark:text-sky-400 font-black"
                            >{{ exchangeFormValues.regionACount || 0 }} / 12</span
                          >
                        </div>
                        <div class="flex items-center gap-1.5">
                          <button
                            type="button"
                            class="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-black text-xs flex items-center justify-center cursor-pointer transition-colors"
                            @click="
                              exchangeFormValues.regionACount = Math.max(
                                0,
                                (exchangeFormValues.regionACount || 0) - 1
                              )
                            "
                          >
                            -
                          </button>
                          <input
                            v-model.number="exchangeFormValues.regionACount"
                            min="0"
                            max="12"
                            class="flex-1 px-1 py-0.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-black text-xs rounded outline-none focus:border-sky-400 text-slate-800 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            class="w-6 h-6 rounded bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/80 text-sky-700 dark:text-sky-300 font-black text-xs flex items-center justify-center cursor-pointer transition-colors"
                            @click="
                              exchangeFormValues.regionACount = Math.min(
                                12,
                                (exchangeFormValues.regionACount || 0) + 1
                              )
                            "
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          class="w-full py-1 bg-slate-50 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-950/40 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 font-bold text-[10px] rounded-lg transition-all cursor-pointer"
                          @click="exchangeFormValues.regionACount = 12"
                        >
                          一键拉满 (12)
                        </button>
                      </div>
                    </template>
                  </div>

                  <!-- 2. 地区B指令书 (上限12) -->
                  <div
                    class="p-3 border rounded-2xl space-y-2 transition-all"
                    :class="
                      (exchangeFormValues.regionBCount || 0) >= 12
                        ? 'bg-sky-50/40 dark:bg-sky-950/20 border-sky-200 dark:border-sky-800/60'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700/80'
                    "
                  >
                    <div
                      class="flex justify-between font-black text-xs pb-1 border-b"
                      :class="
                        (exchangeFormValues.regionBCount || 0) >= 12
                          ? 'text-sky-800 dark:text-sky-300 border-sky-100 dark:border-sky-900/50'
                          : 'text-slate-700 dark:text-slate-200 border-slate-100 dark:border-slate-700'
                      "
                    >
                      <span>地区B指令书</span>
                      <span
                        :class="
                          (exchangeFormValues.regionBCount || 0) >= 12
                            ? 'text-sky-700 dark:text-sky-400 font-black'
                            : 'text-sky-600 dark:text-sky-400'
                        "
                        >上限 12</span
                      >
                    </div>

                    <!-- 已达成状态占位 -->
                    <template v-if="(exchangeFormValues.regionBCount || 0) >= 12">
                      <div
                        class="py-4 flex flex-col items-center justify-center space-y-1 bg-white dark:bg-slate-900/90 border border-sky-200/60 dark:border-sky-900/50 rounded-xl"
                      >
                        <div
                          class="w-6 h-6 rounded-full bg-sky-100 dark:bg-sky-950 flex items-center justify-center text-sky-600 dark:text-sky-400 font-black text-[10px]"
                        >
                          ✓
                        </div>
                        <span
                          class="text-[11px] font-black text-sky-800 dark:text-sky-300"
                          >地区B指令书已拉满</span
                        >
                      </div>
                    </template>

                    <!-- 未达成控制区 -->
                    <template v-else>
                      <div class="space-y-3 pt-1">
                        <div
                          class="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400"
                        >
                          <span>当前数量</span>
                          <span class="text-sky-600 dark:text-sky-400 font-black"
                            >{{ exchangeFormValues.regionBCount || 0 }} / 12</span
                          >
                        </div>
                        <div class="flex items-center gap-1.5">
                          <button
                            type="button"
                            class="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-black text-xs flex items-center justify-center cursor-pointer transition-colors"
                            @click="
                              exchangeFormValues.regionBCount = Math.max(
                                0,
                                (exchangeFormValues.regionBCount || 0) - 1
                              )
                            "
                          >
                            -
                          </button>
                          <input
                            v-model.number="exchangeFormValues.regionBCount"
                            min="0"
                            max="12"
                            class="flex-1 px-1 py-0.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-black text-xs rounded outline-none focus:border-sky-400 text-slate-800 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            class="w-6 h-6 rounded bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/80 text-sky-700 dark:text-sky-300 font-black text-xs flex items-center justify-center cursor-pointer transition-colors"
                            @click="
                              exchangeFormValues.regionBCount = Math.min(
                                12,
                                (exchangeFormValues.regionBCount || 0) + 1
                              )
                            "
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          class="w-full py-1 bg-slate-50 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-950/40 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 font-bold text-[10px] rounded-lg transition-all cursor-pointer"
                          @click="exchangeFormValues.regionBCount = 12"
                        >
                          一键拉满 (12)
                        </button>
                      </div>
                    </template>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <!-- 弹窗底部操作按钮 -->
          <div
            class="px-8 py-5 border-t border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-end gap-4 z-10"
          >
            <!-- 确认消耗快捷按钮 -->
            <button
              type="button"
              v-if="gameplayCharForm?.characterId && activeTab === 'consume'"
              :disabled="!canExecuteConsume"
              class="px-8 py-3 rounded-xl font-black text-sm transition-all flex items-center justify-center gap-2"
              :class="[
                !canExecuteConsume
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                  : showConsumeClickedGrey
                  ? 'bg-slate-300 dark:bg-slate-600 text-slate-500 dark:text-slate-300 shadow-none cursor-pointer'
                  : 'bg-amber-500 hover:bg-amber-600 text-white shadow-md shadow-amber-500/20 cursor-pointer',
              ]"
              @click="handleExecuteConsume"
            >
              <span
                v-if="
                  calculatedEnergyCost >
                  (gameplayCharForm?.energy || 0) + (gameplayCharForm?.storedEnergy || 0)
                "
              >
                奥德能量不足无法消耗，请补充后重试。
              </span>
              <span v-else-if="isFreeDungeon">确认完成挑战（不消耗奥德）不关闭</span>
              <span v-else>
                确认消耗
                {{ calculatedEnergyCost }} 点奥德不关闭
              </span>
            </button>
            <!-- 确认消耗快捷按钮 -->
            <button
              type="button"
              v-if="gameplayCharForm?.characterId && activeTab === 'consume'"
              :disabled="!canExecuteConsume"
              class="px-8 py-3 rounded-xl font-black text-sm transition-all flex items-center justify-center gap-2"
              :class="[
                !canExecuteConsume
                  ? 'bg-slate-300 text-slate-400 cursor-not-allowed shadow-none'
                  : showConsumeClickedGrey
                  ? 'bg-slate-300 dark:bg-slate-600 text-slate-500 dark:text-slate-300 shadow-none cursor-pointer'
                  : 'bg-amber-600 hover:bg-amber-600 text-white shadow-md shadow-amber-500/20 cursor-pointer',
              ]"
              @click="handleExecuteConsume('clone')"
            >
              <span
                v-if="
                  calculatedEnergyCost >
                  (gameplayCharForm?.energy || 0) + (gameplayCharForm?.storedEnergy || 0)
                "
              >
                奥德能量不足无法消耗，请补充后重试。
              </span>
              <span v-else-if="isFreeDungeon">确认完成挑战（不消耗奥德）并关闭</span>
              <span v-else>
                确认消耗
                {{ calculatedEnergyCost }} 点奥德并关闭
              </span>
            </button>
            <button
              type="button"
              v-if="gameplayCharForm?.characterId && activeTab === 'supplement'"
              @click="handleExecuteSupplement"
              :disabled="saving || !validationResult.isValid || !hasSupplementValues"
              class="px-8 py-3 rounded-xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-all shadow-md shadow-sky-500/25 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {{
                saving ? "补充中..." : !hasSupplementValues ? "请填写补充" : "确认补充"
              }}
            </button>
            <button
              type="button"
              v-if="gameplayCharForm?.characterId && activeTab === 'weeklydaily'"
              @click="handleExecuteWeeklyDaily"
              :disabled="saving || !validationResult.isValid || !hasWeeklyDailyValues"
              class="px-8 py-3 rounded-xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-all shadow-md shadow-sky-500/25 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {{
                saving
                  ? "确认中..."
                  : !hasWeeklyDailyValues
                  ? "请正确填写日/周常任务"
                  : "确认完成"
              }}
            </button>
            <template v-if="gameplayCharForm?.characterId && activeTab === 'exchange'">
              <button
                type="button"
                @click="handleExecuteExchangeAll"
                :disabled="isAllExchangesCompleted"
                class="px-8 py-3 rounded-xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-all shadow-md shadow-sky-500/25 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {{ isAllExchangesCompleted ? "已全部兑换完毕 ✓" : "一键全领" }}
              </button>
              <button
                type="button"
                @click="handleExecuteExchange"
                :disabled="
                  saving ||
                  !validationResult.isValid ||
                  !hasExchangeValues ||
                  isAllExchangesCompleted
                "
                class="px-8 py-3 rounded-xl bg-[#45a6d5] text-white font-black text-sm hover:bg-[#3b95c0] transition-all shadow-md shadow-sky-500/25 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {{
                  saving
                    ? "确认中..."
                    : !hasExchangeValues
                    ? "请正确填写兑换任务"
                    : "确认兑换"
                }}
              </button>
            </template>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
