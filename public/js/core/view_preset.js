/* 시청자 화면 표시 프리셋 — 받은 영상을 "내 화면에 맞게" 보는 도구 (2026-11-25)
 *
 * 왜 있는가:
 *   라이브 방송·통화에서 시청자는 **상대가 보내는 화면을 그대로** 받는다. 카메라가 세로로
 *   놓였거나 4:3 이거나 피사체가 한쪽에 치우쳐 있어도 시청자가 할 수 있는 게 없었다.
 *   `<video>` 태그 하나에 `aspect-ratio:16/9` 가 박혀 있어서 전체화면 버튼조차 없었다.
 *   폰에서는 특히 심하다 — 세로로 든 폰에 가로 영상이 작게 박혀 나온다.
 *
 * 무엇을 하나:
 *   영상 위에 작은 막대를 띄우고 **표시 방식만** 바꾼다. 스트림·WebRTC·기기 전송은
 *   전혀 건드리지 않는다 (CSS transform / object-fit 뿐이다).
 *     프리셋 — 기본(맞추기) · 꽉 채우기 · 확대 · 세로 채우기
 *     세부   — 회전 / 좌우반전 / 확대(1~4x, 끌어서 이동) / 전체화면
 *   선택은 localStorage 에 화면 종류별로 남는다 (`key`).
 *
 * 쓰는 쪽:
 *   PulseViewPreset.attach(document.getElementById('bj-video'), { key: 'watch' });
 *   → 이미 붙었으면 무시한다(중복 호출 안전). 비디오가 없으면 그냥 아무 일도 안 한다.
 *
 * ⚠ 영상 요소의 **부모**에 overflow:hidden / position:relative 를 건다. 부모 안에
 *   다른 오버레이(내 캠 PiP 등)가 있어도 경계 안에 있으면 영향 없다.
 */
