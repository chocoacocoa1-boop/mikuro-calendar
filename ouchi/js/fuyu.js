// 冬とお正月の暮らし：雪だるまをこしゃう・雪合戦・こたつでみかん・大みそかの年越し・初日の出・
// お正月のあいさつとおくりもの・書き初め。いつがその日かは season.js（まのの本物のカレンダー）で決める。
// 雪やこたつ・かざりの見た目は winter.js、セリフと台本は convos.js の FUYU
import * as THREE from 'three';
import { ctx } from './ctx.js';
import { goSpot, walkTo, waitMin, waitUntil, join, spotAt, faceYaw, indoors } from './agent.js';
import { addStat, log, tally, hour } from './state.js';
import { pick, rand, chance, fill, clamp } from './util.js';
import { converse, hold, react, free } from './chatter.js';
import { FUYU } from './convos.js';
import { DOG } from './lines.js';
import { makeSnowman, SNOWMAN_SLOTS, SNOWMAN } from './winter.js';
import { gather, castOf, avail, byOrder, names, alive } from './family.js';
import { fireworkShow } from './life.js';
import { mat, cbox } from './build.js';
import * as SE from './season.js';

const W = () => ctx.world;
const S = () => ctx.state;
const say = (a, lines, vars, sec) => a.say(fill(Array.isArray(lines) ? pick(lines) : lines, { dog: DOG.name, ...vars }), sec);

// 雪がつもっていて（冬）、雪あそびができる
export const snowy = () => SE.isWinter() && (W().snowLevel ?? 0) > 0.5;
const snowingNow = () => SE.isSnowing(S().day, S().min);

// ── 大みそか：今夜はまだ年越しがすんでいない（みんな帰らないし、子みくろんも夜ふかし）──
export const eveParty = () => SE.isNewYearsEve() && (S().toshi ?? 0) < SE.newYear();
// isNight() を、この夜だけおくらせる
export const stayUp = () => eveParty() && hour() >= 22.5;

// とちゅうで、ほかのこと（お出迎え・共鳴）にじゃまされない大きな行事
const BIG = new Set(['toshikoshi', 'akeome', 'hatsuhinode']);
export const big = (id) => BIG.has(id);

// 早送りでもゆっくり見られるように、実時間ですすめる（そのあいだは×1。おわったら元の速さへ）
function realClock() {
    const speed = S().speed;
    if (speed > 1) S().speed = 1;
    const t0 = ctx.tReal;
    return {
        until: function* (sec) { while (ctx.tReal - t0 < sec) yield; },
        restore() { if (speed > 1 && S().speed === 1) S().speed = speed; },
    };
}

// 行動しながら、毎フレームなにかする（gen は walkTo など）
function* withTick(gen, tick) {
    try {
        let r = gen.next();
        while (!r.done) {
            const dt = (yield) || 0;
            tick(dt);
            r = gen.next(dt);
        }
        return r.value;
    } finally {
        gen.return();
    }
}

// マロンにも来てもらう（起きていて、ほかのことをしていなければ）
function callDog(sp, meet, pose) {
    const d = ctx.dog;
    if (!d?.agent || !S().dog.met || d.D.busy || d.D.asleep) return null;
    d.call(sp, meet, pose);
    return d.agent;
}

// ════════════════ 雪だるま ════════════════
// スロットごとの、雪玉をころがす輪（柵や花壇にぶつからないところ）。
// head はあたまをころがす輪、dog はマロンが見ているところ、cheer は2人目の人の応援の場所
const ROLL = [
    { x: 8.3, z: 0.0, r: 0.7, head: { x: 9.5, z: -0.4, r: 0.5 }, dog: { x: 6.9, z: 1.45 }, cheer: { x: 8.0, z: 1.05 } },
    { x: 8.4, z: -3.2, r: 0.6, head: { x: 9.6, z: -3.5, r: 0.45 }, dog: { x: 7.6, z: -1.35 }, cheer: { x: 7.3, z: -3.6 } },
    { x: -4.6, z: 7.5, r: 0.7, head: { x: -3.1, z: 7.6, r: 0.5 }, dog: { x: -3.9, z: 4.8 }, cheer: { x: -6.0, z: 6.1 } },
];

function nextSlot() {
    const sm = S().snowmen;
    for (let i = 0; i < SNOWMAN_SLOTS.length; i++) if (!sm[i]) return i;
    let best = 0;
    sm.forEach((x, i) => { if (x.day < sm[best].day) best = i; });
    return best;
}

let snowGeo = null;
function snowBall() {
    snowGeo ||= new THREE.IcosahedronGeometry(1, 2);
    const m = new THREE.Mesh(snowGeo, mat(0xfbfcff, { flat: true }));
    m.castShadow = m.receiveShadow = true;
    m.scale.setScalar(0.08);
    return m;
}

const fwd = new THREE.Vector3();
const axis = new THREE.Vector3();
// a の足もとの前に雪玉をおいて、ころがす（うごいたぶん、まわる）
function pushBall(a, b, r) {
    fwd.set(Math.sin(a.yaw), 0, Math.cos(a.yaw));
    const nx = a.pos.x + fwd.x * (0.3 + r), nz = a.pos.z + fwd.z * (0.3 + r);
    const dx = nx - b.position.x, dz = nz - b.position.z, d = Math.hypot(dx, dz);
    if (d > 1e-4 && d < 1.2) {
        axis.set(dz, 0, -dx).normalize();
        b.rotateOnWorldAxis(axis, d / Math.max(r, 0.05));
    }
    b.position.set(nx, r * 0.92, nz);
    b.scale.setScalar(r);
}

