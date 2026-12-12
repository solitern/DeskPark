import { App } from '@capacitor/app';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { handleBack } from './back';
import { online } from './online';
import { currentRoute, navigate } from './router';

/** 只在 App 里加载（见 platform.ts 的 native()），网页版不会下载这个文件 */

let dark = false;
let immersive = false;

export function initNative(): void {
  void App.addListener('backButton', () => {
    if (handleBack()) return;
    if (currentRoute().name !== 'home') navigate('/');
    // 大厅里按返回：退到后台而不是结束，回来时还在原处
    else void App.minimizeApp();
  });
  // 切到后台时系统可能断开连接，回来立刻重连，不等退避计时
  void App.addListener('resume', () => online.wake());
}

const applyBars = () => {
  // 牌桌是深色桌布，状态栏图标用浅色
  const style = dark || immersive ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
  void SystemBars.setStyle({ style });
};

/** 状态栏图标的颜色跟随界面主题（可能和系统主题不同） */
export function setDark(on: boolean): void {
  dark = on;
  applyBars();
}

/** 牌桌上隐藏状态栏和导航栏，多留些地方给牌；从屏幕边缘滑动可以临时叫出来 */
export function setImmersive(on: boolean): void {
  immersive = on;
  applyBars();
  void (on ? SystemBars.hide() : SystemBars.show());
}
