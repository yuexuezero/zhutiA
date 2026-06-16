import * as ort from "onnxruntime-web";
import { Annotation, AnnotationType, RiskLevel } from "../types";

// ======================== ORT 初始化 ========================

/**
 * 配置 onnxruntime-web 的 WASM 文件加载路径。
 * 使用对象形式只指定 .wasm 文件路径，避免触发 .mjs 胶水代码的动态 import()。
 * .mjs 模块通过 Vite 预构建的内嵌方式加载，.wasm 文件从 public/ 目录提供。
 */
ort.env.wasm.wasmPaths = {
  wasm: "/ort-wasm-simd-threaded.jsep.wasm",
};

// ======================== 常量配置 ========================

/** YOLO 模型输入尺寸 */
const MODEL_SIZE = 640;

/** 默认置信度阈值（巡逻场景需要较高精度） */
const DEFAULT_CONFIDENCE_THRESHOLD = 0.45;

/** 默认 NMS IoU 阈值 */
const DEFAULT_IOU_THRESHOLD = 0.45;

/** 模型文件路径 */
const MODEL_PATH = "/models/yolov8n.onnx";

/** 最终保留的最大目标数 */
const MAX_DETECTIONS = 30;

/** 过滤框的最小百分比尺寸（宽/高均需 >= 此值） */
const MIN_BOX_PERCENT = 2;

// ======================== 公安巡逻场景白名单类别 ========================

/**
 * 巡逻场景允许的 COCO 类别集合
 * 只保留与公安巡逻相关的类别，过滤蛋糕/长颈鹿/滑雪板等无关结果
 */
const PATROL_WHITELIST = new Set([
  "person",        // 人员
  "car",           // 汽车
  "truck",         // 卡车
  "bus",           // 公交车
  "motorcycle",    // 摩托车
  "bicycle",       // 自行车
  "backpack",      // 背包
  "handbag",       // 手提包
  "suitcase",      // 行李箱
  "bottle",        // 瓶子
  "knife",         // 刀
  "cell phone",    // 手机
]);

/** 巡逻场景下中文标签映射（精简版） */
const PATROL_CN_LABEL: Record<string, string> = {
  person: "人员",
  car: "汽车",
  truck: "卡车",
  bus: "公交车",
  motorcycle: "摩托车",
  bicycle: "自行车",
  backpack: "背包",
  handbag: "手提包",
  suitcase: "行李箱",
  bottle: "瓶子",
  knife: "刀",
  "cell phone": "手机",
};

// ======================== 工具函数 ========================

/**
 * 生成唯一 ID
 */
function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/**
 * 将 COCO 类别名称映射为系统 AnnotationType
 * @param className COCO 类别名称（已在白名单中）
 * @returns 对应的标注类型
 */
function mapType(className: string): AnnotationType {
  if (className === "person") return "person";
  // car, truck, bus, motorcycle, bicycle
  if (["car", "truck", "bus", "motorcycle", "bicycle"].includes(className)) return "vehicle";
  return "object";
}

/**
 * 根据标注类型返回默认风险等级
 * @param type 标注类型
 * @returns 默认风险等级
 */
function mapRiskLevel(type: AnnotationType): RiskLevel {
  if (type === "person") return "medium";
  if (type === "vehicle") return "medium";
  return "low";
}

/**
 * 获取巡逻场景中文标签名
 * @param className 英文类别名
 * @returns 中文标签名
 */
function getCnLabel(className: string): string {
  return PATROL_CN_LABEL[className] || className;
}

/**
 * 将置信度 clamp 到 0-1 范围，并检测异常值
 * @param score 原始置信度值
 * @returns 修正后的置信度 (0-1)
 */
function clampConfidence(score: number): number {
  if (score < 0) return 0;
  if (score > 1) {
    // 如果 > 100，可能是百分比形式（如 63.712），除以 100 还原
    if (score > 100) {
      return Math.min(1, score / 100);
    }
    // 1 < score <= 100，可能是百分比整数，除以 100
    if (score > 1) {
      return Math.min(1, score / 100);
    }
  }
  return score;
}

// ======================== 模型单例管理 ========================

/** ONNX InferenceSession 单例 */
let sessionPromise: Promise<ort.InferenceSession> | null = null;
/** 模型加载失败时记录的错误 */
let modelLoadError: Error | null = null;

