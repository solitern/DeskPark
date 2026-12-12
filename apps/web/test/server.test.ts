import { describe, expect, it } from 'vitest';
import { parseServer } from '../src/lib/server';

describe('联机服务器地址', () => {
  const ws = (s: string) => parseServer(s)?.ws ?? null;

  it('只填 IP 或局域网主机名：不加密、默认端口 8787', () => {
    expect(ws('1.2.3.4')).toBe('ws://1.2.3.4:8787/ws');
    expect(ws(' 1.2.3.4:9000 ')).toBe('ws://1.2.3.4:9000/ws');
    expect(ws('nas')).toBe('ws://nas:8787/ws');
    expect(ws('nas.local')).toBe('ws://nas.local:8787/ws');
  });
  it('域名默认走 HTTPS，写了端口则不加密', () => {
    expect(ws('game.example.com')).toBe('wss://game.example.com/ws');
    expect(ws('game.example.com:8787')).toBe('ws://game.example.com:8787/ws');
    expect(ws('game.example.com:443')).toBe('wss://game.example.com/ws');
  });
  it('完整网址按写的来，粘贴的房间链接忽略后面的路径', () => {
    expect(ws('http://1.2.3.4:8787/#/room/ABCD')).toBe('ws://1.2.3.4:8787/ws');
    expect(ws('https://game.example.com/')).toBe('wss://game.example.com/ws');
    expect(ws('http://1.2.3.4')).toBe('ws://1.2.3.4/ws');
    expect(ws('wss://example.com/park/ws')).toBe('wss://example.com/park/ws');
  });
  it('IPv6', () => {
    expect(ws('[2001:db8::1]:8787')).toBe('ws://[2001:db8::1]:8787/ws');
    expect(ws('2001:db8::1')).toBe('ws://[2001:db8::1]:8787/ws');
  });
  it('中文输入法的冒号和句号', () => {
    expect(ws('1。2。3。4：8787')).toBe('ws://1.2.3.4:8787/ws');
  });
  it('填错时返回 null，不悄悄猜一个地址', () => {
    for (const bad of ['', '   ', '1.2.3', '1.2.3.400', 'ftp://1.2.3.4', 'a b', 'u:p@1.2.3.4'])
      expect(ws(bad), bad).toBeNull();
    expect(ws('1.2.3.4:99999')).toBeNull();
  });
  it('网页地址与显示名', () => {
    expect(parseServer('1.2.3.4')).toMatchObject({
      web: 'http://1.2.3.4:8787',
      label: '1.2.3.4:8787',
      secure: false,
    });
    expect(parseServer('game.example.com')).toMatchObject({
      web: 'https://game.example.com',
      label: 'game.example.com',
      secure: true,
    });
  });
  it('显示名重新输入后还是同一个地址', () => {
    for (const s of ['1.2.3.4', 'http://1.2.3.4', 'a.com', 'http://a.com', 'https://1.2.3.4'])
      expect(ws(parseServer(s)!.label), s).toBe(ws(s));
  });
});
