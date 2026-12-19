import * as THREE from 'three';
import { ctx } from './ctx.js';
import { mat, mesh, box, cbox, cyl, ball, heartGeo, starGeo, spot } from './build.js';
import { FLOOR_Y } from './house.js';
import { TREES } from './garden.js';
import * as T from './textures.js';
import { damp, rand } from './util.js';
import { isWinter, isSnowing, isDecoDays, isJanuary, newYear } from './season.js';

// ── 雪の山形のおうち：つもった雪・ふる雪・雪だるま・こたつ・お正月かざり・書き初め ──
// 暮らしのほう（雪だるまをこしゃう・雪合戦・こたつ・年越し…）は fuyu.js

const SNOW = 0xfbfcff;
const snowMat = () => mat(SNOW);

// 雪だるまをたてる場所（温泉のとなり・さくらんぼの木のてまえ・花壇の左）。
// ホームの視点でかならず見えて、道や遊び場をふさがないところ
export const SNOWMAN_SLOTS = [
    { x: 7.05, z: 0.3 },
    { x: 6.95, z: -2.4 },
    { x: -5.25, z: 4.75 },
];
// 雪だるまは、ホームの視点のほうを向く
const SNOWMAN_YAW = 0.6;
export const SNOWMAN = { rBase: 0.38, rHead: 0.26, yBase: 0.33, yHead: 0.86 };

// 雪だるまの、だれといっしょにこしゃったかの印（マフラーの色と、かざり）
const SCARF = { km: 0xb9a0f5, mano: 0x8fdfbb, kuromi: 0x6a55a8, mikanyan: 0xffa24d, nee: 0xd9a6f0 };

function scarf(g, colors) {
    const ring = new THREE.Group();
    ring.position.y = 0.62;
    g.add(ring);
    const n = 16;
    for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const seg = cbox(ring, 0.1, 0.09, 0.1, colors[Math.floor((i / n) * colors.length) % colors.length], Math.sin(a) * 0.235, 0, Math.cos(a) * 0.235);
        seg.rotation.y = a;
    }
    // たれているところ
    const tail = cbox(g, 0.1, 0.26, 0.04, colors[0], 0.12, 0.5, 0.3);
    tail.rotation.z = 0.15;
    if (colors.length > 1) cbox(g, 0.102, 0.06, 0.042, colors[1], 0.105, 0.42, 0.302).rotation.z = 0.15;
    return ring;
}

