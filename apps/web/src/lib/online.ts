import type {
  ChatMessage,
  ClientMessage,
  PlayLogLine,
  RoomSnapshot,
  ServerMessage,
} from '@park/protocol';
import { CHAT_HISTORY, PROTOCOL_VERSION } from '@park/protocol';
import { useSyncExternalStore } from 'react';
import { isNative } from './platform';
import { serverUrl } from './server';
import { profile } from './store';

export type OnlineStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'offline';

export type GameMessage = Extract<ServerMessage, { t: 'game' }>;

export interface Emote {
  seat: number;
  emote: string;
  name: string;
  at: number;
}

export interface OnlineState {
  status: OnlineStatus;
  playerId: string | null;
  room: RoomSnapshot | null;
  you: { seat: number | null; isHost: boolean } | null;
  game: GameMessage | null;
  /** 服务器时间 - 本地时间 */
  clockOffset: number;
  error: { message: string; code?: string; at: number } | null;
  emotes: Emote[];
  /** 当前房间的聊天记录 */
  chat: ChatMessage[];
  /** 当前对局的出牌记录（本地累积：加入时补发一段，之后每步追加） */
  log: PlayLogLine[];
  /** App 与服务器的协议版本不一致：已断开，需要更新其中一方 */
  outdated: boolean;
}

/** 本地最多保留的出牌记录条数 */
const LOG_KEEP = 300;

const initial: OnlineState = {
  status: 'idle',
  playerId: null,
  room: null,
  you: null,
  game: null,
  clockOffset: 0,
  error: null,
  emotes: [],
  chat: [],
  log: [],
  outdated: false,
};

/** 联机客户端：自动重连（指数退避）、离线消息排队、状态可订阅。 */
class OnlineClient {
  private state: OnlineState = initial;
  private listeners = new Set<() => void>();
  private ws: WebSocket | null = null;
  private wanted = false;
  private retry = 0;
  private retryTimer: number | null = null;
  private queue: ClientMessage[] = [];
  private pingTimer: number | null = null;

  getState = () => this.state;

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  private patch(p: Partial<OnlineState>) {
    this.state = { ...this.state, ...p };
    this.listeners.forEach((l) => l());
  }

