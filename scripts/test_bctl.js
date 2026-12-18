/* 공개 방송 시청자 조종(bctl-*) 통합 테스트 — DB 없이 시그널링 모듈만 띄운다.
 *   node scripts/test_bctl.js
 * 진짜 socket.io 서버·클라이언트로 돌리고, DB(stmts)와 로그인 세션만 가짜로 바꾼다.
 * 확인: 기본 꺼짐 · 허용 전 요청 무시 · 스트리머가 고른 한 명만 전달 · 형식 검사 ·
 *       거두기/끄기/나가기 뒤 차단 · 기존 bcast-tcode(스트리머 → 시청자) 그대로.
 */
const path = require('path');
const http = require('http');

// ── 가짜 DB: 1=스트리머(bj), 2·3=시청자 ──
const USERS = { 1: { id: 1, role: 'bj', nickname: '스트리머' }, 2: { id: 2, role: 'user', nickname: '시청자A' }, 3: { id: 3, role: 'user', nickname: '시청자B' } };
const dbPath = require.resolve(path.join(__dirname, '..', 'server', 'db'));
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { stmts: {
    findUserById: { get: (id) => USERS[id] },
    findBJ:       { get: (id) => (id === 1 ? { stage_name: '스트리머', services: 'video_multi,voice_multi' } : undefined) },
    setBJOnline:  { run: () => {} },
} } };

const { io: ioc } = require('socket.io-client');
const signaling = require('../server/signaling/bj_signaling');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (cond, msg) => { if (cond) { pass++; console.log('  ✓', msg); } else { fail++; console.log('  ✗', msg); } };

