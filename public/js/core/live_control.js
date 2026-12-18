/* PULSE 스트리머 기기 조종 (이용자 → 스트리머) — 함께보기 · 비공개 라이브 공용
 *   마크업은 views/components/live_control.ejs, 송신 제한은 axis_sender.js(33ms 병합·변화율 제한).
 *   스트리머 콘솔이 데이터채널로 보내는 ALLOW:1/0 에 따라 패널이 열리고 닫힌다 (1:1 통화와 같은 형식).
 *   받은 명령의 검증과 허용 여부 판단은 스트리머 콘솔(bj_console.js)이 한다.
 *
 *   const control = PulseLiveControl.create({ send: (line) => peer.send(line) });
 *   control.feed(line)  ALLOW 줄이면 처리하고 true
 *   control.stop()      통화가 끝났을 때
 */
(function () {
    const $ = (id) => document.getElementById(id);
    const KEYS = { ArrowUp:['L0',+5], ArrowDown:['L0',-5], ArrowLeft:['R0',-5], ArrowRight:['R0',+5], KeyW:['R2',+5], KeyS:['R2',-5] };

    function create(opts) {
        const panel = $('ctl-panel'), interpEl = $('ctl-interp'), interpV = $('ctl-interp-v'), sentEl = $('ctl-sent');
        const axes = { L0: $('ctl-L0'), R0: $('ctl-R0'), R2: $('ctl-R2') };
        if (!panel || !window.PulseAxisSender) return { allowed: false, feed: () => false, stop() {} };
        let allowed = false;
        const tx = window.PulseAxisSender.create({
            send: (line) => {
                if (!allowed) return;
                opts.send(line);
                sentEl.textContent = (tx.sentCount + 1).toLocaleString();
            },
            interp: parseInt(interpEl.value, 10),
        });
        function show(k, v) { axes[k].value = v; $('ctl-' + k + '-v').textContent = v; }
        function setAllowed(on) {
            if (allowed === on) return;
            allowed = on;
            panel.classList.toggle('hidden', !on);
            if (!on) {
                tx.stop();
                for (const k of Object.keys(axes)) show(k, 50);   // 스트리머 기기도 가운데로 돌아간다
            }
        }
        for (const k of Object.keys(axes)) {
            axes[k].addEventListener('input', () => {
                const v = parseInt(axes[k].value, 10);
                show(k, v);
                if (allowed) tx.set(k, v);
            });
        }
        interpEl.addEventListener('input', () => { interpV.textContent = interpEl.value; tx.setInterp(interpEl.value); });
        document.addEventListener('keydown', (e) => {
            if (!allowed || e.ctrlKey || e.altKey || e.metaKey) return;
            // 영상에 초점이 있으면 방향키는 탐색·음량이다
            const el = document.activeElement;
            if (el && ['INPUT', 'SELECT', 'TEXTAREA', 'VIDEO'].includes(el.tagName)) return;
            const m = KEYS[e.code]; if (!m) return;
            e.preventDefault();
            const v = Math.max(0, Math.min(99, parseInt(axes[m[0]].value, 10) + m[1]));
            show(m[0], v);
            tx.set(m[0], v);
        });
        return {
            get allowed() { return allowed; },
            feed(line) {
                const t = String(line).trim();
                if (!t.startsWith('ALLOW:')) return false;
                setAllowed(t.slice(6) === '1');
                return true;
            },
            stop() { setAllowed(false); },
        };
    }

    window.PulseLiveControl = { create };
})();
