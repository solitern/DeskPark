import { describe, expect, it } from 'vitest';
import type { AnyGame, TableSeat } from '../src';
import { PLAY_LOG_LIMIT, Rng, Table, sichuan } from '../src';

/** 不用定时器：所有座位都由规则电脑行动，直到本场结束 */
function playOut(def: AnyGame, seed: number, options: Record<string, unknown>) {
  const seats: TableSeat[] = [0, 1, 2, 3].map((i) => ({ name: `P${i}`, isBot: true }));
  const table = new Table(
    def,
    seats,
    { ...def.defaultOptions, ...options },
    { manual: true, seed },
  );
  const rng = new Rng(seed);
  let steps = 0;
  while (!table.isOver() && steps++ < 20000) {
    const active = table.activeSeats();
    const seat = active[rng.int(active.length)];
    const err = table.act(seat, table.botAction(seat));
    expect(err).toBeNull();
  }
  return table;
}

describe('出牌记录', () => {
  it('四川麻将：记录打牌、碰杠胡与盘次，且不泄露手牌', () => {
    const table = playOut(sichuan, 7, { rounds: 2, exchange: true });
    const texts = table.log.map((l) => l.text);
    expect(texts[0]).toMatch(/^换三张完成/);
    expect(texts.some((t) => /^打出 [一二三四五六七八九][万条筒]$/.test(t))).toBe(true);
    expect(texts.some((t) => /^定缺 [万条筒]$/.test(t))).toBe(true);
    expect(texts.some((t) => /^(胡|自摸|抢杠胡) /.test(t))).toBe(true);
    expect(texts).toContain('第 2 盘开始');
    expect(texts.filter((t) => /^第 \d 盘结束/.test(t))).toHaveLength(2);
    // 序号连续递增
    table.log.forEach((l, i) => i > 0 && expect(l.seq).toBe(table.log[i - 1].seq + 1));
    // 记录只来自公开动作：从不出现换出的牌、摸到的牌
    expect(texts.some((t) => /换出|摸到/.test(t))).toBe(false);
  });

  it('每次打牌都对应一条记录，lastAction 带上本步的记录', () => {
    const seats: TableSeat[] = [0, 1, 2, 3].map((i) => ({ name: `P${i}`, isBot: true }));
    const table = new Table(
      sichuan,
      seats,
      { ...sichuan.defaultOptions, exchange: false },
      {
        manual: true,
        seed: 3,
      },
    );
    let discards = 0;
    for (let i = 0; i < 200 && !table.isOver(); i++) {
      const seat = table.activeSeats()[0];
      const action = table.botAction(seat) as { type: string };
      if (action.type === 'discard') discards++;
      table.act(seat, action);
      if (action.type === 'discard') {
        expect(table.lastAction?.log[0]).toMatchObject({
          seat,
          text: expect.stringMatching(/^打出/),
        });
      }
    }
    expect(table.log.filter((l) => l.text.startsWith('打出'))).toHaveLength(discards);
  });

  it('记录有上限，超出时丢掉最早的', () => {
    const table = playOut(sichuan, 11, { rounds: 8 });
    expect(table.log.length).toBeLessThanOrEqual(PLAY_LOG_LIMIT);
  });

  it('电脑思考时间可以由外部设置覆盖', () => {
    const seats: TableSeat[] = [0, 1, 2, 3].map((i) => ({ name: `P${i}`, isBot: true }));
    const calls: number[] = [];
    const table = new Table(sichuan, seats, sichuan.defaultOptions, {
      seed: 1,
      botDelayMs: () => {
        calls.push(1);
        return [5000, 5000];
      },
    });
    table.start();
    expect(calls.length).toBeGreaterThan(0);
    table.dispose();
  });
});
