# 本地开发

工坊使用 Vue 3、TypeScript 和 Vite。预览台与制作页共用角色组件，浏览器端的文档在构建阶段转换为 HTML。

## 运行工坊

安装好工作区依赖后，在仓库根目录执行以下命令。

```sh
npm --prefix apps/workbench run dev
```

## 构建与检查

构建会先运行类型检查，再将静态文件写入 `apps/workbench/dist`。端到端检查读取这个目录，需要本机可用的 Chromium 系浏览器。

```sh
npm --prefix apps/workbench run build
node --test tests/workbench-e2e.test.mjs tests/core-and-maker.test.mjs
```

## 静态部署

通过 HTTP 提供完整的 `dist` 目录，保留 `assets` 相对路径。工坊使用哈希路由，例如 `#/maker` 和 `#/docs/maker`，可以部署在子目录下。
