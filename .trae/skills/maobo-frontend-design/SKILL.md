---
name: "毛玻璃前端设计"
description: "现代毛玻璃/玻璃拟态前端设计系统。包含毛玻璃导航栏、鼠标跟随背景光效、微渐变浅色背景、弥散阴影卡片、科技渐变色、按钮悬停缩放动效、页面过渡动画等设计模式。当用户需要现代化前端UI设计、重写/重构网页样式、创建AI工具类产品页面、添加玻璃拟态效果时调用。"
---

# 毛玻璃前端设计 - 现代 AI 工具风格设计系统

## 核心理念

打造"现代、高端、极简、富有科技感"的 AI 产品工作台。风格特征：通透微渐变浅色背景 + 毛玻璃导航 + 弥散阴影卡片 + 科技渐变色点缀 + 平滑动效反馈。

---

## 一、全局设计系统 (CSS 变量)

```css
:root {
  /* 背景：白到淡紫蓝微渐变 */
  --color-bg-start: #fcfaff;
  --color-bg-end: #f4f6fa;
  --color-surface: #ffffff;
  --color-surface-alt: #f8f9fc;
  --color-border: #e8ebf2;
  --color-border-light: #f0f2f7;
  --color-text: #1a1d28;
  --color-text-secondary: #5f6578;
  --color-text-muted: #9aa0b4;

  /* 科技色系：深蓝 → 紫色 → 亮青渐变 */
  --color-tech-start: #1a3a6b;
  --color-tech-mid: #3b4fd6;
  --color-tech-end: #00c9a7;

  /* 圆角系统 */
  --radius-sm: 8px;
  --radius: 12px;
  --radius-lg: 16px;

  /* 阴影系统（极其柔和的弥散阴影） */
  --shadow-xs: 0 1px 2px rgba(0,0,0,0.03);
  --shadow-sm: 0 2px 8px rgba(0,0,0,0.04);
  --shadow: 0 4px 16px rgba(0,0,0,0.05);
  --shadow-lg: 0 10px 30px rgba(0,0,0,0.06);
  --shadow-xl: 0 20px 50px rgba(0,0,0,0.08);

  /* 过渡动画 */
  --transition-fast: 0.18s cubic-bezier(0.4, 0, 0.2, 1);
  --transition: 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}
```

### 关键设计原则
- 圆角统一使用 `12px-16px`，避免尖角
- 阴影用 `rgba(0,0,0,0.03-0.08)` 极低透明度，营造"浮起来"的感觉
- 过渡统一用 `cubic-bezier(0.4, 0, 0.2, 1)` 缓动曲线
- 主色避免纯色，用 2-3 色微渐变

---

## 二、毛玻璃导航栏

核心是 `backdrop-filter: blur()` + 半透明背景：

```css
.app-header {
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(16px) saturate(180%);
  -webkit-backdrop-filter: blur(16px) saturate(180%);  /* Safari 兼容 */
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
  height: 56px;
  position: sticky;
  top: 0;
  z-index: 100;
}
```

### Logo 设计
```css
.header-logo {
  width: 34px;
  height: 34px;
  background: linear-gradient(135deg, var(--color-tech-start), var(--color-tech-mid));
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  box-shadow: 0 2px 8px rgba(26, 58, 107, 0.2);
}
```

### 状态指示灯（呼吸灯效果）
```css
.status-dot {
  width: 7px;
  height: 7px;
  background: #10b981;
  border-radius: 50%;
  animation: statusPulse 2s infinite;
  box-shadow: 0 0 6px rgba(16, 185, 129, 0.4);
}
@keyframes statusPulse {
  0%, 100% { opacity: 1; box-shadow: 0 0 6px rgba(16,185,129,0.4); }
  50% { opacity: 0.5; box-shadow: 0 0 2px rgba(16,185,129,0.1); }
}
```

---

## 三、鼠标跟随背景光效

在 `body::before` 上渲染动态径向渐变，配合 JS 追踪鼠标：

### CSS
```css
body {
  background: linear-gradient(to bottom, var(--color-bg-start), var(--color-bg-end));
  position: relative;
}

body::before {
  content: "";
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  background: radial-gradient(
    600px circle at var(--mouse-x, 50%) var(--mouse-y, 50%),
    rgba(59, 79, 214, 0.06),
    rgba(0, 201, 167, 0.03) 30%,
    transparent 60%
  );
  transition: background 0.3s ease-out;
}
```

### React Hook (App.tsx)
```tsx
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
```