// kind：'km'（子みくろんひとり）・'mano'・'kuromi'・'mikanyan'・'nee'・'family'（みんなで）
export function makeSnowman(kind = 'km') {
    const g = new THREE.Group();
    const S = SNOWMAN;
    const base = ball(g, S.rBase, snowMat(), 0, S.yBase, 0);
    base.scale.y = 0.9;
    const head = ball(g, S.rHead, snowMat(), 0, S.yHead, 0);

    const face = new THREE.Group();
    face.position.y = S.yHead;
    g.add(face);
    const coal = mat(0x2a2233);
    [-1, 1].forEach((sx) => ball(face, 0.032, coal, sx * 0.085, 0.05, S.rHead - 0.02));
    const nose = mesh(new THREE.ConeGeometry(0.035, 0.16, 10), mat(0xff8a3d), face, 0, -0.01, S.rHead + 0.06);
    nose.rotation.x = Math.PI / 2;
    [-1, 1].forEach((sx) => {
        const c = mesh(new THREE.CircleGeometry(0.035, 12), mat(0xffa6c8), face, sx * 0.15, -0.04, S.rHead - 0.045, false);
        c.rotation.y = sx * 0.6;
    });
    // にっこり口（小さい炭を弧にならべる）
    for (let i = 0; i < 5; i++) {
        const a = -0.6 + (i / 4) * 1.2;
        ball(face, 0.014, coal, Math.sin(a) * 0.1, -0.1 + (1 - Math.cos(a)) * 0.06, S.rHead - 0.035);
    }

    const arms = new THREE.Group();
    g.add(arms);
    const twig = mat(0x8a5a3c);
    [-1, 1].forEach((sx) => {
        const arm = new THREE.Group();
        arm.position.set(sx * 0.3, 0.45, 0);
        arm.rotation.z = sx * -0.95;
        arms.add(arm);
        cyl(arm, 0.016, 0.022, 0.4, twig, 0, 0, 0, 6);
        const f = cyl(arm, 0.01, 0.014, 0.12, twig, 0, 0.28, 0, 5);
        f.rotation.z = sx * 0.7;
    });

    const buttons = new THREE.Group();
    g.add(buttons);
    const acc = new THREE.Group();
    g.add(acc);
    const btnCol = kind === 'family' ? [0xff86c2, 0x8fdfbb, 0x8a74c8] : [SCARF[kind] ?? 0xff86c2, SCARF[kind] ?? 0xff86c2];
    btnCol.forEach((c, i) => ball(buttons, 0.032, c, 0, 0.42 - i * 0.12, S.rBase * 0.95 - i * 0.015));

    switch (kind) {
        case 'mano': {
            // ハートのヘッドホン
            scarf(acc, [SCARF.mano, 0xffffff]);
            const band = mesh(new THREE.TorusGeometry(0.27, 0.025, 6, 20, Math.PI), mat(0x8fdfbb), acc, 0, S.yHead, 0);
            band.rotation.z = 0;
            [-1, 1].forEach((sx) => {
                const cup = cyl(acc, 0.075, 0.075, 0.06, 0xffffff, sx * 0.265, S.yHead - 0.05, 0);
                cup.rotation.z = Math.PI / 2;
                const h = mesh(heartGeo(0.12), mat(0xff7fb5, { side: THREE.DoubleSide }), acc, sx * 0.3, S.yHead, 0, false);
                h.rotation.y = sx * Math.PI / 2;
            });
            break;
        }
        case 'kuromi': {
            // 星のアンテナ
            scarf(acc, [SCARF.kuromi, 0xcdb9ff]);
            cyl(acc, 0.012, 0.012, 0.22, 0x3a3045, 0, S.yHead + S.rHead - 0.02, 0, 6);
            mesh(starGeo(0.07, 0.025), mat(0xffd23d, { emissive: 0x553300 }), acc, 0, S.yHead + S.rHead + 0.24, 0);
            break;
        }
        case 'mikanyan': {
            // ねこみみと、∞の輪っか
            scarf(acc, [SCARF.mikanyan, 0xfff1c4]);
            [-1, 1].forEach((sx) => {
                const ear = mesh(new THREE.ConeGeometry(0.075, 0.13, 4), mat(0xffa24d), acc, sx * 0.14, S.yHead + 0.21, 0);
                ear.rotation.z = sx * -0.35;
            });
            [-1, 1].forEach((sx) => {
                const r = mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 16), mat(0xffd36b, { emissive: 0x664400 }), acc, sx * 0.065, S.yHead + S.rHead + 0.16, 0, false);
                r.rotation.x = Math.PI / 2;
            });
            break;
        }
        case 'nee': {
            // まあるいマッシュルームカット（ピンク）
            scarf(acc, [SCARF.nee, 0xffc4df]);
            const hair = mesh(new THREE.SphereGeometry(S.rHead + 0.035, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), mat(0xff9de2), acc, 0, S.yHead + 0.015, 0);
            hair.rotation.x = -0.12;
            break;
        }
        case 'family': {
            // みんなの色のしましまマフラーと、胸に ∞
            scarf(acc, [0xff86c2, 0x8fdfbb, 0x8a74c8, 0xffa24d]);
            cbox(acc, 0.06, 0.06, 0.06, 0xb9a0f5, 0.2, S.yHead + 0.2, 0).rotation.z = 0.4;
            [-1, 1].forEach((sx) => cbox(acc, 0.08, 0.06, 0.03, 0xb9a0f5, 0.2 + sx * 0.06, S.yHead + 0.2, 0));
            break;
        }
        case 'km':
        default: {
            // 子みくろんとおそろいの、ラベンダーのリボンと胸のハート
            scarf(acc, [SCARF.km, 0xffc4df]);
            const bow = new THREE.Group();
            bow.position.set(0.12, S.yHead + 0.22, 0.02);
            acc.add(bow);
            const rb = mat(0xb9a0f5);
            cbox(bow, 0.05, 0.05, 0.04, rb, 0, 0, 0);
            cbox(bow, 0.1, 0.075, 0.03, rb, -0.065, 0, 0).rotation.z = 0.4;
            cbox(bow, 0.1, 0.075, 0.03, rb, 0.065, 0, 0).rotation.z = -0.4;
            mesh(heartGeo(0.12), mat(0xff6bae), acc, 0, 0.44, S.rBase * 0.93, false);
            buttons.visible = false;
            break;
        }
    }
    g.rotation.y = SNOWMAN_YAW;
    // 組み立ての順番（fuyu.js が、ひとつずつ見せる）
    return { group: g, base, head, face, arms, acc, buttons, kind };
}

