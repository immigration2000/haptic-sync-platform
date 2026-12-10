/**
 * 기기 연결 유지 테스트 — `public/js/core/device.js` + `server/middleware/shell.js`
 *
 *   실행: node scripts/test_device_persist.mjs
 *
 * 지키는 것 (2026-12-10): 사이트를 닫거나 직접 해제하지 않는 한 연결이 유지된다.
 *   1) 화면(iframe)이 바뀌어도 셸의 연결이 그대로다 · 죽은 화면의 구독은 걷힌다
 *   2) BLE 신호가 끊기면 저절로 다시 붙는다 (출력·입력)
 *   3) 사용자가 해제한 것은 다시 붙지 않는다
 *   4) 셸은 기기 API 가 있는 브라우저의 '문서' 요청에만 나간다
 */
import fs from 'fs';
import vm from 'vm';
import { createRequire } from 'module';
const SRC = fs.readFileSync(new URL('../public/js/core/device.js', import.meta.url), 'utf8');
const { wantsShell } = createRequire(import.meta.url)('../server/middleware/shell.js');

let pass = 0, fail = 0;
const ok = (n, c, e = '') => { c ? pass++ : fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${e ? ' — ' + e : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function mkChar(uuid, props) {
    const ls = new Set();
    return { uuid, properties: props, writes: [],
        async startNotifications() {}, async stopNotifications() {},
        addEventListener(e, f) { ls.add(f); }, removeEventListener(e, f) { ls.delete(f); },
        async writeValueWithoutResponse(d) { this.writes.push(new TextDecoder().decode(d).trim()); },
        emit(t) { const value = new DataView(new TextEncoder().encode(t).buffer); [...ls].forEach((f) => f({ target: { value } })); } };
}
function mkDevice(id) {
    const tx = mkChar('216f3732-6f41-4fde-98fa-e3033a2ace80', { write: true }), rx = mkChar('rx', { notify: true });
    const disc = [];
    const d = { id, name: id, tx, rx, connects: 0, failNext: 0,
        addEventListener(e, f) { disc.push(f); },
        drop() { d.gatt.connected = false; disc.forEach((f) => f()); },      // 신호 끊김
        gatt: { connected: false,
            async connect() {
                d.connects++;
                if (d.failNext > 0) { d.failNext--; throw new Error('unreachable'); }
                d.gatt.connected = true;
                return { getPrimaryService: async () => ({ getCharacteristic: async () => tx, getCharacteristics: async () => [tx, rx] }) };
            },
            disconnect() { if (d.gatt.connected) d.drop(); } } };          // 실제 브라우저처럼 이벤트가 난다
    return d;
}
function mkWin(queue, parent) {
    const evs = {};
    const ctx = { console: { log() {}, warn() {}, time() {}, timeEnd() {} }, setTimeout, clearTimeout, TextEncoder, TextDecoder, DataView,
        sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
        document: { addEventListener() {} }, location: { origin: 'x' },
        navigator: { bluetooth: { requestDevice: async () => queue.shift() } },
        addEventListener(e, f) { (evs[e] = evs[e] || []).push(f); },
        fire(e) { (evs[e] || []).forEach((f) => f()); } };
    ctx.window = ctx; ctx.parent = parent || ctx;
    vm.createContext(ctx); vm.runInContext(SRC, ctx);
    return ctx;
}

console.log('\n1. 화면을 옮겨도 연결 유지');
{
    const dev = mkDevice('OUT');
    const shell = mkWin([dev]); shell.PulseShell = { sync() {} };
    const p1 = mkWin([], shell);
    let n1 = 0, l1 = 0; p1.PulseDevice.onChange(() => n1++); p1.PulseDevice.onLog(() => l1++);
    await p1.PulseDevice.connectBluetooth();
    ok('안쪽 화면에서 연결하면 셸이 쥔다', shell.PulseDevice.isConnected && p1.PulseDevice.isConnected);
    p1.PulseDevice.setRelayFilter(() => '');
    p1.fire('pagehide');
    await sleep(20);
    ok('떠날 때 안전 위치 전송', dev.tx.writes.some((w) => /R0500?I0?300|R050I300/.test(w)), dev.tx.writes.at(-1));
    const n = n1, l = l1;
    const p2 = mkWin([], shell);
    ok('새 화면도 연결됨 상태로 시작', p2.PulseDevice.isConnected && p2.PulseDevice.getStatus().connected);
    ok('새 화면에서 명령 전송', p2.PulseDevice.send('L070I100') === true);
    await sleep(10);
    ok('기기에 실제로 나감', dev.tx.writes.at(-1) === 'L070I100', dev.tx.writes.at(-1));
    ok('죽은 화면의 구독은 걷힘', n1 === n && l1 === l);
    ok('GATT 연결은 처음 한 번뿐', dev.connects === 1);
}
console.log('\n2. 출력 신호 끊김 → 자동 재연결');
{
    const dev = mkDevice('OUT'); const w = mkWin([dev]); const D = w.PulseDevice;
    await D.connectBluetooth(); dev.failNext = 1; dev.drop();
    ok('끊김 표시 + 재연결 중', !D.isConnected && D.getStatus().reconnecting);
    await sleep(1700);
    ok('한 번 실패해도 다시 붙음', D.isConnected, `connect ${dev.connects}회`);
    ok('재연결 표시 해제', !D.getStatus().reconnecting && !D.getStatus().lastError);
    dev.drop(); await sleep(500);
    ok('두 번째 끊김에도 다시 붙음', D.isConnected);
}
console.log('\n3. 직접 해제하면 다시 붙지 않는다');
{
    const dev = mkDevice('OUT'); const D = mkWin([dev]).PulseDevice;
    await D.connectBluetooth(); await D.disconnect(); await sleep(600);
    ok('해제 유지', !D.isConnected && !D.getStatus().reconnecting && dev.connects === 1);
    const d2 = mkDevice('OUT2'); const D2 = mkWin([d2]).PulseDevice;
    await D2.connectBluetooth(); d2.drop(); await D2.disconnect(); await sleep(600);
    ok('재연결 도중 해제하면 멈춘다', !D2.isConnected && d2.connects === 1);
    const d3 = mkDevice('A'), d4 = mkDevice('B'); const D3 = mkWin([d3, d4]).PulseDevice;
    await D3.connectBluetooth(); d3.drop(); await D3.connectBluetooth(); await sleep(600);
    ok('재연결 도중 다른 기기를 고르면 그 기기', D3.isConnected && /B/.test(D3.portLabel) && d3.connects === 1);
}
console.log('\n4. 입력 기기');
{
    const o = mkDevice('OUT'), i = mkDevice('IN'); const D = mkWin([o, i]).PulseDevice;
    await D.connectBluetooth(); await D.connectBluetoothInput(); i.drop();
    await sleep(500);
    ok('입력도 다시 붙음', D.inputConnected);
    let got = 0; D.onInput(() => got++); i.rx.emit('L050I100\n');
    ok('이중 수신 없음', got === 1, String(got));
    await D.disconnectInput(); await sleep(500);
    ok('직접 해제는 유지', !D.inputConnected && i.connects === 2 && D.isConnected);
}
console.log('\n5. 셸을 내려주는 조건');
{
    const req = (o = {}) => ({ method: o.m || 'GET', path: o.p || '/content/play/1',
        get: (h) => ({ 'sec-fetch-dest': o.d === undefined ? 'document' : o.d, 'user-agent': o.ua || 'Mozilla/5.0 Chrome/140.0 Safari/537.36' })[h] });
    ok('크롬 문서 요청 = 셸', wantsShell(req()));
    ok('iframe 요청 = 원래 화면', !wantsShell(req({ d: 'iframe' })));
    ok('헤더 없음(봇·curl) = 원래 화면', !wantsShell(req({ d: '' })));
    ok('POST = 원래 화면', !wantsShell(req({ m: 'POST' })));
    ok('파일 직접 열기 = 그대로', !wantsShell(req({ p: '/mobile-test.html' })));
    ok('아이폰 크롬 = 원래 화면', !wantsShell(req({ ua: 'iPhone CriOS/140 Safari' })));
}
console.log(`\n통과 ${pass} / 실패 ${fail}\n`);
process.exit(fail ? 1 : 0);