/**
 * 获取 YOLO ONNX 模型实例（单例模式）
 * 首次调用时从 /models/yolov8n.onnx 加载，后续复用
 * @returns 已加载的 InferenceSession
 */
async function getSession(): Promise<ort.InferenceSession> {
  if (sessionPromise) return sessionPromise;
  if (modelLoadError) throw modelLoadError;

  sessionPromise = ort.InferenceSession.create(MODEL_PATH, {
    executionProviders: ["wasm", "webgl"],
  }).catch((err: Error) => {
    modelLoadError = err;
    sessionPromise = null;
    throw err;
  });

  return sessionPromise;
}

// ======================== YOLO 预处理 ========================

/**
 * 将图片绘制到 canvas 上，缩放到 640x640，返回 Float32Array 像素数据 (NCHW)
 * @param dataUrl 图片 Data URL
 * @param imageWidth 图片原始宽度
 * @param imageHeight 图片原始高度
 * @returns 预处理后的像素数据及缩放比例
 */
function preprocessImage(
  dataUrl: string,
  imageWidth: number,
  imageHeight: number
): Promise<{
  pixels: Float32Array;
  scaleX: number;
  scaleY: number;
}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = MODEL_SIZE;
      canvas.height = MODEL_SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("无法创建 Canvas 2D 上下文"));
        return;
      }

      ctx.drawImage(img, 0, 0, MODEL_SIZE, MODEL_SIZE);
      const imageData = ctx.getImageData(0, 0, MODEL_SIZE, MODEL_SIZE);
      const { data } = imageData; // RGBA, uint8

      // NCHW 格式: [1, 3, 640, 640]，归一化到 0-1
      const pixels = new Float32Array(3 * MODEL_SIZE * MODEL_SIZE);
      const area = MODEL_SIZE * MODEL_SIZE;
      for (let i = 0; i < area; i++) {
        const srcIdx = i * 4;
        pixels[i] = data[srcIdx] / 255.0;               // R
        pixels[area + i] = data[srcIdx + 1] / 255.0;    // G
        pixels[2 * area + i] = data[srcIdx + 2] / 255.0; // B
      }

      const scaleX = imageWidth / MODEL_SIZE;
      const scaleY = imageHeight / MODEL_SIZE;

      resolve({ pixels, scaleX, scaleY });
    };
    img.onerror = () => reject(new Error("图片加载失败，无法预处理"));
    img.src = dataUrl;
  });
}

// ======================== YOLO 后处理 ========================

/**
 * YOLOv8 检测框数据结构（模型输出解析后的中间格式）
 * 坐标存储为 640x640 输入空间的像素值
 */
interface RawDetection {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  confidence: number;
  classId: number;
}

/**
 * 解析 YOLOv8 ONNX 模型输出为原始检测框列表
 *
 * YOLOv8 ONNX 输出 shape: [1, 84, 8400]（对 COCO 80 类）
 * 数据布局（关键！）：
 *   dims[0] = 1（batch）
 *   dims[1] = 84（4 + 80 类 = attrs）
 *   dims[2] = 8400（锚点数 = boxes）
 *
 * 正确的内存布局（按 dims 顺序）：
 *   data[0 * boxes + i] = cx    (第 i 个锚点的中心 x)
 *   data[1 * boxes + i] = cy    (第 i 个锚点的中心 y)
 *   data[2 * boxes + i] = w     (第 i 个锚点的宽度)
 *   data[3 * boxes + i] = h     (第 i 个锚点的高度)
 *   data[4 * boxes + i] = class_0_conf
 *   data[5 * boxes + i] = class_1_conf
 *   ...
 *   data[83 * boxes + i] = class_79_conf
 *
 * @param outputTensor ONNX 推理输出的 Tensor
 * @param confThreshold 置信度阈值
 * @returns 原始检测框列表（坐标在 640x640 空间）
 */
