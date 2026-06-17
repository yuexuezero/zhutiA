import React, { useState, useMemo } from "react";
import { PatrolRecord, HistoryFilter } from "../types";
import { exportCsv } from "../utils/exportCsv";
import { deleteRecord, clearAllRecords } from "../utils/storage";

interface HistoryPanelProps {
  /** 所有历史记录 */
  records: PatrolRecord[];
  /** 刷新记录回调 */
  onRefresh: () => void;
  /** 查看记录详情回调 */
  onViewDetail: (record: PatrolRecord) => void;
}

/**
 * 历史记录面板：支持筛选、查看、删除、导出 CSV
 */
const HistoryPanel: React.FC<HistoryPanelProps> = ({ records, onRefresh, onViewDetail }) => {
  // 筛选条件
  const [filter, setFilter] = useState<HistoryFilter>({
    keyword: "",
    dateFrom: "",
    dateTo: "",
    eventType: "",
  });

  /** 根据筛选条件过滤记录 */
  const filtered = useMemo(() => {
    return records.filter((r) => {
      // 关键词筛选（地点、人员、事件类型、摘要）
      if (filter.keyword) {
        const kw = filter.keyword.toLowerCase();
        const matchTarget =
          r.location.toLowerCase().includes(kw) ||
          r.officer.toLowerCase().includes(kw) ||
          r.eventType.toLowerCase().includes(kw) ||
          r.summary.toLowerCase().includes(kw);
        if (!matchTarget) return false;
      }
      // 时间范围筛选
      if (filter.dateFrom) {
        if (r.patrolTime < filter.dateFrom) return false;
      }
      if (filter.dateTo) {
        if (r.patrolTime > filter.dateTo + "T23:59") return false;
      }
      // 事件类型筛选
      if (filter.eventType && r.eventType !== filter.eventType) return false;
      return true;
    });
  }, [records, filter]);

  /** 事件类型集合 */
  const eventTypes = useMemo(
    () => [...new Set(records.map((r) => r.eventType).filter(Boolean))],
    [records]
  );

  /** 格式化时间 */
  const fmtDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    } catch {
      return iso;
    }
  };

  /** 处理删除 */
  const handleDelete = async (id: string) => {
    if (window.confirm("确定要删除这条记录吗？")) {
      await deleteRecord(id);
      onRefresh();
    }
  };

  /** 导出当前筛选结果 */
  const handleExport = () => {
    if (filtered.length === 0) {
      alert("没有可导出的记录。");
      return;
    }
    const filename = `巡逻记录_${new Date().toISOString().slice(0, 10)}.csv`;
    exportCsv(filtered, filename);
  };

  return (
    <div className="history-panel">
      <div className="history-header">
        <h4 className="editor-title">历史台账</h4>
        <div className="history-actions">
          <span className="history-count">共 {filtered.length} 条</span>
          <button className="btn btn-small" onClick={handleExport}>
            导出 CSV
          </button>
          {records.length > 0 && (
            <button className="btn btn-small btn-danger" onClick={async () => { await clearAllRecords(); onRefresh(); }}>
              清空
            </button>
          )}
        </div>
      </div>

      {/* 筛选器 */}
      <div className="filter-bar">
        <input
          type="text"
          className="form-input filter-input"
          placeholder="搜索关键词（地点、人员、类型）"
          value={filter.keyword}
          onChange={(e) => setFilter({ ...filter, keyword: e.target.value })}
        />
        <input
          type="date"
          className="form-input filter-date"
          value={filter.dateFrom}
          onChange={(e) => setFilter({ ...filter, dateFrom: e.target.value })}
          title="开始日期"
        />
        <input
          type="date"
          className="form-input filter-date"
          value={filter.dateTo}
          onChange={(e) => setFilter({ ...filter, dateTo: e.target.value })}
          title="结束日期"
        />
        <select
          className="form-input filter-select"
          value={filter.eventType}
          onChange={(e) => setFilter({ ...filter, eventType: e.target.value })}
        >
          <option value="">全部类型</option>
          {eventTypes.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>

      {/* 记录列表 */}
      <div className="history-list">
        {filtered.length === 0 ? (
          <p className="history-empty">暂无历史记录</p>
        ) : (
          filtered.map((r) => (
            <div key={r.id} className="history-item">
              <div className="history-item-main">
                <div className="history-item-header">
                  <span className={`history-type-tag type-${r.eventType === "日常巡逻" ? "normal" : "alert"}`}>
                    {r.eventType || "未分类"}
                  </span>
                  <span className="history-time">{fmtDate(r.patrolTime || r.createdAt)}</span>
                  {r.annotations.filter((a) => a.riskLevel === "high").length > 0 && (
                    <span className="history-high-risk-tag">高风险</span>
                  )}
                </div>
                <p className="history-location">
                  {r.location || "未填写地点"} | {r.officer || "未填写人员"}
                </p>
                <p className="history-summary">{r.summary.slice(0, 60)}{r.summary.length > 60 ? "..." : ""}</p>
              </div>
              <div className="history-item-actions">
                <button className="btn btn-small" onClick={() => onViewDetail(r)}>
                  查看
                </button>
                <button className="btn btn-small btn-danger" onClick={() => handleDelete(r.id)}>
                  删除
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default HistoryPanel;