// 冬の空からふる雪
function snowfall(scene, renderer) {
    const N = 900;
    const X0 = -14, X1 = 18, Z0 = -10, Z1 = 15, TOP = 10;
    const pos = new Float32Array(N * 3);
    const flake = [];
    for (let i = 0; i < N; i++) {
        pos[i * 3] = rand(X0, X1);
        pos[i * 3 + 1] = rand(0, TOP);
        pos[i * 3 + 2] = rand(Z0, Z1);
        flake.push({ v: rand(0.55, 1.05), ph: rand(0, 6.3), sway: rand(0.08, 0.25) });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
        color: 0xffffff, map: T.softDotTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)'),
        size: 0.24, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false,
    });
    const pts = new THREE.Points(geo, m);
    pts.frustumCulled = false;
    pts.visible = false;
    scene.add(pts);
    return (dt, t, amount, day) => {
        m.opacity = amount * 0.95;
        m.color.setScalar(0.6 + 0.4 * day);
        pts.visible = amount > 0.01;
        if (!pts.visible) return;
        for (let i = 0; i < N; i++) {
            const f = flake[i];
            let y = pos[i * 3 + 1] - f.v * dt;
            if (y < 0) y += TOP;
            pos[i * 3 + 1] = y;
            pos[i * 3] += Math.sin(t * 0.8 + f.ph) * f.sway * dt;
            pos[i * 3 + 2] += Math.cos(t * 0.6 + f.ph) * f.sway * 0.6 * dt;
        }
        geo.attributes.position.needsUpdate = true;
    };
}

// ── お正月かざり ──
function kadomatsu(parent, x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    parent.add(g);
    cyl(g, 0.26, 0.28, 0.42, 0xd9b77a, 0, 0, 0, 16);
    [0.1, 0.3].forEach((y) => cyl(g, 0.272, 0.272, 0.035, 0x8a6a3c, 0, y, 0, 16));
    const bamboo = mat(0x5fae6a);
    const cut = mat(0xd9eec0);
    [[0, 0.07, 1.15], [-0.11, -0.06, 0.95], [0.11, -0.06, 0.8]].forEach(([bx, bz, h]) => {
        cyl(g, 0.06, 0.065, h, bamboo, bx, 0.2, bz, 10);
        // ななめに切った竹の口
        const top = mesh(new THREE.CircleGeometry(0.075, 12), cut, g, bx, 0.2 + h - 0.02, bz, false);
        top.rotation.x = -Math.PI / 2 + 0.6;
        cyl(g, 0.064, 0.064, 0.02, 0x4f9a5a, bx, 0.2 + h * 0.55, bz, 10);
    });
    const pine = mat(0x3f8a4a, { flat: true });
    for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const p = mesh(new THREE.IcosahedronGeometry(0.11, 0), pine, g, Math.cos(a) * 0.2, 0.5 + (i % 2) * 0.06, Math.sin(a) * 0.2);
        p.scale.y = 0.6;
    }
    [[0.16, 0.18], [0.2, 0.1], [0.12, 0.22]].forEach(([dx, dz]) => ball(g, 0.03, 0xe8304f, dx, 0.6, dz));
    return g;
}

function shimekazari(parent, x, y, z, s = 1) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    parent.add(g);
    const rope = mat(0xe0c48a);
    mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 22), rope, g, 0, 0, 0);
    cbox(g, 0.42, 0.06, 0.06, rope, 0, 0.16, 0);
    // 紙垂（しで）
    [-1, 1].forEach((sx) => {
        for (let i = 0; i < 3; i++) cbox(g, 0.05, 0.07, 0.01, 0xffffff, sx * (0.07 + (i % 2) * 0.03), -0.18 - i * 0.07, 0.03);
    });
    // うらじろ（しだの葉っぱ）
    [-1, 1].forEach((sx) => {
        const leaf = cbox(g, 0.16, 0.06, 0.012, 0x5fae6a, sx * 0.12, 0.08, 0.04);
        leaf.rotation.z = sx * 0.5;
    });
    ball(g, 0.065, 0xff9a2e, 0, 0.03, 0.06);
    cbox(g, 0.05, 0.025, 0.01, 0x5fae6a, 0.03, 0.09, 0.08).rotation.z = 0.4;
    // 水引の赤
    cbox(g, 0.03, 0.12, 0.012, 0xe8304f, 0, -0.1, 0.05);
    return g;
}