(function () {
    'use strict';

    var PRESETS = {
        fit:   { label: '맞추기',    fit: 'contain', zoom: 1,   rotate: 0,  mirror: false },
        fill:  { label: '꽉 채우기', fit: 'cover',   zoom: 1,   rotate: 0,  mirror: false },
        zoom:  { label: '확대',      fit: 'cover',   zoom: 1.6, rotate: 0,  mirror: false },
        tall:  { label: '세로 채움', fit: 'cover',   zoom: 1,   rotate: 90, mirror: false },
    };
    var ZOOM_MIN = 1, ZOOM_MAX = 4;

    function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

    function load(key) {
        try {
            var raw = localStorage.getItem('pulse_vp_' + key);
            if (!raw) return null;
            var o = JSON.parse(raw);
            return (o && typeof o === 'object') ? o : null;
        } catch (_) { return null; }
    }
    function save(key, st) {
        try { localStorage.setItem('pulse_vp_' + key, JSON.stringify(st)); } catch (_) {}
    }

    function css() {
        if (document.getElementById('pulse-vp-css')) return;
        var s = document.createElement('style');
        s.id = 'pulse-vp-css';
        s.textContent = [
            '.vp-bar{position:absolute;z-index:6;right:8px;bottom:8px;display:flex;align-items:center;gap:6px;',
            '  background:rgba(0,0,0,.6);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);',
            '  border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:5px 7px;max-width:calc(100% - 16px);}',
            '.vp-bar.vp-closed{padding:5px;}',
            // flex:none 이 없으면 버튼이 **줄어들어 글자가 잘린다**(폰에서 '맞추기' 가 38px 로 눌림)
            '.vp-bar button{flex:none;background:none;border:none;color:rgba(255,255,255,.85);font-size:12px;line-height:1;',
            '  padding:8px 9px;border-radius:999px;cursor:pointer;font-family:inherit;white-space:nowrap;min-width:34px;min-height:34px;}',
            '.vp-bar button:hover{background:rgba(255,255,255,.12);}',
            '.vp-bar button.on{background:rgba(255,45,94,.85);color:#fff;}',
            // 좁은 화면에서는 가로 스크롤보다 **두 줄로 펴는** 쪽이 찾기 쉽다 (숨은 스크롤은 아무도 모른다)
            '.vp-group{display:flex;align-items:center;justify-content:flex-end;gap:2px;flex-wrap:wrap;}',
            '.vp-group[hidden]{display:none;}',
            '.vp-sep{width:1px;height:18px;background:rgba(255,255,255,.18);flex:none;}',
            '.vp-zoomed{cursor:grab;}.vp-zoomed:active{cursor:grabbing;}',
            '@media (max-width:700px){.vp-bar{right:6px;bottom:6px;gap:4px;}',
            '  .vp-bar button{font-size:12px;padding:9px 10px;min-width:38px;min-height:38px;}}',
        ].join('\n');
        document.head.appendChild(s);
    }

    function attach(video, opts) {
        if (!video || video.dataset.vpOn === '1') return null;
        var box = video.parentNode;
        if (!box) return null;
        css();
        video.dataset.vpOn = '1';

        var key = (opts && opts.key) || 'default';
        // ⚠ PRESETS 항목을 그대로 펴 넣으면 `label` 까지 상태에 섞여 저장된다 — 필요한 값만 가져온다
        var st = Object.assign({
            preset: 'fit',
            fit:    PRESETS.fit.fit,
            zoom:   PRESETS.fit.zoom,
            rotate: PRESETS.fit.rotate,
            mirror: PRESETS.fit.mirror,
            px: 0, py: 0,
        }, load(key) || {});

        if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
        box.style.overflow = 'hidden';

        // ── 적용 ────────────────────────────────────────────
        function apply() {
            video.style.objectFit = st.fit;
            // 90°/270° 로 돌리면 가로·세로가 바뀐다 — 박스 안에 들어오게 비율만큼 줄인다.
            var turn = ((st.rotate % 360) + 360) % 360;
            var swap = (turn === 90 || turn === 270);
            var w = box.clientWidth || video.clientWidth || 1;
            var h = box.clientHeight || video.clientHeight || 1;
            var rotFit = swap ? Math.min(w / h, h / w) : 1;
            var z = clamp(st.zoom, ZOOM_MIN, ZOOM_MAX);
            // 확대했을 때만 이동을 허용하고, 확대 배율에 비례해 이동 범위를 제한한다
            var lim = Math.max(0, (z - 1) * 0.5);
            st.px = clamp(st.px, -lim, lim);
            st.py = clamp(st.py, -lim, lim);
            video.style.transformOrigin = 'center center';
            video.style.transform =
                'translate(' + (st.px * 100) + '%,' + (st.py * 100) + '%)' +
                ' rotate(' + turn + 'deg)' +
                ' scale(' + (z * rotFit) + ')' +
                (st.mirror ? ' scaleX(-1)' : '');
            video.classList.toggle('vp-zoomed', z > 1);
            paint();
            save(key, st);
        }

        function setPreset(name) {
            var p = PRESETS[name];
            if (!p) return;
            st.preset = name; st.fit = p.fit; st.zoom = p.zoom; st.rotate = p.rotate;
            st.mirror = p.mirror; st.px = 0; st.py = 0;
            apply();
        }
        /** 세부 조정은 '사용자 지정' 으로 표시한다 — 프리셋 버튼이 거짓으로 켜져 있지 않게 */
        function tweak(fn) { fn(); st.preset = ''; apply(); }

        // ── UI ──────────────────────────────────────────────
        var bar = document.createElement('div');
        bar.className = 'vp-bar vp-closed';
        // 브라우저 기본 컨트롤이 켜진 영상(통화 화면)은 아래쪽에 재생 막대가 깔린다 — 그 위로 올린다
        if (video.controls) bar.style.bottom = '56px';
        var btnToggle = document.createElement('button');
        btnToggle.type = 'button';
        btnToggle.title = '화면 표시';
        btnToggle.setAttribute('aria-label', '화면 표시 설정');
        btnToggle.textContent = '🖼';
        var group = document.createElement('div');
        group.className = 'vp-group';
        group.hidden = true;

        var presetBtns = {};
        Object.keys(PRESETS).forEach(function (name) {
            var b = document.createElement('button');
            b.type = 'button'; b.textContent = PRESETS[name].label;
            b.addEventListener('click', function (e) { e.stopPropagation(); setPreset(name); });
            group.appendChild(b);
            presetBtns[name] = b;
        });
        group.appendChild(Object.assign(document.createElement('span'), { className: 'vp-sep' }));

        function mkBtn(text, title, onClick) {
            var b = document.createElement('button');
            b.type = 'button'; b.textContent = text; b.title = title;
            b.setAttribute('aria-label', title);
            b.addEventListener('click', function (e) { e.stopPropagation(); onClick(); });
            group.appendChild(b);
            return b;
        }
        mkBtn('↻', '90° 회전', function () { tweak(function () { st.rotate = (st.rotate + 90) % 360; }); });
        var btnMirror = mkBtn('⇄', '좌우반전', function () { tweak(function () { st.mirror = !st.mirror; }); });
        mkBtn('−', '축소', function () { tweak(function () { st.zoom = clamp(st.zoom - 0.2, ZOOM_MIN, ZOOM_MAX); }); });
        mkBtn('+', '확대', function () { tweak(function () { st.zoom = clamp(st.zoom + 0.2, ZOOM_MIN, ZOOM_MAX); }); });
        var btnFull = mkBtn('⛶', '전체화면', function () {
            // requestFullscreen/exitFullscreen 은 **프라미스를 거부**한다(권한·제스처 없음) —
            // try/catch 로는 안 잡혀 콘솔에 Unhandled rejection 이 남는다. catch 를 붙여야 한다.
            var p = null;
            try {
                if (document.fullscreenElement) p = document.exitFullscreen();
                else if (box.requestFullscreen) p = box.requestFullscreen();
                else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();   // iOS Safari
            } catch (_) {}
            if (p && typeof p.catch === 'function') p.catch(function () {});
        });

        bar.appendChild(group);
        bar.appendChild(btnToggle);
        box.appendChild(bar);

        btnToggle.addEventListener('click', function (e) {
            e.stopPropagation();
            group.hidden = !group.hidden;
            bar.classList.toggle('vp-closed', group.hidden);
            if (!group.hidden) apply();          // 열 때 회전 보정값을 현재 크기로 다시 계산
        });

        function paint() {
            Object.keys(presetBtns).forEach(function (n) {
                presetBtns[n].classList.toggle('on', st.preset === n);
            });
            btnMirror.classList.toggle('on', !!st.mirror);
            btnFull.textContent = document.fullscreenElement ? '⤢' : '⛶';
        }

        // ── 확대 상태에서 끌어 이동 ──────────────────────────
        var drag = null;
        video.addEventListener('pointerdown', function (e) {
            if (clamp(st.zoom, ZOOM_MIN, ZOOM_MAX) <= 1) return;
            drag = { x: e.clientX, y: e.clientY, px: st.px, py: st.py };
            try { video.setPointerCapture(e.pointerId); } catch (_) {}
        });
        video.addEventListener('pointermove', function (e) {
            if (!drag) return;
            var w = box.clientWidth || 1, h = box.clientHeight || 1;
            st.px = drag.px + (e.clientX - drag.x) / w;
            st.py = drag.py + (e.clientY - drag.y) / h;
            apply();
        });
        function endDrag() { drag = null; }
        video.addEventListener('pointerup', endDrag);
        video.addEventListener('pointercancel', endDrag);
        // 두 번 누르면 원래대로 — 확대/이동으로 길을 잃었을 때의 탈출구
        video.addEventListener('dblclick', function () { setPreset('fit'); });

        document.addEventListener('fullscreenchange', function () { setTimeout(apply, 60); });
        window.addEventListener('resize', function () { apply(); });
        // 영상 크기를 알게 된 뒤 회전 보정값이 바뀐다
        video.addEventListener('loadedmetadata', apply);

        apply();
        return {
            setPreset: setPreset,
            get state() { return Object.assign({}, st); },
            destroy: function () { bar.remove(); video.dataset.vpOn = ''; video.style.transform = ''; },
        };
    }

    window.PulseViewPreset = { attach: attach, PRESETS: PRESETS };
})();
