// 効果音はぜんぶ Web Audio で合成（音源ファイルなし）
let ac = null;
let master = null;
let noiseBuf = null;
let enabled = true;
const VOLUME = 0.55;
const lastPlayed = new Map();
const STAR_NOTES = [963, 963 * 1.25, 963 * 1.5, 963 * 2, 963 * 2.5];

function unlock() {
    if (ac) {
        // iPhone はアプリを裏にまわすと 'interrupted' になって、そのままだと鳴らなくなる
        if (ac.state !== 'running') ac.resume().catch(() => {});
        return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = enabled ? VOLUME : 0;
    master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

const ready = () => ac && ac.state === 'running' && enabled;

// 早送り中に同じ音が連打されないように、実時間で間引く
function throttled(key, sec) {
    const now = performance.now() / 1000;
    if (now - (lastPlayed.get(key) ?? -99) < sec) return true;
    lastPlayed.set(key, now);
    return false;
}

function osc(freq, { start = 0, dur = 0.2, type = 'sine', vol = 0.15, attack = 0.008, slide = 0 } = {}) {
    if (!ready()) return;
    const t0 = ac.currentTime + start;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
}

function bell(freq, { start = 0, dur = 1.6, vol = 0.12 } = {}) {
    osc(freq, { start, dur, vol, attack: 0.005 });
    osc(freq * 2, { start, dur: dur * 0.6, vol: vol * 0.25, attack: 0.005 });
    osc(freq * 3.01, { start, dur: dur * 0.35, vol: vol * 0.1, attack: 0.005 });
}

function noise({ start = 0, dur = 0.2, vol = 0.1, type = 'lowpass', freq = 1000 } = {}) {
    if (!ready()) return;
    const t0 = ac.currentTime + start;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.05);
}

function infinity(start = 0) {
    [1056, 1320, 1584, 1980, 2112, 1980, 1584, 1320].forEach((f, i) =>
        osc(f, { start: start + i * 0.07, dur: 0.35, vol: 0.045 }));
}

export const sound = {
    unlock,
    get enabled() { return enabled; },
    setEnabled(v) {
        enabled = v;
        if (master) master.gain.value = v ? VOLUME : 0;
    },
    pop() { osc(880, { dur: 0.08, vol: 0.09, slide: 1.4 }); },
    pet() {
        if (throttled('pet', 0.15)) return;
        osc(1046.5, { dur: 0.1, vol: 0.09 });
        osc(1568, { start: 0.08, dur: 0.18, vol: 0.08 });
    },
    // 音叉：たたいた瞬間だけ高い「ちーん」、あとは澄んだ音が長く残る。♾️Hzは、くるくるの音
    fork(freq) {
        if (throttled(`fork${freq}`, 0.8)) return;
        if (!freq) {
            infinity();
            osc(1056, { start: 0.5, dur: 2.6, vol: 0.035, attack: 0.05 });
            return;
        }
        osc(freq, { dur: 4.2, vol: 0.11, attack: 0.006 });
        osc(freq * 2, { dur: 1.2, vol: 0.016, attack: 0.004 });
        osc(freq * 6.27, { dur: 0.12, vol: 0.02, attack: 0.002 });
    },
    // クロミちゃんの星くず（963Hzの和音から、ひとつぶずつ）
    twinkle() {
        if (throttled('twinkle', 0.16)) return;
        const f = STAR_NOTES[Math.floor(Math.random() * 4)];
        osc(f, { dur: 0.5, vol: 0.032, attack: 0.004 });
        osc(f * 2, { dur: 0.2, vol: 0.01, attack: 0.004 });
    },
    meteor() {
        if (throttled('meteor', 0.8)) return;
        osc(2600, { dur: 0.9, vol: 0.035, slide: 0.35 });
        noise({ dur: 0.7, vol: 0.022, type: 'highpass', freq: 3000 });
        [STAR_NOTES[3], STAR_NOTES[2], STAR_NOTES[0]].forEach((f, i) => bell(f, { start: 0.35 + i * 0.09, dur: 0.9, vol: 0.03 }));
    },
    starfall() {
        STAR_NOTES.forEach((f, i) => bell(f, { start: i * 0.09, dur: 1.6, vol: 0.045 }));
        bell(396, { start: 0.5, dur: 3, vol: 0.05 });
    },
    freq(f) {
        if (!f) { infinity(); return; }
        bell(f, { dur: 2.2, vol: 0.09 });
    },
    infinity,
    commit() { [784, 988, 1175, 1568].forEach((f, i) => osc(f, { start: i * 0.08, dur: 0.18, vol: 0.07, type: 'triangle' })); },
    // ファンファーレ（ぱっぱかぱーん、ぱ・ぱーん…じゃーん！）
    fanfare() {
        const brass = (f, start, dur, vol = 0.06) => {
            osc(f, { start, dur, vol, type: 'triangle', attack: 0.012 });
            osc(f, { start, dur: dur * 0.9, vol: vol * 0.3, type: 'sawtooth', attack: 0.012 });
        };
        [[392, 0, 0.16], [523.25, 0.15, 0.16], [659.25, 0.3, 0.16], [783.99, 0.45, 0.45], [659.25, 0.9, 0.16], [783.99, 1.05, 0.35]]
            .forEach(([f, start, dur]) => brass(f, start, dur));
        [523.25, 659.25, 783.99, 1046.5].forEach((f) => brass(f, 1.4, 1.7, 0.05));
        [1568, 2093, 2637, 3136].forEach((f, i) => osc(f, { start: 1.5 + i * 0.07, dur: 0.5, vol: 0.03 }));
    },
    // 花火：ひゅ〜…どーん、ぱらぱら（マロンがこわがらないように、どーんはやさしめ）
    firework(start = 0, rise = 0.85) {
        osc(650, { start, dur: rise, vol: 0.018, slide: 2.3 });
        noise({ start: start + rise, dur: 0.55, vol: 0.085, freq: 380 });
        osc(95, { start: start + rise, dur: 0.4, vol: 0.09, slide: 0.5 });
        for (let i = 0; i < 6; i++) noise({ start: start + rise + 0.2 + Math.random() * 0.8, dur: 0.05, vol: 0.022, type: 'highpass', freq: 3600 });
    },
    // 除夜の鐘：遠くのお寺から「ごーん…」（低い音と、うなり）
    joya() {
        if (throttled('joya', 2)) return;
        osc(98, { dur: 6, vol: 0.12, attack: 0.02 });
        osc(99.6, { dur: 5.5, vol: 0.07, attack: 0.02 });
        osc(196.5, { dur: 3.5, vol: 0.04, attack: 0.02 });
        osc(272, { dur: 2.2, vol: 0.025, attack: 0.01 });
        osc(415, { dur: 1.2, vol: 0.015, attack: 0.005 });
        noise({ dur: 0.18, vol: 0.05, freq: 300 });
    },
    // 雪玉が「ぼふっ」
    snowball() {
        if (throttled('snowball', 0.12)) return;
        noise({ dur: 0.22, vol: 0.09, freq: 700 });
        osc(180, { dur: 0.12, vol: 0.05, slide: 0.6 });
    },
    // 雪をふむ・まるめる「ぎゅっ」
    crunch() {
        if (throttled('crunch', 0.35)) return;
        noise({ dur: 0.09, vol: 0.05, type: 'bandpass', freq: 1800 });
        noise({ start: 0.08, dur: 0.07, vol: 0.035, type: 'bandpass', freq: 2200 });
    },
    bounce() {
        if (throttled('bounce', 0.12)) return;
        osc(560, { dur: 0.16, vol: 0.09, slide: 0.5 });
    },
    munch() {
        if (throttled('munch', 1.2)) return;
        for (let i = 0; i < 3; i++) noise({ start: i * 0.12, dur: 0.07, vol: 0.06, freq: 900 });
    },
    splash() { noise({ dur: 0.6, vol: 0.07, freq: 1400 }); },
    flip() { noise({ dur: 0.14, vol: 0.07, type: 'highpass', freq: 2500 }); },
    doorbell() {
        bell(659.3, { dur: 1, vol: 0.11 });
        bell(523.3, { start: 0.42, dur: 1.4, vol: 0.11 });
    },
    water() {
        if (throttled('water', 0.9)) return;
        for (let i = 0; i < 4; i++) osc(1800 + Math.random() * 900, { start: i * 0.09, dur: 0.06, vol: 0.025 });
    },
    sparkle() {
        if (throttled('sparkle', 0.3)) return;
        [1568, 2093, 2637].forEach((f, i) => osc(f, { start: i * 0.06, dur: 0.25, vol: 0.045 }));
    },
    yawn() { osc(330, { dur: 0.7, vol: 0.045, slide: 0.6 }); },
    // マロンの「わふっ」（臆病でやさしい子なので、ちいさめ）
    bark() {
        if (throttled('bark', 0.3)) return;
        osc(720, { dur: 0.08, vol: 0.045, slide: 0.6, type: 'triangle' });
        osc(600, { start: 0.13, dur: 0.09, vol: 0.038, slide: 0.6, type: 'triangle' });
    },
    whine() {
        if (throttled('whine', 1)) return;
        osc(880, { dur: 0.35, vol: 0.03, slide: 1.35 });
    },
    note(f) {
        if (throttled('note' + f, 0.5)) return;
        bell(f, { dur: 1.2, vol: 0.06 });
    },
    chord() {
        [396, 528, 963].forEach((f) => bell(f, { dur: 4.2, vol: 0.065 }));
        infinity(0.4);
    },
};