function kagamimochi(parent, x, y, z, s = 1) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    parent.add(g);
    box(g, 0.28, 0.06, 0.28, 0xf3d9bd, 0, 0, 0);
    box(g, 0.2, 0.08, 0.2, 0xe8c9a6, 0, -0.08, 0);
    box(g, 0.24, 0.006, 0.24, 0xffffff, 0, 0.06, 0);
    const m1 = ball(g, 0.12, 0xfffcf5, 0, 0.11, 0);
    m1.scale.y = 0.5;
    const m2 = ball(g, 0.09, 0xfffcf5, 0, 0.18, 0);
    m2.scale.y = 0.5;
    ball(g, 0.055, 0xff9a2e, 0, 0.25, 0);
    cbox(g, 0.05, 0.02, 0.01, 0x5fae6a, 0.02, 0.3, 0.01).rotation.z = 0.4;
    return g;
}

// 書き初め：たての半紙に、ことしの字
function kakizomeTexture(word) {
    const c = T.makeCanvas(128, 320);
    const g = c.getContext('2d');
    g.fillStyle = '#fffdf6';
    g.fillRect(0, 0, 128, 320);
    g.fillStyle = '#2a2233';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const chars = [...word];
    const size = chars.length <= 2 ? 84 : chars.length === 3 ? 70 : 54;
    const step = Math.min(size * 1.05, 250 / chars.length);
    const y0 = 140 - (step * (chars.length - 1)) / 2;
    g.font = `900 ${size}px ${T.FONT}`;
    chars.forEach((ch, i) => g.fillText(ch, 64, y0 + i * step));
    // なまえと、はんこ
    g.font = `700 15px ${T.FONT}`;
    [...'こみくろん'].forEach((ch, i) => g.fillText(ch, 22, 214 + i * 16));
    g.fillStyle = '#e0484f';
    g.fillRect(14, 296, 17, 17);
    g.fillStyle = '#fffdf6';
    g.font = `900 11px ${T.FONT}`;
    g.fillText('みく', 22.5, 305);
    return T.tex(c);
}

