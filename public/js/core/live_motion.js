/* PULSE 폰으로 상대 기기 조작 — 폰 센서 → 통화·방송 상대의 기기 (이용자 → 스트리머, 스트리머 → 이용자 공용)
 *   센서 변환은 motion_ctl.js, 전송 속도·급변 제한은 axis_sender.js, 마크업은 views/components/live_motion.ejs.
 *   나가는 줄은 슬라이더와 같은 축 위치 명령이다 — 새 신호 형식이 아니다.
 *   센서가 있는 터치 기기에서만 보인다. 설정(크기·감도·축)은 /support/motion 과 같은 저장값을 쓴다.
 *
 *   const motion = PulseLiveMotion.create({
 *       send: (line) => …,       // 상대에게 보낸다
 *       block: () => '',         // 지금 못 보내는 이유. 빈 문자열이면 보낼 수 있다
 *       hint: () => '',          // 선택. 보내고 있어도 상대가 안 움직이는 이유
 *   });
 *   motion.stop()                // 통화·방송이 끝날 때
 *
 * 멈추는 경우: 정지 버튼 · 화면 숨김 · 화면 떠남 · 센서 끊김 · block() 이 이유를 돌려줄 때.
 * 저절로 다시 시작하지 않는다.
 */
(function () {
    const $ = (id) => document.getElementById(id);
    const KEY = 'pulse_motion_cfg', AXES = ['L0', 'R0', 'R1', 'R2'];
    const CENTER = 'L050I1000 R050I1000 R150I1000 R250I1000';      // '신호 보내기'를 끌 때와 같은 줄

    function create(opts) {
        const none = { on: false, stop() {} };
        const box = $('lm-box'), M = window.PulseMotion, AX = window.PulseAxisSender;
        const phone = 'DeviceMotionEvent' in window && navigator.maxTouchPoints > 0
            && window.matchMedia('(pointer: coarse)').matches;
        if (!box || !M || !AX || !phone) return none;
        box.classList.remove('hidden');

        const btn = $('lm-toggle'), zero = $('lm-zero'), stEl = $('lm-state'), power = $('lm-power'), powerV = $('lm-power-v');
        let saved = {};
        try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) {}
        const cfg = Object.assign({ power: 0.3, sens: 1, range: 45, axes: { L0: true, R0: true, R1: false, R2: false } }, saved);
        const motion = M.create({ config: cfg });
        let on = false, starting = false, tx = null, loop = null, lastTick = 0, wake = null, listening = false, note = '', denied = false;

        power.value = Math.round(cfg.power * 100);
        powerV.textContent = power.value + '%';
        power.addEventListener('input', () => {
            cfg.power = Number(power.value) / 100;
            powerV.textContent = power.value + '%';
            motion.set(cfg);
            try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (_) {}
        });

        function render() {
            const why = opts.block();
            btn.textContent = on ? '■ 조작 멈추기' : '📱 폰으로 상대 기기 조작';
            btn.className = 'btn btn-sm ' + (on ? 'btn-secondary' : 'btn-primary');
            btn.disabled = starting || (!on && !!why);
            zero.classList.toggle('hidden', !on);
            stEl.textContent = starting ? '센서 확인 중…'
                : on ? ((opts.hint && opts.hint()) ? '⚠ ' + opts.hint() : '● 보내는 중 — 흔들면 왕복, 돌리면 회전')
                : why || note || '누른 순간의 폰 자세가 가운데가 됩니다';
        }

        // 센서 권한은 버튼을 누른 그 순간에만 물어볼 수 있다(아이폰). 거부로 답해도 값이 오는 브라우저가 있어
        // 여기서 막지 않고 '값이 실제로 오는지'로 판단한다 — /support/motion 과 같은 규칙.
        async function listen() {
            if (listening && !denied) return;
            denied = false;
            for (const E of [window.DeviceMotionEvent, window.DeviceOrientationEvent]) {
                if (E && typeof E.requestPermission === 'function') {
                    try { if (await E.requestPermission() !== 'granted') denied = true; } catch (_) { denied = true; }
                }
            }
            if (listening) return;
            listening = true;
            window.addEventListener('deviceorientation', (e) => motion.feedOrientation(e));
            window.addEventListener('devicemotion', (e) => motion.feedMotion(e.acceleration, e.accelerationIncludingGravity));
        }

        async function start() {
            if (on || starting || opts.block()) return;
            starting = true; note = ''; render();
            await listen();
            const t0 = Date.now();
            while (motion.tick(0).stale && Date.now() - t0 < 1500) await new Promise((r) => setTimeout(r, 100));
            starting = false;
            if (motion.tick(0).stale) {
                note = denied ? '⚠ 동작 센서 권한이 거부되었습니다. 브라우저 설정에서 허용하세요' : '⚠ 이 기기에서 움직임 센서를 읽을 수 없습니다';
            } else if (!document.hidden && !opts.block()) {
                motion.calibrate();
                tx = AX.create({ send: (line) => { if (on && !opts.block()) opts.send(line); }, interp: 100 });
                on = true;
                lastTick = performance.now();
                loop = setInterval(step, 33);
                if (navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => { if (on) wake = w; else w.release(); }).catch(() => {});
            }
            render();
        }

        function stop(msg) {
            if (!on) return;
            on = false;
            clearInterval(loop); loop = null;
            tx.stop(); tx = null;
            if (wake) { wake.release().catch(() => {}); wake = null; }
            if (!opts.block()) opts.send(CENTER);          // 상대 기기를 천천히 가운데로
            note = msg || '정지했습니다';
            render();
        }

        function step() {
            const why = opts.block();
            if (why) { stop(); note = ''; return; }        // 이유는 render 가 block() 에서 읽어 보여준다
            const t = performance.now(), r = motion.tick(Math.min(0.2, (t - lastTick) / 1000));
            lastTick = t;
            if (r.stale) { stop('센서 신호가 끊겨 멈췄습니다'); return; }
            for (const k of AXES) if (cfg.axes[k]) tx.set(k, r.pos[k]);
        }

        btn.addEventListener('click', () => { if (on) stop(); else start(); });
        zero.addEventListener('click', () => motion.calibrate());
        document.addEventListener('visibilitychange', () => { if (document.hidden) stop('화면이 꺼지거나 다른 앱으로 가서 멈췄습니다'); });
        window.addEventListener('pagehide', () => stop());
        setInterval(render, 500);          // 첫 그리기도 여기서 — 부르는 화면의 변수가 다 준비된 뒤라야 한다
        return { get on() { return on; }, stop };
    }

    window.PulseLiveMotion = { create };
})();
