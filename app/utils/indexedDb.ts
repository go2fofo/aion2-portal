/*
 * @Author: fofo
 * @Date: 2026-07-27 16:03:34
 * @LastEditTime: 2026-09-11 09:42:09
 * @LastEditors: fofo
 * @Description: 
 * @FilePath: /aion2-portal/app/utils/indexedDb.ts
 */
// utils/indexedDb.ts

const DB_NAME = 'aion2_portal_db'
const STORE_NAME = 'game_data'
import cloneDeep from "lodash/cloneDeep";

export const STORES = {
  GAME_DATA: 'game_data',
  SETTINGS: 'settings',
  BACKUP_HISTORY: 'backup_history'
} as const

/** 确保所有对象仓库都存在（只能在 versionchange 事务中调用） */
const createMissingStores = (db: IDBDatabase) => {
  Object.values(STORES).forEach(storeName => {
    if (!db.objectStoreNames.contains(storeName)) {
      db.createObjectStore(storeName)
    }
  })
}

/**
 * 打开或初始化 IndexedDB 数据库
 * 不要写死版本号：先读取本地实际版本，避免本地库版本更高时抛 VersionError
 */
export const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB 不支持当前环境'))
    }

    // 不带版本号打开：已有库直接使用当前版本；全新库会以 v1 创建并触发 onupgradeneeded
    const request = indexedDB.open(DB_NAME)

    request.onerror = () => reject(request.error)

    request.onupgradeneeded = () => {
      createMissingStores(request.result)
    }

    request.onsuccess = () => {
      const db = request.result
      const hasAllStores = Object.values(STORES).every(storeName =>
        db.objectStoreNames.contains(storeName)
      )

      // 本地库版本高于代码预期但对象仓库齐全：直接复用，不再升级
      if (hasAllStores) {
        resolve(db)
        return
      }

      // 本地库缺少对象仓库：关闭当前连接后用更高版本补建
      const nextVersion = db.version + 1
      db.close()

      const upgradeRequest = indexedDB.open(DB_NAME, nextVersion)
      upgradeRequest.onerror = () => reject(upgradeRequest.error)
      upgradeRequest.onblocked = () =>
        reject(new Error('IndexedDB 升级被其他页面占用，请关闭其他标签页后重试'))
      upgradeRequest.onupgradeneeded = () => {
        createMissingStores(upgradeRequest.result)
      }
      upgradeRequest.onsuccess = () => resolve(upgradeRequest.result)
    }
  })
}

/**
 * 获取本地存储的游戏 JSON 数据
 */
export const getLocalGameData = async <T = any>(key: string = 'current_data'): Promise<T | null> => {
  try {
    const db = await openDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.get(key)
      
      request.onerror = () => reject(request.error)
      request.onsuccess = () => resolve((request.result as T) || null)
    })
  } catch (error) {
    console.log('获取本地存储的游戏 JSON 数据失败 IndexedDB:', error)
    return null
  }
}

/**
 * 保存游戏 JSON 数据到本地
 */
export const saveLocalGameData = async <T = any>(data: T, key: string = 'current_data', source: string = 'unknown'): Promise<IDBValidKey | void> => {

  // 深拷贝数据，避免直接修改原始数据
  const clonedData = cloneDeep(data); 

  console.log(`🔍 [indexedDb:71] %c 保存游戏 JSON 数据到本地成功 IndexedDB--saveLocalGameData 保存来源: ${source}`,'`font-size:14px; background:#26A08F; color:#fff;font-weight: bold;',clonedData);
  try {
    const db = await openDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.put(clonedData, key)

      request.onerror = () => reject(request.error)
      request.onsuccess = () => resolve(request.result)
    })
  } catch (error) {
    console.log('保存游戏 JSON 数据到本地失败 IndexedDB:', error)
  }
}

/**
 * 清除本地游戏数据
 */
export const clearLocalGameData = async (key: string = 'current_data'): Promise<void> => {
  try {
    const db = await openDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.delete(key)

      request.onerror = () => reject(request.error)
      request.onsuccess = () => resolve()
    })
  } catch (error) {
    console.log('清除本地游戏数据失败 IndexedDB:', error)
  }
}

// ==================== 卡片布局配置专用持久化方法 ====================

const CARD_CONFIG_KEY = 'card_layout_config'

/**
 * 获取持久化的卡片布局配置
 */
export const getLocalCardConfig = async <T = any>(): Promise<T | null> => {
  return getLocalGameData<T>(CARD_CONFIG_KEY)
}

/**
 * 保存卡片布局配置到本地
 */
export const saveLocalCardConfig = async <T = any>(config: T): Promise<IDBValidKey | void> => {
  return saveLocalGameData<T>(config, CARD_CONFIG_KEY, 'card_layout_config保存卡片布局配置到本地')
}