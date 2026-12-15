/**
 * 폰 센서 조작 로직 테스트 — public/js/core/motion_ctl.js
 *   실행: node scripts/test_motion_ctl.mjs
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const M = require('../public/js/core/motion_ctl.js');
let pass = 0, fail = 0;
const ok = (n, c, e = '') => { c ? pass++ : fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${c ? '' : ' — ' + JSON.stringify(e)}`); };

function sim(cfg) {
    let t = 0;
    const m = M.create({ now: () => t, config: cfg });
    const run = (sec, shakeAmp, ori) => {
        const out = [];
        for (let i = 0; i < sec * 60; i++) {
            t += 1000 / 60;
            const a = shakeAmp * Math.sin(i * 0.9);
            m.feedMotion({ x: a, y: 0, z: 0 });
            m.feedOrientation(ori || { alpha: 10, beta: 20, gamma: 0 });
            if (i % 2 === 0) out.push(m.tick(1 / 30));
        }
        return out;
    };
    return { m, run, adv: (ms) => { t += ms; } };
}
const L0 = (o) => o.map((r) => r.pos.L0);
const span = (a) => Math.max(...a) - Math.min(...a);

console.log('\n1. 흔들기 → 왕복');
{
    const { run } = sim({ power: 1 });
    ok('가만히 있으면 움직이지 않는다', span(L0(run(2, 0))) === 0, span(L0(run(0.1, 0))));
    ok('손떨림(약한 흔들림)은 무시', span(L0(run(2, 0.8))) <= 1);
    const strong = run(3, 15);
    ok('세게 흔들면 크게 왕복', span(L0(strong.slice(-30))) > 80, span(L0(strong.slice(-30))));
    ok('위치는 항상 0~99', strong.every((r) => r.pos.L0 >= 0 && r.pos.L0 <= 99));
    const stop = run(3, 0);
    ok('흔들기를 멈추면 중앙으로 잦아든다', Math.abs(stop.at(-1).pos.L0 - 50) <= 2, stop.at(-1).pos.L0);
}
{
    const a = sim({ power: 1 }).run(3, 4), b = sim({ power: 1 }).run(3, 15);
    ok('세게 흔들수록 빠르다', b.at(-1).freq > a.at(-1).freq, [a.at(-1).freq, b.at(-1).freq]);
    ok('최고 속도 제한', b.every((r) => r.freq <= M.F_MAX + 1e-9));
}
{
    const s = sim({ power: 0.3 }).run(3, 15);
    ok('세기 30% 면 폭도 30% 안쪽', span(L0(s.slice(-30))) <= 30, span(L0(s.slice(-30))));
}

console.log('\n2. 돌리기·기울기');
{
    const { m, run } = sim({ power: 1, range: 45 });
    run(0.2, 0, { alpha: 350, beta: 20, gamma: 0 });
    ok('시작 자세가 중앙', run(0.5, 0, { alpha: 350, beta: 20, gamma: 0 }).at(-1).pos.R0 === 50);
    ok('0°↔360° 경계를 넘어도 튀지 않는다', run(2, 0, { alpha: 5, beta: 20, gamma: 0 }).at(-1).pos.R0 > 55);
    const r = run(2, 0, { alpha: 350, beta: 20, gamma: 80 }).at(-1).pos;
    ok('좌우 기울기 → R1, 끝까지 가도 99 이하', r.R1 > 90 && r.R1 <= 99, r);
    ok('작은 기울기는 무시', Math.abs(run(2, 0, { alpha: 352, beta: 22, gamma: 2 }).at(-1).pos.R2 - 50) <= 1);
    m.calibrate();
    ok('0점 다시 맞추기', run(1, 0, { alpha: 352, beta: 22, gamma: 2 }).at(-1).pos.R2 === 50);
}

console.log('\n3. 안전');
{
    const { m, run, adv } = sim({ power: 1 });
    run(2, 15);
    adv(M.STALE_MS + 50);
    const r = m.tick(1 / 30);
    ok('센서 값이 끊기면 stale 로 알린다', r.stale === true);
    const s2 = sim({ power: 1 });
    ok('센서가 아직 없으면 stale', s2.m.tick(1 / 30).stale === true);
    m.feedMotion({ x: NaN });
    ok('이상한 값이 와도 숫자가 깨지지 않는다', Number.isFinite(m.tick(1 / 30).pos.L0));
}

console.log(`\n결과: ${pass} 통과 / ${fail} 실패`);
process.exit(fail ? 1 : 0);
