import { useSyncExternalStore } from 'react';
import { AVATARS } from '@park/protocol';
import { randomToken, storage } from './platform';

/** 极简的可订阅存储（无需额外状态库），带本地持久化。 */
export function createStore<T extends object>(key: string, initial: T) {
  let value: T = { ...initial, ...storage.get<Partial<T>>(key, {}) };
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(patch: Partial<T>) {
      value = { ...value, ...patch };
      storage.set(key, value);
      listeners.forEach((l) => l());
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    use(): T {
      return useSyncExternalStore(this.subscribe, this.get, this.get);
    },
  };
}

export type FeltTheme = 'jade' | 'indigo' | 'wine' | 'graphite';
/** 人机出牌速度：standard 用各玩法自带的节奏，其余为每一步随机等待的秒数范围 */
export type BotPace = 'standard' | 'relaxed' | 'slow' | 'slower';

export const BOT_PACES: {
  value: BotPace;
  label: string;
  hint: string;
  ms: [number, number] | null;
}[] = [
  { value: 'standard', label: '标准', hint: '各玩法默认节奏，约 0.5–1.5 秒', ms: null },
  { value: 'relaxed', label: '舒缓', hint: '每步随机等 1–2 秒', ms: [1000, 2000] },
  { value: 'slow', label: '慢', hint: '每步随机等 2–3.5 秒', ms: [2000, 3500] },
  { value: 'slower', label: '很慢', hint: '每步随机等 3–5 秒', ms: [3000, 5000] },
];
/** App 的屏幕方向：table 为大厅和房间竖屏、牌桌横屏，auto 为跟随手机 */
export type Orientation = 'table' | 'auto';
export type ColorTheme = 'system' | 'light' | 'dark';

export interface Settings {
  felt: FeltTheme;
  fourColor: boolean;
  sound: boolean;
  theme: ColorTheme;
  cardCounter: boolean;
  /** 虚拟形象模式：牌桌上所有人（包括电脑）以全身像素立绘显示 */
  figures: boolean;
  /** 棋类导师：和电脑下棋时，每一步先让导师看看 */
  coach: boolean;
  /** 麻将导师面板：需要时打开，随时可以关 */
  mjCoach: boolean;
  /** 麻将导师精算：后台模拟若干局修正出牌建议（低端手机可以关） */
  mjCoachMc: boolean;
  /** 人机局里电脑出牌的速度 */
  botPace: BotPace;
  /** 只在 App 里有效 */
  orientation: Orientation;
}

export const settings = createStore<Settings>('park.settings', {
  felt: 'jade',
  fourColor: false,
  sound: true,
  theme: 'system',
  cardCounter: true,
  figures: false,
  coach: false,
  mjCoach: false,
  mjCoachMc: true,
  botPace: 'standard',
  orientation: 'table',
});

/** 当前设置下电脑每一步的等待范围（毫秒）；标准速度返回 null，交给玩法自己决定 */
export function botPaceRange(): [number, number] | null {
  const pace = settings.get().botPace;
  return BOT_PACES.find((p) => p.value === pace)?.ms ?? null;
}

const NAMES = [
  '清风',
  '明月',
  '青竹',
  '远山',
  '听雨',
  '南风',
  '初雪',
  '星河',
  '晚舟',
  '白露',
  '松间',
  '小满',
];

export interface Profile {
  name: string;
  token: string;
  /** 形象 id：像素形象 id（虚拟形象模式下显示为对应的全身像），或额外虚拟角色的 vc:<id> */
  avatar: string;
  /** 旧版字段，仅用于迁移 */
  avatarMode?: 'pixel' | 'character';
}

export const profile = createStore<Profile>('park.profile', {
  name: NAMES[Math.floor(Math.random() * NAMES.length)],
  token: randomToken(),
  avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)].id,
});
// 首次访问时把随机生成的身份写入本地
profile.set({});

/** 上次使用的各玩法设置 */
export const lastSetup = createStore<
  Record<string, { players: number; options: Record<string, unknown> }>
>('park.lastSetup', {});

// 旧版本把「虚拟角色」当作头像模式存在 profile 里，迁移为显示设置
if (profile.get().avatarMode === 'character') {
  settings.set({ figures: true });
}
if (profile.get().avatarMode) profile.set({ avatarMode: undefined });
