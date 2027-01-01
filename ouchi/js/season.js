// きせつと暦：おうちの中の時間（S().day・S().min）とは別に、まのの本物のカレンダーで決める。
// 冬（12〜2月）は雪がつもって、大みそか・お正月には、それぞれの行事がある。
//
// テスト用：URL に ?date=2026-12-31 や ?date=2026-12-31T23:59:40 をつけると、その日のふりをする
//          ?snow=1 で、冬のあいだはずっと雪がふる（?snow=0 でふらない）
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
let offset = 0;
{
    const qd = q.get('date');
    if (qd) {
        const t = new Date(qd.length <= 10 ? `${qd}T12:00:00` : qd);
        if (!Number.isNaN(t.getTime())) offset = t.getTime() - Date.now();
    }
}
const snowQ = q.get('snow');

export const now = () => new Date(Date.now() + offset);

const md = (d = now()) => [d.getMonth() + 1, d.getDate()];

// 冬：12月・1月・2月
export function isWinter(d = now()) {
    const [m] = md(d);
    return m === 12 || m <= 2;
}

export const isNewYearsEve = (d = now()) => { const [m, day] = md(d); return m === 12 && day === 31; };
// 三が日（1月1日〜3日）
export const isSanganichi = (d = now()) => { const [m, day] = md(d); return m === 1 && day <= 3; };
// 松の内（1月7日まで）
export const isMatsunouchi = (d = now()) => { const [m, day] = md(d); return m === 1 && day <= 7; };
// お正月かざり：12月28日〜1月7日
export const isDecoDays = (d = now()) => { const [m, day] = md(d); return (m === 12 && day >= 28) || (m === 1 && day <= 7); };
// 書き初めは1月2日から（松の内のあいだ）。かべにかざるのは1月いっぱい
export const isKakizomeDays = (d = now()) => { const [m, day] = md(d); return m === 1 && day >= 2 && day <= 7; };
export const isJanuary = (d = now()) => md(d)[0] === 1;

// 窓辺のヒヤシンス：植え付け（12月18日）から何日目か。季節が来るまえは、大きな数になる（hyacinth.js）
export function hyacinthDay(d = now()) {
    const [m, day] = md(d), y = d.getFullYear();
    const start = m === 12 && day >= 18 ? y : y - 1;
    return Math.round((Date.UTC(y, m - 1, day) - Date.UTC(start, 11, 18)) / 86400000);
}

// 「ことし」の年。大みそかは、あけてからの年（2026年12月31日なら 2027）
export const newYear = (d = now()) => d.getFullYear() + (md(d)[0] === 12 ? 1 : 0);
export const thisYear = (d = now()) => d.getFullYear();
export const dateKey = (d = now()) => `${d.getFullYear()}-${md(d).join('-')}`;

// 雪のふる時間：おうちの日にちと時間（3時間ごと）から決まる。冬のあいだ、だいたい半分くらい
function hash(n) {
    let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
}

export function isSnowing(day, min, d = now()) {
    if (!isWinter(d)) return false;
    if (snowQ === '1') return true;
    if (snowQ === '0') return false;
    // 大みそかの夜と、元日の朝（初日の出）は晴れ
    const h = min / 60;
    if (isNewYearsEve(d) && h >= 21) return false;
    if (isSanganichi(d) && h >= 5 && h < 10) return false;
    return hash(day * 8 + Math.floor(h / 3)) < 0.5;
}
