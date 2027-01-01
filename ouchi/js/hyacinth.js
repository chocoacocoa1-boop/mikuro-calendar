import * as THREE from 'three';
import { ctx } from './ctx.js';
import { mat, mesh, box, cbox, cyl, ball, disposeChildren } from './build.js';
import { FLOOR_Y } from './house.js';
import { HYACINTH } from './convos.js';
import { clamp, lerp, pick } from './util.js';
import { hyacinthDay, dateKey, now } from './season.js';
import { log } from './state.js';

// ── 窓辺のヒヤシンス（水栽培）──
// まのが、みくろん姉と子みくろんのお誕生日（3月9日）に向けて育てている、ほんとうのヒヤシンスとおそろい。
// まのの本物のカレンダーで育つ：12/18 に植え付け → 1月は根っこ → 2月に葉っぱ → 3/9 に満開 → 4月いっぱいでおしまい
const WIN_Z = 0.4;          // リビングの窓（左のかべ）のまんなか
const SILL_X = -5.77;
const SILL_Y = FLOOR_Y + 0.87;

// 部屋の中から窓を見て、左がスカーレット、右がフォンダント（まのの写真とおなじならび）
const BULBS = [
    { z: WIN_Z + 0.43, size: 0.88, petal: 0xe8508c, shade: 0xc93a76, skin: 0x8a3d5e, tip: 0xe6e6a0 },
    { z: WIN_Z - 0.43, size: 1.08, petal: 0xffa9d0, shade: 0xff8fc0, skin: 0x6a2744, tip: 0xc4dc62 },
];

// 植え付けからの日数ごとの育ちぐあい（0〜1）。あいだは、なめらかにつなぐ
//        日    根    芽    葉    茎    花
const KEYS = [
    [0,   0.0,  0.25, 0.0,  0.0,  0.0],   // 12/18 植え付け
    [14,  0.7,  0.55, 0.0,  0.0,  0.0],   // 1/1  根っこがもさもさ
    [45,  1.0,  1.0,  0.0,  0.0,  0.0],   // 2/1  芽がのびる
    [62,  1.0,  1.0,  0.5,  0.3,  0.0],   // 2/18 葉っぱがひらいて、つぼみ
    [75,  1.0,  1.0,  0.85, 0.8,  0.35],  // 3/3  つぼみが色づく
    [80,  1.0,  1.0,  1.0,  1.0,  1.0],   // 3/8  満開
];
const BLOOM_FROM = 80, FADE_FROM = 105, END = 134; // 3/8・4/2・5/1（うるう年は1日ずれる）

function growth(day) {
    const i = KEYS.findIndex((k) => k[0] > day);
    if (i < 0) return KEYS[KEYS.length - 1].slice(1);
    const a = KEYS[Math.max(0, i - 1)], b = KEYS[i];
    const t = clamp((day - a[0]) / (b[0] - a[0]), 0, 1);
    return a.slice(1).map((v, j) => lerp(v, b[j + 1], t));
}

// いまの段階（セリフをえらぶのに使う）。季節じゃないときは null
export function stage() {
    const d = hyacinthDay();
    if (d < 0 || d >= END) return null;
    if (d >= FADE_FROM) return 'fade';
    if (d >= BLOOM_FROM) return 'bloom';
    if (d >= 62) return 'bud';
    return d >= 45 ? 'sprout' : 'root';
}

const glass = new THREE.MeshLambertMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false });
const water = new THREE.MeshLambertMaterial({ color: 0xa9dcf5, transparent: true, opacity: 0.32, depthWrite: false });
const V2 = ([x, y]) => new THREE.Vector2(x, y);
const lathe = (pts) => new THREE.LatheGeometry(pts.map(V2), 28);
// 点と点のあいだを、なめらかな曲線でつなぐ（花瓶のまるみ）
const smooth = (pts, n = 28) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(V2)).getPoints(n), 28);

// ぷっくりした、とんがりお芽々（高さ1・はば1）
const TIP = [[0.36, 0], [0.48, 0.16], [0.5, 0.34], [0.43, 0.56], [0.29, 0.77], [0.13, 0.93], [0, 1]];

