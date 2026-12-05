import type { PlayLogLine } from '@park/engine';
import { useLayoutEffect, useRef } from 'react';
import type { PlayerInfo } from '../lib/controller';

/** 出牌记录：按时间顺序列出每个人打了什么、碰杠胡了什么，最新的在最下面 */
export function PlayLog({ lines, players }: { lines: PlayLogLine[]; players: PlayerInfo[] }) {
  const listRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines.length]);

  return (
    <div className="play-log" ref={listRef} aria-live="polite">
      {lines.length === 0 && <div className="chat__empty">还没有出牌</div>}
      {lines.map((l, i) => {
        if (l.seat === null) {
          return (
            <div key={i} className="play-log__sys">
              <span>{l.text}</span>
            </div>
          );
        }
        const p = players[l.seat];
        return (
          <div key={i} className={`play-log__row ${p?.isMe ? 'is-me' : ''}`}>
            <b>{p?.isMe ? '我' : (p?.name ?? `${l.seat + 1} 号位`)}</b>
            <span>{l.text}</span>
          </div>
        );
      })}
    </div>
  );
}