// 輪をぐるっとまわりながら、雪玉を r0 から r1 まで大きくする
function* rollBall(a, b, ring, r0, r1, startAng) {
    let r = r0;
    const n = 6;
    const len = ring.r * Math.PI * 2 * (5 / 6);
    let walked = 0;
    let last = { x: a.pos.x, z: a.pos.z };
    let crunch = 0;
    b.visible = true;
    pushBall(a, b, r);
    for (let i = 1; i <= 5; i++) {
        const ang = startAng + (i / n) * Math.PI * 2;
        const p = ctx.nav.snap(ring.x + Math.sin(ang) * ring.r, ring.z + Math.cos(ang) * ring.r);
        yield* withTick(walkTo(a, p.x, p.z, { speed: 0.45 }), (dt) => {
            walked += Math.hypot(a.pos.x - last.x, a.pos.z - last.z);
            last = { x: a.pos.x, z: a.pos.z };
            r = r0 + (r1 - r0) * clamp(walked / len, 0, 1);
            pushBall(a, b, r);
            crunch += dt;
            if (crunch > 1.6) {
                crunch = 0;
                ctx.sound.crunch();
            }
        });
    }
    return r;
}

// 雪玉を、たてる場所までおしていく
function* pushTo(a, b, r, slot) {
    const out = new THREE.Vector2(a.pos.x - slot.x, a.pos.z - slot.z).normalize();
    const stand = ctx.nav.snap(slot.x + out.x * (0.3 + r + 0.05), slot.z + out.y * (0.3 + r + 0.05));
    yield* withTick(walkTo(a, stand.x, stand.z, { speed: 0.45 }), () => pushBall(a, b, r));
    a.faceTo(slot.x, slot.z);
    const from = b.position.clone();
    yield* waitMin(0.8, (dt, t) => {
        const k = Math.min(1, t / 0.8);
        b.position.set(from.x + (slot.x - from.x) * k, r * 0.92, from.z + (slot.z - from.z) * k);
    });
}

function* actSnowman(k) {
    const slot = nextSlot();
    const sl = SNOWMAN_SLOTS[slot];
    const ring = ROLL[slot];
    // いっしょにこしゃってくれる人（ひとりは、あたまをころがす）
    const helpers = byOrder(avail()).slice(0, 2);
    const kind = helpers.length >= 2 ? 'family' : helpers[0]?.def.id ?? 'km';
    k.label = '雪だるまをこしゃっている⛄';
    // かけかえるときは、古い雪だるまはここでおしまい
    if (S().snowmen[slot]) {
        S().snowmen[slot] = null;
        W().setSnowmen(S().snowmen);
    }
    const root = W().snowmanRoot;
    const baseBall = snowBall();
    const headBall = snowBall();
    baseBall.visible = headBall.visible = false;
    root.add(baseBall, headBall);
    let sm = null;
    const meet = { done: false };
    const busy = helpers.filter((v) => !v.busy);
    busy.forEach((v) => { v.busy = true; });
    let release = null;
    let headDone = false;
    const roller = helpers[0]?.agent ?? null;
    try {
        say(k, helpers.length ? fill(pick(FUYU.snowmanInvite), { name: names(helpers.map((v) => v.agent)) }) : FUYU.snowmanStart);
        // マロンは、そばで見ている
        const dogA = callDog(spotAt(ring.dog.x, ring.dog.z, faceYaw(ring.dog, sl), 'sit'), meet, 'sit');
        if (dogA) setTimeout(() => { if (!meet.done && free(dogA)) say(dogA, FUYU.dog.snow); }, 2500);
        // 2人目の人は、そばで応援
        if (helpers[1]) helpers[1].agent.setCo(join(helpers[1].agent, spotAt(ring.cheer.x, ring.cheer.z, faceYaw(ring.cheer, sl)), meet, 'stand'));
        // あたまは、いっしょにこしゃう人がころがす（ひとりのときは、子みくろんがあとで）
        if (roller) {
            const hr = ring.head;
            roller.setCo((function* () {
                try {
                    yield* walkTo(roller, hr.x, hr.z + hr.r);
                    yield* rollBall(roller, headBall, hr, 0.07, SNOWMAN.rHead, 0);
                    roller.pose = 'happy';
                    headDone = true;
                    yield* waitMin(1.5);
                    roller.pose = 'stand';
                    while (!meet.done) yield;
                } finally {
                    headDone = true;
                }
            })());
        }
        // ころがすところまで行って、ころころ
        const start = ctx.nav.snap(ring.x, ring.z + ring.r);
        yield* walkTo(k, start.x, start.z);
        let next = 3;
        const R = yield* withTick(rollBall(k, baseBall, ring, 0.1, SNOWMAN.rBase, 0), () => {
            if (ctx.tReal > next) {
                next = ctx.tReal + rand(6, 10);
                if (free(k)) say(k, FUYU.snowmanRoll);
            }
        });
        yield* pushTo(k, baseBall, R, sl);
        // あたま
        if (roller) {
            k.pose = 'look';
            yield* waitUntil(() => headDone || !roller.active, 20);
        } else {
            const hr = { x: ring.x, z: ring.z, r: 0.5 };
            const p = ctx.nav.snap(hr.x, hr.z + hr.r);
            yield* walkTo(k, p.x, p.z);
            yield* rollBall(k, headBall, hr, 0.07, SNOWMAN.rHead, 0);
        }
        // のせる人：あたまをころがした人（いなければ子みくろん）が、雪だるまの前へ
        const lifter = roller && headDone && roller.active ? roller : k;
        if (lifter === roller) lifter.setCo(join(lifter, spotFront(sl, 0.4, 0.62), meet, 'reach'));
        else yield* goSpot(k, spotFront(sl, 0.4, 0.62), 'reach');
        yield* waitUntil(() => lifter.atSpot || lifter === k, 10);
        // 本物の雪だるまにして、あたまを ぽんっ
        sm = makeSnowman(kind);
        sm.group.position.set(sl.x, 0, sl.z);
        [sm.face, sm.arms, sm.acc, sm.buttons].forEach((p) => { p.userData.show = p.visible; p.visible = false; });
        sm.head.visible = false;
        root.add(sm.group);
        baseBall.visible = false;
        say(lifter === k ? k : lifter, lifter === k ? FUYU.snowmanLift : 'よいしょっ…と！⛄');
        lifter.pose = 'reach';
        const hFrom = headBall.position.clone();
        const hTo = new THREE.Vector3(sl.x, SNOWMAN.yHead, sl.z);
        yield* waitMin(1.0, (dt, t) => {
            const e = Math.min(1, t / 1.0);
            headBall.position.lerpVectors(hFrom, hTo, e).setY(hFrom.y + (hTo.y - hFrom.y) * e + Math.sin(Math.PI * e) * 0.5);
        });
        headBall.visible = false;
        sm.head.visible = true;
        ctx.sound.snowball();
        ctx.fx.burst(hTo, ['❄️', '✨'], 4);
        if (lifter !== k) {
            lifter.pose = 'happy';
            yield* goSpot(k, spotFront(sl, 0.4, -0.62), 'reach');
        }
        // かざりつけ：お目め・おはな → おてて → マフラーとかざり
        release = hold([k, ...helpers.filter((v) => alive(v)).map((v) => v.agent)]);
        k.pose = 'reach';
        const steps = [sm.face, sm.arms, sm.acc, sm.buttons];
        for (let i = 0; i < steps.length; i++) {
            yield* waitMin(1.6);
            steps[i].visible = steps[i].userData.show;
            ctx.sound.pop();
            ctx.fx.burst(new THREE.Vector3(sl.x, 0.9, sl.z), i === 2 ? ['💖', '✨', '🎀'] : ['✨'], i === 2 ? 5 : 2);
            if (i === 0) say(k, FUYU.snowmanFace);
        }
        // できあがり
        S().snowmen[slot] = { kind, day: S().day };
        S().snowmanDay = S().day;
        root.remove(sm.group);
        sm = null;
        W().setSnowmen(S().snowmen);
        ctx.sound.sparkle();
        k.pose = 'happy';
        k.faceCamera();
        say(k, FUYU.snowmanDone);
        ctx.fx.burst(new THREE.Vector3(sl.x, 1.2, sl.z), ['⛄', '❄️', '💖', '✨'], 6);
        addStat('tanoshisa', 16);
        addStat('kirakira', 6);
        addStat('genki', -4);
        if (helpers.length) addStat('nakayoshi', 5);
        log(helpers.length ? `${names(helpers.map((v) => v.agent))}といっしょに雪だるまをこしゃった⛄` : '雪だるまをこしゃった⛄');
        yield* waitMin(3);
        const here = helpers.filter(alive);
        if (here.length >= 2) {
            yield* converse(FUYU.snowmanGroup, castOf(k, here.map((v) => v.agent)));
        } else if (here.length === 1) {
            yield* converse(FUYU.snowmanDuo[here[0].def.id], { k, v: here[0].agent });
        } else {
            react('snowman', {}, 0);
        }
        yield* waitMin(2);
    } finally {
        release?.();
        meet.done = true;
        busy.forEach((v) => { v.busy = false; });
        root.remove(baseBall, headBall);
        if (sm) root.remove(sm.group);
    }
}

