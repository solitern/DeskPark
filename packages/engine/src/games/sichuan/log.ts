import type { PlayLogLine, Seat } from '../../core/types';
import { MJ_SUIT_LABEL, kindRank, kindSuit } from '../../mahjong/tiles';
import type { ExchangeDir, KongType, ScAction, ScState } from './index';

const CN_RANK = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const DIR_LABEL: Record<ExchangeDir, string> = {
  next: '顺时针',
  prev: '逆时针',
  across: '对家互换',
};
const KONG_LABEL: Record<KongType, string> = { an: '暗杠', zhi: '杠', ba: '补杠' };

/** 牌名：一万、九筒 */
export function scKindLabel(kind: number): string {
  return `${CN_RANK[kindRank(kind)]}${MJ_SUIT_LABEL[kindSuit(kind)]}`;
}

function tileLabel(t: { suit: keyof typeof MJ_SUIT_LABEL; rank: number }): string {
  return `${CN_RANK[t.rank]}${MJ_SUIT_LABEL[t.suit]}`;
}

/**
 * 四川麻将出牌记录。只写公开信息：打出的牌、碰杠胡、亮出的定缺。
 * 抢牌窗口里的表态（碰 / 胡 / 过）要等窗口结算后才知道谁真的碰了，
 * 所以碰杠胡一律从结算后新增的事件里取，而不是从表态动作里取。
 */
export function describeSichuan(
  prev: ScState,
  next: ScState,
  seat: Seat,
  action: ScAction,
): PlayLogLine[] {
  const out: PlayLogLine[] = [];
  if (next.round !== prev.round) out.push({ seat: null, text: `第 ${next.round} 盘开始` });

  if (action.type === 'discard') {
    const tile = prev.players[seat].hand.find((t) => t.id === action.tile);
    if (tile) out.push({ seat, text: `打出 ${tileLabel(tile)}` });
  }

  for (const e of next.events) {
    if (e.seq <= prev.eventSeq) continue;
    switch (e.type) {
      case 'exchange':
        out.push({ seat: null, text: `换三张完成（${DIR_LABEL[e.dir]}）` });
        break;
      case 'que':
        next.players.forEach((p, s) => {
          if (p.que) out.push({ seat: s, text: `定缺 ${MJ_SUIT_LABEL[p.que]}` });
        });
        break;
      case 'peng': {
        const meld = next.players[e.seat].melds.findLast((m) => m.type === 'pung');
        out.push({ seat: e.seat, text: meld ? `碰 ${scKindLabel(meld.kind)}` : '碰' });
        break;
      }
      case 'gang': {
        const type = e.kongType ?? 'zhi';
        const meld = next.players[e.seat].melds.findLast(
          (m) => m.type === 'kong' && m.kongType === type,
        );
        const label = KONG_LABEL[type];
        out.push({ seat: e.seat, text: meld ? `${label} ${scKindLabel(meld.kind)}` : label });
        break;
      }
      case 'zimo':
      case 'hu':
      case 'rob': {
        const won = next.players[e.seat].won;
        const verb = e.type === 'zimo' ? '自摸' : e.type === 'rob' ? '抢杠胡' : '胡';
        const detail = won ? ` ${tileLabel(won.tile)}，${won.score.fanCharged} 番` : '';
        out.push({ seat: e.seat, text: `${verb}${detail}` });
        break;
      }
    }
  }

  const ended = (s: ScState) => s.phase === 'roundOver' || s.phase === 'matchOver';
  if (!ended(prev) && ended(next) && next.result) {
    out.push({
      seat: null,
      text:
        next.result.reason === 'wall'
          ? `第 ${next.result.round} 盘结束：牌墙摸完`
          : `第 ${next.result.round} 盘结束`,
    });
  }
  return out;
}