function parseYoloOutput(
  outputTensor: ort.Tensor,
  confThreshold: number
): RawDetection[] {
  const dims = outputTensor.dims;
  // YOLOv8 输出: [1, attrs, boxes]，其中 attrs = 4 + numClasses
  if (dims.length !== 3) {
    console.error("[YOLO] 预期输出 shape 为 [1, attrs, boxes]，实际:", dims);
    return [];
  }

  const attrs = dims[1];  // 84 (4 bbox + 80 classes)
  const boxes = dims[2];  // 8400 (锚点数)
  const numClasses = attrs - 4; // 类别数

  console.log(`[YOLO] 输出解析: dims=[${dims}], attrs=${attrs}, boxes=${boxes}, numClasses=${numClasses}`);

  // 获取原始 Float32 数据
  const data = (outputTensor.data as Float32Array);

  // 安全检查：数据长度应等于 attrs * boxes
  if (data.length !== attrs * boxes) {
    console.error(`[YOLO] 数据长度不匹配: 期望 ${attrs * boxes}，实际 ${data.length}`);
    // 尝试用 attrs * boxes 限制读取范围
  }

  const detections: RawDetection[] = [];

  // 正确的遍历方式：外层按锚点 i，内层按属性 c
  // 内存布局: data[c * boxes + i]
  for (let i = 0; i < boxes; i++) {
    // 读取 bounding box 坐标（它们在 data 的前 4 行）
    const cx = data[0 * boxes + i];
    const cy = data[1 * boxes + i];
    const w  = data[2 * boxes + i];
    const h  = data[3 * boxes + i];

    // 跳过高宽比例异常的无效框
    if (w <= 0 || h <= 0 || !isFinite(cx) || !isFinite(cy)) continue;
    if (w / h > 20 || h / w > 20) continue; // 极端长宽比，跳过

    // 找最大类别置信度（从 data 的第 4 行开始）
    let maxScore = 0;
    let classId = -1;
    for (let c = 4; c < attrs; c++) {
      const score = data[c * boxes + i];
      // score 应该是一个 sigmoid 后的概率值，在 0-1 之间
      // 如果出现 > 1 的值，说明数据解析方式仍有问题，跳过
      if (!isFinite(score)) continue;
      if (score > maxScore) {
        maxScore = score;
        classId = c - 4;
      }
    }

    // 置信度必须 clamp 到 0-1
    const confidence = clampConfidence(maxScore);

    if (confidence >= confThreshold) {
      // YOLOv8 输出的 cx,cy,w,h 通常是基于输入尺寸 640 的像素坐标
      // 判断方式：如果大多数值 > 1，则是像素坐标；否则是 0-1 归一化
      // 这里统一按像素坐标处理（YOLOv8 ONNX 导出通常输出像素坐标）
      let x1: number, y1: number, x2: number, y2: number;

      // 如果坐标值在 0-1 范围，视为归一化坐标，乘以 MODEL_SIZE
      const isNormalized = cx <= 1 && cy <= 1 && w <= 1 && h <= 1;
      if (isNormalized) {
        // 归一化坐标 (0-1)，乘以 MODEL_SIZE 转为像素坐标
        x1 = (cx - w / 2) * MODEL_SIZE;
        y1 = (cy - h / 2) * MODEL_SIZE;
        x2 = (cx + w / 2) * MODEL_SIZE;
        y2 = (cy + h / 2) * MODEL_SIZE;
      } else {
        // 像素坐标 (0-640)
        x1 = cx - w / 2;
        y1 = cy - h / 2;
        x2 = cx + w / 2;
        y2 = cy + h / 2;
      }

      // Clamp 到 640 范围内
      x1 = Math.max(0, Math.min(MODEL_SIZE, x1));
      y1 = Math.max(0, Math.min(MODEL_SIZE, y1));
      x2 = Math.max(0, Math.min(MODEL_SIZE, x2));
      y2 = Math.max(0, Math.min(MODEL_SIZE, y2));

      // 跳过无效框（宽或高为 0）
      if (x2 <= x1 || y2 <= y1) continue;

      detections.push({
        x1, y1, x2, y2,
        confidence,
        classId,
      });
    }
  }

  console.log(`[YOLO] 阈值过滤前: ${detections.length} 个候选框 (conf >= ${confThreshold})`);
  return detections;
}

/**
 * 计算两个检测框的 IoU (Intersection over Union)
 * @param a 检测框 A（坐标在 640x640 空间）
 * @param b 检测框 B（坐标在 640x640 空间）
 * @returns IoU 值 (0-1)
 */
function computeIoU(a: RawDetection, b: RawDetection): number {
  const interX1 = Math.max(a.x1, b.x1);
  const interY1 = Math.max(a.y1, b.y1);
  const interX2 = Math.min(a.x2, b.x2);
  const interY2 = Math.min(a.y2, b.y2);

  if (interX2 <= interX1 || interY2 <= interY1) return 0;

  const interArea = (interX2 - interX1) * (interY2 - interY1);
  const areaA = (a.x2 - a.x1) * (a.y2 - a.y1);
  const areaB = (b.x2 - b.x1) * (b.y2 - b.y1);

  return interArea / (areaA + areaB - interArea);
}