// 雪だるまの前の立ち位置（ホームの視点から見て、雪だるまの右か左）
function spotFront(sl, d, side) {
    const yaw = 0.6;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const x = sl.x + fx * d + fz * side, z = sl.z + fz * d - fx * side;
    const p = ctx.nav.snap(x, z);
    return spotAt(p.x, p.z, faceYaw(p, sl), 'reach');
}

// ════════════════ 雪合戦 ════════════════
const G = 9;
function throwSnow(from, to, onHit) {
    const a = from.headPos().add(new THREE.Vector3(0, -0.15, 0));
    const hit = chance(0.68);
    const b = to.headPos().add(new THREE.Vector3(hit ? 0 : rand(-0.9, 0.9), hit ? -0.2 : -to.model.top + 0.1, hit ? 0 : rand(-0.6, 0.6)));
    const T = 0.7;
    const vel = b.clone().sub(a).divideScalar(T);
    vel.y += 0.5 * G * T;
    ctx.sound.pop();
    ctx.fx.spark(a, {
        glow: true, color: 0xffffff, size: 0.26, life: T, grav: G, vel,
        onEnd: (p) => {
            ctx.sound.snowball();
            ctx.fx.ring(new THREE.Vector3(p.x, 0.04, p.z), 0xe8f2ff, { s0: 0.1, s1: 0.7, life: 0.8 });
            ctx.fx.burst(p, hit ? ['❄️', '💥'] : ['❄️'], hit ? 3 : 2, { rise: 30 });
            onHit(hit);
        },
    });
}

