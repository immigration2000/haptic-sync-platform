/**
 * 라이브 기기 연동 테스트 — live_link.js(송수신 로직) + bj_signaling.js(중계·재접속)
 *   실행: BCAST_GRACE_MS=1500 node scripts/test_live_link.mjs
 * 소켓 부분은 세션 대신 x-uid 헤더로 신원을 넣어 시그널링 모듈만 띄운다. DB 에 bj 1명·user 1명 필요.
 * ⚠ 방송 시작이 bj 의 온라인 표시를 바꾸므로 운영 DB 로 돌리지 말 것.
 */
import http from 'http';
import { createRequire } from 'module';
process.env.BCAST_GRACE_MS = '1500';
const require = createRequire(import.meta.url);
const L = require('../public/js/core/live_link.js');
let pass = 0, fail = 0;
const ok = (n, c, e = '') => { c ? pass++ : fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${c ? '' : ' — ' + JSON.stringify(e)}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const iv = (l) => Number(/I(\d+)/.exec(l)[1]);

console.log('\n1. 스트리머 송신');
{
    const out = [], s = L.createSender({ send: (l) => out.push(l) });
    s.feed('L0500I0100'); await sleep(50);
    ok('켜기 전에는 안 보낸다', out.length === 0);
    s.set(true);
    for (let i = 0; i < 100; i++) { s.feed('L0' + String(i).padStart(3, '0') + 'I10'); await sleep(5); }
    await sleep(60);
    ok('초당 30번 안팎으로 줄인다', out.length > 8 && out.length < 25, out.length);
    ok('마지막 값은 반드시 나간다', out.at(-1) === 'L0099I10', out.at(-1));
    const n = [...out].map((l) => +l.slice(2, 5));
    ok('순서가 뒤집히지 않는다', n.every((v, i) => !i || v > n[i - 1]));
    out.length = 0; s.feed('L0100I50'); s.feed('R0200I50'); s.feed('L0300I50'); await sleep(80);
    ok('다른 축은 버리지 않는다', /L0300/.test(out.join('|')) && /R0200/.test(out.join('|')), out);
    out.length = 0; s.feed('DSTOP'); s.feed('D1'); s.feed('V0500I100'); await sleep(60);
    ok('위치가 아닌 명령은 안 보내고 센다', out.length === 0 && s.unsupported === 3);
    s.feed('L0500I50'); s.feed('L0600I50'); s.set(false); out.length = 0; await sleep(60);
    ok('끄면 대기 중이던 것도 안 나간다', out.length === 0);
}
console.log('\n2. 시청자 수신');
{
    const out = []; let busy = false;
    const r = L.createReceiver({ send: (l) => out.push(l), busy: () => busy });
    r.feed('L0900I100'); await sleep(50);
    ok('기본은 꺼짐 — 안 움직인다', out.length === 0 && r.lastAt > 0);
    r.set(true); r.feed('L0999I10'); await sleep(10);
    ok('첫 동작은 1초 이상', out.length === 1 && iv(out[0]) >= 1000, out);
    await sleep(100); r.feed('L0000I10'); await sleep(50);
    ok('첫 1초 안의 다음 값도 부드럽다', iv(out.at(-1)) >= 700, out.at(-1));
    await sleep(1200); r.feed('L0999I10'); await sleep(50);
    ok('급격한 이동은 500ms 로 늦춘다(0→100)', iv(out.at(-1)) >= 480 && iv(out.at(-1)) <= 520, out.at(-1));
    await sleep(700); r.feed('L0980I100'); await sleep(50);
    ok('느린 이동의 시간은 그대로', out.at(-1) === 'L0980I100', out.at(-1));
    out.length = 0; for (let i = 0; i < 200; i++) r.feed('L0' + String(i).padStart(3, '0') + 'I33'); await sleep(80);
    ok('밀린 200건이 쏟아져도 최신값 위주로 2건 이하', out.length <= 2 && out.at(-1).startsWith('L0199'), out);
    out.length = 0; r.feed('L0500I99999'); await sleep(60);
    ok('긴 명령은 2초로 자른다', iv(out[0]) === 2000, out);
    out.length = 0;
    for (const bad of ['DSTOP', 'D1', 'L0AUTOI0200', 'L0500I100 rm', 'V0500', '', null, 'L0500 '.repeat(7)]) r.feed(bad);
    await sleep(60);
    ok('이상한 줄은 전부 버린다', out.length === 0, out);
    r.setRatio(50); r.feed('R0900I1000'); await sleep(60);
    ok('움직임 크기 50% → 90 이 70', out.at(-1).startsWith('R0700'), out);
    out.length = 0; busy = true; r.feed('L0600I100'); await sleep(100);
    ok('기기가 바쁘면 기다린다', out.length === 0);
    await sleep(300); ok('300ms 넘으면 그래도 보낸다', out.length === 1, out);
    busy = true; out.length = 0; r.feed('L0700I100'); r.set(false); busy = false; await sleep(400);
    ok('정지하면 대기 명령도 사라진다', out.length === 0);
}
console.log('\n3. 서버 중계·재접속');
{
    const { stmts, db } = require('../server/db');
    const D = db || require('../server/db').default;
    const bjId = D.prepare("SELECT id FROM users WHERE role='bj' LIMIT 1").get().id;
    const usId = D.prepare("SELECT id FROM users WHERE role='user' LIMIT 1").get().id;
    const srv = http.createServer();
    require('../server/signaling/bj_signaling.js')(srv, (req, res, next) => { req.session = { userId: Number(req.headers['x-uid']) }; next(); });
    await new Promise((r) => srv.listen(0, r));
    let died = null; process.on('uncaughtException', (e) => { died = e; });
    const conn = (uid) => new Promise((res) => {
        const ws = new WebSocket(`ws://127.0.0.1:${srv.address().port}/socket.io/?EIO=4&transport=websocket`, { headers: { 'x-uid': String(uid) } });
        const c = { ev: [], emit: (...a) => ws.send('42' + JSON.stringify(a)), close: () => ws.close(), got: (n) => c.ev.filter((e) => e[0] === n) };
        ws.onmessage = ({ data }) => {
            if (data[0] === '0') ws.send('40'); else if (data === '2') ws.send('3');
            else if (data.startsWith('40')) res(c); else if (data.startsWith('42')) c.ev.push(JSON.parse(data.slice(2)));
        };
    });
    let bj = await conn(bjId); const v = await conn(usId);
    for (const e of ['user-call', 'signal', 'viewer-join', 'bcast-signal', 'chat-msg', 'bcast-tcode', 'broadcast-start']) { v.emit(e); v.emit(e, null); v.emit(e, 'x'); v.emit(e, { cmd: {} }); }
    await sleep(300);
    ok('깨진 요청을 보내도 서버가 안 죽는다', !died, String(died));
    bj.emit('broadcast-start', { mode: 'video' }); await sleep(150);
    v.emit('viewer-join', { broadcasterUserId: bjId }); await sleep(150);
    ok('시청자 합류', v.got('viewer-ready').length === 1);
    bj.emit('bcast-tcode', { cmd: 'L0500I0100 R0500I0100' }); await sleep(100);
    ok('신호가 시청자에게 간다', v.got('bcast-tcode')[0]?.[1].cmd === 'L0500I0100 R0500I0100');
    for (const cmd of ['DSTOP', 'L0500I0100 x', 'L0AUTOI0200', 'L0500 '.repeat(7)]) bj.emit('bcast-tcode', { cmd });
    v.emit('bcast-tcode', { cmd: 'L0100I10' }); await sleep(100);
    ok('이상한 명령·시청자가 보낸 명령은 안 간다', v.got('bcast-tcode').length === 1, v.got('bcast-tcode'));
    await sleep(1000); v.ev.length = 0;
    for (let i = 0; i < 500; i++) bj.emit('bcast-tcode', { cmd: 'L0500I10' }); await sleep(300);
    ok('초당 120줄로 제한', v.got('bcast-tcode').length <= 240 && v.got('bcast-tcode').length >= 120, v.got('bcast-tcode').length);
    bj.close(); await sleep(200);
    ok('스트리머가 끊기면 종료가 아니라 대기', v.got('broadcast-paused').length === 1 && !v.got('broadcast-ended').length);
    bj = await conn(bjId); bj.emit('broadcast-start', { mode: 'video' }); await sleep(200);
    ok('돌아오면 재개 알림', v.got('broadcast-resumed').length === 1);
    v.emit('viewer-join', { broadcasterUserId: bjId }); await sleep(150);
    v.ev.length = 0; await sleep(1500);
    ok('재개 뒤 종료 예약이 남지 않는다', !v.got('broadcast-ended').length);
    const bj2 = await conn(bjId); bj2.emit('broadcast-start', {}); await sleep(200);
    ok('두 번째 창이 이어받고 첫 창에 알린다', bj.got('broadcast-taken').length === 1 && v.got('broadcast-resumed').length === 1);
    v.emit('viewer-join', { broadcasterUserId: bjId }); await sleep(150);
    bj.close(); await sleep(150); ok('첫 창을 닫아도 방송은 계속', !v.got('broadcast-paused').length);
    bj2.emit('broadcast-stop'); await sleep(150); ok('직접 종료는 바로 끝', v.got('broadcast-ended').length === 1);
    const bj3 = await conn(bjId); bj3.emit('broadcast-start', {}); await sleep(100);
    v.emit('viewer-join', { broadcasterUserId: bjId }); await sleep(100); v.ev.length = 0; bj3.close(); await sleep(1900);
    ok('안 돌아오면 종료', v.got('broadcast-ended').length === 1);
    ok('끝까지 서버 생존', !died, String(died));
}
console.log(`\n${pass} 통과 / ${fail} 실패`);
process.exit(fail ? 1 : 0);
