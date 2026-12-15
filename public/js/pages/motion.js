/* 폰으로 조작 — 센서 → PulseMotion(변환) → PulseAxisSender(30Hz·급변 제한) → PulseDevice
 *
 * 안전 규칙 — 아래 경우는 전부 즉시 정지(DSTOP)한다:
 *   정지 버튼 · 화면이 숨음(다른 앱·화면 꺼짐) · 이 화면을 떠남 · 기기 연결 끊김 · 센서 값이 끊김
 * 다시 움직이려면 사용자가 '조작 시작'을 다시 눌러야 한다 (저절로 재개하지 않는다).
 */
(function () {
    const $ = (id) => document.getElementById(id);
    const Dev = window.PulseDevice, M = window.PulseMotion, AX = window.PulseAxisSender;
    if (!Dev || !M || !AX) return;

    const btnStart = $('mo-start'), btnStop = $('mo-stop'), btnZero = $('mo-zero');
    const stateEl = $('mo-state'), devEl = $('mo-dev'), warnEl = $('mo-warn');
    const AXES = [['L0', '왕복 — 흔들기'], ['R0', '회전 — 폰 돌리기'], ['R1', '좌우 — 옆으로 기울기'], ['R2', '앞뒤 — 앞으로 숙이기']];
    const KEY = 'pulse_motion_cfg';

    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) {}
    const cfg = Object.assign({ power: 0.3, sens: 1, range: 45, axes: { L0: true, R0: true, R1: false, R2: false } }, saved);
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (_) {} };

    const motion = M.create({ config: cfg });
    let tx = null, loop = null, running = false, listening = false, lastTick = 0, wake = null;

    // ── 설정 ──
    function bindRange(id, key, fmt, scale) {
        const el = $(id), lbl = $(id + '-v');
        el.value = cfg[key] * (scale || 1);
        const apply = () => { cfg[key] = Number(el.value) / (scale || 1); lbl.textContent = fmt(Number(el.value)); motion.set(cfg); save(); };
        el.addEventListener('input', apply); apply();
    }
    bindRange('mo-power', 'power', (v) => v + '%', 100);
    bindRange('mo-sens', 'sens', (v) => v.toFixed(1) + '×');
    bindRange('mo-range', 'range', (v) => v + '°');

    const axesEl = $('mo-axes'), barsEl = $('mo-bars'), bars = {};
    for (const [k, label] of AXES) {
        const lab = document.createElement('label');
        lab.style.cssText = 'display:flex;gap:6px;align-items:center;';
        const cb = document.createElement('input');
        cb.type = 'checkbox'; cb.checked = !!cfg.axes[k];
        cb.addEventListener('change', () => {
            cfg.axes[k] = cb.checked; save();
            if (!cb.checked && tx && Dev.isConnected) Dev.send(k + '50I500');   // 끈 축은 천천히 중앙으로
        });
        lab.append(cb, document.createTextNode(k + ' ' + label.split(' — ')[0]));
        axesEl.appendChild(lab);

        const row = document.createElement('div');
        row.innerHTML = `<div style="display:flex;justify-content:space-between;"><span>${k} · ${label}</span><span class="mono" data-v>50</span></div>
            <div style="height:8px;background:var(--bg-3,#2a2a33);border-radius:4px;position:relative;overflow:hidden;">
            <div data-b style="position:absolute;top:0;bottom:0;left:50%;width:3px;background:var(--c-pink,#FF2D5E);"></div></div>`;
        barsEl.appendChild(row);
        bars[k] = { v: row.querySelector('[data-v]'), b: row.querySelector('[data-b]'), row };
    }

    // ── 기기 상태 ──
    const needsPermission = typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
    function renderDev() {
        const s = Dev.getStatus();
        devEl.innerHTML = s.connected
            ? `<span style="color:var(--c-green);font-weight:600;">● 기기 연결됨</span> · ${s.kind === 'serial' ? 'USB' : 'BLE'} — 이 폰을 흔들어 움직입니다`
            : (s.bluetoothSupported || s.serialSupported)
                ? '상단 <strong>기기 연결</strong>에서 남성용 기기를 먼저 연결하세요.'
                : '⚠ 이 브라우저는 기기 연결을 지원하지 않습니다 (아이폰 등). 안드로이드 크롬이나 PC 크롬을 쓰세요.';
        const warn = [];
        if (Dev.inputConnected) warn.push('입력 기기(여성용)도 연결돼 있습니다 — 두 신호가 섞이지 않게 입력 기기의 "출력으로 전달"을 꺼 두세요.');
        warnEl.textContent = warn.join(' ');
        warnEl.style.display = warn.length ? '' : 'none';
        btnStart.disabled = !s.connected && !running;
    }
    Dev.onChange(() => {
        if (running && !Dev.isConnected) stop('기기 연결이 끊겨 멈췄습니다');
        renderDev();
    });
    renderDev();

    // ── 센서 ──
    function onOri(e) { motion.feedOrientation(e); }
    function onMot(e) { motion.feedMotion(e.acceleration, e.accelerationIncludingGravity); }
    let permNote = '';
    async function listen() {
        if (listening) return true;
        if (needsPermission) {             // 아이폰 — 버튼을 누른 그 순간에만 물어볼 수 있다
            // ⚠ 최신 크롬에도 이 함수가 있는데, 거부로 답해도 실제로는 값이 오는 경우가 있다.
            //   그래서 여기서 막지 않고 듣기를 붙인 뒤 '값이 실제로 오는지'로 판단한다.
            try {
                const a = await DeviceMotionEvent.requestPermission();
                const b = typeof DeviceOrientationEvent.requestPermission === 'function'
                    ? await DeviceOrientationEvent.requestPermission() : 'granted';
                if (a !== 'granted' || b !== 'granted') permNote = ' — 센서 권한이 거부되었습니다. 브라우저 설정에서 동작 센서를 허용하세요';
            } catch (e) { permNote = ' — 센서 권한 요청 실패: ' + e.message; }
        }
        window.addEventListener('deviceorientation', onOri);
        window.addEventListener('devicemotion', onMot);
        listening = true;
        return true;
    }

    // ── 시작·정지 ──
    async function start() {
        if (running) return;
        if (!Dev.isConnected) { stateEl.textContent = '기기를 먼저 연결하세요'; return; }
        btnStart.disabled = true;
        if (!(await listen())) { btnStart.disabled = false; return; }
        stateEl.textContent = '센서 확인 중…';
        const t0 = Date.now();
        while (!motion.hasSensor && Date.now() - t0 < 1500) await new Promise((r) => setTimeout(r, 100));
        if (!motion.hasSensor) {
            stateEl.textContent = '⚠ 움직임 센서를 읽을 수 없습니다' + (permNote || ' (PC 이거나 센서가 막혀 있음)');
            btnStart.disabled = false;
            return;
        }
        motion.calibrate();
        tx = AX.create({ send: (line) => { if (running && Dev.isConnected) Dev.send(line); }, interp: 100 });
        running = true;
        lastTick = performance.now();
        loop = setInterval(step, 33);
        try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch (_) { wake = null; }
        btnStart.classList.add('hidden');
        btnStop.classList.remove('hidden');
        btnZero.disabled = false;
        stateEl.textContent = '● 조작 중 — 폰을 흔들어 보세요';
    }

    function stop(msg) {
        const was = running;
        running = false;
        clearInterval(loop); loop = null;
        if (tx) { tx.stop(); tx = null; }
        if (was && Dev.isConnected) Dev.send('DSTOP');
        if (wake) { try { wake.release(); } catch (_) {} wake = null; }
        btnStop.classList.add('hidden');
        btnStart.classList.remove('hidden');
        btnZero.disabled = true;
        stateEl.textContent = msg || '정지했습니다';
        renderDev();
    }

    function step() {
        const t = performance.now(), dt = Math.min(0.2, (t - lastTick) / 1000);
        lastTick = t;
        const r = motion.tick(dt);
        if (r.stale) { stop('센서 신호가 끊겨 멈췄습니다'); return; }
        for (const [k] of AXES) {
            const on = !!cfg.axes[k], p = r.pos[k];
            bars[k].v.textContent = on ? p : '꺼짐';
            bars[k].b.style.left = p + '%';
            bars[k].row.style.opacity = on ? '1' : '0.35';
            if (on && tx) tx.set(k, p);
        }
        $('mo-shake').textContent = r.shake.toFixed(1);
        $('mo-freq').textContent = r.freq.toFixed(1);
    }

    btnStart.addEventListener('click', start);
    btnStop.addEventListener('click', () => stop());
    btnZero.addEventListener('click', () => { motion.calibrate(); stateEl.textContent = '● 지금 자세를 중앙으로 맞췄습니다'; });

    // 화면이 숨거나 떠나면 무조건 멈춘다 — 주머니 속에서 움직이면 안 된다
    document.addEventListener('visibilitychange', () => { if (document.hidden && running) stop('화면이 꺼지거나 다른 앱으로 가서 멈췄습니다'); });
    window.addEventListener('pagehide', () => { if (running) stop(); });
})();
