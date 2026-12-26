# scripting-ui-hub

共享 UI 组件运行时中心（供 iOS Scripting 脚本在 WebView 内调用）。

封装的组件库（跟随 npm `latest` 自动更新）：

- Sonner（消息弹窗）
- cmdk（搜索 / 命令面板）
- Input OTP（分段输入）
- NumberFlow（数字滚动）
- Embla Carousel（轮播）
- dnd-kit（拖拽排序）
- DayPicker（日历日期选择）
- React Dropzone（文件拖拽导入）
- TanStack Table（高级数据表格）
- Floating UI（气泡提示与浮层定位）

## 自动更新机制

- GitHub Actions 每 6 小时检查上述包的 npm `latest` 版本，发现变化时自动更新依赖并重新执行 `esbuild` 打包。
- 产物为 `dist/hub.js`（自包含 IIFE，内联 React 与样式）和 `dist/manifest.json`（精确版本、构建 ID、字节数、载荷 SHA-256）。
- iPhone 上的 `UI组件管理` 脚本定时/手动拉取该清单与包，写入所有脚本共享的本地目录；调用方脚本下次打开即自动使用新版本。

## 手动触发立即同步

到 GitHub 仓库 **Actions → Sync UI Libraries from npm → Run workflow**，勾选 `force` 可强制重打包。
