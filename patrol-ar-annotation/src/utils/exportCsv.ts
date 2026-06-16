import { PatrolRecord } from "../types";

/**
 * 将巡逻记录导出为 CSV 文件并触发下载
 * @param records 巡逻记录数组
 * @param filename 导出文件名
 */
export function exportCsv(records: PatrolRecord[], filename: string = "patrol_records.csv"): void {
  // CSV 表头
  const headers = [
    "编号",
    "巡逻时间",
    "地点",
    "巡逻人员",
    "事件类型",
    "标注数量",
    "高风险数量",
    "现场情况",
    "处置建议",
    "创建时间",
  ];

  // 构建 CSV 行数据
  const rows = records.map((r, index) => {
    const highRiskCount = r.annotations.filter(
      (a) => a.riskLevel === "high"
    ).length;

    // CSV 单元格转义：字段中包含逗号、双引号或换行时需要用双引号包裹
    const esc = (v: string) => {
      if (v.includes(",") || v.includes('"') || v.includes("\n")) {
        return `"${v.replace(/"/g, '""')}"`;
      }
      return v;
    };

    return [
      String(index + 1),
      esc(r.patrolTime),
      esc(r.location || "未填写"),
      esc(r.officer || "未填写"),
      esc(r.eventType || "未填写"),
      String(r.annotations.length),
      String(highRiskCount),
      esc(r.summary),
      esc(r.actionSuggestion),
      esc(r.createdAt),
    ].join(",");
  });

  // BOM 头确保 Excel 正确识别 UTF-8 中文
  const bom = "\uFEFF";
  const csvContent = bom + headers.join(",") + "\n" + rows.join("\n");

  // 触发浏览器下载
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
