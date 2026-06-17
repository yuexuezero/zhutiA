import { PatrolRecord } from "../types";

const DB_NAME = "patrol_ar_db";
const DB_VERSION = 1;
const STORE_NAME = "records";
const RECORD_KEY = "all_records";

/**
 * 打开 IndexedDB 数据库并获取对象存储
 * IndexedDB 容量远大于 localStorage（通常数百MB起步），适合存储含图片的记录
 * @param mode 事务模式（readonly 或 readwrite）
 * @returns Promise<[IDBDatabase, IDBObjectStore]>
 */
function openDB(mode: IDBTransactionMode): Promise<[IDBDatabase, IDBObjectStore]> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    /** 数据库首次创建或版本升级时创建对象存储 */
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      // 使用单个 key 存储整个记录数组，避免多条记录分别读写
      const transaction = db.transaction(STORE_NAME, mode);
      const store = transaction.objectStore(STORE_NAME);
      resolve([db, store]);
    };

    request.onerror = () => {
      reject(new Error(`IndexedDB 打开失败: ${request.error?.message}`));
    };
  });
}

/**
 * 从 IndexedDB 读取所有巡逻记录
 * @returns Promise<PatrolRecord[]>
 */
export async function loadRecords(): Promise<PatrolRecord[]> {
  try {
    const [, store] = await openDB("readonly");
    return new Promise((resolve, reject) => {
      const getRequest = store.get(RECORD_KEY);
      getRequest.onsuccess = () => {
        const data = getRequest.result;
        if (data && Array.isArray(data)) {
          resolve(data as PatrolRecord[]);
        } else {
          // 初次使用，尝试从旧版 localStorage 迁移数据
          resolve([]);
        }
      };
      getRequest.onerror = () => {
        console.warn("IndexedDB 读取失败", getRequest.error);
        resolve([]);
      };
    });
  } catch (err) {
    console.warn("IndexedDB 读取异常:", err);
    // 降级到 localStorage
    try {
      const raw = localStorage.getItem("patrol_records");
      if (!raw) return [];
      return JSON.parse(raw) as PatrolRecord[];
    } catch {
      return [];
    }
  }
}

/**
 * 保存巡逻记录数组到 IndexedDB
 * @param records 巡逻记录数组
 */
export async function saveRecords(records: PatrolRecord[]): Promise<void> {
  try {
    const [db, store] = await openDB("readwrite");
    return new Promise((resolve, reject) => {
      const putRequest = store.put(records, RECORD_KEY);
      putRequest.onsuccess = () => {
        db.close();
        resolve();
      };
      putRequest.onerror = () => {
        db.close();
        console.error("IndexedDB 保存失败:", putRequest.error);
        reject(putRequest.error);
      };
    });
  } catch (err) {
    console.error("IndexedDB 保存异常:", err);
    // 降级尝试 localStorage
    try {
      localStorage.setItem("patrol_records", JSON.stringify(records));
    } catch {
      alert("保存失败：存储空间不足，请清理部分历史记录。");
    }
  }
}

/**
 * 追加一条巡逻记录
 * @param record 新巡逻记录
 */
export async function addRecord(record: PatrolRecord): Promise<void> {
  const records = await loadRecords();
  records.unshift(record);
  await saveRecords(records);
}

/**
 * 删除指定 ID 的巡逻记录
 * @param id 记录 ID
 */
export async function deleteRecord(id: string): Promise<void> {
  const records = (await loadRecords()).filter((r) => r.id !== id);
  await saveRecords(records);
}

/**
 * 清空所有历史记录
 */
export async function clearAllRecords(): Promise<void> {
  if (window.confirm("确定要清空所有历史记录吗？此操作不可撤销。")) {
    try {
      const [db, store] = await openDB("readwrite");
      return new Promise((resolve, reject) => {
        const deleteRequest = store.delete(RECORD_KEY);
        deleteRequest.onsuccess = () => {
          db.close();
          resolve();
        };
        deleteRequest.onerror = () => {
          db.close();
          reject(deleteRequest.error);
        };
      });
    } catch {
      localStorage.removeItem("patrol_records");
    }
  }
}
