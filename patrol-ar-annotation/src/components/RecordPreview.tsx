import React from "react";
import { PatrolRecord } from "../types";

interface RecordPreviewProps {
  /** 巡逻记录 */
  record: PatrolRecord;
  /** 更新记录回调 */
  onUpdate: (updated: PatrolRecord) => void;
  /** 保存记录回调 */
  onSave: () => void;
  /** 是否可编辑 */
  editable: boolean;
}

/**
 * 巡逻记录预览组件：展示并编辑记录的各项字段
 */
const RecordPreview: React.FC<RecordPreviewProps> = ({
  record,
  onUpdate,
  onSave,
  editable,
}) => {
  const handleChange = (field: keyof PatrolRecord, value: string) => {
    onUpdate({ ...record, [field]: value });
  };

  // 统计标注摘要
  const personCount = record.annotations.filter((a) => a.type === "person").length;
  const vehicleCount = record.annotations.filter((a) => a.type === "vehicle").length;
  const objectCount = record.annotations.filter((a) => a.type === "object").length;
  const highRiskCount = record.annotations.filter((a) => a.riskLevel === "high").length;

  return (
    <div className="record-preview">
      <h4 className="editor-title">巡逻记录</h4>

      <div className="form-group">
        <label className="form-label">巡逻时间</label>
        <input
          type="datetime-local"
          className="form-input"
          value={record.patrolTime}
          onChange={(e) => handleChange("patrolTime", e.target.value)}
          disabled={!editable}
        />
      </div>

      <div className="form-group">
        <label className="form-label">地点</label>
        <input
          type="text"
          className="form-input"
          value={record.location}
          onChange={(e) => handleChange("location", e.target.value)}
          placeholder="输入巡逻地点"
          disabled={!editable}
        />
      </div>

      <div className="form-group">
        <label className="form-label">巡逻人员</label>
        <input
          type="text"
          className="form-input"
          value={record.officer}
          onChange={(e) => handleChange("officer", e.target.value)}
          placeholder="输入巡逻人员姓名"
          disabled={!editable}
        />
      </div>

      <div className="form-group">
        <label className="form-label">事件类型</label>
        <select
          className="form-input"
          value={record.eventType}
          onChange={(e) => handleChange("eventType", e.target.value)}
          disabled={!editable}
        >
          <option value="日常巡逻">日常巡逻</option>
          <option value="安全检查">安全检查</option>
          <option value="应急处突">应急处突</option>
          <option value="案件调查">案件调查</option>
          <option value="交通管理">交通管理</option>
          <option value="其他">其他</option>
        </select>
      </div>

      {/* 标注统计 */}
      <div className="annotation-stats">
        <span className="stat-item stat-person">人员: {personCount}</span>
        <span className="stat-item stat-vehicle">车辆: {vehicleCount}</span>
        <span className="stat-item stat-object">物品: {objectCount}</span>
        {highRiskCount > 0 && (
          <span className="stat-item stat-high-risk">高风险: {highRiskCount}</span>
        )}
      </div>

      <div className="form-group">
        <label className="form-label">现场情况</label>
        <textarea
          className="form-input form-textarea"
          rows={3}
          value={record.summary}
          onChange={(e) => handleChange("summary", e.target.value)}
          placeholder="现场情况描述"
          disabled={!editable}
        />
      </div>

      <div className="form-group">
        <label className="form-label">处置建议</label>
        <textarea
          className="form-input form-textarea"
          rows={3}
          value={record.actionSuggestion}
          onChange={(e) => handleChange("actionSuggestion", e.target.value)}
          placeholder="处置建议"
          disabled={!editable}
        />
      </div>

      {editable && (
        <button className="btn btn-primary btn-block" onClick={onSave}>
          保存巡逻记录
        </button>
      )}
    </div>
  );
};

export default RecordPreview;
