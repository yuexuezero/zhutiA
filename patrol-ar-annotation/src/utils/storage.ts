import { PatrolRecord } from "../types";

const STORAGE_KEY = "patrol_records";

/**
 * 从 localStorage 读取所有巡逻记录
 * @returns 巡逻记录数组
 */
export function loadRecords(): PatrolRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as PatrolRecord[];
  } catch {
    // 数据损坏时返回空数组
    console.warn("localStorage 数据解析失败，已重置");
    return [];
  }
}

/**
 * 保存巡逻记录数组到 localStorage
 * @param records 巡逻记录数组
 */
export function saveRecords(records: PatrolRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // 存储空间不足时提示
    alert("保存失败：localStorage 存储空间不足，请清理部分历史记录。");
  }
}

/**
 * 追加一条巡逻记录
 * @param record 新巡逻记录
 */
export function addRecord(record: PatrolRecord): void {
  const records = loadRecords();
  records.unshift(record);
  saveRecords(records);
}

/**
 * 删除指定 ID 的巡逻记录
 * @param id 记录 ID
 */
export function deleteRecord(id: string): void {
  const records = loadRecords().filter((r) => r.id !== id);
  saveRecords(records);
}

/**
 * 清空所有历史记录
 */
export function clearAllRecords(): void {
  if (window.confirm("确定要清空所有历史记录吗？此操作不可撤销。")) {
    localStorage.removeItem(STORAGE_KEY);
  }
}