function* actSnowball(k) {
    const vs = byOrder(avail()).slice(0, 3);
    if (!vs.length) return;
    const P = vs.length >= 2
        ? [{ x: 2.3, z: 7.5 }, { x: 5.2, z: 7.7 }, { x: 4.6, z: 6.0 }, { x: 2.8, z: 5.9 }]
        : [{ x: 2.3, z: 7.6 }, { x: 5.3, z: 7.8 }];
    const c = { x: P.reduce((t, p) => t + p.x, 0) / P.length, z: P.reduce((t, p) => t + p.z, 0) / P.length };
    const sp = P.map((p) => spotAt(p.x, p.z, faceYaw(p, c)));
    k.label = vs.length >= 2 ? 'みんなで雪合戦❄️' : `${vs[0].def.name}と雪合戦❄️`;
    say(k, FUYU.ballStart);
    yield* gather(k, sp[0], vs.map((v, i) => ({ v, spot: sp[i + 1], pose: 'stand' })), function* (a, more) {
        const players = [k, a, ...more];
        for (let i = 0; i < 8; i++) {
            const from = players[i % players.length];
            if (from !== k && !alive(from.visitor)) continue;
            const pool = players.filter((p) => p !== from && (p === k || alive(p.visitor)));
            if (!pool.length) break;
            const to = pick(pool);
            from.faceTo(to.pos.x, to.pos.z);
            to.faceTo(from.pos.x, from.pos.z);
            // 雪をすくって、まるめて…
            from.pose = 'sit';
            ctx.sound.crunch();
            yield* waitMin(0.7);
            from.pose = 'happy';
            say(from, from === k ? FUYU.throwK : FUYU.throw[from.visitor.def.id], null, 1.4);
            throwSnow(from, to, (hit) => {
                if (!to.active) return;
                if (hit) {
                    to.petT = 1;
                    to.pose = 'happy';
                    say(to, to === k ? FUYU.hit.k : FUYU.hit[to.visitor.def.id], null, 1.8);
                } else {
                    say(to, FUYU.miss, null, 1.5);
                }
            });
            yield* waitMin(1.4);
            from.pose = 'stand';
            to.pose = 'stand';
            addStat('tanoshisa', 3);
        }
        k.pose = 'happy';
        k.say('雪合戦、たのしかったっちゃ〜！❄️');
        const last = pick(players.filter((p) => p !== k && alive(p.visitor)));
        if (last) {
            yield* waitMin(2.5);
            last.say(FUYU.ballEnd[last.visitor.def.id]);
        }
        addStat('genki', -5);
        addStat('nakayoshi', 4);
        tally(players.length > 2 ? 'みんなで雪合戦をした❄️' : `${a.visitor.def.name}と雪合戦をした❄️`);
        yield* waitMin(3);
    });
}

// ════════════════ こたつでみかん ════════════════
function* actKotatsu(k) {
    const sp = W().spots;
    const vs = byOrder(avail()).slice(0, 3);
    const seats = ['kotaN', 'kotaW', 'kotaE'];
    k.label = vs.length ? 'みんなでこたつでみかん🍊' : 'こたつでみかんを食べている🍊';
    say(k, FUYU.kotatsuStart);
    const meet = { done: false };
    callDog(sp.kotaDog, meet, 'sleep');
    const body = function* (a, more = []) {
        const crew = a ? [a, ...more] : [];
        W().setPeeled(true);
        k.pose = 'eat';
        if (crew.length >= 2) yield* converse(FUYU.kotatsuGroup, castOf(k, crew));
        else if (crew.length === 1) yield* converse(FUYU.kotatsuDuo[a.visitor.def.id], { k, v: a });
        else react('kotatsu', {}, 0);
        let mt = 0, mur = rand(5, 9);
        yield* waitMin(rand(18, 26), (dt, t) => {
            mt += dt;
            if (mt > 4) {
                mt = 0;
                ctx.sound.munch();
                ctx.fx.emoji(k.headPos(), pick(['🍊', '😋', '💕']), { rise: 34 });
            }
            if (t > mur) {
                mur = t + rand(9, 15);
                if (free(k)) say(k, FUYU.kotatsu);
                k.pose = chance(0.5) ? 'sit' : 'eat';
            }
            addStat('genki', dt * 0.12);
            addStat('tanoshisa', dt * 0.2);
        });
        addStat('onaka', 8);
        if (crew.length) addStat('nakayoshi', 3 + crew.length);
        k.pose = 'happy';
        say(k, FUYU.kotatsuDone);
        tally(crew.length ? `${names(crew)}とこたつでみかんを食べた🍊` : 'こたつでみかんを食べた🍊');
        yield* waitMin(2);
    };
    try {
        if (!vs.length) {
            yield* goSpot(k, sp.kotaS, 'sit');
            yield* body(null);
        } else {
            yield* gather(k, sp.kotaS, vs.map((v, i) => ({ v, spot: sp[seats[i]], pose: v.def.id === 'mikanyan' ? 'sleep' : 'sit' })), body, false);
        }
    } finally {
        W().setPeeled(false);
        meet.done = true;
    }
}

// ════════════════ 大みそか：みんなで年越し ════════════════
function midnightCrossed() {
    let prev = S().min;
    return () => {
        const m = S().min;
        const crossed = m < prev;
        prev = m;
        return crossed;
    };
}

