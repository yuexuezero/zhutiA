import { Annotation, AnnotationType, RiskLevel } from "../types";

/**
 * 生成唯一 ID
 */
function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/**
 * 根据类型随机生成 label 名称
 */
const labelPool: Record<AnnotationType, string[]> = {
  person: ["可疑人员", "路人", "保安", "工作人员", "不明身份者"],
  vehicle: ["轿车", "货车", "电动车", "摩托车", "自行车"],
  object: ["包裹", "行李箱", "施工设备", "障碍物", "可疑物品"],
};

/**
 * 模拟 AI 检测：根据图片尺寸生成 2-5 个随机标注框
 * @param _imageDataUrl 图片 data URL（预留参数，模拟检测不实际使用）
 * @param imgWidth 图片显示宽度
 * @param imgHeight 图片显示高度
 * @returns 生成的标注列表
 */
export function mockDetect(
  _imageDataUrl: string,
  imgWidth: number,
  imgHeight: number
): Annotation[] {
  // 随机生成 2-5 个标注框
  const count = 2 + Math.floor(Math.random() * 4);
  const annotations: Annotation[] = [];

  for (let i = 0; i < count; i++) {
    // 随机选择类型
    const types: AnnotationType[] = ["person", "vehicle", "object"];
    const type = types[Math.floor(Math.random() * types.length)];

    // 随机选择标签名称
    const labels = labelPool[type];
    const label = labels[Math.floor(Math.random() * labels.length)];

    // 随机风险等级
    const riskLevels: RiskLevel[] = ["low", "medium", "high"];
    const riskLevel = riskLevels[Math.floor(Math.random() * riskLevels.length)];

    // 随机位置和尺寸（百分比，避免框之间过度重叠）
    const boxW = 8 + Math.random() * 18;   // 宽度 8%-26%
    const boxH = 10 + Math.random() * 20;  // 高度 10%-30%
    const boxX = Math.random() * (90 - boxW);
    const boxY = Math.random() * (80 - boxH);

    annotations.push({
      id: uid(),
      type,
      label,
      note: `自动识别到${label}`,
      riskLevel,
      confidence: 0.6 + Math.random() * 0.35, // 0.6 - 0.95
      x: Math.round(boxX * 10) / 10,
      y: Math.round(boxY * 10) / 10,
      width: Math.round(boxW * 10) / 10,
      height: Math.round(boxH * 10) / 10,
    });
  }

  return annotations;
}

export { uid };