// 6まいの花びらの、まるい小花
function floretGeo(size) {
    const pts = [];
    for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const rr = size * (0.5 + 0.5 * Math.sqrt(Math.abs(Math.cos(a * 3))));
        pts.push(new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr));
    }
    return new THREE.ShapeGeometry(new THREE.Shape(pts));
}
const petalMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x3a1420, side: THREE.DoubleSide });

function makeVase(g) {
    const w = mesh(lathe([[0, 0.006], [0.068, 0.006], [0.083, 0.03], [0.108, 0.1], [0.107, 0.15], [0.082, 0.19], [0, 0.19]]), water, g, 0, 0, 0, false);
    w.renderOrder = 1;
    // ふちのきらっとしたところ
    const rim = mesh(new THREE.TorusGeometry(0.097, 0.004, 6, 28), mat(0xffffff), g, 0, 0.305, 0, false);
    rim.rotation.x = Math.PI / 2;
    const v = mesh(smooth([[0.07, 0], [0.088, 0.03], [0.114, 0.1], [0.112, 0.155], [0.085, 0.195], [0.062, 0.22], [0.072, 0.24], [0.092, 0.262], [0.097, 0.305]]), glass, g, 0, 0, 0, false);
    v.renderOrder = 2;
}

const UP = new THREE.Vector3(0, 1, 0);
const FRONT = new THREE.Vector3(0, 0, 1);

function makePlant(g, b, [root, sprout, leaf, spike, bloom], faded) {
    // 根っこ：くびのところから、ふわっとひろがる
    const roots = Math.round(16 * Math.min(1, root * 1.4));
    for (let i = 0; i < roots; i++) {
        const len = (0.1 + ((i * 7) % 5) * 0.018) * root;
        const geo = new THREE.CylinderGeometry(0.0035, 0.002, len, 5);
        geo.translate(0, -len / 2, 0);
        const a = i * 2.4;
        const r = mesh(geo, mat(0xfff8e6), g, Math.cos(a) * 0.03, 0.222, Math.sin(a) * 0.03, false);
        const tilt = 0.1 + (i % 4) * 0.1;
        r.quaternion.setFromUnitVectors(UP, new THREE.Vector3(-Math.cos(a) * tilt, 1, -Math.sin(a) * tilt).normalize());
    }
    // 球根
    const s = b.size;
    ball(g, 0.07 * s, b.skin, 0, 0.268, 0).scale.y = 0.85;
    cyl(g, 0.024 * s, 0.05 * s, 0.04, b.skin, 0, 0.268 + 0.04 * s, 0, 12);
    const top = 0.268 + 0.04 * s + 0.03;

    // とんがりお芽々。葉っぱがひらいたら、かわりに葉っぱ
    if (leaf < 0.05) {
        const t = mesh(smooth(TIP, 16), mat(b.tip), g, 0, top - 0.014, 0);
        t.scale.set(0.058 * s, (0.05 + 0.085 * sprout) * s, 0.058 * s);
        return;
    }
    const len = lerp(0.1, 0.24, leaf);
    for (let i = 0; i < 6; i++) {
        const geo = new THREE.SphereGeometry(0.5, 8, 8);
        geo.scale(0.042, len, 0.014);
        geo.translate(0, len / 2, 0);
        const piv = new THREE.Group();
        piv.position.set(0, top - 0.012, 0);
        piv.rotation.y = (i / 6) * Math.PI * 2 + 0.3;
        g.add(piv);
        const l = mesh(geo, mat(i % 2 ? 0x6fb95f : 0x86c96d), piv, 0, 0, 0.014);
        l.rotation.x = lerp(0.08, faded ? 0.75 : 0.42, leaf) + (i % 2) * 0.1;
    }
    // お花がおわったら、葉っぱだけ（球根に力をためる）
    if (faded || spike < 0.15) return;

    const h = 0.1 + 0.2 * spike;
    cyl(g, 0.011, 0.014, h, 0x8fce78, 0, top, 0, 8);
    // 小さいお花を、くきのまわりにぎっしり。つぼみのうちは、みどりのつぶつぶ
    const ROWS = 7, COLS = 7, N = ROWS * COLS;
    const open = bloom > 0.6;
    const col = new THREE.Color(0x9fd07e).lerp(new THREE.Color(b.petal), clamp(bloom * 1.6, 0, 1));
    const col2 = new THREE.Color(0x8cc26e).lerp(new THREE.Color(b.shade), clamp(bloom * 1.6, 0, 1));
    const geo = open ? floretGeo(0.031) : new THREE.SphereGeometry(0.015, 8, 6);
    const fl = new THREE.InstancedMesh(geo, petalMat, N);
    fl.castShadow = true;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), n = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (let r = 0; r < ROWS; r++) {
        const v = r / (ROWS - 1);
        const rad = lerp(0.02, 0.056, bloom) * (1 - 0.6 * v ** 3);
        for (let c = 0; c < COLS; c++) {
            const a = ((c + (r % 2) * 0.5) / COLS) * Math.PI * 2;
            n.set(Math.sin(a), lerp(-0.15, 0.9, v ** 2), Math.cos(a)).normalize();
            p.set(Math.sin(a) * rad, top + h * lerp(0.36, 1.02, v), Math.cos(a) * rad);
            q.setFromUnitVectors(FRONT, n);
            const i = r * COLS + c;
            fl.setMatrixAt(i, m.compose(p, q, one));
            fl.setColorAt(i, (r + c) % 3 ? col : col2);
        }
    }
    g.add(fl);
    if (open) ball(g, 0.024, b.petal, 0, top + h * 1.02, 0);
}

