import * as cocoSsd from "@tensorflow-models/coco-ssd";
import "@tensorflow/tfjs-backend-webgl";
import "@tensorflow/tfjs-backend-cpu";
import { Annotation, AnnotationType, RiskLevel } from "../types";

/**
 * COCO 数据集中属于车辆类型的类别名称集合
 */
const VEHICLE_CLASSES = new Set([
  "car",
  "truck",
  "bus",
  "motorcycle",
  "bicycle",
  "train",
]);

/**
 * 生成唯一 ID（与 mockDetection 中同款实现，避免跨文件依赖）
 */
export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/**
 * 将 COCO-SSD 识别的 class 名称映射为系统 AnnotationType
 * @param className COCO 类别名称（如 "person", "car", "backpack"）
 * @returns 对应的标注类型
 */
function mapType(className: string): AnnotationType {
  if (className === "person") return "person";
  if (VEHICLE_CLASSES.has(className)) return "vehicle";
  return "object";
}

/**
 * 根据标注类型返回默认风险等级
 * person → medium, vehicle → medium, object → low
 * @param type 标注类型
 * @returns 默认风险等级
 */
function mapRiskLevel(type: AnnotationType): RiskLevel {
  if (type === "person") return "medium";
  if (type === "vehicle") return "medium";
  return "low";
}

// ---------- 模型单例管理 ----------

/** COCO-SSD 模型加载 Promise（确保只加载一次） */
let modelPromise: Promise<cocoSsd.ObjectDetection> | null = null;
/** 模型加载失败时记录的错误 */
let modelLoadError: Error | null = null;

/**
 * 获取 COCO-SSD 模型实例（单例模式，首次调用时加载，后续复用）
 * @returns 已加载的模型实例
 */
async function getModel(): Promise<cocoSsd.ObjectDetection> {
  // 已有成功加载的 Promise，直接复用
  if (modelPromise) return modelPromise;
  // 之前加载失败过，直接抛出缓存错误
  if (modelLoadError) throw modelLoadError;

  modelPromise = cocoSsd
    .load({ base: "mobilenet_v2" })
    .catch((err: Error) => {
      // 加载失败，清除 Promise 并记录错误
      modelLoadError = err;
      modelPromise = null;
      throw err;
    });

  return modelPromise;
}

/**
 * 将 Data URL 加载为 HTMLImageElement
 * @param dataUrl 图片 Data URL
 * @returns 加载完成的图片元素
 */
function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("图片加载失败，请检查图片格式。"));
    img.src = dataUrl;
  });
}

// ---------- 公开 API ----------

/**
 * 使用 TensorFlow.js + COCO-SSD 模型在浏览器端识别图片中的物体，
 * 并将识别结果转换为系统已有的 Annotation[] 格式。
 *
 * - 模型只加载一次，后续调用复用
 * - 识别在浏览器端执行，不上传图片到服务器
 * - 只能识别 COCO 数据集中的常见物体（人、车辆、背包、瓶子、动物等）
 *
 * @param imageDataUrl 图片的 base64 Data URL
 * @param imageWidth 图片原始宽度（像素）
 * @param imageHeight 图片原始高度（像素）
 * @returns 识别结果转换后的标注列表
 */
export async function detectObjectsFromImage(
  imageDataUrl: string,
  imageWidth: number,
  imageHeight: number
): Promise<Annotation[]> {
  // 1. 创建图片元素并等待加载完成
  const img = await loadImage(imageDataUrl);

  // 2. 获取模型（单例加载，首次调用时会下载模型文件）
  const model = await getModel();

  // 3. 执行检测：最多 20 个目标，置信度阈值 0.45
  const predictions = await model.detect(img, 20, 0.45);

  // 4. 将 COCO-SSD 预测结果转换为 Annotation[]
  //    注意：bbox 为像素坐标 [x, y, width, height]，需转为百分比坐标
  const annotations: Annotation[] = predictions.map((pred) => {
    const [boxX, boxY, boxW, boxH] = pred.bbox;
    const annType = mapType(pred.class);

    return {
      id: uid(),
      type: annType,
      label: pred.class,
      note: `自动识别到：${pred.class}`,
      riskLevel: mapRiskLevel(annType),
      confidence: pred.score,
      x: (boxX / imageWidth) * 100,
      y: (boxY / imageHeight) * 100,
      width: (boxW / imageWidth) * 100,
      height: (boxH / imageHeight) * 100,
    };
  });

  return annotations;
}

/**
 * 检查 COCO-SSD 模型是否已加载完成
 * @returns true 表示模型已就绪
 */
export function isModelLoaded(): boolean {
  return modelPromise !== null;
}

/**
 * 获取模型加载失败的错误信息
 * @returns 错误对象，加载成功则返回 null
 */
export function getModelError(): Error | null {
  return modelLoadError;
}
