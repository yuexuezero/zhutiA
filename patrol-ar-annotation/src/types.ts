/**
 * 标注类型：person-人员, vehicle-车辆, object-物品
 */
export type AnnotationType = "person" | "vehicle" | "object";

/**
 * 风险等级：low-低, medium-中, high-高
 */
export type RiskLevel = "low" | "medium" | "high";

/**
 * 标注框数据结构
 */
export interface Annotation {
  /** 唯一标识 */
  id: string;
  /** 标注类型 */
  type: AnnotationType;
  /** 标注名称 */
  label: string;
  /** 文字说明 */
  note: string;
  /** 风险等级 */
  riskLevel: RiskLevel;
  /** 置信度 (0-1) */
  confidence: number;
  /** 左上角 x 坐标（相对于图片宽度的百分比 0-100） */
  x: number;
  /** 左上角 y 坐标（相对于图片高度的百分比 0-100） */
  y: number;
  /** 宽度（相对于图片宽度的百分比 0-100） */
  width: number;
  /** 高度（相对于图片高度的百分比 0-100） */
  height: number;
}

/**
 * 巡逻记录数据结构
 */
export interface PatrolRecord {
  /** 唯一标识 */
  id: string;
  /** 创建时间 ISO 字符串 */
  createdAt: string;
  /** 巡逻时间 */
  patrolTime: string;
  /** 地点 */
  location: string;
  /** 巡逻人员 */
  officer: string;
  /** 事件类型 */
  eventType: string;
  /** 图片 base64 data URL */
  imageDataUrl: string;
  /** 标注列表 */
  annotations: Annotation[];
  /** 现场情况摘要 */
  summary: string;
  /** 处置建议 */
  actionSuggestion: string;
}

/**
 * 历史记录筛选条件
 */
export interface HistoryFilter {
  keyword: string;
  dateFrom: string;
  dateTo: string;
  eventType: string;
  riskLevel: string;
}
