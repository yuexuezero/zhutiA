import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Annotation, PatrolRecord, HistoryFilter } from "./types";
import { detectObjectsWithYolo, isYoloModelLoaded } from "./utils/yoloDetection";
import { generateRecord } from "./utils/recordGenerator";
import { loadRecords, addRecord, deleteRecord, clearAllRecords } from "./utils/storage";
import { exportCsv } from "./utils/exportCsv";
import { exportZip } from "./utils/exportZip";
import ImageUploader from "./components/ImageUploader";
import AnnotationCanvas from "./components/AnnotationCanvas";
import AnnotationEditor from "./components/AnnotationEditor";
import RecordPreview from "./components/RecordPreview";

/**
 * 生成唯一 ID
 */
function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/**
 * 格式化日期显示
 * @param iso ISO 日期字符串
 * @returns 格式化后的日期字符串
 */
function fmtDate(iso: string): string {
  try {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  } catch {
    return iso;
  }
}

/**
 * 获取今日日期字符串
 */
function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 页面过渡动画配置 */
const pageTransition = {
  initial: { opacity: 0, scale: 0.985, y: 6 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.985, y: -6 },
  transition: { duration: 0.35, ease: [0.4, 0, 0.2, 1] as const },
};

/** 卡片入场动画 */
const cardEnter = (delay: number) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4, ease: [0.4, 0, 0.2, 1] as const, delay },
});

/**
 * 智慧巡逻 AR 标注助手 - 主应用组件
 * 现代 AI 智能工作台：YOLO 本地识别 + AR 标注 + 台账管理
 */