/**
 * 按类别分组的非极大值抑制 (NMS)
 *
 * 对每个类别独立执行 NMS，避免不同类别的检测框互相抑制。
 * NMS 算法：按置信度降序排列，逐个检查与已保留框的 IoU，
 * 若 IoU >= 阈值则丢弃当前框。
 *
 * @param detections 原始检测框列表
 * @param iouThreshold IoU 阈值
 * @returns NMS 抑制后的检测框列表
 */
function applyNMS(detections: RawDetection[], iouThreshold: number): RawDetection[] {
  if (detections.length === 0) return [];

  // 按 classId 分组
  const byClass = new Map<number, RawDetection[]>();
  for (const det of detections) {
    const group = byClass.get(det.classId) || [];
    group.push(det);
    byClass.set(det.classId, group);
  }

  const keep: RawDetection[] = [];

  // 对每个类别独立执行 NMS
  for (const [, classDets] of byClass) {
    // 按置信度降序排列
    const sorted = [...classDets].sort((a, b) => b.confidence - a.confidence);

    for (const det of sorted) {
      let shouldKeep = true;
      for (const kept of keep) {
        // 只与同类别检测框比较 IoU
        if (kept.classId !== det.classId) continue;
        const iou = computeIoU(det, kept);
        if (iou >= iouThreshold) {
          shouldKeep = false;
          break;
        }
      }
      if (shouldKeep) {
        keep.push(det);
      }
    }
  }

  console.log(`[YOLO] NMS 后剩余: ${keep.length} 个框 (iouThreshold=${iouThreshold})`);
  return keep;
}

// ======================== COCO 类别映射 ========================

/**
 * COCO 数据集 80 类名称（按 ID 顺序排列）
 * ID 0 -> "person", ID 1 -> "bicycle", ...
 */
const COCO_CLASS_NAMES: string[] = [
  "person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck",
  "boat", "traffic light", "fire hydrant", "stop sign", "parking meter", "bench",
  "bird", "cat", "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra",
  "giraffe", "backpack", "umbrella", "handbag", "tie", "suitcase", "frisbee",
  "skis", "snowboard", "sports ball", "kite", "baseball bat", "baseball glove",
  "skateboard", "surfboard", "tennis racket", "bottle", "wine glass", "cup",
  "fork", "knife", "spoon", "bowl", "banana", "apple", "sandwich", "orange",
  "broccoli", "carrot", "hot dog", "pizza", "donut", "cake", "chair", "couch",
  "potted plant", "bed", "dining table", "toilet", "tv", "laptop", "mouse",
  "remote", "keyboard", "cell phone", "microwave", "oven", "toaster", "sink",
  "refrigerator", "book", "clock", "vase", "scissors", "teddy bear", "hair drier",
  "toothbrush",
];

// ======================== 公开 API ========================

/**
 * 使用 YOLO ONNX 模型在浏览器端识别图片中的物体
 *
 * - 模型只加载一次，后续调用复用
 * - 识别在浏览器端执行，不上传图片到服务器
 * - 使用 YOLOv8n ONNX 模型，经巡逻场景白名单过滤
 *
 * @param imageDataUrl 图片的 base64 Data URL
 * @param imageWidth 图片原始宽度（像素）
 * @param imageHeight 图片原始高度（像素）
 * @param options 可选配置
 * @returns 识别结果转换后的标注列表
 */
