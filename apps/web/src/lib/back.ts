import { useEffect, useRef } from 'react';

/** 安卓返回键：后打开的先处理（弹窗 → 抽屉 → 牌桌），都不处理时由 App 决定回大厅或退到后台 */
const stack: (() => void)[] = [];

/** active 为真时接管返回键 */
export function useBackHandler(active: boolean, handler: () => void): void {
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    if (!active) return;
    const run = () => ref.current();
    stack.push(run);
    return () => {
      stack.splice(stack.indexOf(run), 1);
    };
  }, [active]);
}

/** 交给最上层的界面处理；没有界面接管时返回 false */
export function handleBack(): boolean {
  const top = stack.at(-1);
  top?.();
  return !!top;
}
