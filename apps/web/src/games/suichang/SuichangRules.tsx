import { MahjongTile } from '../../components/MahjongTile';

type Suit = 'wan' | 'tiao' | 'tong' | 'feng' | 'jian';
type Spec = { suit: Suit; rank: number; joker?: boolean };
type Cell = Spec | 'gap';

interface RuleRow {
  name: string;
  fan: string;
  tiles?: Cell[];
  note: string;
}

interface RuleGroup {
  title: string;
  desc?: string;
  rows: RuleRow[];
}

const m = (...ranks: number[]): Spec[] => ranks.map((rank) => ({ suit: 'wan', rank }));
const tiao = (...ranks: number[]): Spec[] => ranks.map((rank) => ({ suit: 'tiao', rank }));
const tong = (...ranks: number[]): Spec[] => ranks.map((rank) => ({ suit: 'tong', rank }));
const HONOR: Record<string, Spec> = {
  E: { suit: 'feng', rank: 1 },
  S: { suit: 'feng', rank: 2 },
  W: { suit: 'feng', rank: 3 },
  N: { suit: 'feng', rank: 4 },
  Z: { suit: 'jian', rank: 1 },
  F: { suit: 'jian', rank: 2 },
  B: { suit: 'jian', rank: 3 },
};
const hs = (...chs: string[]): Spec[] => chs.map((ch) => HONOR[ch]);
const joker = (suit: Suit = 'tong', rank = 5): Spec => ({ suit, rank, joker: true });
const gap: Cell = 'gap';