const App: React.FC = () => {
  // ========== 全局状态 ==========
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [record, setRecord] = useState<PatrolRecord | null>(null);
  const [records, setRecords] = useState<PatrolRecord[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [viewingRecord, setViewingRecord] = useState<PatrolRecord | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState<string | null>(null);
  const [modelLoading, setModelLoading] = useState(false);

  /** 从 localStorage 读取置信度阈值，默认 0.5 */
  function loadConfidenceThreshold(): number {
    try {
      const raw = localStorage.getItem("confidence_threshold");
      if (raw !== null) {
        const v = parseFloat(raw);
        if (!isNaN(v) && v >= 0 && v <= 1) return v;
      }
    } catch { /* 忽略 */ }
    return 0.5;
  }

  // 模型控制状态
  const [selectedModel, setSelectedModel] = useState<string>("yolov8");
  const [confidenceThreshold, setConfidenceThreshold] = useState<number>(loadConfidenceThreshold);

  /** 置信度阈值变化时持久化到 localStorage */
  useEffect(() => {
    try {
      localStorage.setItem("confidence_threshold", String(confidenceThreshold));
    } catch { /* 忽略 */ }
  }, [confidenceThreshold]);

  // ========== 初始化 ==========
  useEffect(() => {
    loadRecords().then(setRecords);
  }, []);

  // 鼠标跟随背景光效：在 body 上设置 CSS 变量供径向渐变使用
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const x = (e.clientX / window.innerWidth) * 100;
      const y = (e.clientY / window.innerHeight) * 100;
      document.body.style.setProperty("--mouse-x", `${x}%`);
      document.body.style.setProperty("--mouse-y", `${y}%`);
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

  const refreshRecords = useCallback(async () => {
    const data = await loadRecords();
    setRecords(data);
  }, []);

  // ========== 今日统计 ==========
  const todayStats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const todayRecords = records.filter((r) => r.createdAt.slice(0, 10) === today);
    let totalTargets = 0;
    let highRiskCount = 0;
    todayRecords.forEach((r) => {
      totalTargets += r.annotations.length;
      highRiskCount += r.annotations.filter((a) => a.riskLevel === "high").length;
    });
    return {
      recordCount: todayRecords.length,
      targetCount: totalTargets,
      highRiskCount,
    };
  }, [records]);

  // ========== 图片加载 & YOLO 识别 ==========
  const handleImageLoaded = useCallback((dataUrl: string) => {
    setImageDataUrl(dataUrl);
    setSelectedId(null);
    setViewingRecord(null);
    setDetecting(true);
    setDetectError(null);

    const img = new Image();
    img.onload = async () => {
      try {
        const isFirstLoad = !isYoloModelLoaded();
        if (isFirstLoad) {
          setModelLoading(true);
        }

        const newAnnotations = await detectObjectsWithYolo(
          dataUrl,
          img.naturalWidth,
          img.naturalHeight,
          { confidenceThreshold }
        );
        setAnnotations(newAnnotations);
        setModelLoading(false);

        const newRecord = generateRecord(dataUrl, newAnnotations);
        setRecord(newRecord);
      } catch (err) {
        console.error("YOLO 识别失败:", err);
        const msg = err instanceof Error ? err.message : "识别服务异常";
        setDetectError(msg);
        setModelLoading(false);
        setAnnotations([]);
        const newRecord = generateRecord(dataUrl, []);
        setRecord(newRecord);
      } finally {
        setDetecting(false);
      }
    };
    img.onerror = () => {
      setDetecting(false);
      setModelLoading(false);
      setDetectError("图片加载失败");
    };
    img.src = dataUrl;
  }, [confidenceThreshold]);

  // ========== 标注操作 ==========
  const handleSelectAnnotation = useCallback((id: string | null) => {
    setSelectedId(id);
  }, []);

  const handleUpdateAnnotation = useCallback((updated: Annotation) => {
    setAnnotations((prev) =>
      prev.map((a) => (a.id === updated.id ? updated : a))
    );
    setRecord((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        annotations: prev.annotations.map((a) =>
          a.id === updated.id ? updated : a
        ),
      };
    });
  }, []);

  /** 手动新增标注框 */
  const handleAddAnnotation = useCallback(() => {
    const newAnn: Annotation = {
      id: uid(),
      type: "object",
      label: "新标注",
      note: "手动添加的标注",
      riskLevel: "low",
      confidence: 1.0,
      x: 20,
      y: 20,
      width: 15,
      height: 15,
    };
    setAnnotations((prev) => [...prev, newAnn]);
    setSelectedId(newAnn.id);
    setRecord((prev) => {
      if (!prev) return null;
      return { ...prev, annotations: [...prev.annotations, newAnn] };
    });
  }, []);

  /** 删除选中的标注框 */
  const handleDeleteAnnotation = useCallback(() => {
    if (!selectedId) return;
    setAnnotations((prev) => prev.filter((a) => a.id !== selectedId));
    setSelectedId(null);
    setRecord((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        annotations: prev.annotations.filter((a) => a.id !== selectedId),
      };
    });
  }, [selectedId]);

  // ========== 巡逻记录操作 ==========
  const handleSaveRecord = useCallback(async () => {
    if (!record) return;
    if (!record.location.trim()) {
      alert("请填写巡逻地点。");
      return;
    }
    if (!record.officer.trim()) {
      alert("请填写巡逻人员。");
      return;
    }
    await addRecord(record);
    await refreshRecords();
    setImageDataUrl(null);
    setAnnotations([]);
    setSelectedId(null);
    setRecord(null);
    alert("巡逻记录已保存！");
  }, [record, refreshRecords]);

  // ========== 历史记录操作 ==========
  const handleViewDetail = useCallback((rec: PatrolRecord) => {
    setViewingRecord(rec);
    setImageDataUrl(rec.imageDataUrl);
    setAnnotations(rec.annotations);
    setSelectedId(null);
    setRecord(null);
    setShowHistory(false);
  }, []);

  const handleBackToWorkbench = useCallback(() => {
    setViewingRecord(null);
    setImageDataUrl(null);
    setAnnotations([]);
    setSelectedId(null);
    setRecord(null);
  }, []);

  const handleDeleteRecord = useCallback(async (id: string) => {
    if (window.confirm("确定要删除这条记录吗？")) {
      await deleteRecord(id);
      await refreshRecords();
    }
  }, [refreshRecords]);

  /** 清空所有历史记录 */
  const handleClearAll = useCallback(async () => {
    await clearAllRecords();
    await refreshRecords();
  }, [refreshRecords]);

  // ========== 当前选中标注 ==========
  const selectedAnnotation = annotations.find((a) => a.id === selectedId) || null;

  const personCount = annotations.filter((a) => a.type === "person").length;
  const vehicleCount = annotations.filter((a) => a.type === "vehicle").length;
  const objectCount = annotations.filter((a) => a.type === "object").length;

  /** 根据标注类型返回图标 emoji */
  const getTypeEmoji = (type: string) => {
    if (type === "person") return "👤";
    if (type === "vehicle") return "🚗";
    return "📦";
  };

  /** 根据标注类型返回图标背景色 */
  const getTypeBg = (type: string) => {
    if (type === "person") return "var(--color-person-bg)";
    if (type === "vehicle") return "var(--color-vehicle-bg)";
    return "var(--color-object-bg)";
  };

  /** 风险等级中文 */
  const riskLabel = (level: string) => {
    if (level === "high") return "高";
    if (level === "medium") return "中";
    return "低";
  };

  // ========== 历史筛选状态 ==========
  // 表单中输入的筛选条件（尚未应用）
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>({
    keyword: "",
    dateFrom: "",
    dateTo: "",
    eventType: "",
    riskLevel: "",
  });
  // 实际生效的筛选条件（点击"搜索"后应用）
  const [appliedFilter, setAppliedFilter] = useState<HistoryFilter>({
    keyword: "",
    dateFrom: "",
    dateTo: "",
    eventType: "",
    riskLevel: "",
  });

  /** 点击搜索按钮，将表单中的筛选条件应用到实际筛选中 */
  const handleSearch = useCallback(() => {
    console.log(
      "[搜索] 应用筛选条件:",
      JSON.stringify(historyFilter)
    );
    setAppliedFilter({ ...historyFilter });
  }, [historyFilter]);

  const filteredRecords = useMemo(() => {
    const result = records.filter((r) => {
      if (appliedFilter.keyword) {
        const kw = appliedFilter.keyword.toLowerCase();
        if (
          !r.location.toLowerCase().includes(kw) &&
          !r.officer.toLowerCase().includes(kw) &&
          !r.eventType.toLowerCase().includes(kw) &&
          !r.summary.toLowerCase().includes(kw)
        )
          return false;
      }
      if (appliedFilter.dateFrom && r.patrolTime < appliedFilter.dateFrom) return false;
      if (appliedFilter.dateTo && r.patrolTime > appliedFilter.dateTo + "T23:59") return false;
      if (appliedFilter.eventType && r.eventType !== appliedFilter.eventType) return false;
      if (appliedFilter.riskLevel) {
        // 取记录中最高的风险框等级作为整条记录的风险等级
        const riskOrder: Record<string, number> = { high: 3, medium: 2, low: 1 };
        const recordMaxRisk = r.annotations.reduce(
          (max, a) => (riskOrder[a.riskLevel] > riskOrder[max] ? a.riskLevel : max),
          "low"
        );
        if (recordMaxRisk !== appliedFilter.riskLevel) return false;
      }
      return true;
    });
    console.log(
      `[筛选] riskLevel="${appliedFilter.riskLevel}", 总记录数=${records.length}, 结果=${result.length}条`,
      result.map((r) => ({
        id: r.id.slice(-6),
        location: r.location,
        riskLevels: r.annotations.map((a) => a.riskLevel),
      }))
    );
    return result;
  }, [records, appliedFilter]);

  const historyEventTypes = useMemo(
    () => [...new Set(records.map((r) => r.eventType).filter(Boolean))],
    [records]
  );

  /** CSV 导出：使用当前筛选后的记录 */
  const handleExportCsv = useCallback(() => {
    if (filteredRecords.length === 0) {
      alert("没有可导出的记录。");
      return;
    }
    const filename = `巡逻记录_${new Date().toISOString().slice(0, 10)}.csv`;
    exportCsv(filteredRecords, filename);
  }, [filteredRecords]);

  /** ZIP 导出：CSV + images 文件夹，使用当前筛选后的记录 */
  const handleExportZip = useCallback(async () => {
    if (filteredRecords.length === 0) {
      alert("没有可导出的记录。");
      return;
    }
    try {
      const filename = `巡逻记录包_${new Date().toISOString().slice(0, 10)}.zip`;
      await exportZip(filteredRecords, filename);
    } catch (err) {
      console.error("ZIP 导出失败:", err);
      alert("导出失败，请重试。");
    }
  }, [filteredRecords]);

  /** 判断当前视图 */
  const isHomePage = !showHistory && !viewingRecord && !imageDataUrl;

  // ========== 渲染 ==========
  return (
    <div className="app">
      {/* ====== 顶部导航栏 ====== */}
      <header className="app-header">
        <div className="header-left">
          <a href="landing.html" className="header-back-link" title="返回首页">
            ← 首页
          </a>
          <div className="header-logo">
            <img src="/images/police-shield.png" alt="公安蓝盾" />
          </div>
          <h1 className="app-title">智慧巡逻 AR 标注助手</h1>
        </div>
        <div className="header-center">
          <span className="header-date">{getTodayStr()}</span>
          <span className="header-status">
            <span className="status-dot" />
            系统运行中
          </span>
        </div>
        <div className="header-actions">
          {isHomePage && (
            <button
              className="btn btn-ghost"
              onClick={() => setShowHistory(true)}
            >
              历史台账
            </button>
          )}
          {(imageDataUrl || viewingRecord) && !showHistory && (
            <>
              <button className="btn btn-ghost" onClick={handleAddAnnotation}>
                + 新增标注
              </button>
              {selectedId && (
                <button className="btn btn-ghost" onClick={handleDeleteAnnotation}>
                  删除标注
                </button>
              )}
              <button className="btn btn-ghost" onClick={handleBackToWorkbench}>
                返回首页
              </button>
            </>
          )}
        </div>
      </header>

      {/* ====== 主内容区 ====== */}
      <main className="app-main">
        <AnimatePresence mode="wait">
          {showHistory ? (
            /* ====== 历史台账视图 ====== */
            <motion.div key="history" {...pageTransition}>
              <section className="section section-full card-enter">
                <div className="section-header">
                  <h3>历史巡逻台账</h3>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button className="btn btn-small" onClick={handleExportCsv}>
                      导出 CSV
                    </button>
                    <button className="btn btn-small btn-primary" onClick={handleExportZip}>
                      导出 ZIP (含图片)
                    </button>
                    <button className="btn btn-small btn-danger" onClick={handleClearAll}>
                      清空记录
                    </button>
                    <button className="btn btn-small" onClick={() => setShowHistory(false)}>
                      返回首页
                    </button>
                  </div>
                </div>
                <div className="section-body">
                  {/* 筛选栏 */}
                  <div className="filter-bar">
                    <input
                      type="text"
                      className="form-input filter-input"
                      placeholder="搜索关键词（地点、人员、事件类型）"
                      value={historyFilter.keyword}
                      onChange={(e) =>
                        setHistoryFilter((prev: HistoryFilter) => ({ ...prev, keyword: e.target.value }))
                      }
                    />
                    <input
                      type="date"
                      className="form-input filter-date"
                      value={historyFilter.dateFrom}
                      onChange={(e) =>
                        setHistoryFilter((prev: HistoryFilter) => ({ ...prev, dateFrom: e.target.value }))
                      }
                      title="开始日期"
                    />
                    <input
                      type="date"
                      className="form-input filter-date"
                      value={historyFilter.dateTo}
                      onChange={(e) =>
                        setHistoryFilter((prev: HistoryFilter) => ({ ...prev, dateTo: e.target.value }))
                      }
                      title="结束日期"
                    />
                    <select
                      className="form-input filter-select"
                      value={historyFilter.eventType}
                      onChange={(e) =>
                        setHistoryFilter((prev: HistoryFilter) => ({ ...prev, eventType: e.target.value }))
                      }
                    >
                      <option value="">全部类型</option>
                      {historyEventTypes.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                    <select
                      className="form-input filter-select"
                      value={historyFilter.riskLevel}
                      onChange={(e) =>
                        setHistoryFilter((prev: HistoryFilter) => ({ ...prev, riskLevel: e.target.value }))
                      }
                    >
                      <option value="">全部风险</option>
                      <option value="low">低风险</option>
                      <option value="medium">中风险</option>
                      <option value="high">高风险</option>
                    </select>
                    <button className="btn btn-small btn-primary" onClick={handleSearch}>
                      搜索
                    </button>
                  </div>

                  {/* 记录表格 */}
                  {filteredRecords.length === 0 ? (
                    <div className="empty-state">暂无历史记录</div>
                  ) : (
                    <table className="records-table">
                      <thead>
                        <tr>
                          <th>缩略图</th>
                          <th>时间</th>
                          <th>地点</th>
                          <th>巡逻人员</th>
                          <th>事件类型</th>
                          <th>目标数</th>
                          <th>风险等级</th>
                          <th>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRecords.map((r) => {
                          // 计算各风险等级数量
                          const highCount = r.annotations.filter(
                            (a) => a.riskLevel === "high"
                          ).length;
                          const mediumCount = r.annotations.filter(
                            (a) => a.riskLevel === "medium"
                          ).length;
                          // 获取记录的最高风险等级
                          const maxRisk = highCount > 0
                            ? { level: "high", label: "高风险", className: "risk-high" }
                            : mediumCount > 0
                            ? { level: "medium", label: "中风险", className: "risk-medium" }
                            : { level: "low", label: "低风险", className: "risk-low" };
                          // 高风险或中风险时显示目标数量
                          const riskText = maxRisk.level === "low"
                            ? maxRisk.label
                            : `${maxRisk.label} ${maxRisk.level === "high" ? highCount : mediumCount}`;
                          return (
                            <tr key={r.id}>
                              <td>
                                <img
                                  src={r.imageDataUrl}
                                  alt="巡逻图片缩略图"
                                  className="table-thumb"
                                  onClick={() => handleViewDetail(r)}
                                />
                              </td>
                              <td>{fmtDate(r.patrolTime || r.createdAt)}</td>
                              <td>{r.location || "未填写"}</td>
                              <td>{r.officer || "未填写"}</td>
                              <td>
                                <span
                                  className={`type-tag type-${
                                    r.eventType === "日常巡逻" ? "normal" : "alert"
                                  }`}
                                >
                                  {r.eventType || "未分类"}
                                </span>
                              </td>
                              <td>{r.annotations.length}</td>
                              <td>
                                <span className={`target-risk ${maxRisk.className}`}>
                                  {riskText}
                                </span>
                              </td>
                              <td style={{ display: "flex", gap: 6 }}>
                                <button
                                  className="btn btn-small"
                                  onClick={() => handleViewDetail(r)}
                                >
                                  查看
                                </button>
                                <button
                                  className="btn btn-small btn-danger"
                                  onClick={() => handleDeleteRecord(r.id)}
                                >
                                  删除
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            </motion.div>
          ) : viewingRecord ? (
            /* ====== 查看历史详情（只读） ====== */
            <motion.div key="detail" {...pageTransition}>
              <div className="detail-workbench">
                <section className="detail-image-section">
                  <div className="section-header">
                    <h3>
                      历史记录查看 - {fmtDate(viewingRecord.patrolTime || viewingRecord.createdAt)}
                    </h3>
                  </div>
                  <AnnotationCanvas
                    imageDataUrl={viewingRecord.imageDataUrl}
                    annotations={viewingRecord.annotations}
                    selectedId={selectedId}
                    onSelect={handleSelectAnnotation}
                    onUpdate={handleUpdateAnnotation}
                  />
                </section>
                <section className="section">
                  <div className="section-body">
                    <RecordPreview
                      record={viewingRecord}
                      onUpdate={() => {}}
                      onSave={() => {}}
                      editable={false}
                    />
                  </div>
                </section>
              </div>
            </motion.div>
          ) : imageDataUrl && record ? (
            /* ====== 识别工作台（三栏布局） ====== */
            <motion.div key="workbench" {...pageTransition}>
              <div className="workbench">
                {/* 左栏：图片识别区 + 目标列表 */}
                <section className="section section-image">
                  <div className="image-info-bar">
                    <span className="info-tag">YOLO 模型</span>
                    {detecting ? (
                      <span>识别中...</span>
                    ) : (
                      <span>
                        共识别 <span className="info-count">{annotations.length}</span> 个目标
                      </span>
                    )}
                    {personCount > 0 && (
                      <span className="info-tag" style={{ background: "var(--color-person-bg)", color: "var(--color-person)" }}>
                        人员 {personCount}
                      </span>
                    )}
                    {vehicleCount > 0 && (
                      <span className="info-tag" style={{ background: "var(--color-vehicle-bg)", color: "var(--color-vehicle)" }}>
                        车辆 {vehicleCount}
                      </span>
                    )}
                    {objectCount > 0 && (
                      <span className="info-tag" style={{ background: "var(--color-object-bg)", color: "var(--color-object)" }}>
                        物品 {objectCount}
                      </span>
                    )}
                  </div>

                  {modelLoading && (
                    <div className="detect-loading">
                      <div className="detect-spinner" />
                      <p>首次加载 YOLO 模型，请稍候...</p>
                      <p className="detect-hint">
                        模型文件约 12MB，仅在首次使用时下载，后续将缓存到浏览器
                      </p>
                    </div>
                  )}

                  {detecting && !modelLoading && (
                    <div className="detect-loading">
                      <div className="detect-spinner" />
                      <p>YOLO 模型识别中...</p>
                    </div>
                  )}

                  {!detecting && detectError && (
                    <div className="detect-error">
                      <p>识别失败：{detectError}</p>
                      <p className="detect-hint">
                        请检查模型文件 public/models/yolov8n.onnx 是否存在。您仍可手动新增标注。
                      </p>
                    </div>
                  )}

                  {!detecting && !detectError && annotations.length === 0 && !modelLoading && (
                    <div className="detect-empty">
                      <p>未识别到目标，可手动新增标注。</p>
                    </div>
                  )}

                  <AnnotationCanvas
                    imageDataUrl={imageDataUrl}
                    annotations={annotations}
                    selectedId={selectedId}
                    onSelect={handleSelectAnnotation}
                    onUpdate={handleUpdateAnnotation}
                  />

                  <div className="target-list">
                    <div className="section-header">
                      <h3>识别目标列表</h3>
                    </div>
                    {annotations.length === 0 ? (
                      <div style={{ padding: 20, textAlign: "center", color: "var(--color-text-muted)", fontSize: "0.85rem" }}>
                        暂无目标，可点击「+ 新增标注」手动添加
                      </div>
                    ) : (
                      annotations.map((ann) => (
                        <div
                          key={ann.id}
                          className={`target-item ${ann.id === selectedId ? "selected" : ""}`}
                          onClick={() => handleSelectAnnotation(ann.id)}
                        >
                          <div
                            className="target-type-icon"
                            style={{ background: getTypeBg(ann.type) }}
                          >
                            {getTypeEmoji(ann.type)}
                          </div>
                          <div className="target-info">
                            <div className="target-name">{ann.label}</div>
                            <div className="target-sub">{ann.note}</div>
                          </div>
                          <span className="target-conf">
                            {Math.round(ann.confidence * 100)}%
                          </span>
                          <span className={`target-risk risk-${ann.riskLevel}`}>
                            {riskLabel(ann.riskLevel)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </section>

                {/* 中栏：标注编辑器 */}
                <section className="section">
                  <div className="section-body">
                    <AnnotationEditor
                      annotation={selectedAnnotation}
                      onUpdate={handleUpdateAnnotation}
                    />
                  </div>
                </section>

                {/* 右栏：巡逻记录 */}
                <section className="section">
                  <div className="section-body">
                    <RecordPreview
                      record={record}
                      onUpdate={(updated) => {
                        setRecord(updated);
                        setAnnotations(updated.annotations);
                      }}
                      onSave={handleSaveRecord}
                      editable={true}
                    />
                  </div>
                </section>
              </div>
            </motion.div>
          ) : (
            /* ====== 首页工作台（全新 Hero + 双栏布局） ====== */
            <motion.div key="home" {...pageTransition}>
              <div className="dashboard">
                {/* Hero 区域 */}
                <div className="hero-section">
                  <h2 className="hero-title">智慧巡逻 AR 标注助手</h2>
                  <p className="hero-subtitle">
                    基于 YOLOv8 的纯前端、智能化巡逻图像识别与 AR 标注工作台
                  </p>
                  <div className="hero-tags">
                    <span className="hero-tag ai-tag">YOLOv8 推理引擎</span>
                    <span className="hero-tag ar-tag">AR 标注就绪</span>
                  </div>
                </div>

                {/* 核心工作区：左右双栏 */}
                <div className="workspace">
                  {/* 左侧：操作控制面板 */}
                  <motion.div className="control-panel" {...cardEnter(0.1)}>
                    {/* 上传卡片 */}
                    <div className="panel-card">
                      <div className="panel-card-title">
                        <span className="icon" style={{ background: "var(--color-accent-light)" }}>
                          📷
                        </span>
                        现场照片上传
                      </div>
                      <ImageUploader
                        onImageLoaded={handleImageLoaded}
                        hasImage={false}
                      />
                      <div style={{
                        marginTop: 12,
                        display: "flex",
                        gap: 16,
                        fontSize: "0.74rem",
                        color: "var(--color-text-muted)",
                        justifyContent: "center",
                      }}>
                        <span>JPG / PNG</span>
                        <span>本地识别 · 不上传</span>
                        <span>YOLOv8 ONNX</span>
                      </div>
                    </div>

                    {/* 模型控制卡片 */}
                    <div className="panel-card">
                      <div className="panel-card-title">
                        <span className="icon" style={{ background: "var(--color-accent-light)" }}>
                          ⚙️
                        </span>
                        模型控制
                      </div>

                      {/* 模型选择 */}
                      <div className="model-control-row">
                        <span style={{ fontSize: "0.82rem", fontWeight: 500, color: "var(--color-text-secondary)" }}>
                          推理模型
                        </span>
                        <select
                          className="model-select"
                          value={selectedModel}
                          onChange={(e) => setSelectedModel(e.target.value)}
                        >
                          <option value="yolov8">YOLOv8 Nano</option>
                          <option value="yolov8s">YOLOv8 Small</option>
                          <option value="yolo11">YOLO26</option>
                        </select>
                      </div>

                      {/* 置信度阈值滑块 */}
                      <div className="confidence-control">
                        <div className="confidence-label-row">
                          <span className="confidence-label">置信度阈值</span>
                          <span className="confidence-value">
                            {(confidenceThreshold * 100).toFixed(0)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          className="modern-slider"
                          min="0"
                          max="1"
                          step="0.05"
                          value={confidenceThreshold}
                          onChange={(e) => setConfidenceThreshold(parseFloat(e.target.value))}
                        />
                      </div>

                      {/* 开始识别按钮 */}
                      <button
                        className="btn-start-detect"
                        onClick={() => {
                          document.querySelector<HTMLInputElement>("#home-upload-input")?.click();
                        }}
                      >
                        <span>⚡</span>
                        <span>开始智能识别</span>
                      </button>
                    </div>

                    {/* 最近记录轻量列表 */}
                    {records.length > 0 && (
                      <div className="panel-card">
                        <div className="recent-mini" style={{ borderTop: "none", paddingTop: 0, marginTop: 0 }}>
                          <div className="recent-mini-title">最近巡逻记录</div>
                          {records.slice(0, 4).map((r) => (
                            <div
                              key={r.id}
                              className="recent-mini-item"
                              onClick={() => handleViewDetail(r)}
                            >
                              <img
                                src={r.imageDataUrl}
                                alt=""
                                className="recent-mini-thumb"
                              />
                              <div className="recent-mini-info">
                                <div style={{ fontWeight: 600, fontSize: "0.78rem" }}>
                                  {r.eventType || "未分类"}
                                </div>
                                <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)" }}>
                                  {r.location || "未填写地点"}
                                </div>
                              </div>
                              <span className="recent-mini-time">
                                {fmtDate(r.createdAt).slice(5)}
                              </span>
                            </div>
                          ))}
                          {records.length > 4 && (
                            <button
                              className="btn btn-small"
                              style={{ width: "100%", marginTop: 8 }}
                              onClick={() => setShowHistory(true)}
                            >
                              查看全部 ({records.length})
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </motion.div>

                  {/* 右侧：AR 智能画布 */}
                  <motion.div className="ar-canvas-wrapper" {...cardEnter(0.2)}>
                    {/* Mac 风格窗口标题栏 */}
                    <div className="ar-canvas-header">
                      <div className="ar-canvas-dot">
                        <span />
                        <span />
                        <span />
                      </div>
                      <span className="ar-canvas-title">AR 智能画布</span>
                      {/* 画布内联统计 */}
                      <div className="ar-canvas-stats">
                        <div className="ar-stat-item">
                          今日记录 <strong>{todayStats.recordCount}</strong>
                        </div>
                        <div className="ar-stat-item">
                          高风险{" "}
                          <strong style={{ color: todayStats.highRiskCount > 0 ? "var(--color-danger)" : undefined }}>
                            {todayStats.highRiskCount}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* 画布占位区 */}
                    <div className="ar-canvas-placeholder">
                      <div className="ar-placeholder-icon">🖼️</div>
                      <div className="ar-placeholder-title">等待上传巡逻图片</div>
                      <div className="ar-placeholder-hint">
                        在左侧上传现场照片，AI 将自动识别目标并生成 AR 标注，所有处理均在本地完成
                      </div>
                    </div>
                  </motion.div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* 页脚 */}
      <footer className="app-footer">
        <p>技术支持：淇骏科技研发部</p>
        <p>Copyright © 2023-2026 北京淇骏科技有限公司</p>
      </footer>
    </div>
  );
};

export default App;
