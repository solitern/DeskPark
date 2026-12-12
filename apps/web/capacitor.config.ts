import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // 应用的唯一标识：发布后不能再改，否则手机会当成另一个 App
  appId: 'io.github.solitern.deskpark',
  appName: '闲亭',
  webDir: 'dist',
  // 网页画出来之前的底色，与启动页一致，避免闪白
  backgroundColor: '#1f5c4f',
  server: {
    // 页面地址是 http://localhost（仍是安全上下文）。不能用 https：
    // 那样浏览器内核会拦截 ws://，没有证书的自建服务器就连不上。
    // 改动它会丢掉已安装用户的本地数据（昵称、设置、未完的对局）。
    androidScheme: 'http',
    errorPath: 'app-error.html',
  },
  android: {
    // 引擎用到 Array.prototype.findLast（Chrome 97）；更旧的内核显示 app-error.html
    minWebViewVersion: 97,
  },
};

export default config;