// カウントダウンから、あけましておめでとう、花火まで（実時間で）。cast は いっしょにいる人。
// opts.until があれば、それが true になる（0時になる）のを待ってから「あけましておめでとう」。
// opts.noCount のときは、カウントダウンなし（もう年があけていたとき）
function* happyNewYear(k, crew, dogA, year, opts = {}) {
    const base = ctx.tReal;
    const wait = function* (sec) { while (ctx.tReal - base < sec) yield; };
    ctx.cam?.focus(k.pos.x, k.pos.z, 24, 1.6);
    if (!opts.noCount) {
        if (!k.sleeping) say(k, FUYU.toshiCount, null, 2.4);
        yield* wait(1.4);
        for (const n of [3, 2, 1]) {
            ctx.fx.banner(`${year}年まで`, `${n}…`, 1.1);
            ctx.sound.pop();
            yield* wait(2.4 + (3 - n));
        }
        if (opts.until) while (!opts.until()) yield;
    }
    ctx.sound.joya();
    ctx.sound.fanfare();
    ctx.fx.banner(`🎍 ${year}年 🎍`, 'あけましておめでとう！', 5);
    const heart = 0.6 + fireworkShow(9);
    if (!k.sleeping) {
        k.pose = 'dance';
        say(k, FUYU.akeomeK, null, 4.5);
        ctx.fx.burst(k.headPos(), ['🎍', '🎉', '💖', '✨'], 7);
    } else {
        say(k, FUYU.realSleep, null, 3.5);
    }
    crew.forEach((a, i) => {
        a.pose = 'happy';
        setTimeout(() => { if (a.active && alive(a.visitor)) a.say(FUYU.akeome[a.visitor.def.id], 4.2); }, 1800 + i * 1500);
    });
    if (dogA) setTimeout(() => { if (dogA.active) dogA.say(FUYU.akeome.dog, 3.5); dogA.pose = 'happy'; }, 1200 + crew.length * 1500);
    yield* wait(heart + 1.6);
    S().toshi = year;
    for (const key of ['tanoshisa', 'kirakira', 'nakayoshi']) addStat(key, 15);
    const with_ = crew.length ? names(crew) : dogA ? DOG.name : 'まの';
    log(`${year}年になった！🎍 ${with_}といっしょに年越しした`);
    if (!k.sleeping) {
        k.faceCamera();
        k.pose = 'happy';
        say(k, FUYU.toshiThanks, null, 5);
        yield* wait(heart + 6.5);
    }
    crew.forEach((a) => { a.pose = 'stand'; });
}

function* actToshikoshi(k) {
    const year = SE.newYear();
    const vs = byOrder(avail()).slice(0, 4);
    const C = { x: 3.4, z: 6.5 };
    const yaw = 0.6;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const at = (d) => {
        const p = ctx.nav.snap(C.x + rx * d, C.z + rz * d);
        return spotAt(p.x, p.z, yaw);
    };
    const OFF = [-1.05, 1.05, -2.1, 2.1];
    k.label = 'みんなで年越し🎍';
    say(k, FUYU.toshiStart);
    const meet = { done: false };
    const dogA = callDog(at(0.55), meet, 'sit');
    const crossed = midnightCrossed();
    let clock = null;
    let release = null;
    const body = function* (a, more = []) {
        const crew = a ? [a, ...more] : [];
        release = hold([k, ...crew, ...(dogA ? [dogA] : [])]);
        k.pose = 'stand';
        k.faceCamera();
        if (!crew.length) say(k, FUYU.toshiAlone);
        // 除夜の鐘を聴きながら、0時の すこし前まで待つ（カウントダウンが 0時 にちょうど終わるように）
        let bell = 0, talked = false, gone = false;
        const talk = converse(FUYU.toshiWait, { k, ...castOf(k, crew), dog: dogA });
        while (!gone) {
            const dt = (yield) || 0;
            if (crossed() || S().min >= 23 * 60 + 48) gone = true;
            bell -= dt;
            if (bell <= 0) {
                bell = 7;
                ctx.sound.joya();
                ctx.fx.emoji(new THREE.Vector3(C.x - 3, 3.2, C.z - 6), '🔔', { rise: 20, life: 2.2, size: 22 });
            }
            if (!talked && talk.next(dt).done) talked = true;
        }
        if (!talked) talk.return();
        clock = realClock();
        yield* happyNewYear(k, crew, dogA, year, { until: () => S().min < 12 * 60 });
    };
    try {
        if (!vs.length) {
            yield* goSpot(k, at(0));
            yield* body(null);
        } else {
            yield* gather(k, at(0), vs.map((v, i) => ({ v, spot: at(OFF[i]), pose: 'stand' })), body, false);
        }
        if (S().toshi >= year) {
            say(k, FUYU.toshiBed);
            yield* waitMin(2);
        }
    } finally {
        release?.();
        clock?.restore();
        meet.done = true;
        ctx.cam?.release();
    }
}

// 本物の時計で年があけるとき（おうちのなかで、まだ年越しをしていなかったら）。
// early：0時の すこし前からカウントダウン。そうでなければ、もう年があけたあと
const isNewYearDay = () => { const d = SE.now(); return d.getMonth() === 0 && d.getDate() === 1; };
function* actAkeome(k, arg = {}) {
    const early = !!arg.early;
    const year = early ? SE.newYear() : SE.thisYear();
    k.label = 'あけましておめでとう🎍';
    const crew = byOrder(avail()).map((v) => v.agent);
    const release = hold([k, ...crew]);
    const clock = realClock();
    const day = W().env.day > 0.5;
    if (day) W().env.dusk = 1;
    try {
        if (!k.onSpot && !k.moving) k.faceCamera();
        say(k, early ? FUYU.realSoon : FUYU.realEve, null, 4);
        yield* clock.until(day ? 2.4 : 1.2);
        yield* happyNewYear(k, crew, null, year, early ? { until: isNewYearDay } : { noCount: true });
    } finally {
        release();
        clock.restore();
        W().env.dusk = 0;
        ctx.cam?.release();
        S().toshi = Math.max(S().toshi ?? 0, year);
    }
}

