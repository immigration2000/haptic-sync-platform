/* PULSE 라이브 기기 연동 — 스트리머 기기 신호 → 시청자 기기 (순수 로직, DOM 없음)
 *
 *   스트리머: PulseDevice.onInput → createSender → 소켓 bcast-tcode
 *   시청자:   소켓 bcast-tcode → createReceiver → PulseDevice.sendRemote
 *
 * 신호 형식은 기존 bcast-tcode 그대로다(두 저장소 계약 — 바꾸지 않는다).
 *
 * 양쪽 모두 '축별 최신값'만 들고 있다가 30Hz 로 내보낸다. 인터넷이 잠깐 막혔다 풀리면 명령이
 * 한꺼번에 도착하는데, 지나간 위치를 그대로 기기에 쏟으면 안 되기 때문이다.
 * ⚠ 즉시 내보낼 때는 대기 타이머를 반드시 끈다 (AI_NOTES RULES R-7 — 옛 값이 나중에 나가는 버그).
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.PulseLiveLink = api;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const TICK_MS    = 33;      // 30Hz — 실기기로 검증된 값 (axis_sender 와 같다)
    const MAX_SPEED  = 200;     // 위치%/초 — axis_sender 의 SLEW_PER_S 와 같다 (포트 소실 P0 방지)
    const FIRST_MS   = 1000;    // 따라하기 첫 동작은 1초 이상 걸려 부드럽게
    const MAX_MS     = 2000;    // 한 명령이 움직이는 최대 시간 — 정지 뒤에 오래 남지 않게
    const DEF_MS     = 50;      // 보간 시간이 없는 명령에 붙이는 값
    const STALL_MS   = 300;     // 기기 쓰기가 안 끝나도 이만큼 지나면 보낸다 (영구 정지 방지)
    const MAX_AXES   = 6;
    const TOK = /^([LR][0-9])(\d{1,4})(?:I(\d{1,5}))?$/;

    const tokens = (line) => String(line == null ? '' : line).trim().split(/\s+/).filter(Boolean);

    /** 33ms 마다 최대 1번 flush. 화면이 숨어 타이머가 느려져도 신호가 들어오면 바로 내보낸다. */
    function pacer(flush, canFlush, now) {
        let last = -Infinity, timer = null;
        function run() {
            timer = null;
            if (!canFlush()) { timer = setTimeout(run, 10); return; }
            last = now();
            flush();
        }
        return {
            kick() {
                const wait = TICK_MS - (now() - last);
                if (wait <= 0 && canFlush()) { clearTimeout(timer); run(); return; }
                if (!timer) timer = setTimeout(run, Math.max(5, wait));
            },
            stop() { clearTimeout(timer); timer = null; },
        };
    }

    /** 스트리머 쪽. send(line) — 소켓으로 보낸다 */
    function createSender(opts) {
        const now = opts.now || Date.now;
        let on = false, sent = 0, unsupported = 0, pend = {};
        const pace = pacer(() => {
            const keys = Object.keys(pend);
            if (!keys.length) return;
            const line = keys.map((k) => pend[k]).join(' ');
            pend = {};
            sent++;
            opts.send(line);
        }, () => true, now);
        return {
            get on() { return on; },
            get sent() { return sent; },
            get unsupported() { return unsupported; },     // 위치 명령이 아니어서 안 보낸 수
            set(v) { on = !!v; pend = {}; pace.stop(); if (on) { sent = 0; unsupported = 0; } },
            feed(line) {
                if (!on) return;
                for (const t of tokens(line)) {
                    const m = TOK.exec(t);
                    if (!m || (!(m[1] in pend) && Object.keys(pend).length >= MAX_AXES)) { unsupported++; continue; }
                    pend[m[1]] = t;
                }
                if (Object.keys(pend).length) pace.kick();
            },
        };
    }

    /**
     * 시청자 쪽. 기본 꺼짐 — 사용자가 직접 켜야만 기기가 움직인다.
     *   send(line)  기기로 보낸다 (PulseDevice.sendRemote)
     *   busy()      선택. 기기가 아직 앞 명령을 쓰는 중이면 true
     */
    function createReceiver(opts) {
        const now = opts.now || Date.now;
        let on = false, ratio = 1, pend = {}, pendSince = 0, recv = 0, lastAt = 0;
        let est = {};       // 축별 예상 위치: { from, to, t0, ms }

        function where(a, t) {
            const e = est[a];
            if (!e) return null;
            const k = Math.min(1, Math.max(0, (t - e.t0) / e.ms));
            return e.from + (e.to - e.from) * k;
        }
        const pace = pacer(() => {
            const t = now(), out = [];
            for (const a of Object.keys(pend)) {
                const to = 50 + (pend[a].pos - 50) * ratio;
                const at = where(a, t);
                const from = at == null ? 50 : at;
                let ms = Math.max(pend[a].ms, Math.abs(to - from) / MAX_SPEED * 1000);   // 너무 빠르면 늦춘다
                if (at == null) ms = Math.max(ms, FIRST_MS);
                else if (est[a].soft && t < est[a].soft) ms = Math.max(ms, est[a].soft - t);  // 첫 1초는 계속 부드럽게
                ms = Math.round(Math.min(MAX_MS, Math.max(1, ms)));
                const soft = at == null ? t + FIRST_MS : est[a].soft;
                est[a] = { from, to, t0: t, ms, soft };
                out.push(a + String(Math.max(0, Math.min(999, Math.round(to * 10)))).padStart(3, '0') + 'I' + ms);
            }
            pend = {}; pendSince = 0;
            if (out.length) opts.send(out.join(' '));
        }, () => !opts.busy || !opts.busy() || (pendSince && now() - pendSince >= STALL_MS), now);

        return {
            get on() { return on; },
            get recv() { return recv; },
            get lastAt() { return lastAt; },
            set(v) { on = !!v; pend = {}; pendSince = 0; est = {}; pace.stop(); },
            setRatio(pct) { const p = Number(pct); if (p >= 0 && p <= 100) ratio = p / 100; },
            /** 원격 한 줄. 하나라도 이상하면 줄 전체를 버린다 */
            feed(line) {
                const ms = tokens(line).map((t) => TOK.exec(t));
                if (!ms.length || ms.length > MAX_AXES || ms.some((m) => !m)) return false;
                lastAt = now();
                if (!on) return false;
                for (const m of ms) {
                    recv++;
                    pend[m[1]] = { pos: parseFloat('0.' + m[2]) * 100, ms: m[3] ? parseInt(m[3], 10) : DEF_MS };
                }
                if (!pendSince) pendSince = now();
                pace.kick();
                return true;
            },
        };
    }

    return { createSender, createReceiver, TICK_MS, MAX_SPEED, FIRST_MS, MAX_MS };
});