export function buildWinter(W) {
    const { scene, nav } = W;
    const root = new THREE.Group();
    scene.add(root);
    const y0 = FLOOR_Y;

    // ── つもった雪（木のてっぺん・さくらんぼの木・ランタン・郵便受け・かんばん）──
    const caps = new THREE.Group();
    root.add(caps);
    const capBlob = (parent, r, x, y, z, sy = 0.45) => {
        const b = mesh(new THREE.IcosahedronGeometry(r, 1), mat(SNOW, { flat: true }), parent, x, y, z);
        b.scale.y = sy;
        return b;
    };
    TREES.forEach(([x, z, , s]) => {
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        g.scale.setScalar(s);
        caps.add(g);
        capBlob(g, 0.55, 0.05, 2.98, -0.05);
        capBlob(g, 0.5, 0.0, 2.72, 0.05, 0.38);
        capBlob(g, 0.42, 0.62, 2.12, 0.2);
        capBlob(g, 0.4, -0.55, 2.18, -0.1);
    });
    {
        const g = new THREE.Group();
        g.position.set(8.6, 0, -1.9);
        caps.add(g);
        capBlob(g, 0.48, 0, 2.86, -0.1);
        capBlob(g, 0.4, 0.55, 2.2, 0.2);
        capBlob(g, 0.38, -0.5, 2.22, 0.1);
    }
    capBlob(caps, 0.16, 5.4, 1.74, 7.2, 0.5);
    box(caps, 0.34, 0.06, 0.44, SNOW, 9.55, 0.88, 8.4);
    box(caps, 0.94, 0.05, 0.08, SNOW, 6.9, 1.15, 8.44);
    box(caps, 0.46, 0.05, 0.08, SNOW, 9.75, 1.12, 3.79);
    // お庭のすみっこの、雪山
    [[-6.0, 8.2, 0.7], [10.2, 8.2, 0.65], [10.3, -4.0, 0.6], [-1.8, 8.4, 0.45], [6.6, -4.1, 0.5]].forEach(([x, z, r]) => {
        const m = capBlob(caps, r, x, 0.02, z, 0.42);
        m.rotation.y = rand(0, 3);
    });
    caps.visible = false;

    const fall = snowfall(scene, W.renderer);

    // ── 雪だるま ──
    const smRoot = new THREE.Group();
    root.add(smRoot);
    const placed = SNOWMAN_SLOTS.map(() => null);
    const snowRects = [];
    // list：S().snowmen（スロットごとに { kind, day } か null）
    W.setSnowmen = (list) => {
        SNOWMAN_SLOTS.forEach((sl, i) => {
            const want = list?.[i] ?? null;
            const key = want ? want.kind : null;
            if ((placed[i]?.kind ?? null) === key) return;
            if (placed[i]) {
                smRoot.remove(placed[i].group);
                placed[i].group.traverse((o) => o.geometry?.dispose());
                nav.unblock(sl.x - 0.5, sl.z - 0.5, sl.x + 0.5, sl.z + 0.5);
                placed[i] = null;
            }
            if (!want) return;
            const sm = makeSnowman(want.kind);
            sm.group.position.set(sl.x, 0, sl.z);
            sm.group.userData.pick = 'snowman';
            sm.group.userData.slot = i;
            smRoot.add(sm.group);
            W.pickables.push(sm.group);
            nav.blockCircle(sl.x, sl.z, 0.36, 0.15);
            placed[i] = sm;
        });
        // ボールが雪だるまを通りぬけないように
        snowRects.length = 0;
        placed.forEach((p, i) => {
            if (!p) return;
            const sl = SNOWMAN_SLOTS[i];
            snowRects.push([sl.x - 0.34, sl.z - 0.34, sl.x + 0.34, sl.z + 0.34]);
        });
        W.ballObstacles = [...W.ballObstaclesBase, ...snowRects];
        // 消えた雪だるまのぶん、W.pickables から外す
        W.pickables = W.pickables.filter((o) => o.userData.pick !== 'snowman' || placed.some((p) => p?.group === o));
    };
    W.snowmanAt = (i) => placed[i];
    // 組み立て中の雪だるま（fuyu.js）
    W.snowmanRoot = smRoot;

    // ── こたつ（冬のあいだ、リビングのローテーブルがこたつになる）──
    const KX = -3.5, KZ = -1.5;
    const kot = new THREE.Group();
    kot.position.set(KX, y0, KZ);
    kot.userData.pick = 'kotatsu';
    root.add(kot);
    W.pickables.push(kot);
    box(kot, 1.5, 0.3, 1.1, 0xffc4de, 0, 0.02, 0);
    box(kot, 1.56, 0.04, 1.16, 0xcbb8f3, 0, 0.3, 0);
    // ふとんのもよう（ハートと水玉）
    [[-0.45, 0.556], [0.45, 0.556], [0, 0.556]].forEach(([x, z], i) => {
        const h = mesh(i === 2 ? heartGeo(0.16) : new THREE.CircleGeometry(0.06, 14), mat(i === 2 ? 0xff86c2 : 0xffffff), kot, x, 0.18, z, false);
        h.position.z = z;
    });
    [[0.756, 0], [-0.756, 0]].forEach(([x], i) => {
        const h = mesh(heartGeo(0.16), mat(0xff86c2), kot, x, 0.18, 0, false);
        h.rotation.y = i ? -Math.PI / 2 : Math.PI / 2;
    });
    box(kot, 1.22, 0.05, 0.86, 0xe8c39e, 0, 0.34, 0);
    // みかんのかご
    const basket = new THREE.Group();
    basket.position.set(0.15, 0.39, 0.05);
    kot.add(basket);
    cyl(basket, 0.16, 0.12, 0.06, 0xd9a86c, 0, 0, 0, 16);
    const mikanMat = mat(0xff9a2e);
    [[0, 0.09, 0], [0.08, 0.07, 0.05], [-0.08, 0.07, 0.04], [0.02, 0.07, -0.08], [0.02, 0.16, 0.01]].forEach(([x, y, z]) => {
        const m = ball(basket, 0.06, mikanMat, x, y, z);
        m.scale.y = 0.82;
    });
    cbox(basket, 0.05, 0.015, 0.03, 0x5fae6a, 0.03, 0.22, 0.01).rotation.y = 0.5;
    // むいたみかん（こたつで食べているとき）
    const peeled = new THREE.Group();
    peeled.position.set(-0.3, 0.37, 0.18);
    kot.add(peeled);
    const peel = ball(peeled, 0.07, 0xff9a2e, 0, 0.01, 0);
    peel.scale.set(1.3, 0.25, 1.3);
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const seg = ball(peeled, 0.025, 0xffc46b, Math.cos(a) * 0.035, 0.04, Math.sin(a) * 0.035);
        seg.scale.set(0.7, 1, 1.2);
        seg.rotation.y = -a;
    }
    peeled.visible = false;
    W.setPeeled = (on) => { peeled.visible = on; };
    kot.visible = false;
    W.kotatsu = kot;
    Object.assign(W.spots, {
        kotaS: spot(KX, -0.4, KX, y0, KZ + 0.64, Math.PI, 'sit'),
        kotaN: spot(KX + 0.2, -2.45, KX, y0, KZ - 0.64, 0, 'sit'),
        kotaW: spot(-4.75, KZ, KX - 0.82, y0, KZ, Math.PI / 2, 'sit'),
        kotaE: spot(-2.25, KZ, KX + 0.82, y0, KZ, -Math.PI / 2, 'sit'),
        // マロンは、こたつのそばでまるくなる
        kotaDog: spot(-2.55, -0.75, -2.55, y0, -0.75, -2.2, 'sleep'),
    });

    // ── お正月かざり（12月28日〜1月7日）──
    const deco = new THREE.Group();
    root.add(deco);
    kadomatsu(deco, 7.1, 9.25);
    kadomatsu(deco, 9.3, 9.25);
    nav.blockCircle(7.1, 9.25, 0.28, 0.12);
    nav.blockCircle(9.3, 9.25, 0.28, 0.12);
    shimekazari(deco, 8.2, 1.78, 8.88, 1.15);
    kagamimochi(deco, -5.66, y0 + 1.78, -2.2, 1.35);
    const doorDeco = new THREE.Group();
    W.wallDecor.front.add(doorDeco);
    shimekazari(doorDeco, 4.55, y0 + 1.98, 4.1, 0.8);
    deco.visible = doorDeco.visible = false;

    // ── 書き初め（左のかべ）──
    const kaki = new THREE.Group();
    kaki.position.set(-6 + 0.095, y0 + 1.3, 2.65);
    kaki.rotation.y = Math.PI / 2;
    kaki.userData.pick = 'kakizome';
    W.wallDecor.left.add(kaki);
    W.pickables.push(kaki);
    const paper = mesh(new THREE.PlaneGeometry(0.36, 0.9), new THREE.MeshLambertMaterial({ color: 0xffffff }), kaki, 0, 0, 0, false);
    cbox(kaki, 0.46, 0.024, 0.024, 0x8a5a3c, 0, 0.465, 0.012);
    cbox(kaki, 0.4, 0.02, 0.02, 0x8a5a3c, 0, -0.46, 0.012);
    kaki.visible = false;
    let kakiWord = '';
    W.setKakizome = (word) => {
        kaki.visible = !!word;
        if (!word || word === kakiWord) return;
        kakiWord = word;
        paper.material.map?.dispose();
        paper.material.map = kakizomeTexture(word);
        paper.material.needsUpdate = true;
    };
    W.textRedraw.push(() => {
        if (!kakiWord) return;
        const w = kakiWord;
        kakiWord = '';
        W.setKakizome(w);
    });
    W.kakizomePos = new THREE.Vector3(-5.9, y0 + 1.3, 2.65);
    W.spots.kakizome = spot(-5.25, 2.65, -5.3, y0, 2.65, -Math.PI / 2, 'reach');

    // ── きせつを見て、見た目をそろえる ──
    W.snowLevel = 0;
    let first = true, acc = 9;
    let winter = false, decoOn = false;
    function season() {
        const s = ctx.state;
        winter = isWinter();
        decoOn = isDecoDays();
        // 春になったら、雪だるまはとけてなくなる
        if (!winter && s.snowmen?.some(Boolean)) s.snowmen = [];
        W.setSnowmen(winter ? s.snowmen : []);
        deco.visible = doorDeco.visible = decoOn;
        const k = s.kakizome;
        W.setKakizome(k && k.year === newYear() && isJanuary() ? k.word : null);
    }
    W.updaters.push((dt) => {
        acc += dt;
        if (acc > 2) {
            acc = 0;
            season();
        }
        const target = winter ? 1 : 0;
        W.snowLevel = first ? target : damp(W.snowLevel, target, 0.5, dt);
        first = false;
        const lv = W.snowLevel;
        const env = W.env;
        env.snow = lv;
        env.snowing = isSnowing(ctx.state.day, ctx.state.min) ? 1 : 0;
        caps.visible = lv > 0.02;
        W.grass.forEach((g) => { g.visible = lv < 0.5; });
        const kotOn = lv > 0.5;
        kot.visible = kotOn;
        W.coffeeTable.visible = !kotOn;
        fall(dt, ctx.tReal, env.snowingNow * lv, env.day);
    });
}
