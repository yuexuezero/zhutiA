import React, { useRef, useEffect, useCallback } from "react";
import { Annotation } from "../types";

/** 标注类型对应的颜色 */
const TYPE_COLORS: Record<string, string> = {
  person: "#1890ff",
  vehicle: "#52c41a",
  object: "#fa8c16",
};

/** 风险等级对应的边框样式 */
const RISK_STYLES: Record<string, { borderColor: string; borderWidth: number }> = {
  low: { borderColor: "#52c41a", borderWidth: 2 },
  medium: { borderColor: "#faad14", borderWidth: 3 },
  high: { borderColor: "#ff4d4f", borderWidth: 3 },
};

interface AnnotationCanvasProps {
  /** 图片 data URL */
  imageDataUrl: string;
  /** 标注列表 */
  annotations: Annotation[];
  /** 当前选中的标注 ID */
  selectedId: string | null;
  /** 选中标注回调 */
  onSelect: (id: string | null) => void;
  /** 更新标注回调 */
  onUpdate: (annotation: Annotation) => void;
}

/**
 * 图片标注画布组件：在图片上叠加渲染标注框
 */
const AnnotationCanvas: React.FC<AnnotationCanvasProps> = ({
  imageDataUrl,
  annotations,
  selectedId,
  onSelect,
  onUpdate,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  /** 拖拽状态 */
  const dragState = useRef<{
    dragging: boolean;
    annotationId: string | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    resizeHandle: string | null; // 缩放把手方向
    origW: number;
    origH: number;
  }>({
    dragging: false,
    annotationId: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    resizeHandle: null,
    origW: 0,
    origH: 0,
  });

  /** 绘制标注框 */
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgRef.current) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = imgRef.current;
    const w = img.naturalWidth;
    const h = img.naturalHeight;

    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(img, 0, 0, w, h);

    // 绘制每个标注框
    annotations.forEach((ann) => {
      const absX = (ann.x / 100) * w;
      const absY = (ann.y / 100) * h;
      const absW = (ann.width / 100) * w;
      const absH = (ann.height / 100) * h;

      const color = TYPE_COLORS[ann.type] || "#666";
      const isSelected = ann.id === selectedId;
      const riskStyle = RISK_STYLES[ann.riskLevel] || RISK_STYLES.low;
      // 高风险始终标红，覆盖类型颜色
      const isHighRisk = ann.riskLevel === "high";
      const strokeColor = isHighRisk ? "#ff4d4f" : (isSelected ? riskStyle.borderColor : color);

      // 绘制矩形框
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = riskStyle.borderWidth;

      // 选中时填充半透明背景（高风险用红色填充）
      if (isSelected) {
        ctx.fillStyle = isHighRisk ? "#ff4d4f20" : `${color}20`;
        ctx.fillRect(absX, absY, absW, absH);
      }

      ctx.strokeRect(absX, absY, absW, absH);

      // 绘制标签
      const label = `${ann.label} ${Math.min(100, Math.round(ann.confidence * 100))}%`;
      ctx.font = "12px sans-serif";
      const textW = ctx.measureText(label).width;
      const tagH = 20;

      // 标签背景（高风险用红色）
      ctx.fillStyle = isHighRisk ? "#ff4d4f" : color;
      ctx.fillRect(absX, absY - tagH, textW + 8, tagH);

      // 标签文字
      ctx.fillStyle = "#fff";
      ctx.fillText(label, absX + 4, absY - 5);

      // 选中时绘制缩放把手
      if (isSelected) {
        const handles = [
          { x: absX + absW, y: absY + absH }, // 右下
          { x: absX, y: absY + absH },         // 左下
          { x: absX + absW, y: absY },          // 右上
          { x: absX, y: absY },                  // 左上
        ];
        handles.forEach((hp) => {
          ctx.fillStyle = "#fff";
          ctx.strokeStyle = riskStyle.borderColor;
          ctx.lineWidth = 1;
          ctx.fillRect(hp.x - 4, hp.y - 4, 8, 8);
          ctx.strokeRect(hp.x - 4, hp.y - 4, 8, 8);
        });
      }
    });
  }, [annotations, selectedId]);

  // 加载图片到内存
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      draw();
    };
    img.src = imageDataUrl;
  }, [imageDataUrl, draw]);

  // annotations 变化时重绘
  useEffect(() => {
    draw();
  }, [draw]);

  /** 将 canvas 坐标转为百分比坐标 */
  const toPercent = (clientX: number, clientY: number): { px: number; py: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    return { px: x, py: y };
  };

  /** 命中检测：找到点击位置下的标注框 */
  const hitTest = (clientX: number, clientY: number): Annotation | null => {
    const percent = toPercent(clientX, clientY);
    if (!percent) return null;

    // 优先检测缩放把手（在选中框上）
    if (selectedId) {
      const sel = annotations.find((a) => a.id === selectedId);
      if (sel) {
        const handleSize = 1.5; // 把手热区百分比
        const handles = [
          { sx: sel.x + sel.width, sy: sel.y + sel.height },
          { sx: sel.x, sy: sel.y + sel.height },
          { sx: sel.x + sel.width, sy: sel.y },
          { sx: sel.x, sy: sel.y },
        ];
        for (const h of handles) {
          if (
            percent.px >= h.sx - handleSize &&
            percent.px <= h.sx + handleSize &&
            percent.py >= h.sy - handleSize &&
            percent.py <= h.sy + handleSize
          ) {
            return sel; // 点击到了把手，返回该标注（handle 方向在 mousedown 中处理）
          }
        }
      }
    }

    // 从后往前遍历（后绘制在上层）
    for (let i = annotations.length - 1; i >= 0; i--) {
      const a = annotations[i];
      if (
        percent.px >= a.x &&
        percent.px <= a.x + a.width &&
        percent.py >= a.y &&
        percent.py <= a.y + a.height
      ) {
        return a;
      }
    }
    return null;
  };

  /** 获取缩放把手方向 */
  const getHandleDirection = (clientX: number, clientY: number, ann: Annotation): string | null => {
    const p = toPercent(clientX, clientY);
    if (!p) return null;
    const h = 1.5;
    if (Math.abs(p.px - ann.x) < h && Math.abs(p.py - ann.y) < h) return "nw";
    if (Math.abs(p.px - ann.x - ann.width) < h && Math.abs(p.py - ann.y) < h) return "ne";
    if (Math.abs(p.px - ann.x) < h && Math.abs(p.py - ann.y - ann.height) < h) return "sw";
    if (Math.abs(p.px - ann.x - ann.width) < h && Math.abs(p.py - ann.y - ann.height) < h) return "se";
    return null;
  };

  /**
   * 开始拖拽（通用逻辑，鼠标和触摸共用）
   * @param clientX 指针 X 坐标
   * @param clientY 指针 Y 坐标
   */
  const startDrag = (clientX: number, clientY: number) => {
    const hit = hitTest(clientX, clientY);
    if (!hit) {
      onSelect(null);
      return;
    }

    const p = toPercent(clientX, clientY)!;
    const handle = getHandleDirection(clientX, clientY, hit);

    dragState.current = {
      dragging: true,
      annotationId: hit.id,
      startX: p.px,
      startY: p.py,
      origX: hit.x,
      origY: hit.y,
      resizeHandle: hit.id === selectedId ? handle : null,
      origW: hit.width,
      origH: hit.height,
    };

    onSelect(hit.id);
  };

  /**
   * 拖拽移动（通用逻辑，鼠标和触摸共用）
   * @param clientX 指针 X 坐标
   * @param clientY 指针 Y 坐标
   */
  const doDrag = (clientX: number, clientY: number) => {
    const ds = dragState.current;
    if (!ds.dragging || !ds.annotationId) return;

    const p = toPercent(clientX, clientY);
    if (!p) return;

    const dx = p.px - ds.startX;
    const dy = p.py - ds.startY;

    const ann = annotations.find((a) => a.id === ds.annotationId);
    if (!ann) return;

    const updated = { ...ann };

    if (ds.resizeHandle) {
      // 缩放模式
      switch (ds.resizeHandle) {
        case "se":
          updated.width = Math.max(5, ds.origW + dx);
          updated.height = Math.max(5, ds.origH + dy);
          break;
        case "sw":
          updated.x = Math.min(ds.origX + ds.origW - 5, ds.origX + dx);
          updated.width = Math.max(5, ds.origW - dx);
          updated.height = Math.max(5, ds.origH + dy);
          break;
        case "ne":
          updated.y = Math.min(ds.origY + ds.origH - 5, ds.origY + dy);
          updated.width = Math.max(5, ds.origW + dx);
          updated.height = Math.max(5, ds.origH - dy);
          break;
        case "nw":
          updated.x = Math.min(ds.origX + ds.origW - 5, ds.origX + dx);
          updated.y = Math.min(ds.origY + ds.origH - 5, ds.origY + dy);
          updated.width = Math.max(5, ds.origW - dx);
          updated.height = Math.max(5, ds.origH - dy);
          break;
      }
    } else {
      // 移动模式
      updated.x = Math.max(0, Math.min(100 - updated.width, ds.origX + dx));
      updated.y = Math.max(0, Math.min(100 - updated.height, ds.origY + dy));
    }

    onUpdate(updated);
  };

  /** 结束拖拽 */
  const endDrag = () => {
    dragState.current.dragging = false;
    dragState.current.annotationId = null;
    dragState.current.resizeHandle = null;
  };

  // 鼠标事件
  const handleMouseDown = (e: React.MouseEvent) => {
    startDrag(e.clientX, e.clientY);
    e.stopPropagation();
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    doDrag(e.clientX, e.clientY);
  };

  const handleMouseUp = () => {
    endDrag();
  };

  // 触摸事件（移动端）
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      // 单指拖拽/点击
      const touch = e.touches[0];
      startDrag(touch.clientX, touch.clientY);
      e.preventDefault(); // 阻止页面滚动
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      doDrag(touch.clientX, touch.clientY);
      e.preventDefault(); // 阻止页面跟随手指滚动
    }
  };

  const handleTouchEnd = () => {
    endDrag();
  };

  // 获取光标样式
  const getCursor = () => {
    if (selectedId) {
      return "crosshair";
    }
    return "default";
  };

  return (
    <div className="annotation-canvas-wrapper" ref={containerRef}>
      <canvas
        ref={canvasRef}
        className="annotation-canvas"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{ cursor: getCursor(), touchAction: "none" }}
      />
    </div>
  );
};

export default AnnotationCanvas;
