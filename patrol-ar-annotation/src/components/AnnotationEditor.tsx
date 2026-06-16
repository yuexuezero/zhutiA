import React from "react";
import { Annotation, AnnotationType, RiskLevel } from "../types";

interface AnnotationEditorProps {
  /** 当前选中的标注 */
  annotation: Annotation | null;
  /** 更新标注回调 */
  onUpdate: (updated: Annotation) => void;
}

/**
 * 标注编辑器：编辑选中标注的类型、名称、说明、风险等级
 */
const AnnotationEditor: React.FC<AnnotationEditorProps> = ({ annotation, onUpdate }) => {
  if (!annotation) {
    return (
      <div className="annotation-editor empty">
        <p className="editor-hint">请点击图片上的标注框进行编辑</p>
      </div>
    );
  }

  const handleChange = (field: keyof Annotation, value: string | number) => {
    onUpdate({ ...annotation, [field]: value });
  };

  return (
    <div className="annotation-editor">
      <h4 className="editor-title">标注编辑</h4>

      <div className="form-group">
        <label className="form-label">类型</label>
        <select
          className="form-input"
          value={annotation.type}
          onChange={(e) => handleChange("type", e.target.value as AnnotationType)}
        >
          <option value="person">人员 (Person)</option>
          <option value="vehicle">车辆 (Vehicle)</option>
          <option value="object">物品 (Object)</option>
        </select>
      </div>

      <div className="form-group">
        <label className="form-label">名称</label>
        <input
          type="text"
          className="form-input"
          value={annotation.label}
          onChange={(e) => handleChange("label", e.target.value)}
          placeholder="输入标注名称"
        />
      </div>

      <div className="form-group">
        <label className="form-label">文字说明</label>
        <textarea
          className="form-input form-textarea"
          rows={2}
          value={annotation.note}
          onChange={(e) => handleChange("note", e.target.value)}
          placeholder="输入文字说明"
        />
      </div>

      <div className="form-group">
        <label className="form-label">风险等级</label>
        <div className="risk-selector">
          {(["low", "medium", "high"] as RiskLevel[]).map((level) => (
            <button
              key={level}
              className={`risk-btn risk-${level} ${annotation.riskLevel === level ? "active" : ""}`}
              onClick={() => handleChange("riskLevel", level)}
            >
              {level === "low" ? "低" : level === "medium" ? "中" : "高"}
            </button>
          ))}
        </div>
      </div>

      <div className="form-group">
        <label className="form-label">置信度</label>
        <div className="confidence-bar">
          <div
            className="confidence-fill"
            style={{ width: `${Math.min(100, Math.round(annotation.confidence * 100))}%` }}
          />
          <span className="confidence-text">
            {Math.min(100, Math.round(annotation.confidence * 100))}%
          </span>
        </div>
      </div>

      <p className="editor-id">ID: {annotation.id.slice(-8)}</p>
    </div>
  );
};

export default AnnotationEditor;