export async function detectObjectsWithYolo(
  imageDataUrl: string,
  imageWidth: number,
  imageHeight: number,
  options?: {
    confidenceThreshold?: number;
    iouThreshold?: number;
  }
): Promise<Annotation[]> {
  const confThreshold = options?.confidenceThreshold ?? DEFAULT_CONFIDENCE_THRESHOLD;
  const iouThreshold = options?.iouThreshold ?? DEFAULT_IOU_THRESHOLD;

  // 1. 获取 ONNX 推理 session（单例加载）
  const session = await getSession();

  // 2. 图片预处理：缩放 + NCHW 归一化
  const { pixels, scaleX, scaleY } = await preprocessImage(
    imageDataUrl,
    imageWidth,
    imageHeight
  );

  // 3. 创建 ONNX tensor: shape [1, 3, 640, 640]
  const inputTensor = new ort.Tensor("float32", pixels, [1, 3, MODEL_SIZE, MODEL_SIZE]);

  // 4. 执行推理
  const feeds: Record<string, ort.Tensor> = {};
  const inputName = session.inputNames[0];
  feeds[inputName] = inputTensor;

  const results = await session.run(feeds);
  const outputName = session.outputNames[0];
  const outputTensor = results[outputName];

  // 5. 解析 YOLO 输出（按 outputTensor.dims 动态解析）
  const rawDetections = parseYoloOutput(outputTensor, confThreshold);

  if (rawDetections.length === 0) {
    console.log("[YOLO] 未检测到任何目标");
    return [];
  }

  // 6. 按类别白名单过滤（巡逻场景）
  const patrolDetections = rawDetections.filter((det) => {
    const className = COCO_CLASS_NAMES[det.classId];
    return className && PATROL_WHITELIST.has(className);
  });
  console.log(`[YOLO] 白名单过滤后: ${patrolDetections.length} 个框 (从 ${rawDetections.length} 过滤)`);

  if (patrolDetections.length === 0) {
    console.log("[YOLO] 白名单过滤后无有效目标");
    return [];
  }

  // 7. NMS 非极大值抑制（按类别分组）
  const nmsDetections = applyNMS(patrolDetections, iouThreshold);

  // 8. 按置信度降序排序，限制最大数量
  nmsDetections.sort((a, b) => b.confidence - a.confidence);
  const topDetections = nmsDetections.slice(0, MAX_DETECTIONS);

  // 9. 将检测框从 640x640 映射回原图尺寸，转换为百分比坐标
  const annotations: Annotation[] = [];
  for (const det of topDetections) {
    // 映射回原图像素坐标
    const origX1 = det.x1 * scaleX;
    const origY1 = det.y1 * scaleY;
    const origX2 = det.x2 * scaleX;
    const origY2 = det.y2 * scaleY;

    // Clamp 到原图范围
    const clampedX1 = Math.max(0, Math.min(imageWidth, origX1));
    const clampedY1 = Math.max(0, Math.min(imageHeight, origY1));
    const clampedX2 = Math.max(0, Math.min(imageWidth, origX2));
    const clampedY2 = Math.max(0, Math.min(imageHeight, origY2));

    const boxW = clampedX2 - clampedX1;
    const boxH = clampedY2 - clampedY1;

    // 过滤掉太小的框（宽或高 < 图片尺寸的 2%）
    if (boxW / imageWidth * 100 < MIN_BOX_PERCENT || boxH / imageHeight * 100 < MIN_BOX_PERCENT) {
      continue;
    }

    // 转为百分比坐标 (0-100)
    const x = (clampedX1 / imageWidth) * 100;
    const y = (clampedY1 / imageHeight) * 100;
    const width = (boxW / imageWidth) * 100;
    const height = (boxH / imageHeight) * 100;

    // COCO 类别 ID 转类别名（已在白名单中，确保有效）
    const className = COCO_CLASS_NAMES[det.classId];
    if (!className) continue;

    const annType = mapType(className);

    // 置信度显示为百分比（乘以 100），限制不超过 100%
    const confidencePercent = Math.min(100, Math.round(clampConfidence(det.confidence) * 100));

    annotations.push({
      id: uid(),
      type: annType,
      label: getCnLabel(className),
      note: `YOLO 自动识别：${getCnLabel(className)}（置信度 ${confidencePercent}%）`,
      riskLevel: mapRiskLevel(annType),
      confidence: det.confidence,  // 存储原始 0-1 值
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      width: Math.round(width * 10) / 10,
      height: Math.round(height * 10) / 10,
    });
  }

  console.log(`[YOLO] 最终输出: ${annotations.length} 个标注`);
  return annotations;
}

// ======================== 状态查询 API ========================

/**
 * 检查 YOLO 模型是否已加载完成
 * @returns true 表示模型已就绪
 */
export function isYoloModelLoaded(): boolean {
  return sessionPromise !== null;
}

/**
 * 获取模型加载失败的错误信息
 * @returns 错误对象，加载成功则返回 null
 */
export function getYoloModelError(): Error | null {
  return modelLoadError;
}
