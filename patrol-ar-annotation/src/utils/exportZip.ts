import JSZip from "jszip";
import { saveAs } from "file-saver";
import { PatrolRecord } from "../types";

/**
 * 将 base64 data URL 转换为 Blob
 * @param dataUrl base64 图片数据
 * @returns Blob 对象
 */
function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(",");
  const mime = parts[0].match(/:(.*?);/)?.[1] || "image/jpeg";
  const binary = atob(parts[1]);
  const array = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    array[i] = binary.charCodeAt(i);
  }
  return new Blob([array], { type: mime });
}

/**
 * 将巡逻记录导出为 ZIP 文件（内含 CSV 台账和 images/ 文件夹）
 * CSV 中的"图片文件"列指向 images/ 下的实际文件
 * 
 * @param records 巡逻记录数组
 * @param filename 导出 ZIP 文件名
 */
export async function exportZip(
  records: PatrolRecord[],
  filename: string = "patrol_records.zip"
): Promise<void> {
  const zip = new JSZip();
  const imagesFolder = zip.folder("images")!;

  // CSV 表头
  const headers = [
    "编号",
    "巡逻时间",
    "地点",
    "巡逻人员",
    "事件类型",
    "标注数量",
    "高风险数量",
    "图片文件",
    "现场情况",
    "处置建议",
    "创建时间",
  ];

  // 构建 CSV 行数据，同时将图片写入 images/ 文件夹
  const rows: string[] = [];

  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const highRiskCount = r.annotations.filter(
      (a) => a.riskLevel === "high"
    ).length;

    // 生成图片文件名
    const ext = r.imageDataUrl.startsWith("data:image/png") ? "png" : "jpg";
    const imageFilename = `record_${i + 1}.${ext}`;
    const imagePath = `images/${imageFilename}`;

    // 将图片写入 ZIP
    try {
      const blob = dataUrlToBlob(r.imageDataUrl);
      imagesFolder.file(imageFilename, blob);
    } catch {
      // 图片转换失败时跳过
      console.warn(`记录 ${i + 1} 图片转换失败，跳过`);
    }

    // CSV 单元格转义
    const esc = (v: string) => {
      if (v.includes(",") || v.includes('"') || v.includes("\n")) {
        return `"${v.replace(/"/g, '""')}"`;
      }
      return v;
    };

    rows.push(
      [
        String(i + 1),
        esc(r.patrolTime),
        esc(r.location || "未填写"),
        esc(r.officer || "未填写"),
        esc(r.eventType || "未填写"),
        String(r.annotations.length),
        String(highRiskCount),
        esc(imagePath),
        esc(r.summary),
        esc(r.actionSuggestion),
        esc(r.createdAt),
      ].join(",")
    );
  }

  // 生成 CSV 内容（BOM 头确保 Excel 正确识别 UTF-8 中文）
  const bom = "\uFEFF";
  const csvContent = bom + headers.join(",") + "\n" + rows.join("\n");
  zip.file("巡逻台账.csv", csvContent);

  // 生成 ZIP 并触发下载
  const zipBlob = await zip.generateAsync({ type: "blob" });
  saveAs(zipBlob, filename);
}
