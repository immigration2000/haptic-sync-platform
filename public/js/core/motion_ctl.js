/* PULSE 폰 센서 조작 — 폰을 흔들고 돌리고 기울인 값을 기기 축 위치로 바꾼다 (순수 로직, DOM 없음)
 *
 *   흔들기 세기 → L0 왕복 속도   (MiraPlay Gesture Sync 'Auto' 모드와 같은 방식)
 *   폰 돌리기(alpha) → R0 회전 · 좌우 기울기(gamma) → R1 · 앞뒤 기울기(beta) → R2
 *
 * 시작할 때의 자세가 0점(중앙 50)이다. 출력은 0~99 위치값만 — 실제 전송 속도·급변 제한은
 * PulseAxisSender(30Hz · 초당 200 이동)가 한다. 여기서 따로 발명하지 않는다.
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.PulseMotion = api;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const SHAKE_DEAD = 1.5;     // m/s² — 이보다 약한 흔들림(손떨림·걷기)은 무시
    const SHAKE_FULL = 12;      // m/s² — 이 세기면 최고 속도
    const F_MIN = 0.4, F_MAX = 2.0;   // 왕복 횟수/초. 기기 급변 제한(초당 200) 때문에 더 빨라도 폭만 줄어든다
    const TILT_DEAD = 3;        // 도 — 이 안쪽 기울기는 중앙으로 본다
    const STALE_MS = 600;       // 이만큼 센서 값이 안 오면 멈춘다 (화면 꺼짐·권한 철회)

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const wrap180 = (d) => ((d % 360) + 540) % 360 - 180;

    function create(opts) {
        opts = opts || {};
        const now = opts.now || Date.now;
        const cfg = Object.assign({ power: 0.3, sens: 1, range: 45 }, opts.config || {});

        let base = null, ori = null, oriAt = 0, motAt = 0;
        let grav = null, env = 0, freq = 0, act = 0, phase = 0;
        const smooth = { R0: 0, R1: 0, R2: 0 };

        /** 흔들기 — acc: 중력 뺀 가속도(있으면), accG: 중력 포함 가속도 */
        function feedMotion(acc, accG) {
            let x, y, z;
            if (acc && acc.x != null) { x = acc.x; y = acc.y; z = acc.z; }
            else if (accG && accG.x != null) {
                // 중력 빼기 — 천천히 따라가는 평균을 중력으로 본다
                if (!grav) grav = { x: accG.x, y: accG.y, z: accG.z };
                for (const k of ['x', 'y', 'z']) grav[k] += (accG[k] - grav[k]) * 0.1;
                x = accG.x - grav.x; y = accG.y - grav.y; z = accG.z - grav.z;
            } else return;
            const mag = Math.sqrt(x * x + y * y + z * z);
            if (!Number.isFinite(mag)) return;                   // 센서 오류값 — 버린다
            env += (mag - env) * (mag > env ? 0.35 : 0.04);      // 빨리 오르고 천천히 내린다
            motAt = now();
        }

        function feedOrientation(o) {
            if (!o || o.beta == null) return;
            ori = { alpha: o.alpha || 0, beta: o.beta, gamma: o.gamma || 0 };
            if (!base) base = Object.assign({}, ori);
            oriAt = now();
        }

        function calibrate() { base = ori ? Object.assign({}, ori) : null; smooth.R0 = smooth.R1 = smooth.R2 = 0; }

        function tiltAxis(key, deg) {
            let d = Math.abs(deg) < TILT_DEAD ? 0 : deg - Math.sign(deg) * TILT_DEAD;
            d = clamp(d / Math.max(10, cfg.range), -1, 1);
            smooth[key] += (d - smooth[key]) * 0.25;            // 손떨림 완화
            return Math.round(50 + smooth[key] * 49 * cfg.power);
        }

        /** dt 초 만큼 진행하고 축별 목표 위치를 돌려준다 */
        function tick(dt) {
            const t = now();
            const stale = !oriAt || t - Math.max(oriAt, motAt) > STALE_MS;
            const s = env * cfg.sens;
            const k = s < SHAKE_DEAD ? 0 : clamp((s - SHAKE_DEAD) / (SHAKE_FULL - SHAKE_DEAD), 0, 1);
            const want = k > 0 ? F_MIN + (F_MAX - F_MIN) * k : freq;   // 멈추면 마지막 속도로 천천히 잦아든다
            freq += (want - freq) * Math.min(1, dt * 3);
            act += ((k > 0 && !stale ? 1 : 0) - act) * Math.min(1, dt * (k > 0 ? 4 : 1.5));
            phase = (phase + freq * dt) % 1;
            const out = { L0: Math.round(50 + Math.sin(phase * 2 * Math.PI) * 49 * cfg.power * act) };
            if (ori && base) {
                out.R0 = tiltAxis('R0', wrap180(ori.alpha - base.alpha));
                out.R1 = tiltAxis('R1', ori.gamma - base.gamma);
                out.R2 = tiltAxis('R2', ori.beta - base.beta);
            } else { out.R0 = out.R1 = out.R2 = 50; }
            return { pos: out, shake: s, level: k, freq: act > 0.05 ? freq : 0, stale };
        }

        return {
            feedMotion, feedOrientation, calibrate, tick,
            set(c) { Object.assign(cfg, c || {}); },
            get config() { return Object.assign({}, cfg); },
            get hasSensor() { return !!oriAt; },
        };
    }

    return { create, SHAKE_DEAD, SHAKE_FULL, F_MAX, STALE_MS };
});