### 纯 JS 版
```js
document.addEventListener("mousemove", (e) => {
  document.body.style.setProperty("--mouse-x", `${(e.clientX / innerWidth) * 100}%`);
  document.body.style.setProperty("--mouse-y", `${(e.clientY / innerHeight) * 100}%`);
});
```

### 装饰光斑（固定位置）
```css
.app::before {
  content: "";
  position: fixed;
  top: -40%; right: -20%;
  width: 600px; height: 600px;
  background: radial-gradient(circle, rgba(59,79,214,0.04) 0%, transparent 70%);
  border-radius: 50%;
  pointer-events: none;
  z-index: 0;
}
```

---

## 四、弥散阴影卡片

```css
.panel-card {
  background: var(--color-surface);
  border: 1px solid var(--color-border-light);
  border-radius: var(--radius-lg);  /* 16px */
  padding: 24px;
  box-shadow: var(--shadow-sm);  /* 0 2px 8px rgba(0,0,0,0.04) */
  transition: all var(--transition);
}

.panel-card:hover {
  box-shadow: var(--shadow-lg);  /* 0 10px 30px rgba(0,0,0,0.06) */
  transform: translateY(-4px) scale(1.015);
  border-color: rgba(59, 79, 214, 0.08);
}
```

---

## 五、按钮系统

### 普通按钮 - Hover 上浮 + 缩放
```css
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 8px 18px;
  font-size: 0.84rem;
  font-weight: 600;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.btn:hover {
  border-color: var(--color-tech-mid);
  color: var(--color-tech-mid);
  background: var(--color-accent-light);
  transform: translateY(-2px) scale(1.04);
  box-shadow: var(--shadow);
}

.btn:active {
  transform: translateY(0) scale(0.98);
}
```

### 主按钮 - 渐变底色 + 强阴影 + 流光扫过
```css
.btn-primary {
  background: linear-gradient(135deg, var(--color-tech-start), var(--color-tech-mid));
  border-color: transparent;
  color: #fff;
  box-shadow: 0 3px 10px rgba(59, 79, 214, 0.25);
}

.btn-primary:hover {
  background: linear-gradient(135deg, var(--color-tech-mid), var(--color-tech-end));
  box-shadow: 0 8px 20px rgba(59, 79, 214, 0.4);
  transform: translateY(-3px) scale(1.06);
}
```

### CTA 大按钮 - 带流光动画
```css
.btn-start-detect {
  width: 100%;
  padding: 14px 0;
  font-size: 1rem;
  font-weight: 700;
  border: none;
  border-radius: var(--radius);
  color: #fff;
  background: linear-gradient(135deg, #1a3a6b, #3b4fd6 60%, #00c9a7);
  box-shadow: 0 6px 20px rgba(59,79,214,0.3);
  position: relative;
  overflow: hidden;
}

/* 流光扫过效果 */
.btn-start-detect::after {
  content: "";
  position: absolute;
  top: 0; left: -100%;
  width: 100%; height: 100%;
  background: linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent);
  transition: left 0.6s;
}

.btn-start-detect:hover::after {
  left: 100%;
}

.btn-start-detect:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 30px rgba(59,79,214,0.4);
}
```

---

## 六、渐变色标题 (Hero)

```css
.hero-title {
  font-size: 2.2rem;
  font-weight: 800;
  background: linear-gradient(135deg, #1a3a6b, #3b4fd6 50%, #00c9a7);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  letter-spacing: 1px;
  line-height: 1.3;
}
```

---

## 七、呼吸灯 Tag

```css
.hero-tag.ai-tag {
  background: linear-gradient(135deg, rgba(59,79,214,0.08), rgba(26,58,107,0.06));
  color: var(--color-tech-mid);
  border: 1px solid rgba(59,79,214,0.15);
  padding: 6px 16px;
  border-radius: 20px;
  font-size: 0.8rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.hero-tag.ai-tag::before {
  content: "";
  width: 7px; height: 7px;
  border-radius: 50%;
  background: var(--color-tech-mid);
  animation: tagBreath 2s ease-in-out infinite;
}

@keyframes tagBreath {
  0%, 100% { box-shadow: 0 0 0 0 rgba(59,79,214,0.5); }
  50% { box-shadow: 0 0 0 6px rgba(59,79,214,0); }
}
```

---

## 八、自定义滑块

