import { Annotation, PatrolRecord } from "../types";
import { uid } from "./mockDetection";

/**
 * 根据标注内容自动生成巡逻记录摘要
 * @param annotations 标注列表
 * @returns 摘要文本
 */
function generateSummary(annotations: Annotation[]): string {
  if (annotations.length === 0) return "未发现异常情况。";

  const parts: string[] = [];
  const personCount = annotations.filter((a) => a.type === "person").length;
  const vehicleCount = annotations.filter((a) => a.type === "vehicle").length;
  const objectCount = annotations.filter((a) => a.type === "object").length;
  const highRiskCount = annotations.filter((a) => a.riskLevel === "high").length;

  if (personCount > 0) parts.push(`发现${personCount}名人员`);
  if (vehicleCount > 0) parts.push(`${vehicleCount}辆车辆`);
  if (objectCount > 0) parts.push(`${objectCount}件物品`);
  if (highRiskCount > 0) parts.push(`其中${highRiskCount}项为高风险`);

  return parts.length > 0
    ? "现场情况：" + parts.join("，") + "。"
    : "未发现异常情况。";
}

/**
 * 根据风险等级生成处置建议
 * @param annotations 标注列表
 * @returns 建议文本
 */
function generateSuggestion(annotations: Annotation[]): string {
  const hasHigh = annotations.some((a) => a.riskLevel === "high");
  const hasMedium = annotations.some((a) => a.riskLevel === "medium");

  if (hasHigh) {
    return "存在高风险目标，建议立即上报指挥中心，必要时请求支援，注意现场安全。";
  }
  if (hasMedium) {
    return "存在中等风险目标，建议加强观察，做好记录并持续关注，必要时上报。";
  }
  return "现场情况正常，常规巡逻即可，做好记录归档。";
}

/**
 * 根据图片和标注信息生成一条完整的巡逻记录
 * @param imageDataUrl 图片 data URL
 * @param annotations 标注列表
 * @returns 巡逻记录对象
 */
export function generateRecord(
  imageDataUrl: string,
  annotations: Annotation[]
): PatrolRecord {
  const now = new Date();
  return {
    id: uid(),
    createdAt: now.toISOString(),
    patrolTime: now.toISOString().slice(0, 16),
    location: "",
    officer: "",
    eventType: "日常巡逻",
    imageDataUrl,
    annotations,
    summary: generateSummary(annotations),
    actionSuggestion: generateSuggestion(annotations),
  };
}
