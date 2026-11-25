/**
 * BLE 기기 선택창 필터 테스트 — `public/js/core/device.js` + `device_drivers.js`
 *
 *   실행: node scripts/test_ble_picker.mjs
 *
 * 무엇을 지키는가 (2026-11-25 요청 ④ "알 수 없음 기기까지 다 보인다"):
 *   1) 기본 연결은 **필터**를 쓴다 — 서비스 UUID 또는 알려진 이름 앞자리
 *   2) 그래도 `optionalServices` 에 서비스를 넣는다 (연결 뒤 getPrimaryService 가 되려면 필요)
 *   3) `{allDevices:true}` 면 전체 목록으로 간다
 *   4) 🔴 **마지막으로 성공한 방식을 기억한다** — 서비스를 광고하지 않는 펌웨어는 필터에
 *      안 걸린다(우리 ESP32가 그럴 가능성이 높다). 매번 '모든 기기' 를 다시 누르게 하면 안 된다.
 *   5) localStorage 를 못 쓰는 환경(사생활 보호 모드)에서도 터지지 않는다
 *   6) 드라이버에 namePrefixes 가 없어도 서비스 필터만으로 동작한다
 *
 * ⚠ 이 테스트의 존재 이유: 원래 코드는 `acceptAllDevices: true` 였고 그건 작업자가 폰에서
 *   직접 바꿔 넣은 것이다(`ce9eff6`). 필터를 되살리는 변경은 **작업자 기기가 목록에서
 *   사라지는 회귀**를 낼 수 있다. 그래서 '필터가 기본' 과 '전체 목록 경로가 살아 있음' 을
 *   같이 묶어 둔다. 한쪽만 지키면 의미가 없다.
 */
import fs from 'fs';
import vm from 'vm';

