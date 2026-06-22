# YOLO 模型文件目录

请将 YOLOv8 ONNX 模型文件放入此目录。

## 需要的文件

| 文件 | 说明 |
|------|------|
| `yolov8n.onnx` | YOLOv8n ONNX 模型文件（必需） |
| `coco-labels.json` | COCO 80 类标签文件（已提供） |

## 获取模型文件

### 方法一：导出自己的模型

```bash
pip install ultralytics onnx
yolo export model=yolov8n.pt format=onnx
```

### 方法二：下载预训练模型

可从以下地址下载 YOLOv8n ONNX 模型：
- https://github.com/ultralytics/assets/releases (搜索 yolov8n.onnx)

## 注意事项

- 如果 `yolov8n.onnx` 文件不存在，应用会提示模型加载失败
- 模型识别仅在浏览器本地执行，不会上传图片到服务器
- 识别结果经过巡逻场景白名单过滤，仅保留 12 类巡逻相关目标（人员/车辆/背包/手机等）
- 置信度阈值默认为 0.45，可通过首页滑块在 0-100% 范围内调节