```css
input[type="range"].modern-slider {
  -webkit-appearance: none;
  width: 100%;
  height: 6px;
  border-radius: 3px;
  background: linear-gradient(90deg, #1a3a6b, #3b4fd6 50%, #00c9a7);
  outline: none;
  cursor: pointer;
}

input[type="range"].modern-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 20px; height: 20px;
  border-radius: 50%;
  background: #fff;
  border: 2px solid #3b4fd6;
  box-shadow: 0 2px 8px rgba(59,79,214,0.25);
  transition: all 0.18s cubic-bezier(0.4,0,0.2,1);
}

input[type="range"].modern-slider::-webkit-slider-thumb:hover {
  transform: scale(1.15);
  box-shadow: 0 4px 12px rgba(59,79,214,0.35);
}
```

---

## 九、页面过渡动画 (framer-motion)

```tsx
import { motion, AnimatePresence } from "framer-motion";

const pageTransition = {
  initial: { opacity: 0, scale: 0.985, y: 6 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.985, y: -6 },
  transition: { duration: 0.35, ease: [0.4, 0, 0.2, 1] as const },
};

// 使用方式
<AnimatePresence mode="wait">
  {currentView === "home" && (
    <motion.div key="home" {...pageTransition}>
      {/* 页面内容 */}
    </motion.div>
  )}
</AnimatePresence>
```

### 卡片入场动效
```tsx
const cardEnter = (delay: number) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4, ease: [0.4, 0, 0.2, 1] as const, delay },
});

<motion.div className="control-panel" {...cardEnter(0.1)}>
```

### 纯 CSS 备选方案
```css
@keyframes pageIn {
  from { opacity: 0; transform: scale(0.985) translateY(6px); }
  to { opacity: 1; transform: scale(1) translateY(0); }
}

.page-transition {
  animation: pageIn 0.5s cubic-bezier(0.4, 0, 0.2, 1);
}

/* 卡片逐次入场 */
.card-enter {
  animation: cardSlideUp 0.5s cubic-bezier(0.4,0,0.2,1) both;
}
.card-enter:nth-child(1) { animation-delay: 0.05s; }
.card-enter:nth-child(2) { animation-delay: 0.1s; }
.card-enter:nth-child(3) { animation-delay: 0.15s; }

@keyframes cardSlideUp {
  from { opacity: 0; transform: translateY(20px); }
  to { opacity: 1; transform: translateY(0); }
}
```

---

## 十、Mac 风格画布窗口

```css
.ar-canvas-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 20px;
  background: #f8f9fc;
  border-bottom: 1px solid #f0f2f7;
}

/* 红绿灯 */
.ar-canvas-dot span {
  width: 10px; height: 10px;
  border-radius: 50%;
}
.ar-canvas-dot span:nth-child(1) { background: #ff5f57; }
.ar-canvas-dot span:nth-child(2) { background: #febc2e; }
.ar-canvas-dot span:nth-child(3) { background: #28c840; }
```

---

## 十一、交互元素悬停放大速查表

```css
/* 普通按钮 */
.btn:hover { transform: translateY(-2px) scale(1.04); }
/* 主按钮 */
.btn-primary:hover { transform: translateY(-3px) scale(1.06); }
/* Ghost按钮 */
.btn-ghost:hover { transform: translateY(-1px) scale(1.03); }
/* 卡片 */
.panel-card:hover { transform: translateY(-4px) scale(1.015); }
/* 上传区 */
.upload-area-modern:hover { transform: translateY(-2px) scale(1.02); }
/* 下拉选择 */
.model-select:hover { transform: scale(1.03); }
/* 列表项 */
.target-item:hover { transform: translateX(2px) scale(1.01); }
/* 表格行 */
.records-table tr:hover { transform: scale(1.008); }
/* 滑块拖拽点 */
.slider-thumb:hover { transform: scale(1.15); }
/* 所有元素按下 */
:active { transform: translateY(0) scale(0.98); }
```

---

## 依赖包

生产环境需安装：
- `framer-motion` — 页面过渡动画
- `react` + `react-dom` (>=18)

无需 Tailwind CSS，本方案为纯 CSS 实现。

---

## 使用建议

1. **背景**：始终用 `linear-gradient(to bottom, #fcfaff, #f4f6fa)` 这样的微渐变，不要纯白
2. **卡片**：圆角 >= 12px，阴影用极低透明度，加 1px 浅色边框
3. **按钮**：所有 hover 必须带 `scale` + `translateY` 组合，点按用 `scale(0.98)`
4. **主色**：用 2-3 色渐变（如深蓝→紫→青），不要单色
5. **导航栏**：必须用 `backdrop-filter: blur()` 做毛玻璃，背景半透明
6. **过渡**：所有动效用 `cubic-bezier(0.4, 0, 0.2, 1)` 缓动
7. **鼠标光效**：body::before 上 600px 径向渐变跟随鼠标，pointer-events: none