  connect(): void {
    this.wanted = true;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    )
      return;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    const url = serverUrl();
    if (!url) {
      // App 里还没填服务器地址
      this.wanted = false;
      this.patch({ status: 'offline' });
      return;
    }
    this.patch({ status: this.retry > 0 ? 'reconnecting' : 'connecting', outdated: false });
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      const { name, token, avatar } = profile.get();
      ws.send(
        JSON.stringify({
          t: 'hello',
          token,
          name,
          avatar,
          v: PROTOCOL_VERSION,
        } satisfies ClientMessage),
      );
      // 重连后回到原来的房间（服务器重启过、房间已不在时会收到 no-room）
      const roomCode = this.state.room?.code;
      if (roomCode) ws.send(JSON.stringify({ t: 'join', code: roomCode } satisfies ClientMessage));
      const pending = this.queue.filter((m) => !(m.t === 'join' && m.code === roomCode));
      this.queue = [];
      for (const m of pending) ws.send(JSON.stringify(m));
      this.patch({ status: 'open' });
      this.pingTimer = window.setInterval(() => this.send({ t: 'ping' }), 20_000);
    };
    ws.onmessage = (e) => {
      try {
        this.onMessage(JSON.parse(String(e.data)) as ServerMessage);
      } catch {
        /* ignore malformed */
      }
    };
    ws.onclose = () => {
      // 已经换了连接（例如刚改了服务器地址）：旧连接迟到的关闭事件不能影响新连接
      if (this.ws !== ws) return;
      this.stopPing();
      this.ws = null;
      if (this.wanted) this.scheduleReconnect();
      else this.patch({ status: 'idle' });
    };
    ws.onerror = () => ws.close();
  }

  private stopPing() {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }

  private scheduleReconnect() {
    this.retry++;
    const delay = Math.min(8000, 400 * 2 ** Math.min(this.retry, 5));
    this.patch({ status: this.retry > 6 ? 'offline' : 'reconnecting' });
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      if (this.wanted) this.connect();
    }, delay);
  }

  /** 立即重试（例如用户点击"重新连接"） */
  reconnectNow(): void {
    this.retry = 0;
    this.connect();
  }

  /** App 从后台回来：连接断了就马上重连 */
  wake(): void {
    if (this.wanted && this.ws?.readyState !== WebSocket.OPEN) this.reconnectNow();
  }

  send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    } else if (msg.t !== 'ping') {
      // 离线期间排队，最多保留最近 30 条
      this.queue = [...this.queue, msg].slice(-30);
      this.connect();
    }
  }

  /** 离开联机（回到大厅时调用） */
  disconnect(): void {
    this.wanted = false;
    this.queue = [];
    this.retry = 0;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.stopPing();
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.patch({ ...initial });
  }

  clearError(): void {
    this.patch({ error: null });
  }

  /** 出牌记录：有补发就整段替换；否则只在版本前进时追加这一步的记录，避免重复 */
  private nextLog(m: GameMessage): PlayLogLine[] {
    const prev = this.state.game;
    const sameMatch = !!prev && prev.matchNo === m.matchNo;
    if (m.log) return m.log.slice(-LOG_KEEP);
    const base = sameMatch ? this.state.log : [];
    if (!m.last?.log?.length || (sameMatch && m.version <= prev.version)) return base;
    return [...base, ...m.last.log].slice(-LOG_KEEP);
  }

  private onMessage(m: ServerMessage) {
    switch (m.t) {
      case 'welcome':
        this.patch({ playerId: m.playerId });
        break;
      case 'room': {
        const sameRoom = this.state.room?.code === m.room.code;
        const sameMatch = this.state.game && sameRoom;
        this.patch({
          room: m.room,
          you: m.you,
          game: sameMatch ? this.state.game : null,
          chat: sameRoom ? this.state.chat : [],
        });
        break;
      }
      case 'chat': {
        if (this.state.room && this.state.room.code !== m.code) break;
        if (this.state.chat.some((x) => x.id === m.message.id)) break;
        this.patch({ chat: [...this.state.chat, m.message].slice(-CHAT_HISTORY) });
        break;
      }
      case 'chatHistory':
        if (this.state.room && this.state.room.code !== m.code) break;
        this.patch({ chat: m.messages });
        break;
      case 'game':
        if (
          this.state.game &&
          this.state.game.matchNo === m.matchNo &&
          this.state.game.version > m.version
        )
          break;
        this.patch({ game: m, clockOffset: m.serverTime - Date.now(), log: this.nextLog(m) });
        break;
      case 'left':
        this.patch({ room: null, you: null, game: null, chat: [], log: [] });
        break;
      case 'error':
        // 网页刷新就是新版；App 要重新安装，继续玩只会出错，直接断开并说明
        if (m.code === 'version' && isNative) {
          this.disconnect();
          this.patch({ outdated: true });
          break;
        }
        this.patch({ error: { message: m.message, code: m.code, at: Date.now() } });
        if (m.code === 'no-room' && this.state.room) {
          this.patch({ room: null, you: null, game: null, chat: [], log: [] });
        }
        if (m.code === 'replaced') {
          this.wanted = false;
          this.ws?.close();
        }
        break;
      case 'emote': {
        const now = Date.now();
        const emotes = [...this.state.emotes.filter((e) => now - e.at < 4000), { ...m, at: now }];
        this.patch({ emotes });
        break;
      }
      case 'pong':
        this.patch({ clockOffset: m.serverTime - Date.now() });
        break;
    }
  }
}

export const online = new OnlineClient();

export function useOnline(): OnlineState {
  return useSyncExternalStore(online.subscribe, online.getState, online.getState);
}

// 改名 / 换形象后同步给服务器
let last = `${profile.get().name}|${profile.get().avatar}`;
profile.subscribe(() => {
  const { name, avatar } = profile.get();
  const key = `${name}|${avatar}`;
  if (key !== last) {
    last = key;
    if (online.getState().status === 'open') online.send({ t: 'rename', name, avatar });
  }
});