// 本物の時計：年があける瞬間と、大みそかの夜の除夜の鐘
let lastKey = '';
let realAcc = 0;
let bellAt = 0;
function watchRealClock(dt) {
    realAcc += dt;
    if (realAcc < 1) return;
    realAcc = 0;
    const d = SE.now();
    const key = SE.dateKey(d);
    if (lastKey && key !== lastKey && d.getMonth() === 0 && d.getDate() === 1 && ctx.km.actId !== 'akeome') realNewYear(d.getFullYear(), false);
    lastKey = key;
    // 0時の すこし前から、いっしょにカウントダウン
    if (SE.isNewYearsEve(d) && d.getHours() === 23 && d.getMinutes() === 59 && d.getSeconds() >= 51 && ctx.km.actId !== 'akeome') realNewYear(d.getFullYear() + 1, true);
    // 大みそかの 23:30 から、遠くのお寺の鐘がときどき聞こえる
    const k = ctx.km;
    if (SE.isNewYearsEve(d) && d.getHours() === 23 && d.getMinutes() >= 30 && ctx.tReal > bellAt && k.actId !== 'toshikoshi') {
        bellAt = ctx.tReal + 40;
        ctx.sound.joya();
        if (!k.sleeping && free(k) && chance(0.4)) k.say('ごーん…って、除夜の鐘が聞こえるっちゃ〜🔔');
    }
}

let earlyYear = 0;
function realNewYear(year, early) {
    const k = ctx.km;
    if (early) {
        // カウントダウンのおさそいは1回だけ。おうちで年越しがすんでいたら、0時になってから
        if (earlyYear === year || (S().toshi ?? 0) >= year) return;
        earlyYear = year;
    }
    if ((S().toshi ?? 0) < year) {
        if (!k.deepSleep && k.actId !== 'toshikoshi' && ctx.life.canInterrupt(k)) {
            ctx.life.startAct(k, 'akeome', { early });
            return;
        }
        // カウントダウンにまにあわないときは、0時になってから
        if (early || k.actId === 'toshikoshi') return;
        // ぐっすり寝ているときは、そっと
        S().toshi = year;
        ctx.fx.banner(`🎍 ${year}年 🎍`, 'あけましておめでとう、まの！', 6);
        ctx.sound.joya();
        say(k, FUYU.realSleep, null, 3.5);
        log(`${year}年になった🎍 子みくろんは、夢のなかで年越し`);
        return;
    }
    // おうちではもう年越しをすませていたけど、まのの時計でも、いま年があけた
    ctx.fx.banner('🎍 ほんとうの年越し 🎍', 'あけましておめでとう、まの。ことしもよろしくね💖', 7);
    ctx.sound.joya();
    const v = ctx.cam.view();
    ctx.fx.firework(new THREE.Vector3(v.target.x, 0.2, v.target.z), new THREE.Vector3(v.target.x, v.target.y + 0.22 * v.h / Math.max(0.35, Math.sin(v.polar)), v.target.z), {
        rise: 0.85, right: v.right, radius: clamp(Math.min(v.w, v.h) * 0.22, 0.8, 2.6), colors: [0xff4f9f, 0xff86c2], shape: 'heart',
    });
    ctx.sound.firework(0, 0.85);
    if (k.sleeping) say(k, FUYU.realSleep, null, 3.5);
    else say(k, FUYU.realEve, null, 4.5);
    log('まのの時計でも、年があけた🎍');
}

// ════════════════ 初日の出 ════════════════
export const hatsuhiDue = () => SE.isSanganichi() && (S().hatsuhi ?? 0) < SE.thisYear() && hour() >= 6.5 && hour() < 9.5;

function* actHatsuhinode(k) {
    const year = SE.thisYear();
    const vs = byOrder(avail()).slice(0, 3);
    // 前庭のまんなかで、東（右の木のほう）を向いて、地平線からのぼるおひさまを見る
    const out = new THREE.Vector3(1, 0, -0.22).normalize();
    const yaw = Math.atan2(out.x, out.z);
    const C = { x: 3.5, z: 6.6 };
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const at = (d) => {
        const p = ctx.nav.snap(C.x + rx * d, C.z + rz * d);
        return spotAt(p.x, p.z, yaw);
    };
    const OFF = [-1.0, 1.0, -2.0];
    k.label = '初日の出を見ている🌅';
    say(k, FUYU.hatsuhiGo);
    const meet = { done: false };
    const dogA = callDog(at(0.55), meet, 'sit');
    let clock = null, release = null;
    const env = W().env;
    const body = function* (a, more = []) {
        const crew = a ? [a, ...more] : [];
        release = hold([k, ...crew, ...(dogA ? [dogA] : [])]);
        clock = realClock();
        const t0 = ctx.tReal;
        // みんなのうしろから、空が見えるくらい低いところで見る
        ctx.cam?.focus(C.x + out.x * 1.5, C.z + out.z * 1.5, 14, 1.6, { polar: 1.52, azim: Math.atan2(-out.x, -out.z) });
        // 空があかね色になって、地平線から、おひさまがのぼる
        env.sunrise = 1;
        const sunBase = new THREE.Vector3(C.x, 0, C.z).addScaledVector(out, 62);
        const rise = () => {
            const e = clamp((ctx.tReal - t0 - 1.2) / 12, 0, 1);
            env.sunPos.copy(sunBase).setY(-5 + 17 * (1 - (1 - e) * (1 - e)));
            env.sunSize = 14;
        };
        rise();
        const tick = function* (sec) { while (ctx.tReal - t0 < sec) { rise(); yield; } };
        yield* tick(3);
        k.pose = 'look';
        say(k, FUYU.hatsuhi, null, 3.4);
        yield* tick(6.5);
        crew.forEach((x, i) => setTimeout(() => { if (x.active && alive(x.visitor)) x.say(FUYU.hatsuhiGuest[x.visitor.def.id], 3.6); }, i * 1700));
        if (dogA) setTimeout(() => { if (dogA.active) dogA.say(FUYU.hatsuhiGuest.dog, 3); }, crew.length * 1700 + 600);
        yield* tick(6.5 + crew.length * 1.7);
        say(k, FUYU.hatsuhiWish, null, 5.5);
        ctx.fx.burst(k.headPos(), ['🌅', '✨', '💖'], 5);
        yield* tick(12 + crew.length * 1.7);
        k.faceCamera();
        k.pose = 'happy';
        say(k, FUYU.hatsuhiMano, null, 4.5);
        S().hatsuhi = year;
        for (const key of ['kirakira', 'tanoshisa']) addStat(key, 12);
        log(crew.length ? `${names(crew)}と初日の出を見た🌅 ことしもよろしくおねがいします` : '初日の出を見た🌅 ことしもよろしくおねがいします');
        yield* tick(17 + crew.length * 1.7);
    };
    try {
        if (!vs.length) {
            yield* goSpot(k, at(0));
            yield* body(null);
        } else {
            yield* gather(k, at(0), vs.map((v, i) => ({ v, spot: at(OFF[i]), pose: 'stand' })), body, false);
        }
    } finally {
        release?.();
        clock?.restore();
        env.sunrise = 0;
        meet.done = true;
        ctx.cam?.release();
    }
}