export function buildHyacinth(W) {
    const g = new THREE.Group();
    g.position.set(SILL_X, SILL_Y, 0);
    g.userData.pick = 'hyacinth';
    W.wallDecor.left.add(g);
    W.pickables.push(g);
    // 窓辺の棚
    box(g, 0.3, 0.035, 1.5, 0xf3d9bd, 0, -0.035, WIN_Z);
    [-0.55, 0.55].forEach((d) => cbox(g, 0.2, 0.1, 0.035, 0xe6c3a0, -0.04, -0.085, WIN_Z + d));

    const pots = BULBS.map((b) => {
        const pot = new THREE.Group();
        pot.position.z = b.z;
        g.add(pot);
        makeVase(pot);
        const plant = new THREE.Group();
        pot.add(plant);
        return { b, pot, plant };
    });
    W.hyacinthPos = new THREE.Vector3(SILL_X + 0.1, SILL_Y + 0.5, WIN_Z);

    let key = '', acc = 9;
    W.updaters.push((dt) => {
        acc += dt;
        if (acc < 2) return;
        acc = 0;
        bloomNews();
        if (key === dateKey()) return;
        key = dateKey();
        const st = stage();
        const v = growth(hyacinthDay());
        pots.forEach(({ b, pot, plant }) => {
            disposeChildren(plant);
            pot.visible = !!st;
            if (st) makePlant(plant, b, v, st === 'fade');
        });
        g.visible = !!st;
    });
}

// 咲いたのをはじめて見た日は、日記に書いて、まのに教える（1年に1回）
function bloomNews() {
    const s = ctx.state, k = ctx.km, y = now().getFullYear();
    if (stage() !== 'bloom' || s.hyacinthBloom === y || k.sleeping || !s.speed) return;
    s.hyacinthBloom = y;
    log('窓辺のヒヤシンスが咲いた🪻');
    k.say(pick(HYACINTH.news), 5);
    ctx.fx.burst(ctx.world.hyacinthPos, ['🌸', '✨', '💖'], 8);
}

// タップしたとき・窓をながめているとき・まのが話しかけたとき
export const line = () => pick(HYACINTH[stage()] ?? HYACINTH.off);
export const inSeason = () => stage() !== null;
export const hear = (t) => (/ヒヤシンス|ひやしんす|球根|フォンダント|スカーレット/.test(t) ? line() : null);
