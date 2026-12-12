import { isNative } from './platform';
import { createStore } from './store';

/**
 * 联机服务器地址。
 * 网页版固定连同源的服务器；App 没有「同源」可言，由玩家自己填写，存在本机。
 */

/** 自建服务器的默认端口：只填了 IP、没写端口时使用 */
const DEFAULT_PORT = '8787';

export interface ServerAddress {
  /** WebSocket 地址，例如 ws://1.2.3.4:8787/ws */
  ws: string;
  /** 同一台服务器的网页地址，例如 http://1.2.3.4:8787 */
  web: string;
  /** 给人看的写法，重新输入也能得到同一个地址 */
  label: string;
  /** 连接是否加密 */
  secure: boolean;
}

function parse(input: string): Omit<ServerAddress, 'label'> | null {
  const text = input.trim().replace(/：/g, ':').replace(/。/g, '.');
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(text)?.[1].toLowerCase();
  if (scheme && !['http', 'https', 'ws', 'wss'].includes(scheme)) return null;
  const rest = scheme ? text.slice(scheme.length + 3) : text;
  let authority = rest.split(/[/?#]/)[0];
  if (!authority || authority.includes('@')) return null;
  // 没加方括号的 IPv6
  if (/^[0-9a-f:]+$/i.test(authority) && authority.split(':').length > 2)
    authority = `[${authority}]`;
  let host: string;
  let path: string;
  try {
    host = new URL(`http://${authority}`).hostname;
    path = new URL(`http://${authority}${rest.slice(rest.split(/[/?#]/)[0].length)}`).pathname;
  } catch {
    return null;
  }
  let port = /:(\d+)$/.exec(authority)?.[1] ?? '';
  const isV4 = /^\d+(\.\d+){3}$/.test(host);
  // URL 会把 1.2.3 这样的残缺 IP 悄悄补全，当作填错处理
  if (isV4 && authority.replace(/:\d+$/, '') !== host) return null;
  const direct = isV4 || host.startsWith('[') || !host.includes('.') || host.endsWith('.local');

  let secure: boolean;
  if (scheme) secure = scheme === 'https' || scheme === 'wss';
  else if (port) secure = port === '443';
  else {
    // IP 和局域网主机名一般是直接跑的服务器；域名一般配了 HTTPS
    secure = !direct;
    if (direct) port = DEFAULT_PORT;
  }
  if (port === (secure ? '443' : '80')) port = '';
  const at = port ? `${host}:${port}` : host;
  // 粘贴网页链接时忽略后面的路径；只有明确写了 ws(s):// 才认自定义路径
  const wsPath = scheme?.startsWith('ws') && path !== '/' ? path : '/ws';
  return {
    ws: `${secure ? 'wss' : 'ws'}://${at}${wsPath}`,
    web: `${secure ? 'https' : 'http'}://${at}`,
    secure,
  };
}

/** 解析玩家输入的服务器地址：IP、IP:端口、域名或完整网址；看不懂时返回 null */
export function parseServer(input: string): ServerAddress | null {
  const a = parse(input);
  if (!a) return null;
  const short = a.web.replace(/^https?:\/\//, '');
  const label = [short, a.web, a.ws].find((x) => parse(x)?.ws === a.ws) ?? a.ws;
  return { ...a, label };
}

const fromEnv = (import.meta.env.VITE_SERVER_URL as string | undefined) ?? '';

/** App 里保存的服务器地址；打包时设置了 VITE_SERVER_URL 就作为初始值 */
export const serverStore = createStore<{ address: string }>('park.server', { address: fromEnv });

/** App 当前使用的服务器；没填过时为 null */
export function appServer(): ServerAddress | null {
  return parseServer(serverStore.get().address);
}

/** 联机服务器的 WebSocket 地址；App 里还没填服务器时为空字符串 */
export function serverUrl(): string {
  if (isNative) return appServer()?.ws ?? '';
  if (fromEnv) return fromEnv;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws`;
}

/** 试着连一下，确认对方是闲亭服务器；失败时抛出可以直接显示的原因 */
export function testServer(ws: string, timeoutMs = 6000): Promise<void> {
  return new Promise((resolve, reject) => {
    let socket: WebSocket;
    try {
      socket = new WebSocket(ws);
    } catch {
      reject(new Error('地址格式不对'));
      return;
    }
    let opened = false;
    const finish = (error?: string) => {
      clearTimeout(timer);
      socket.onclose = null;
      socket.close();
      if (error) reject(new Error(error));
      else resolve();
    };
    const timer = setTimeout(
      () => finish(opened ? '这台服务器不是闲亭服务器' : '连接超时，检查地址、端口和网络'),
      timeoutMs,
    );
    // ping 不需要登录，不会影响已有的连接和房间
    socket.onopen = () => {
      opened = true;
      socket.send(JSON.stringify({ t: 'ping' }));
    };
    socket.onmessage = (e) => {
      try {
        if (JSON.parse(String(e.data)).t === 'pong') finish();
      } catch {
        /* 不是闲亭的消息：等超时 */
      }
    };
    socket.onclose = () =>
      finish(opened ? '这台服务器不是闲亭服务器' : '连不上，检查地址、端口和网络');
  });
}