// ════════════════ 書き初め ════════════════
export const kakizomeDue = () => SE.isKakizomeDays() && S().kakizome?.year !== SE.newYear() && hour() >= 9 && hour() < 17;

let paperProp = null;
function paper() {
    if (!paperProp) {
        paperProp = new THREE.Group();
        cbox(paperProp, 0.16, 0.006, 0.3, 0xffffff, -0.18, -0.06, 0.05);
        const brush = cbox(paperProp, 0.02, 0.02, 0.18, 0xc98a5a, 0, 0, 0);
        brush.rotation.x = -0.5;
        cbox(paperProp, 0.026, 0.026, 0.04, 0x2a2233, 0, -0.04, 0.08);
    }
    return paperProp;
}

function* actKakizome(k) {
    const year = SE.newYear();
    const sp = W().spots;
    const word = pick(FUYU.kakizomeWords);
    k.label = '書き初めをしている🖌️';
    say(k, FUYU.kakizomeGo);
    yield* goSpot(k, W().kotatsu?.visible ? sp.kotaS : sp.desk, 'draw');
    k.model.hold(paper(), new THREE.Vector3(-0.02, 0.06, 0.2));
    try {
        k.pose = 'draw';
        yield* waitMin(3);
        say(k, FUYU.kakizomeMid);
        yield* waitMin(6, (dt, t) => { if (t > 2 && t - dt <= 2) ctx.fx.emoji(k.headPos(), '🖌️', { rise: 30 }); });
    } finally {
        k.model.hold(null);
    }
    yield* goSpot(k, sp.kakizome, 'reach');
    yield* waitMin(1.5);
    S().kakizome = { year, word };
    W().setKakizome(word);
    ctx.sound.sparkle();
    ctx.fx.burst(W().kakizomePos, ['🖌️', '✨', '🎍'], 5);
    k.faceCamera();
    k.pose = 'happy';
    say(k, FUYU.kakizomeDone, { word });
    react('kakizome', {}, 0);
    addStat('kirakira', 10);
    addStat('tanoshisa', 8);
    log(`書き初めをした🖌️「${word}」`);
    yield* waitMin(3);
}

export const ACTS = {
    snowman: actSnowman,
    snowball: actSnowball,
    kotatsu: actKotatsu,
    toshikoshi: actToshikoshi,
    akeome: actAkeome,
    hatsuhinode: actHatsuhinode,
    kakizome: actKakizome,
};

// 子みくろんがすることの候補（life.js の chooseActivity から）
export function candidates() {
    const out = [];
    const s = S(), h = hour();
    if (eveParty() && h >= 23) out.push(['toshikoshi', 2000]);
    if (hatsuhiDue()) out.push(['hatsuhinode', 850]);
    if (kakizomeDue()) out.push(['kakizome', 300]);
    if (!snowy()) return out;
    const guests = avail().length;
    const day = h >= 8 && h < 16.5;
    if (day) out.push(['snowman', s.snowmanDay !== s.day ? 170 + guests * 20 : 25]);
    if (day && guests) out.push(['snowball', 140]);
    out.push(['kotatsu', 70 + (h >= 15 || h < 9 ? 60 : 0) + (snowingNow() ? 30 : 0) + guests * 15]);
    return out;
}

// ── お正月のあいさつ（松の内、その年はじめて来てくれたとき）──
function nyBook() {
    const y = SE.thisYear();
    if (S().nyGreet?.year !== y) S().nyGreet = { year: y, ids: [] };
    return S().nyGreet;
}
// 来たときに言うこと（その年はじめてなら、あけましておめでとう）
export function arriveLine(v) {
    if (!SE.isMatsunouchi() || nyBook().ids.includes(v.def.id)) return null;
    v.ny = true;
    return FUYU.nyArrive[v.def.id] ?? null;
}

// お出迎えで：あけましておめでとうと、おくりもの
export function* nyGreet(k, v) {
    const a = v.agent;
    const gift = FUYU.nyGift[v.def.id];
    k.pose = 'happy';
    say(k, FUYU.nyGreetK, { name: v.def.name });
    ctx.fx.burst(k.headPos(), ['🎍', '✨', v.def.emoji], 5);
    ctx.sound.pet();
    yield* waitMin(3);
    if (gift && alive(v)) {
        a.pose = 'happy';
        a.say(gift.say);
        ctx.fx.burst(a.headPos(), [gift.emoji, '✨'], 4);
        ctx.sound.sparkle();
        yield* waitMin(3.2);
        k.pose = 'happy';
        k.petT = 1;
        say(k, gift.thanks);
        log(gift.log);
        yield* waitMin(2.5);
    }
    nyBook().ids.push(v.def.id);
    v.ny = false;
}

