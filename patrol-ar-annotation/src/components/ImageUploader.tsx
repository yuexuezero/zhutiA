import React, { useRef, useState } from "react";

interface ImageUploaderProps {
  /** 上传完成回调，返回图片 data URL */
  onImageLoaded: (dataUrl: string) => void;
  /** 是否已加载图片 */
  hasImage: boolean;
}

/**
 * 图片上传组件：支持拖拽和点击上传 JPG/PNG 图片
 * 现代 AI 工具风格：扁平虚线边框 + 微渐变图标
 */
const ImageUploader: React.FC<ImageUploaderProps> = ({ onImageLoaded, hasImage }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  /** 将文件转为 data URL 并回调 */
  const processFile = (file: File) => {
    if (!file.type.match(/image\/(jpeg|png)/)) {
      alert("仅支持 JPG 和 PNG 格式的图片文件。");
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result;
      if (typeof result === "string") {
        onImageLoaded(result);
      }
    };
    reader.readAsDataURL(file);
  };

  /** 点击上传 */
  const handleClick = () => {
    fileInputRef.current?.click();
  };

  /** 文件选择变化 */
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  /** 拖拽放置 */
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  return (
    <div
      className={`upload-area-modern ${dragOver ? "drag-over" : ""}`}
      onClick={handleClick}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
    >
      <input
        id="home-upload-input"
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png"
        onChange={handleFileChange}
        style={{ display: "none" }}
      />
      {hasImage ? (
        <div>
          <div className="upload-icon-modern">✅</div>
          <p className="upload-text-modern">照片已加载</p>
          <p className="upload-hint-modern">点击或拖拽更换照片</p>
        </div>
      ) : (
        <div>
          <div className="upload-icon-modern">📁</div>
          <p className="upload-text-modern">拖拽或点击上传现场照片</p>
          <p className="upload-hint-modern">支持 JPG / PNG 格式</p>
          <p className="upload-hint-modern" style={{ color: "var(--color-success)", fontWeight: 500 }}>
            本地识别，照片不会上传到服务器
          </p>
        </div>
      )}
    </div>
  );
};

export default ImageUploader;
