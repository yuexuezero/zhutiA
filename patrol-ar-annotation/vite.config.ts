import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Vite 构建配置 - 支持 React
 */
export default defineConfig({
  plugins: [react()],
});
