import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Annotation, PatrolRecord } from "./types";
import { detectObjectsWithYolo, isYoloModelLoaded } from "./utils/yoloDetection";
import { generateRecord } from "./utils/recordGenerator";
import { loadRecords, addRecord, deleteRecord } from "./utils/storage";
import { exportCsv } from "./utils/exportCsv";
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

/**
 * 智慧巡逻 AR 标注助手 - 主应用组件
 * 公安巡逻智能工作台：YOLO 本地识别 + AR 标注 + 台账管理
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

  // ========== 初始化 ==========
  useEffect(() => {
    setRecords(loadRecords());
  }, []);

  const refreshRecords = useCallback(() => {
    setRecords(loadRecords());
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
        // 判断是否首次加载模型
        const isFirstLoad = !isYoloModelLoaded();
        if (isFirstLoad) {
          setModelLoading(true);
        }

        // 调用 YOLO ONNX 浏览器端识别
        const newAnnotations = await detectObjectsWithYolo(
          dataUrl,
          img.naturalWidth,
          img.naturalHeight
        );
        setAnnotations(newAnnotations);
        setModelLoading(false);

        if (newAnnotations.length === 0) {
          // 无识别结果，不弹 alert，在 UI 中显示提示
        }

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
  }, []);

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
  const handleSaveRecord = useCallback(() => {
    if (!record) return;
    if (!record.location.trim()) {
      alert("请填写巡逻地点。");
      return;
    }
    if (!record.officer.trim()) {
      alert("请填写巡逻人员。");
      return;
    }
    addRecord(record);
    refreshRecords();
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

  const handleDeleteRecord = useCallback((id: string) => {
    if (window.confirm("确定要删除这条记录吗？")) {
      deleteRecord(id);
      refreshRecords();
    }
  }, [refreshRecords]);

  const handleExportCsv = useCallback(() => {
    if (records.length === 0) {
      alert("没有可导出的记录。");
      return;
    }
    const filename = `巡逻记录_${new Date().toISOString().slice(0, 10)}.csv`;
    exportCsv(records, filename);
  }, [records]);

  // ========== 当前选中标注 ==========
  const selectedAnnotation = annotations.find((a) => a.id === selectedId) || null;

  // 目标统计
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
  const [historyFilter, setHistoryFilter] = useState({
    keyword: "",
    dateFrom: "",
    dateTo: "",
    eventType: "",
    riskLevel: "",
  });

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (historyFilter.keyword) {
        const kw = historyFilter.keyword.toLowerCase();
        if (
          !r.location.toLowerCase().includes(kw) &&
          !r.officer.toLowerCase().includes(kw) &&
          !r.eventType.toLowerCase().includes(kw) &&
          !r.summary.toLowerCase().includes(kw)
        )
          return false;
      }
      if (historyFilter.dateFrom && r.patrolTime < historyFilter.dateFrom) return false;
      if (historyFilter.dateTo && r.patrolTime > historyFilter.dateTo + "T23:59") return false;
      if (historyFilter.eventType && r.eventType !== historyFilter.eventType) return false;
      if (historyFilter.riskLevel) {
        const hasLevel = r.annotations.some((a) => a.riskLevel === historyFilter.riskLevel);
        if (!hasLevel) return false;
      }
      return true;
    });
  }, [records, historyFilter]);

  const historyEventTypes = useMemo(
    () => [...new Set(records.map((r) => r.eventType).filter(Boolean))],
    [records]
  );

  // ========== 渲染 ==========
  return (
    <div className="app">
      {/* ====== 顶部导航栏 ====== */}
      <header className="app-header">
        <div className="header-left">
          <div className="header-logo">🛡️</div>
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
          {!showHistory && !viewingRecord && !imageDataUrl && (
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
        {showHistory ? (
          /* ====== 历史台账视图（表格型） ====== */
          <section className="section section-full">
            <div className="section-header">
              <h3>历史巡逻台账</h3>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn btn-small" onClick={handleExportCsv}>
                  导出 CSV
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
                    setHistoryFilter({ ...historyFilter, keyword: e.target.value })
                  }
                />
                <input
                  type="date"
                  className="form-input filter-date"
                  value={historyFilter.dateFrom}
                  onChange={(e) =>
                    setHistoryFilter({ ...historyFilter, dateFrom: e.target.value })
                  }
                  title="开始日期"
                />
                <input
                  type="date"
                  className="form-input filter-date"
                  value={historyFilter.dateTo}
                  onChange={(e) =>
                    setHistoryFilter({ ...historyFilter, dateTo: e.target.value })
                  }
                  title="结束日期"
                />
                <select
                  className="form-input filter-select"
                  value={historyFilter.eventType}
                  onChange={(e) =>
                    setHistoryFilter({ ...historyFilter, eventType: e.target.value })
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
                    setHistoryFilter({ ...historyFilter, riskLevel: e.target.value })
                  }
                >
                  <option value="">全部风险</option>
                  <option value="low">低风险</option>
                  <option value="medium">中风险</option>
                  <option value="high">高风险</option>
                </select>
              </div>

              {/* 记录表格 */}
              {filteredRecords.length === 0 ? (
                <div className="empty-state">暂无历史记录</div>
              ) : (
                <table className="records-table">
                  <thead>
                    <tr>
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
                      const highCount = r.annotations.filter(
                        (a) => a.riskLevel === "high"
                      ).length;
                      return (
                        <tr key={r.id}>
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
                            {highCount > 0 ? (
                              <span className="target-risk risk-high">高风险 {highCount}</span>
                            ) : (
                              <span className="target-risk risk-low">低</span>
                            )}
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
        ) : viewingRecord ? (
          /* ====== 查看历史详情（只读） ====== */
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
        ) : imageDataUrl && record ? (
          /* ====== 识别工作台（三栏布局） ====== */
          <div className="workbench">
            {/* 左栏：图片识别区 + 目标列表 */}
            <section className="section section-image">
              {/* 图片信息栏 */}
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

              {/* 模型加载中 */}
              {modelLoading && (
                <div className="detect-loading">
                  <div className="detect-spinner" />
                  <p>首次加载 YOLO 模型，请稍候...</p>
                  <p className="detect-hint">
                    模型文件约 12MB，仅在首次使用时下载，后续将缓存到浏览器
                  </p>
                </div>
              )}

              {/* 识别中 */}
              {detecting && !modelLoading && (
                <div className="detect-loading">
                  <div className="detect-spinner" />
                  <p>YOLO 模型识别中...</p>
                </div>
              )}

              {/* 识别失败 */}
              {!detecting && detectError && (
                <div className="detect-error">
                  <p>识别失败：{detectError}</p>
                  <p className="detect-hint">
                    请检查模型文件 public/models/yolov8n.onnx 是否存在。您仍可手动新增标注。
                  </p>
                </div>
              )}

              {/* 无识别结果 */}
              {!detecting && !detectError && annotations.length === 0 && !modelLoading && (
                <div className="detect-empty">
                  <p>未识别到目标，可手动新增标注。</p>
                </div>
              )}

              {/* 标注画布 */}
              <AnnotationCanvas
                imageDataUrl={imageDataUrl}
                annotations={annotations}
                selectedId={selectedId}
                onSelect={handleSelectAnnotation}
                onUpdate={handleUpdateAnnotation}
              />

              {/* 目标列表 */}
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
        ) : (
          /* ====== 首页工作台 ====== */
          <div className="dashboard">
            {/* 功能状态卡片 */}
            <div className="stat-cards">
              <div className="stat-card">
                <div className="stat-card-icon">🤖</div>
                <div className="stat-card-info">
                  <div className="stat-card-label">AI 识别引擎</div>
                  <div className="stat-card-value">YOLOv8</div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-card-icon">🎯</div>
                <div className="stat-card-info">
                  <div className="stat-card-label">AR 标注</div>
                  <div className="stat-card-value">就绪</div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-card-icon">📋</div>
                <div className="stat-card-info">
                  <div className="stat-card-label">今日记录</div>
                  <div className="stat-card-value">{todayStats.recordCount}</div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-card-icon">⚠️</div>
                <div className="stat-card-info">
                  <div className="stat-card-label">今日高风险</div>
                  <div className="stat-card-value">{todayStats.highRiskCount}</div>
                </div>
              </div>
            </div>

            {/* 首页双栏 */}
            <div className="dashboard-main">
              {/* 左侧：上传区域 */}
              <div className="upload-section">
                <div className="upload-section-title">
                  现场照片上传
                </div>
                <ImageUploader onImageLoaded={handleImageLoaded} hasImage={false} />
                <div style={{
                  marginTop: 16,
                  display: "flex",
                  gap: 24,
                  fontSize: "0.78rem",
                  color: "var(--color-text-muted)",
                }}>
                  <span>支持 JPG / PNG 格式</span>
                  <span>本地识别，不上传服务器</span>
                  <span>YOLOv8 ONNX 推理</span>
                </div>
              </div>

              {/* 右侧：最近记录 + 今日统计 */}
              <div>
                <div className="recent-section" style={{ marginBottom: 16 }}>
                  <div className="recent-section-title">
                    <span>今日巡逻统计</span>
                  </div>
                  <div style={{
                    display: "flex",
                    gap: 16,
                    fontSize: "0.85rem",
                  }}>
                    <div>
                      <span style={{ color: "var(--color-text-muted)" }}>记录数：</span>
                      <strong>{todayStats.recordCount}</strong>
                    </div>
                    <div>
                      <span style={{ color: "var(--color-text-muted)" }}>目标数：</span>
                      <strong>{todayStats.targetCount}</strong>
                    </div>
                    <div>
                      <span style={{ color: "var(--color-text-muted)" }}>高风险：</span>
                      <strong style={{ color: "var(--color-danger)" }}>{todayStats.highRiskCount}</strong>
                    </div>
                  </div>
                </div>

                <div className="recent-section">
                  <div className="recent-section-title">
                    <span>最近巡逻记录</span>
                    <button
                      className="btn btn-small"
                      onClick={() => setShowHistory(true)}
                    >
                      查看全部
                    </button>
                  </div>
                  {records.length === 0 ? (
                    <div className="recent-empty">暂无巡逻记录</div>
                  ) : (
                    records.slice(0, 5).map((r) => {
                      const eventTypeBg =
                        r.eventType === "日常巡逻"
                          ? "var(--color-person-bg)"
                          : "var(--color-object-bg)";
                      return (
                        <div
                          key={r.id}
                          className="recent-item"
                          onClick={() => handleViewDetail(r)}
                        >
                          <div className="recent-item-type" style={{ background: eventTypeBg }}>
                            {r.eventType === "日常巡逻" ? "📋" : "⚠️"}
                          </div>
                          <div className="recent-item-info">
                            <div className="recent-item-title">
                              {r.eventType || "未分类"} - {r.location || "未填写地点"}
                            </div>
                            <div className="recent-item-sub">
                              {r.annotations.length} 个目标
                              {r.annotations.filter((a) => a.riskLevel === "high").length > 0 &&
                                ` · 高风险 ${r.annotations.filter((a) => a.riskLevel === "high").length}`}
                            </div>
                          </div>
                          <span className="recent-item-time">
                            {fmtDate(r.createdAt)}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
