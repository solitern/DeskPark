import type { SeatInfo } from '@park/protocol';
import { humanCount } from '@park/protocol';
import { describe, expect, it } from 'vitest';

const human = (id: string, more: Partial<SeatInfo> = {}): SeatInfo => ({
  kind: 'human',
  playerId: id,
  connected: true,
  ...more,
});
const bot: SeatInfo = { kind: 'bot' };

describe('入座真人数（超过一个时禁用导师）', () => {
  it('电脑和空位不算', () => {
    expect(humanCount({ seats: [human('a'), bot, bot, { kind: 'empty' }] })).toBe(1);
  });
  it('掉线、托管的真人也算', () => {
    const away = human('b', { connected: false, auto: true });
    expect(humanCount({ seats: [human('a'), away, bot, bot] })).toBe(2);
  });
  it('观战的真人不算', () => {
    const room = { seats: [human('a'), bot, bot, bot], spectators: 1 };
    expect(humanCount(room)).toBe(1);
  });
});