const DEV = fs.readFileSync(new URL('../public/js/core/device.js', import.meta.url), 'utf8');
const DRV = fs.readFileSync(new URL('../public/js/core/device_drivers.js', import.meta.url), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, e = '') => { c ? pass++ : fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${e ? ' — ' + e : ''}`); };

function mkChar(uuid, props) {
    return {
        uuid, properties: props, notifying: false, writes: [],
        async startNotifications() { this.notifying = true; return this; },
        async stopNotifications() { this.notifying = false; return this; },
        addEventListener() {}, removeEventListener() {},
        async writeValueWithoutResponse(d) { this.writes.push(new TextDecoder().decode(d)); },
        async writeValue(d) { this.writes.push(new TextDecoder().decode(d)); },
    };
}
// 실제 드라이버의 txChar UUID — 가짜 기기도 같은 UUID 를 내놓아야 연결이 성립한다
const TX_UUID = '216f3732-6f41-4fde-98fa-e3033a2ace80';

function mkDevice(id, name) {
    const chars = [mkChar(TX_UUID, { write: true, writeWithoutResponse: true }),
                   mkChar('rx-uuid', { notify: true })];
    return {
        id, name, chars,
        addEventListener() {},
        gatt: {
            connected: false,
            async connect() {
                this.connected = true;
                return { async getPrimaryService() { return {
                    async getCharacteristics() { return chars; },
                    async getCharacteristic(u) {
                        const c = chars.find((x) => x.uuid === u);
                        if (!c) throw new Error('no char ' + u);
                        return c;
                    },
                }; } };
            },
            disconnect() { this.connected = false; },
        },
    };
}

/**
 * @param {object} o
 *   o.withDrivers  드라이버 레지스트리를 같이 로드할지 (false 면 device.js 내장 폴백)
 *   o.store        localStorage 흉내. null 이면 **접근 자체가 던진다** (사생활 보호 모드)
 */
function makeCtx({ withDrivers = true, store = {} } = {}) {
    const calls = [];                       // requestDevice 에 넘어간 옵션들
    const ctx = {
        console: { log() {}, warn() {}, time() {}, timeEnd() {} },
        setTimeout, clearTimeout, Date, Promise, Error, Object, String, Math, Set,
        TextEncoder, TextDecoder, DataView, ArrayBuffer, JSON, parseInt, isNaN,
        sessionStorage: { _d: {}, getItem(k) { return this._d[k] || null; },
                          setItem(k, v) { this._d[k] = v; }, removeItem(k) { delete this._d[k]; } },
        navigator: {
            bluetooth: {
                requestDevice: async (opts) => { calls.push(opts); return ctx._next; },
            },
        },
    };
    if (store) {
        ctx.localStorage = {
            _d: store,
            getItem(k) { return Object.prototype.hasOwnProperty.call(this._d, k) ? this._d[k] : null; },
            setItem(k, v) { this._d[k] = String(v); },
            removeItem(k) { delete this._d[k]; },
        };
    } else {
        // 접근하면 던지는 localStorage — 실제 사생활 보호 모드가 이렇게 동작한다
        Object.defineProperty(ctx, 'localStorage', {
            get() { throw new Error('SecurityError: localStorage 차단'); },
            configurable: true,
        });
    }
    ctx.window = ctx; ctx.globalThis = ctx;
    ctx.window.addEventListener = () => {};
    vm.createContext(ctx);
    if (withDrivers) vm.runInContext(DRV, ctx);
    vm.runInContext(DEV, ctx);
    ctx._calls = calls;
    return ctx;
}

const SERVICE = '2d10a187-a483-4a60-8ca2-59b7d1704146';

console.log('\n1. 기본 연결은 필터를 쓴다 (알 수 없음 기기를 걸러낸다)');
{
    const ctx = makeCtx();
    ctx._next = mkDevice('d1', 'OSR2');
    await ctx.window.PulseDevice.connectBluetooth();
    const o = ctx._calls[0];
    ok('requestDevice 가 한 번 호출됐다', ctx._calls.length === 1, String(ctx._calls.length));
    ok('acceptAllDevices 를 쓰지 않는다', !o.acceptAllDevices, JSON.stringify(o).slice(0, 120));
    ok('filters 가 있다', Array.isArray(o.filters) && o.filters.length > 0);
    ok('첫 필터는 서비스 UUID', !!(o.filters[0].services || []).includes(SERVICE),
       JSON.stringify(o.filters[0]));
    ok('optionalServices 에 서비스가 있다 — 없으면 연결 후 getPrimaryService 가 막힌다',
       (o.optionalServices || []).includes(SERVICE), JSON.stringify(o.optionalServices));
    ok('연결까지 성공', ctx.window.PulseDevice.isConnected === true);
}

console.log('\n2. 이름 앞자리 필터도 함께 — 서비스를 광고 안 해도 이름으로 잡힌다');
{
    const ctx = makeCtx();
    ctx._next = mkDevice('d1', 'OSR2');
    await ctx.window.PulseDevice.connectBluetooth();
    const prefixes = ctx._calls[0].filters.filter((f) => f.namePrefix).map((f) => f.namePrefix);
    ok('namePrefix 필터가 여러 개 있다', prefixes.length >= 3, JSON.stringify(prefixes));
    ok('OSR 이 들어 있다', prefixes.includes('OSR'), JSON.stringify(prefixes));
    ok('ESP32 가 들어 있다 (우리 보드)', prefixes.includes('ESP32'), JSON.stringify(prefixes));
    // 필터는 OR 다 — 서비스 필터를 지우면 이름으로도 못 잡는 기기가 생긴다
    ok('서비스 필터와 이름 필터가 **별개 항목**이다 (AND 가 되면 아무것도 안 걸린다)',
       ctx._calls[0].filters.every((f) => !(f.services && f.namePrefix)),
       JSON.stringify(ctx._calls[0].filters));
}

console.log('\n3. allDevices:true 면 전체 목록 (알 수 없음 포함)');
{
    const ctx = makeCtx();
    ctx._next = mkDevice('d1', '');
    await ctx.window.PulseDevice.connectBluetooth({ allDevices: true });
    const o = ctx._calls[0];
    ok('acceptAllDevices 가 켜진다', o.acceptAllDevices === true);
    ok('filters 는 넘기지 않는다 (같이 주면 브라우저가 던진다)', o.filters === undefined,
       JSON.stringify(o));
    ok('optionalServices 는 그대로 있다', (o.optionalServices || []).includes(SERVICE));
}

console.log('\n4. 🔴 마지막으로 성공한 방식을 기억한다');
{
    const store = {};
    const a = makeCtx({ store });
    a._next = mkDevice('d1', '알 수 없음');
    await a.window.PulseDevice.connectBluetooth({ allDevices: true });
    ok('전체 목록으로 성공하면 기억한다', store['pulse_ble_pick_all'] === '1',
       JSON.stringify(store));

    // 새 페이지 로드 — 같은 저장소를 쓴다
    const b = makeCtx({ store });
    ok('getStatus().blePickAll 이 기억을 반영한다', b.window.PulseDevice.getStatus().blePickAll === true);
    b._next = mkDevice('d1', '알 수 없음');
    await b.window.PulseDevice.connectBluetooth();               // 옵션 없이
    ok('옵션 없이 불러도 전체 목록으로 간다 — 매번 다시 누르게 하지 않는다',
       b._calls[0].acceptAllDevices === true, JSON.stringify(b._calls[0]));

    // 필터로 성공하면 다시 필터가 기본
    const c = makeCtx({ store });
    c._next = mkDevice('d1', 'OSR2');
    await c.window.PulseDevice.connectBluetooth({ allDevices: false });
    ok('필터로 성공하면 기억을 되돌린다', store['pulse_ble_pick_all'] === '0', JSON.stringify(store));
    const d = makeCtx({ store });
    ok('그 뒤 기본은 다시 필터', d.window.PulseDevice.getStatus().blePickAll === false);
}

console.log('\n5. 입력 기기도 같은 규칙을 따른다');
{
    const ctx = makeCtx();
    ctx._next = mkDevice('out', 'OSR2');
    await ctx.window.PulseDevice.connectBluetooth();
    ctx._next = mkDevice('in', 'OSR2-in');
    await ctx.window.PulseDevice.connectBluetoothInput();
    ok('입력도 기본은 필터', !ctx._calls[1].acceptAllDevices && !!ctx._calls[1].filters,
       JSON.stringify(ctx._calls[1]).slice(0, 120));

    const ctx2 = makeCtx();
    ctx2._next = mkDevice('out', 'OSR2');
    await ctx2.window.PulseDevice.connectBluetooth();
    ctx2._next = mkDevice('in', '알 수 없음');
    await ctx2.window.PulseDevice.connectBluetoothInput({ allDevices: true });
    ok('입력도 전체 목록 경로가 있다', ctx2._calls[1].acceptAllDevices === true);
    ok('입력이 실제로 붙었다', ctx2.window.PulseDevice.inputConnected === true);
}

console.log('\n6. localStorage 를 못 쓰는 환경 (사생활 보호 모드)');
{
    const ctx = makeCtx({ store: null });
    ok('모듈 로드가 터지지 않는다', !!ctx.window.PulseDevice);
    ok('getStatus 가 터지지 않고 기본값(필터)을 준다',
       ctx.window.PulseDevice.getStatus().blePickAll === false);
    ctx._next = mkDevice('d1', 'OSR2');
    let threw = null;
    try { await ctx.window.PulseDevice.connectBluetooth(); } catch (e) { threw = e; }
    ok('연결이 저장 실패 때문에 깨지지 않는다', threw === null, threw && threw.message);
    ok('연결 성공', ctx.window.PulseDevice.isConnected === true);
}

console.log('\n7. 드라이버에 namePrefixes 가 없어도 동작 (device.js 내장 폴백)');
{
    const ctx = makeCtx({ withDrivers: false });
    ctx._next = mkDevice('d1', '아무개');
    await ctx.window.PulseDevice.connectBluetooth();
    const o = ctx._calls[0];
    ok('필터는 여전히 있다', Array.isArray(o.filters) && o.filters.length === 1, JSON.stringify(o.filters));
    ok('서비스 필터 하나만 들어간다', !!(o.filters[0].services || []).includes(SERVICE));
    ok('연결 성공', ctx.window.PulseDevice.isConnected === true);
}

console.log(`\n결과: ${pass} 통과 / ${fail} 실패`);
process.exit(fail ? 1 : 0);
