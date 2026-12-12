# App 移植方案

项目从一开始就按「引擎与界面分离、平台能力集中」的方式组织，移植 App 有两条路线，可以先后进行。

## 为移植做好的准备

| 已就绪                                                                                               | 位置                                   |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 规则引擎与 AI 为纯 TypeScript，无 DOM / Node 依赖（定时器通过 `globalThis` 访问，状态拷贝使用 JSON） | `packages/engine`                      |
| 联机协议独立成包，任何客户端都可复用                                                                 | `packages/protocol`                    |
| 平台能力集中在一个文件（存储、震动、剪贴板、随机 token）                                             | `apps/web/src/lib/platform.ts`         |
| 设计令牌集中定义                                                                                     | `apps/web/src/styles/tokens.css`       |
| 服务器地址可配置                                                                                     | `apps/web/src/lib/server.ts`           |
| 视口适配：安全区（刘海屏）、横竖屏、触摸拖选、禁止缩放                                               | 全局样式 / `index.html`                |
| PWA manifest：手机浏览器可「添加到主屏幕」                                                           | `apps/web/public/manifest.webmanifest` |

## 安卓 App（Capacitor）

安卓版把同一份网页打包进 APK：单人模式完全离线，联机时连接玩家自己填写的服务器。原生工程在 `apps/web/android`。

### 打包

推送到 main 或开 PR 时，GitHub Actions 的 **Android** 工作流会构建 APK，并在模拟器里实际操作一遍（`apps/web/scripts/app-smoke.mjs`）。在该次运行页面底部的 Artifacts 下载：

| 产物                 | 说明                                                                           |
| -------------------- | ------------------------------------------------------------------------------ |
| `deskpark-debug-apk` | 调试版，总是会构建。每次构建的签名不同，装新版前要先卸载旧版（本地数据会清空） |
| `deskpark-apk`       | 正式签名版，可以直接覆盖安装；需要先在仓库 Secrets 里配置签名密钥              |
| `smoke-screenshots`  | 模拟器测试的截图                                                               |

签名密钥用到的 Secrets：`ANDROID_KEYSTORE_BASE64`（PKCS12 密钥库的 base64）、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`。密钥要自己另外备份：丢了就不能再给已安装的用户发更新。

在本机打包需要 JDK 21 与 Android SDK 36：

```bash
npm run android:build -w @park/web   # 产物在 apps/web/android/app/build/outputs/apk/debug
```

### 与网页版的不同

- **联机服务器**由玩家填写（`src/lib/server.ts`）：可以是 IP、域名或完整网址，先试连再保存。打包时设置 `VITE_SERVER_URL`（Actions 里用仓库变量 `APP_SERVER_URL`）可以预填一个。只填 IP 时走不加密的 `ws://`，所以清单里开了 `usesCleartextTraffic`，页面地址用 `http://localhost`。
- **返回键**（`src/lib/back.ts`）：先关弹窗和抽屉，再离开牌桌（单人局要连按两次，联机局先确认），在大厅里则退到后台。
- **屏幕方向**：大厅和房间竖屏，进入牌桌转成横屏，离开再转回来（`native.ts` 的 `setImmersive` 与 `ScreenPlugin.java`）；玩家可以在设置里改成跟随手机。大厅、房间页和面板另有横屏布局，写在各自样式文件末尾的矮屏断点里，供跟随手机和网页版使用。
- **牌桌全屏**、状态栏颜色、后台回来立即重连在 `src/lib/native.ts`，只有 App 会加载它。
- **邀请**里的链接指向所连服务器的网页，没装 App 的人也能加入。

### 版本

App 不会随服务器更新。改动协议消息，或改动某个玩法的 `view` / 动作格式、让旧客户端无法继续使用时，要把 `packages/protocol` 的 `PROTOCOL_VERSION` 加一：版本不一致时 App 会停止联机并提示更新，而不是在对局中出错。

### 以后可以做

- iOS：`npm i -w @park/web @capacitor/ios && npx cap add ios`，需要 Mac 和开发者账号。
- 深链接 `deskpark://room/ABCD` 直接进房（`@capacitor/app` 的 `appUrlOpen`）。

## 路线二：React Native / Expo 原生界面（追求极致体验时）

- 直接复用 `@park/engine` 与 `@park/protocol`（纯 TS，Hermes 可运行）。
- 复用 `GameController` 的思路：把 `apps/web/src/lib/controller.ts` 与 `online.ts` 中与 React DOM 无关的部分抽到 `packages/client-core`，Web 与 RN 共用。
- 界面用 RN 重写：卡面可用 `react-native-svg` 复刻（花色路径已在 `components/Suit.tsx` 中），动效用 Reanimated。
- 设计令牌抽成 `packages/design-tokens`（TS 常量），同时生成 Web 的 CSS 变量与 RN 的样式常量。

## 上架前检查

- [ ] 联机服务器部署到 HTTPS/WSS 域名（只给朋友安装时可以直接用 IP）
- [ ] 隐私政策（只存储昵称与随机身份 token，无账号）
- [ ] 中国大陆上架需要游戏版号；仅作为棋牌学习/休闲工具、不含真钱与道具交易，请按当地要求评估
- [ ] 后台切换与断线重连（已支持：重新连接后自动回到座位）
