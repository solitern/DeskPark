import { App } from '@capacitor/app';
import { SystemBars, SystemBarsStyle, registerPlugin } from '@capacitor/core';
import { handleBack } from './back';
import { online } from './online';
import { currentRoute, navigate } from './router';
import type { Orientation } from './store';

/** 只在 App 里加载（见 platform.ts 的 native()），网页版不会下载这个文件 */

const Screen = registerPlugin<{
  setColor(o: { color: string }): Promise<void>;
  setOrientation(o: { orientation: 'portrait' | 'landscape' | 'auto' }): Promise<void>;
}>('Screen');

let dark = false;
let immersive = false;
let orientation: Orientation = 'table';

export function initNative(): void {
  void App.addListener('backButton', () => {
    if (handleBack()) return;
    if (currentRoute().name !== 'home') navigate('/');
    // 大厅里按返回：退到后台而不是结束，回来时还在原处
    else void App.minimizeApp();
  });
  // 切到后台时系统可能断开连接，回来立刻重连，不等退避计时
  void App.addListener('resume', () => online.wake());
  // 旋转屏幕后系统会重置窗口底色
  window.addEventListener('resize', () => void refreshBars());
}

/** 状态栏图标颜色与窗口底色：牌桌上用桌布的颜色，其他页面用界面底色 */
export async function refreshBars(): Promise<void> {
  const style = dark || immersive ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
  await SystemBars.setStyle({ style });
  const table = document.querySelector('.table');
  const color = getComputedStyle(table ?? document.documentElement)
    .getPropertyValue(table ? '--felt-2' : '--paper')
    .trim();
  await Screen.setColor({ color });
}

/** 状态栏图标的颜色跟随界面主题（可能和系统主题不同） */
export function setDark(on: boolean): void {
  dark = on;
  void refreshBars();
}

/** 默认大厅和房间竖屏、牌桌横屏；选了跟随手机时由系统决定 */
function applyOrientation(): void {
  void Screen.setOrientation({
    orientation: orientation === 'auto' ? 'auto' : immersive ? 'landscape' : 'portrait',
  });
}

export function setOrientation(value: Orientation): void {
  orientation = value;
  applyOrientation();
}

/** 进出牌桌：牌桌上转成横屏，隐藏状态栏和导航栏，多留些地方给牌；从屏幕边缘滑动可以临时叫出来 */
export function setImmersive(on: boolean): void {
  immersive = on;
  applyOrientation();
  void refreshBars();
  void (on ? SystemBars.hide() : SystemBars.show());
}