const GROUPS: RuleGroup[] = [
  {
    title: '基本牌型',
    desc: '牌型番相加；倍数 = 2^番。平胡 0 番 = 1 倍。',
    rows: [
      {
        name: '平胡',
        fan: '0 番',
        tiles: [...m(1, 2, 3), ...m(4, 5, 6), ...m(7, 8, 9), ...tiao(1, 2, 3), ...tong(5, 5)],
        note: '4 面子 + 1 将，没有其他牌型番。',
      },
      {
        name: '碰碰胡',
        fan: '+1 番',
        tiles: [...m(1, 1, 1), ...m(3, 3, 3), ...tong(5, 5, 5), ...tiao(7, 7, 7), ...tong(9, 9)],
        note: '4 组刻子 / 杠 + 1 将。',
      },
      {
        name: '混一色',
        fan: '+1 番',
        tiles: [...m(1, 2, 3), ...m(4, 5, 6), ...m(7, 8, 9), ...hs('E', 'E', 'E'), ...m(5, 5)],
        note: '只有一门数牌 + 字牌。',
      },
      {
        name: '清一色',
        fan: '+2 番',
        tiles: [...m(1, 2, 3, 4, 5, 6, 7, 8, 9), ...m(2, 3, 4), ...m(5, 5)],
        note: '整手只有一门数牌，没有字牌。',
      },
      {
        name: '七对',
        fan: '+1 番',
        tiles: [...m(1, 1, 2, 2, 3, 3, 4, 4, 5, 5), ...tong(6, 6), ...tong(7, 7)],
        note: '7 个对子。清一色 / 混一色可以叠。',
      },
      {
        name: '豪华七对',
        fan: '七对 1 + 豪华 1 = 2 番',
        tiles: [...m(1, 1, 1, 1), ...m(2, 2), ...m(3, 3), ...m(4, 4), ...m(5, 5), ...tong(6, 6)],
        note: '七对里有四张相同；豪华 +1。',
      },
      {
        name: '字一色',
        fan: '字一色 3 + 碰碰 1 = 4 番',
        tiles: [...hs('E', 'E', 'E'), ...hs('S', 'S', 'S'), ...hs('W', 'W', 'W'), ...hs('N', 'N', 'N'), ...hs('Z', 'Z')],
        note: '整手全是字牌；标准型必然同时是碰碰胡，所以这手是 4 番（若是七对字一色则叠七对）。',
      },
    ],
  },
  {
    title: '不搭与七风',
    desc: '不搭：无副露；所有牌种类互不相同；同一门任意两张点数差 ≥3。字牌至少 5 张，数牌按三门分，每门只属于 147 / 258 / 369 之一。',
    rows: [
      {
        name: '普通不搭',
        fan: '0 番',
        tiles: [...hs('E', 'S', 'W', 'N', 'Z'), ...m(1, 4, 7), ...tong(2, 5, 8), ...tiao(1, 4, 9)],
        note: '数牌不一定要 147 / 258 / 369；同门差 ≥3、不重复即可。',
      },
      {
        name: '正规不搭',
        fan: '+1 番',
        tiles: [...hs('E', 'S', 'W', 'N', 'Z'), ...m(1, 4, 7), ...tong(1, 4, 7), ...tiao(2, 5, 8)],
        note: '三门用了两种：147 万 / 147 筒 / 258 条。',
      },
      {
        name: '豪华不搭',
        fan: '+2 番',
        tiles: [...hs('E', 'S', 'W', 'N', 'Z'), ...m(1, 4, 7), ...tong(2, 5, 8), ...tiao(3, 6, 9)],
        note: '三门各一种：147 万 / 258 筒 / 369 条。',
      },
      {
        name: '超豪华不搭',
        fan: '+3 番',
        tiles: [...hs('E', 'S', 'W', 'N', 'Z'), ...m(1, 4, 7), ...tong(1, 4, 7), ...tiao(1, 4, 7)],
        note: '三门同一种：147 万 / 147 筒 / 147 条。',
      },
      {
        name: '七风 · 豪华',
        fan: '3 番',
        tiles: [...hs('E', 'S', 'W', 'N', 'Z', 'F', 'B'), ...m(1, 4, 7), ...tong(2, 5, 8), ...tiao(9)],
        note: '七张字牌齐全 +1，可与正规 / 豪华 / 超豪华叠加；此例为豪华 2 + 七风 1。',
      },
    ],
  },
  {
    title: '过程番与特殊牌型',
    desc: '过程番另加在牌型番上；天胡 / 地胡本身算自摸，不再叠自摸。',
    rows: [
      {
        name: '全落地',
        fan: '+1 番',
        tiles: [
          ...m(1, 2, 3), gap, ...m(4, 5, 6), gap, ...m(7, 8, 9), gap, ...tiao(1, 2, 3), gap, ...tong(5, 5),
        ],
        note: '吃、碰、杠 4 组之后，手牌只剩 1 张（4 组副露 + 将）。',
      },
      {
        name: '敲头',
        fan: '+1 番',
        tiles: [...m(1, 2, 3), ...m(4, 5, 6), ...m(7, 8, 9), ...tiao(1, 2, 3), joker('tong', 5), ...tong(5)],
        note: '财神做将，听所有牌；只能自摸，不能点炮 / 抢杠。',
      },
      {
        name: '七对敲头',
        fan: '3 番',
        tiles: [...m(1, 1, 2, 2, 3, 3, 4, 4, 5, 5), ...tong(6, 6), joker('tong', 5)],
        note: '6 个对子 + 财神，再摸任意一张都能七对；自摸时七对 1 + 敲头 1 + 自摸 1 = 3。',
      },
      { name: '自摸', fan: '+1 番', note: '自己摸到和牌张，三家各付。' },
      { name: '杠上开花', fan: '+1 番', note: '杠后从牌尾补牌自摸。' },
      { name: '天胡 / 地胡', fan: '+2 番', note: '庄家开局胡 / 闲家第一次摸牌胡；都算自摸，不再叠自摸。' },
      { name: '飞财自摸', fan: '+1 番', note: '飞财者本人下一次摸牌自摸；只给飞财者。' },
    ],
  },
  {
    title: '结算速查',
    rows: [
      { name: '抢杠承包', fan: '承包', note: 'A 补杠、B 抢杠胡，只有 A 付 B：50 × 2^牌型番；抢杠本身不加番，盘末结算。' },
      { name: '三清', fan: '盘末', note: '同一手把三家都打到 0：三家各额外付 50。' },
      { name: '荒庄', fan: '荒庄', note: '牌墙留 34 张不摸，庄家给其余三家各 5 分；庄家继续坐庄，底分 +2（跨盘累计）。' },
      { name: '付款', fan: '底分', note: '底分 5；涉及庄家按庄家底分 6 / 8 / 10…；自摸三家各付，点炮者双份、其余两家各一份。' },
      { name: '盘与累计', fan: '无限', note: '每人每盘 50 筹码；盘数可选 1 / 3 / 5 / 无限；每盘结算累计输赢。' },
    ],
  },
];

function Hand({ cells }: { cells: Cell[] }) {
  return (
    <div className="sc-rule__hand">
      {cells.map((cell, i) =>
        cell === 'gap' ? (
          <span key={`gap-${i}`} className="sc-rule__gap" />
        ) : (
          <MahjongTile
            key={i}
            tile={{ id: i, suit: cell.suit, rank: cell.rank }}
            w="var(--sc-rule-tile)"
            badge={cell.joker ? '财' : undefined}
            joker={!!cell.joker}
          />
        ),
      )}
    </div>
  );
}

/** 遂昌麻将规则面板里的牌型图鉴。 */
export default function SuichangRules() {
  return (
    <div className="sc-rules">
      <div className="sc-rules__formula">
        牌型番相加，倍数 = 2^番；平胡 0 番 = 1 倍。底分 5，涉及庄家按庄家底分（6 / 8 / 10…）；自摸三家各付，点炮者双倍、其余两家各付一份。
      </div>
      {GROUPS.map((group) => (
        <section key={group.title} className="sc-rules__group">
          <h3>{group.title}</h3>
          {group.desc && <p className="sc-rules__desc">{group.desc}</p>}
          {group.rows.map((row) => (
            <div key={row.name} className="sc-rule">
              <div className="sc-rule__head">
                <b>{row.name}</b>
                <span className="sc-rule__fan">{row.fan}</span>
              </div>
              {row.tiles && <Hand cells={row.tiles} />}
              <p className="sc-rule__note">{row.note}</p>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