(async () => {
    const server = http.createServer();
    // 세션 대신 쿼리의 uid 를 로그인 사용자로 쓴다
    const fakeSession = (req, _res, next) => { req.session = { userId: Number(new URL(req.url, 'http://x').searchParams.get('uid')) }; next(); };
    const io = signaling(server, fakeSession);
    await new Promise((r) => server.listen(0, r));
    const BASE = 'http://localhost:' + server.address().port;
    const conn = (uid) => new Promise((res, rej) => {
        const s = ioc(BASE, { query: { uid }, transports: ['websocket'], forceNew: true });
        s.on('connect', () => res(s)); s.on('connect_error', rej);
    });
    const track = (s, ev) => { const box = []; s.on(ev, (d) => box.push(d)); return box; };
    const last = (box) => box[box.length - 1];

    // 방송 시작
    const bc = await conn(1);
    const bcState = track(bc, 'bctl-state'), bcRecv = track(bc, 'bctl-tcode');
    bc.emit('broadcast-start', { mode: 'video' });
    await wait(150);
    check(last(bcState) && last(bcState).allow === false, '방송 시작 시 시청자 조종은 꺼짐');

    // 시청자 둘 합류
    const vA = await conn(2), vB = await conn(3);
    const aState = track(vA, 'bctl-state'), bState = track(vB, 'bctl-state');
    const aBcast = track(vA, 'bcast-tcode');
    vA.emit('viewer-join', { broadcasterUserId: 1 });
    vB.emit('viewer-join', { broadcasterUserId: 1 });
    await wait(150);
    check(last(aState) && last(aState).allow === false, '시청자 합류 시 꺼진 상태를 받음');

    // 허용 전 요청·명령 무시
    vA.emit('bctl-request'); vA.emit('bctl-tcode', { cmd: 'L070I100' });
    await wait(150);
    check(last(bcState).requests.length === 0 && bcRecv.length === 0, '허용 전 요청·명령은 무시');

    // 시청자는 허용을 켤 수 없다
    vA.emit('bctl-allow', { on: true });
    await wait(100);
    check(last(bcState).allow === false, '시청자가 bctl-allow 를 보내도 안 켜짐');

    // 스트리머가 허용 → 둘 다 요청
    bc.emit('bctl-allow', { on: true });
    await wait(100);
    check(last(aState).allow === true, '허용 켜면 시청자 화면에 조종 요청이 열림');
    vA.emit('bctl-request'); vB.emit('bctl-request');
    await wait(150);
    const reqs = last(bcState).requests;
    check(reqs.length === 2 && reqs.some((r) => r.nick === '시청자A'), '스트리머가 요청 목록(닉네임)을 받음');
    check(!('requests' in last(aState)), '시청자는 다른 시청자의 요청 목록을 받지 않음');

    // 요청만으로는 전달 안 됨
    vA.emit('bctl-tcode', { cmd: 'L070I100' });
    await wait(100);
    check(bcRecv.length === 0, '요청만 한 상태의 명령은 전달 안 됨');

    // A 에게 맡김
    const aId = reqs.find((r) => r.nick === '시청자A').viewerId;
    bc.emit('bctl-grant', { viewerId: aId });
    await wait(150);
    check(last(aState).mine === true && last(bState).mine === false && last(bState).holderNick === '시청자A', 'A 만 조종권, B 는 "A 님 조종 중"');
    vA.emit('bctl-tcode', { cmd: 'L070I100 R030I100' });
    vB.emit('bctl-tcode', { cmd: 'L010I100' });
    await wait(150);
    check(bcRecv.length === 1 && bcRecv[0].cmd === 'L070I100 R030I100', '조종자 A 의 명령만 스트리머에게 전달');

    // 형식 검사 — 축 위치 명령 말고는 버린다
    const before = bcRecv.length;
    for (const bad of ['DSTOP', 'L0AUTOI1000', 'L070I100\nDSTOP', 'D1', 'x'.repeat(90), 'L070I100;DSTOP'])
        vA.emit('bctl-tcode', { cmd: bad });
    await wait(150);
    check(bcRecv.length === before, '정지·AUTO·여러 줄 등 축 위치가 아닌 명령은 버림');

    // 초당 상한
    for (let i = 0; i < 200; i++) vA.emit('bctl-tcode', { cmd: 'L050I100' });
    await wait(300);
    check(bcRecv.length - before <= 120, '초당 120줄 넘게는 전달 안 됨 (' + (bcRecv.length - before) + ')');

    // 기존 방향(스트리머 → 시청자) 그대로
    bc.emit('bcast-tcode', { cmd: 'L040I100' });
    await wait(150);
    check(aBcast.length === 1 && aBcast[0].cmd === 'L040I100', '기존 bcast-tcode(스트리머 → 시청자) 그대로 동작');

    // 거두기
    await wait(1000);                     // 속도 제한 창을 넘긴다
    bc.emit('bctl-revoke');
    await wait(150);
    const n1 = bcRecv.length;
    vA.emit('bctl-tcode', { cmd: 'L070I100' });
    await wait(150);
    check(last(aState).mine === false && bcRecv.length === n1, '거두면 A 명령 차단');

    // 다시 B 에게 → B 나감 → 조종권 해제
    const bId = last(bcState).requests.find((r) => r.nick === '시청자B').viewerId;
    bc.emit('bctl-grant', { viewerId: bId });
    await wait(150);
    check(last(bcState).holder && last(bcState).holder.nick === '시청자B', 'B 에게 맡김');
    vB.disconnect();
    await wait(200);
    check(last(bcState).holder === null, '조종자가 나가면 조종권 해제');

    // 지금 보고 있지 않은 소켓에는 맡길 수 없다
    bc.emit('bctl-grant', { viewerId: bId });
    await wait(100);
    check(last(bcState).holder === null, '나간 시청자에게는 맡길 수 없음');

    // 끄기 → 요청·조종권 초기화
    bc.emit('bctl-grant', { viewerId: aId });
    vA.emit('bctl-request');
    await wait(100);
    bc.emit('bctl-allow', { on: false });
    await wait(150);
    const n2 = bcRecv.length;
    vA.emit('bctl-tcode', { cmd: 'L070I100' });
    await wait(150);
    check(last(bcState).allow === false && last(bcState).holder === null && last(aState).allow === false && bcRecv.length === n2, '허용 끄면 조종권·요청 모두 해제, 명령 차단');

    // 재접속으로 방송을 이어받으면 다시 꺼진 상태
    bc.emit('bctl-allow', { on: true });
    await wait(100);
    const bc2 = await conn(1);
    const bc2State = track(bc2, 'bctl-state');
    bc2.emit('broadcast-start', { mode: 'video' });
    await wait(200);
    check(last(bc2State) && last(bc2State).allow === false, '다른 창에서 방송을 이어받으면 조종 허용은 다시 꺼짐');

    console.log(`\n${pass} 통과 · ${fail} 실패`);
    for (const s of [bc, bc2, vA]) s.disconnect();
    io.close(); server.close();
    process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