// ── ごはん：大みそかの夜は年越しそば、三が日の朝はお雑煮、松の内はお餅も ──
export function dish(h) {
    if (SE.isNewYearsEve() && h >= 16) return 'soba';
    if (SE.isSanganichi() && h < 10 && chance(0.7)) return 'zoni';
    if (SE.isMatsunouchi() && chance(0.3)) return 'mochi';
    return null;
}

// ── セリフ：ひとりごと・お客さん・マロン・窓・おさんぽ・温泉・ねごと ──
// add(重み, セリフの配列) で、ひとりごとの候補に足す（chatter.js の monologue から）
export function mono(add) {
    const s = S();
    if (SE.isNewYearsEve()) add(2, FUYU.mono.eve);
    if (SE.isMatsunouchi()) add(1.8, FUYU.mono.shogatsu);
    if (!snowy()) return;
    const night = W().env.night > 0.5;
    add(1.3, night ? FUYU.mono.night : FUYU.mono.day);
    if (snowingNow()) add(1.6, FUYU.mono.snowing);
    const n = s.snowmen.filter(Boolean).length;
    if (n) add(0.6, FUYU.mono.snowman.map((t) => fill(t, { n: n + 1 })));
}
export const guestLine = (v) => (snowy() && chance(0.35) ? pick(FUYU.guest[v.def.id] ?? []) : null);
export function dogLines(a) {
    if (!snowy()) return null;
    const k = W().spots.kotaDog;
    if (Math.hypot(a.pos.x - k.pos.x, a.pos.z - k.pos.z) < 1.5) return FUYU.dog.kotatsu;
    if (!indoors(a.pos.x, a.pos.z) && chance(0.6)) return FUYU.dog.snow;
    return null;
}
export const sleepLine = () => (snowy() && chance(0.35) ? pick(FUYU.sleep) : null);
export function windowLines() {
    if (!snowy() || W().env.night > 0.5) return null;
    return snowingNow() ? FUYU.window : FUYU.windowClear;
}
export const strollLines = () => (snowy() ? FUYU.stroll : null);
export const bathLines = () => (snowy() ? FUYU.bath : null);
export const skyLine = () => (snowy() && snowingNow() ? '雪がしんしんふってるべ〜❄️ まっしろだっちゃ〜' : null);

// ── タップ ──
export function tapSnowman(slot) {
    const sm = S().snowmen[slot];
    return FUYU.snowmanTap[sm?.kind] ?? FUYU.snowmanTap.km;
}
export const tapKakizome = () => fill(FUYU.kakizomeTap, { word: S().kakizome?.word ?? '' });

// ── まのが話しかけたとき（雪・雪だるま・こたつ・お正月）。返事のセリフか null ──
export function hear(t) {
    const k = ctx.km;
    const queue = (id) => {
        if (k.actId === id) return;
        if (ctx.life.canInterrupt(k) && S().speed) ctx.life.startAct(k, id);
        else k.queued = id;
    };
    if (/あけおめ|あけまして|明けまして/.test(t)) {
        if (SE.isMatsunouchi()) return 'あけましておめでとうだっちゃ〜！ことしも、よろしくおねがいします🎍💖';
        return 'あけおめ？…まだお正月じゃないべ〜😂 でも、気持ちはうれしいっちゃ〜💖';
    }
    if (/年越し|大みそか|大晦日|おおみそか/.test(t)) {
        if (SE.isNewYearsEve()) return eveParty() ? '今夜は、みんなで年越しするっちゃ〜🎍 夜ふかし、たのしみだべ〜🌙' : 'ことしの年越し、たのしかったっちゃ〜🎍';
        return '大みそかの夜は、年越しそば食べて、みんなで年越しするんだべ〜🍜🎍';
    }
    if (/雪だるま|ゆきだるま/.test(t)) {
        if (!snowy()) return '雪がつもったら、いっしょに雪だるまこしゃうべ〜⛄';
        if (hour() < 7 || hour() >= 18) return '雪だるまは、明るいうちにこしゃうべ〜☀️⛄';
        queue('snowman');
        return 'んだ、雪だるまこしゃうべ〜！⛄ 見ててけろ〜';
    }
    if (/雪合戦|ゆきがっせん/.test(t)) {
        if (!snowy()) return '雪がつもったら、雪合戦するべ〜❄️';
        if (!avail().length) return '雪合戦は、だれか来てくれたらするべ〜❄️「ソルフェジオファミリー」から呼んでけろ〜';
        queue('snowball');
        return '雪合戦だっちゃ〜！まけないべ〜❄️';
    }
    if (/こたつ|コタツ|炬燵|みかん|蜜柑/.test(t)) {
        if (!snowy()) return 'こたつは、冬になったら出すっちゃ〜🍊';
        queue('kotatsu');
        return 'こたつでみかん、さいこうだべ〜🍊';
    }
    if (/雪|ゆき/.test(t)) {
        if (!snowy()) return '山形の冬は、雪がよっぱら（どっさり）降るんだべ〜❄️ 冬になったら見てけろ〜';
        return snowingNow() ? '雪、しんしんふってるっちゃ〜❄️ まの、見えてる〜？' : 'お庭、まっしろだべ〜⛄ 雪だるま、こしゃう〜？';
    }
    return null;
}

// 毎フレーム（main.js から）
export function update(dt) {
    watchRealClock(dt);
}
