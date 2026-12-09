/* Content player — 영상 + funscript 다축 + 디바이스 송신 */
(function () {
    const CFG = window.__PLAYER__;
    if (!CFG) return;

    const video = document.getElementById('player-video');
    const fsAxesLbl = document.getElementById('fs-axes');
    const devStatusEl = document.getElementById('player-dev-status');
    const outMinSlider    = document.getElementById('out-min-slider');
    const outMinValue     = document.getElementById('out-min-value');
    const outMaxSlider    = document.getElementById('out-max-slider');
    const outMaxValue     = document.getElementById('out-max-value');
    const fsSpanLabel     = document.getElementById('fs-span-label');
    const strokeReset     = document.getElementById('stroke-reset');
    const vizLimit        = document.getElementById('viz-limit');
    const vizActual       = document.getElementById('viz-actual');
    const vizMarker       = document.getElementById('viz-marker');
    const vizSrc          = document.getElementById('viz-src');
    const vizSrcLbl       = document.getElementById('viz-src-lbl');
    const vizText         = document.getElementById('viz-text');
    const axisPanelEl     = document.getElementById('axis-panel');
    const vRange          = document.getElementById('vlimit');
    const vFill           = document.getElementById('v-fill');
    const vThumbMin       = document.getElementById('v-thumb-min');
    const vThumbMax       = document.getElementById('v-thumb-max');

    // 관리자 기본값(서버 설정) + 사용자 개별 조정(localStorage)
    const VR_ADMIN = Object.assign({ hFovDeg: 100, fisheyeFovDeg: 100, pitchDeg: 30, yawDeg: 0, eye: 'left' }, CFG.vrDefaults || {});
    const VR_LS = 'pulse_vr_view';
    function vrLoadUser() { try { return JSON.parse(localStorage.getItem(VR_LS)) || null; } catch (_) { return null; } }
    function vrSaveUser(p) { try { localStorage.setItem(VR_LS, JSON.stringify(p)); } catch (_) {} }
    function vrClearUser() { try { localStorage.removeItem(VR_LS); } catch (_) {} }

    function initVRReproject(video) {
        const canvas = document.getElementById('vr-canvas');
        const stage  = document.getElementById('vr-stage');
        if (!canvas || !window.VRReproject) return vrFallback(canvas, video);
        const initOpts = Object.assign({}, VR_ADMIN, vrLoadUser() || {});
        const vr = window.VRReproject.create(video, canvas, initOpts);
        if (!vr.ok) return vrFallback(canvas, video);
        vr.start();
        window.addEventListener('resize', () => vr.resize());
        document.addEventListener('fullscreenchange', () => setTimeout(() => vr.resize(), 50));
        setupVRControls(video, stage, canvas);
        setupAdjustPanel(vr);
    }

    // 사용자 화면 조절 패널 — ⚙ 버튼으로 토글, 변경은 localStorage에 저장(다음에도 유지)
    function setupAdjustPanel(vr) {
        const btn = document.getElementById('vr-adjust');
        const p = vr.getParams();
        const box = document.createElement('div');
        // 모바일에서는 이 패널을 화면 아래 시트로 바꾼다 — 클래스를 붙여 CSS 가 잡을 수 있게 한다.
        // (인라인 스타일이라 CSS 쪽에서 !important 로 덮는다. 영상 박스보다 패널이 커서
        //  `.vr-stage` 의 overflow:hidden 에 잘렸다 — 2026-11-25)
        box.className = 'vr-adjust-panel';
        box.style.cssText = 'position:absolute;right:12px;bottom:60px;z-index:6;background:rgba(18,12,28,.96);border:1px solid #7B2DFF;border-radius:10px;padding:12px 14px;width:250px;font:12px/1.5 system-ui,monospace;color:#fff;box-shadow:0 6px 24px rgba(0,0,0,.5);display:none';
        const row = (label, id, min, max, step, val) =>
            `<div style="margin:7px 0">
                <div style="display:flex;justify-content:space-between"><span>${label}</span><b id="${id}-v">${val}</b></div>
                <input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${val}" style="width:100%;accent-color:#7B2DFF">
            </div>`;
        box.innerHTML =
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">'
            +  '<b style="color:#B388FF">화면 조절</b><button id="vr-adj-close" style="background:none;border:none;color:#aaa;font-size:16px;cursor:pointer">✕</button>'
            + '</div>'
            + row('확대 (작을수록 크게)', 'tn-h', 50, 160, 1, p.hFovDeg)
            + row('직선 보정', 'tn-f', 60, 230, 1, p.fisheyeFovDeg)
            + row('상하 시점', 'tn-p', -80, 80, 1, p.pitchDeg)
            + row('좌우 시점', 'tn-y', -80, 80, 1, p.yawDeg)
            + '<button id="tn-reset" style="width:100%;margin-top:6px;padding:6px;background:#2a1f3d;color:#fff;border:1px solid #7B2DFF;border-radius:6px;cursor:pointer">기본값으로</button>';
        const stage = document.getElementById('vr-stage');
        (stage || document.body).appendChild(box);
        const $ = (id) => box.querySelector('#' + id);
        const persist = () => vrSaveUser(vr.getParams());
        const bind = (id, key) => $(id).addEventListener('input', (e) => {
            $(id + '-v').textContent = e.target.value;
            vr.setParams({ [key]: +e.target.value });
            persist();
        });
        bind('tn-h', 'hFovDeg'); bind('tn-f', 'fisheyeFovDeg'); bind('tn-p', 'pitchDeg'); bind('tn-y', 'yawDeg');
        $('tn-reset').addEventListener('click', () => {
            vr.setParams({ hFovDeg: VR_ADMIN.hFovDeg, fisheyeFovDeg: VR_ADMIN.fisheyeFovDeg, pitchDeg: VR_ADMIN.pitchDeg, yawDeg: VR_ADMIN.yawDeg });
            const q = vr.getParams();
            $('tn-h').value = q.hFovDeg; $('tn-h-v').textContent = q.hFovDeg;
            $('tn-f').value = q.fisheyeFovDeg; $('tn-f-v').textContent = q.fisheyeFovDeg;
            $('tn-p').value = q.pitchDeg; $('tn-p-v').textContent = q.pitchDeg;
            $('tn-y').value = q.yawDeg; $('tn-y-v').textContent = q.yawDeg;
            vrClearUser();   // 사용자 조정 초기화 → 관리자 기본값 사용
        });
        $('vr-adj-close').addEventListener('click', () => { box.style.display = 'none'; });
        if (btn) btn.addEventListener('click', () => {
            box.style.display = (box.style.display === 'none') ? 'block' : 'none';
        });
    }
    function vrFallback(canvas, video) {
        // WebGL 미지원/실패 → 원본 영상 + 네이티브 컨트롤로 폴백
        if (canvas) canvas.style.display = 'none';
        const c = document.getElementById('vr-controls'); if (c) c.style.display = 'none';
        video.style.cssText = 'width:100%;height:100%;z-index:2;';
        video.setAttribute('controls', 'controls');
    }
    function setupVRControls(video, stage, canvas) {
        const btnPlay = document.getElementById('vr-play');
        const seek    = document.getElementById('vr-seek');
        const timeEl  = document.getElementById('vr-time');
        const btnMute = document.getElementById('vr-mute');
        const btnFs   = document.getElementById('vr-fs');
        const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`; };
        let seeking = false;
        function sync() {
            btnPlay.textContent = video.paused ? '▶' : '⏸';
            btnMute.textContent = video.muted ? '🔇' : '🔊';
            if (!seeking && video.duration) {
                seek.value = (video.currentTime / video.duration) * 1000;
                timeEl.textContent = `${fmt(video.currentTime)} / ${fmt(video.duration)}`;
            }
        }
        const toggle = () => { video.paused ? video.play() : video.pause(); };
        btnPlay.addEventListener('click', toggle);
        if (canvas) canvas.addEventListener('click', toggle);
        btnMute.addEventListener('click', () => { video.muted = !video.muted; sync(); });
        btnFs.addEventListener('click', () => {
            if (document.fullscreenElement) document.exitFullscreen();
            else if (stage && stage.requestFullscreen) stage.requestFullscreen();
        });
        seek.addEventListener('input', () => { seeking = true; });
        seek.addEventListener('change', () => {
            if (video.duration) video.currentTime = (seek.value / 1000) * video.duration;
            seeking = false;
        });
        ['timeupdate', 'play', 'pause', 'loadedmetadata', 'volumechange'].forEach(ev => video.addEventListener(ev, sync));
        sync();
    }

    /**
     * 재생 속도 · 볼륨 (2026-10-09)
     *
     * 영상은 자동재생 정책 때문에 `muted` 로 시작한다 → 볼륨을 올리면 음소거를 푼다.
     * 음소거 상태로 자동재생 중인 영상을 **로드 시점에 스스로 음소거 해제하면** 브라우저가
     * 재생을 멈출 수 있으므로, 해제는 사용자가 슬라이더를 움직였을 때만 한다.
     *
     * ⚠ 속도를 바꾸면 T-Code 이동시간(interp)도 그만큼 줄어야 한다 — 그건 엔진이
     *   `video.playbackRate` 를 보고 처리한다 (funscript.js). 여기서 따로 손대지 않는다.
     */
    function setupRateVolume(v) {
        const rateEl = document.getElementById('pl-rate');
        const volEl  = document.getElementById('pl-vol');
        const volVal = document.getElementById('pl-vol-val');
        const mutedHint = document.getElementById('pl-muted-hint');
        if (!v || !rateEl || !volEl) return;

        const K_RATE = 'pulse_player_rate', K_VOL = 'pulse_player_vol';
        const store = (k, val) => { try { localStorage.setItem(k, String(val)); } catch (_) {} };
        const load  = (k, def) => { try { const s = localStorage.getItem(k); return s == null ? def : parseFloat(s); } catch (_) { return def; } };

        // ── 속도
        const rate0 = load(K_RATE, 1);
        if (rate0 > 0 && [...rateEl.options].some(o => parseFloat(o.value) === rate0)) rateEl.value = String(rate0);
        v.playbackRate = parseFloat(rateEl.value) || 1;
        rateEl.addEventListener('change', () => {
            const r = parseFloat(rateEl.value) || 1;
            v.playbackRate = r;
            store(K_RATE, r);
        });

        // ── 볼륨
        const vol0 = load(K_VOL, 100);
        volEl.value = String(Math.max(0, Math.min(100, isNaN(vol0) ? 100 : vol0)));
        v.volume = volEl.value / 100;
        const syncVol = () => {
            if (volVal) volVal.textContent = Math.round(v.volume * 100) + '%';
            if (document.activeElement !== volEl) volEl.value = String(Math.round(v.volume * 100));
            if (mutedHint) mutedHint.classList.toggle('hidden', !v.muted);
        };
        volEl.addEventListener('input', () => {
            v.volume = volEl.value / 100;
            if (v.volume > 0 && v.muted) v.muted = false;      // 사용자 조작이므로 여기서 해제해도 안전
            store(K_VOL, volEl.value);
            syncVol();
        });
        ['volumechange', 'loadedmetadata'].forEach(ev => v.addEventListener(ev, syncVol));
        // src 교체·되감기 후에도 속도가 1로 돌아가지 않게
        v.addEventListener('loadedmetadata', () => { v.playbackRate = parseFloat(rateEl.value) || 1; });
        syncVol();
    }
    setupRateVolume(video);

    // VR 재투영 시작 — 위의 const/함수 정의가 모두 끝난 뒤 호출 (TDZ 회피)
    if (CFG.type === 'vr') initVRReproject(video);

    let engine = null;

    if (!window.PulseDevice || !window.PulseFunscript || !window.PulseAxisCore) return;
    const Dev = window.PulseDevice;
    const FS  = window.PulseFunscript;

    // ─── 축별 AUTO 페이더 (pulse-axis-core / pulse-axis-ui) ───
    // 설정은 쿠키 1벌(브라우저 공통). 스크립트를 불러오면 있는 축만 [스크립트] 칸이 켜진다.
    const fader = window.PulseAxisCore.createFader({
        send: (line) => Dev.send(line),
        storage: window.PulseAxisUI ? window.PulseAxisUI.cookieStorage() : null,
    });
    if (window.PulseAxisUI) {
        window.PulseAxisUI.mount(axisPanelEl, fader, { sourceLabel: '스크립트' });
        window.PulseAxisUI.bindDevice(Dev, fader, { sourceLabel: '스크립트' });
    }

    // 디바이스 상태 표시
    function renderDev(s) {
        if (s.connected) {
            devStatusEl.innerHTML = `<span style="color: var(--c-green); font-weight: 600;">● 연결됨</span> · ${s.kind === 'serial' ? 'USB' : 'BLE'} · <span class="mono" style="font-size:11px;">${s.sentCount.toLocaleString()} cmd</span>`;
        } else {
            devStatusEl.innerHTML = `<span class="text-faint">우상단 메뉴에서 디바이스를 연결하세요.</span>`;
        }
    }
    renderDev(Dev.getStatus());
    Dev.onChange(renderDev);

    // ─── 스트로크 범위 (최소·최대) ───────────────
    // 강도·자동확장은 2026-12 축별 페이더로 대체됐다 (L0 페이더 = 크기).
    // 설정은 기기·취향에 묶이므로 브라우저에 저장한다 (VR 재투영 설정과 같은 방식)
    const STROKE_KEY = 'pulse_stroke_cfg';
    const STROKE_DEFAULT = { outMin: 0, outMax: 100 };

    // 두 손잡이의 최소 간격. 0이면 겹쳐서 **다시 잡을 수 없는 막다른 상태**가 된다.
    const MIN_SPAN = 10;

    let stroke = Object.assign({}, STROKE_DEFAULT);
    try {
        const saved = JSON.parse(localStorage.getItem(STROKE_KEY) || 'null');
        // 범위만 가져온다. 예전 버전이 저장한 gain·expand(강도)는 무시한다.
        if (saved) { stroke.outMin = saved.outMin; stroke.outMax = saved.outMax; }
    } catch (_) {}
    // 이전 버전이 저장해둔 잘못된 값(예: 0~0)을 여기서 바로잡는다.
    // 안 하면 화면을 열자마자 막다른 상태로 시작한다.
    (function normalizeSpan() {
        let lo = parseInt(stroke.outMin, 10); if (isNaN(lo)) lo = 0;
        let hi = parseInt(stroke.outMax, 10); if (isNaN(hi)) hi = 100;
        lo = Math.max(0, Math.min(100 - MIN_SPAN, lo));
        hi = Math.max(lo + MIN_SPAN, Math.min(100, hi));
        stroke.outMin = lo;
        stroke.outMax = hi;
    })();

    function saveStroke() {
        try { localStorage.setItem(STROKE_KEY, JSON.stringify(stroke)); } catch (_) {}
    }

    // 슬라이더 → 상태.
    // ⚠ 예전에는 손잡이가 교차하면 **민 쪽을 상대에 맞췄다**(lo = hi).
    //   그러면 두 손잡이가 같은 값이 되고, 그 뒤로는 min이 max를, max가 min을 서로 막아
    //   **어느 쪽도 움직일 수 없는 막다른 상태**가 됐다. 최대를 0까지 내리면 특히 확실히 걸렸다.
    //   지금은 반대로 — **민 쪽이 커서를 따라가고 상대를 밀어낸다.** 간격은 MIN_SPAN으로 유지한다.
    function pullFromUI(changed) {
        let lo = parseInt(outMinSlider.value, 10); if (isNaN(lo)) lo = 0;
        let hi = parseInt(outMaxSlider.value, 10); if (isNaN(hi)) hi = 100;
        if (hi - lo < MIN_SPAN) {
            if (changed === 'min') { lo = Math.min(lo, 100 - MIN_SPAN); hi = lo + MIN_SPAN; }
            else                   { hi = Math.max(hi, MIN_SPAN);       lo = hi - MIN_SPAN; }
            outMinSlider.value = lo;
            outMaxSlider.value = hi;
        }
        stroke.outMin = lo;
        stroke.outMax = hi;
        renderStroke();
        saveStroke();
    }

    function renderStroke() {
        if (!strokeUIReady) return;
        outMinValue.textContent   = stroke.outMin;
        outMaxValue.textContent   = stroke.outMax;
        if (vFill) {                         // 두 손잡이 사이를 채운다 (아래가 0)
            vFill.style.bottom = stroke.outMin + '%';
            vFill.style.height = (stroke.outMax - stroke.outMin) + '%';
        }
        if (vThumbMin) vThumbMin.style.bottom = stroke.outMin + '%';
        if (vThumbMax) vThumbMax.style.bottom = stroke.outMax + '%';
        renderViz();
    }

    /* 세로 이중 손잡이 — 값은 숨겨둔 range 입력에 넣어 기존 pullFromUI 흐름을 그대로 쓴다. */
    if (vRange && vThumbMin && vThumbMax) {
        let dragging = null;
        const valueAt = (clientY) => {
            const r = vRange.getBoundingClientRect();
            return Math.max(0, Math.min(100, Math.round(((r.bottom - clientY) / r.height) * 100)));
        };
        // 여기서 상대 손잡이에 걸어 막지 않는다. 그렇게 하면 값이 제자리에 머물러
        // 커서만 따로 노는 데다, 겹친 상태에서는 영영 못 빠져나온다.
        // 간격 유지는 pullFromUI가 (상대를 밀어내는 방식으로) 책임진다.
        const apply = (which, v) => {
            if (which === 'min') { outMinSlider.value = v; pullFromUI('min'); }
            else                 { outMaxSlider.value = v; pullFromUI('max'); }
        };
        const onMove = (e) => {
            if (!dragging) return;
            e.preventDefault();
            apply(dragging, valueAt(e.touches ? e.touches[0].clientY : e.clientY));
        };
        [vThumbMin, vThumbMax].forEach(function (el) {
            const start = (e) => { dragging = el.getAttribute('data-which'); e.preventDefault(); };
            el.addEventListener('mousedown', start);
            el.addEventListener('touchstart', start, { passive: false });
        });
        // 트랙을 누르면 가까운 손잡이가 거기로 온다.
        // ⚠ 전엔 `mousedown` 만 있어서 **폰에서는 트랙을 눌러도 아무 일도 없었다.**
        //   손잡이를 정확히 잡아 끄는 것만 됐는데, 18px 짜리를 손가락으로 집는 건 어렵다.
        const trackPress = (e) => {
            if (e.target === vThumbMin || e.target === vThumbMax) return;
            const y = e.touches ? e.touches[0].clientY : e.clientY;
            const v = valueAt(y);
            dragging = Math.abs(v - stroke.outMin) <= Math.abs(v - stroke.outMax) ? 'min' : 'max';
            e.preventDefault();          // 터치: 눌러서 그대로 끌 수 있게 스크롤을 막는다
            apply(dragging, v);
        };
        vRange.addEventListener('mousedown', trackPress);
        vRange.addEventListener('touchstart', trackPress, { passive: false });
        document.addEventListener('mousemove', onMove);
        document.addEventListener('touchmove', onMove, { passive: false });
        document.addEventListener('mouseup', () => { dragging = null; });
        document.addEventListener('touchend', () => { dragging = null; });
    }

    // 실제 움직임 범위 미리보기.
    // ⚠ 여기서 공식을 다시 구현하지 않는다. 엔진이 쓰는 shapeStroke를 그대로 호출해야
    //    공식이 바뀌어도 미리보기가 어긋나지 않는다.
    let strokeAxis = null;              // 로드된 L0 축 (진폭 lo/hi/span 보유)
    const pct = (v) => Math.max(0, Math.min(100, v)) + '%';

    function renderViz() {
        if (!vizLimit || !window.PulseFunscript) return;
        const FSx = window.PulseFunscript;

        // 세로 막대 — 아래가 0(얕음), 위가 100(깊음)이라 bottom/height로 배치한다
        vizLimit.style.bottom = pct(stroke.outMin);
        vizLimit.style.height = pct(stroke.outMax - stroke.outMin);

        if (!strokeAxis) {                       // 스크립트 로드 전
            vizActual.style.bottom = vizActual.style.height = '0%';
            if (vizSrc) vizSrc.style.height = '0%';
            if (vizSrcLbl) vizSrcLbl.textContent = '';
            if (vizText) vizText.textContent = '스크립트를 불러오면 실제 범위가 표시됩니다.';
            return;
        }

        // L0 가 AUTO·끄기면 스크립트를 따르지 않는다 — 막대 대신 상태를 말로 보여준다
        const r = fader.ratio('L0');
        if (r === null) {
            vizActual.style.bottom = vizActual.style.height = '0%';
            if (vizText) vizText.textContent = fader.get('L0').mode === 'auto'
                ? 'L0 AUTO — 기기가 스스로 움직입니다' : 'L0 끄기 — 가운데 정지';
            return;
        }
        // 원본의 최저·최고를 통과시키면 그게 곧 도달 가능한 양 끝이다.
        const a = FSx.shapeStroke(strokeAxis.lo, strokeAxis, stroke, r);
        const b = FSx.shapeStroke(strokeAxis.hi, strokeAxis, stroke, r);
        const lo = Math.max(0, Math.min(99, Math.min(a, b)));
        const hi = Math.max(0, Math.min(99, Math.max(a, b)));

        vizActual.style.bottom = pct(lo);
        vizActual.style.height = pct(hi - lo);

        // 원본 진폭 (비교용) — 트랙 옆 별도 열이라 막대와 겹치지 않는다
        if (vizSrc) {
            vizSrc.style.bottom = pct(strokeAxis.lo);
            vizSrc.style.height = pct(strokeAxis.span);
        }
        if (vizSrcLbl) {
            vizSrcLbl.textContent  = `원본 ${strokeAxis.lo}~${strokeAxis.hi}`;
            vizSrcLbl.style.bottom = pct(strokeAxis.lo + strokeAxis.span / 2);   // 구간 중앙에
        }

        const ratio = strokeAxis.span > 0 ? (hi - lo) / strokeAxis.span : 0;
        if (vizText) {
            const mid = ((lo + hi) / 2).toFixed(0);
            vizText.textContent = `실제 ${lo}~${hi} · 중심 ${mid} · 원본 대비 ${ratio.toFixed(2)}배`;
        }
    }
    fader.onChange(renderViz);

    const strokeUIReady = !!(outMinSlider && outMaxSlider);

    function pushToUI() {
        if (!strokeUIReady) return;
        outMinSlider.value    = stroke.outMin;
        outMaxSlider.value    = stroke.outMax;
        renderStroke();
    }
    pushToUI();

    if (strokeUIReady) {
        outMinSlider.addEventListener('input', () => pullFromUI('min'));
        outMaxSlider.addEventListener('input', () => pullFromUI('max'));
    }

    strokeReset && strokeReset.addEventListener('click', () => {
        stroke = Object.assign({}, STROKE_DEFAULT);
        pushToUI();
        saveStroke();
    });

    // ─── 재생 상태 → 페이더 (AUTO 는 재생 중에만 움직인다 — pulse-axis-core 규칙) ───
    //   처음 재생: AUTO 아닌 축 리셋 + AUTO 축 명령 / 일시정지: 스크립트 축 중앙 + AUTO 축 리셋 / 끝: 4축 리셋
    // ⚠ 스크립트가 없는 콘텐츠도 이 연결이 있어야 한다 (그때는 4축 모두 AUTO). 그래서 스크립트 로드보다 먼저 건다.
    let started = false, contentReady = false;   // 스크립트 축을 알기 전엔 재생 신호를 미룬다 (AUTO 4개가 먼저 나갔다 풀리는 것 방지)
    video.addEventListener('seeking', () => { engine && engine.resync(); });
    video.addEventListener('play',    () => { if (!contentReady) return; fader.play(!started); started = true; });
    video.addEventListener('pause',   () => { if (!video.ended) fader.pause(); if (vizMarker) vizMarker.style.opacity = '0.3'; });
    video.addEventListener('ended',   () => { started = false; fader.end(); if (vizMarker) vizMarker.style.opacity = '0'; });
    // 자동 재생 등으로 이미 재생 중이면 지금 시작한 것으로 친다
    // 페이지를 떠날 때 재생 중이면 4축 리셋(AUTO 해제). USB 는 device.js 가 idle 을 쓰고, 블루투스는 여기서 보내 본다(끊기기 전에 나가면 다행).
    window.addEventListener('pagehide', () => { if (fader.playing) fader.end(); });
    function syncPlaying() { contentReady = true; if (!video.paused && !video.ended && !fader.playing) { fader.play(!started); started = true; } }

    if (!CFG.fsPath) {
        fsAxesLbl.textContent = '스크립트 없음 — 4축 AUTO';
        fader.setContent([]);
        syncPlaying();
        return;
    }

    FS.loadMultiAxis(CFG.fsPath).then((axes) => {
        const present = Object.keys(axes);
        // 로드 실패도 '스크립트 없음'과 같이 다룬다 (4축 AUTO)
        fader.setContent(present);
        syncPlaying();
        if (!present.length) { fsAxesLbl.textContent = '로드 실패 — 4축 AUTO'; return; }
        fsAxesLbl.textContent = present.join(' · ');

        // 스크립트가 실제로 쓰는 폭을 보여준다 — "왜 조금만 움직이는지"가 여기서 드러난다
        const L0 = axes.L0;
        if (fsSpanLabel) fsSpanLabel.textContent = L0 ? '' : 'L0 스트로크 축 없음';

        strokeAxis = L0 || null;
        renderStroke();

        engine = new FS.MultiAxisEngine({
            video,
            axes,
            axisRatio: (k) => fader.ratio(k),       // AUTO·끄기 축은 null → 스크립트 무시
            shapeGetter: () => stroke,
            sendOnce: true,
            onCommand: (cmd, triggered) => {
                Dev.send(cmd);
                // 재생 중 현재 위치 표시 — L0만
                if (!vizMarker) return;
                for (const t of triggered) {
                    if (t.axis !== 'L0') continue;
                    vizMarker.style.bottom  = pct(t.pos);
                    vizMarker.style.opacity = '1';
                }
            },
        });
        engine.start();
    });


    // 시청 위치 트래킹 (5초마다, 그리고 종료/이탈 시)
    let saveTimer = setInterval(saveProgress, 5000);
    function saveProgress() {
        if (!CFG.contentId) return;   // BJ 개인 영상 등 콘텐츠 ID 없으면 기록 안 함
        if (!video.currentTime) return;
        fetch('/content/track-watch', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-csrf-token': (document.querySelector('meta[name=csrf-token]') || {}).content || '',
            },
            body: JSON.stringify({ contentId: CFG.contentId, position: video.currentTime }),
            keepalive: true,
        }).catch(() => {});
    }
    window.addEventListener('beforeunload', saveProgress);
})();
