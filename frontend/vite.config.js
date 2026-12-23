import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  // 部署在 /public/index.html，资源用相对路径
  base: "./",
  build: {
    outDir: "dist",
    assetsDir: "assets",
  },
});
