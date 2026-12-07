/**
 * PULSE 축별 AUTO 페이더 — 브라우저 화면 어댑터 (패널 · 처음 사용 안내 팝업 · 쿠키 저장소)
 *
 * 로직은 pulse-axis-core.js 에 있다. 이 파일은 그 위에 얹는 **선택** 부품이다 —
 * 다른 사이트·데스크톱 앱이 자체 화면을 쓰면 이 파일 없이 core 만 쓰면 된다.
 *
 *   const fader = PulseAxisCore.createFader({ send, storage: PulseAxisUI.cookieStorage() });
 *   PulseAxisUI.mount(document.getElementById('axis-panel'), fader, { sourceLabel: '스크립트' });
 *   PulseAxisUI.showGuideOnce(fader);     // 처음 기기를 작동할 때 1회
 *
 * 스타일은 .pax- 접두어로 한 번만 주입한다. 색은 사이트 CSS 변수를 쓰고 없으면 기본값.
 */
(function (root) {
    'use strict';

    const AXIS_NAMES = { L0: '왕복', R0: '회전', R1: '좌우', R2: '앞뒤' };

    /** 쿠키 저장소 — 브라우저 공통 1벌, 1년. (세션 저장 아님) */
    function cookieStorage(opts) {
        const days = (opts && opts.days) || 365;
        return {
            get(key) {
                const m = document.cookie.match(new RegExp('(?:^|; )' + key + '=([^;]*)'));
                return m ? decodeURIComponent(m[1]) : null;
            },
            set(key, val) {
                document.cookie = key + '=' + encodeURIComponent(val) +
                    '; max-age=' + (days * 86400) + '; path=/; SameSite=Lax';
            },
        };
    }

    const CSS = `
.pax{display:flex;flex-direction:column;gap:10px}
.pax-row{display:grid;grid-template-columns:52px minmax(0,1fr);gap:4px 10px;align-items:center}
.pax-name{font-size:12px;line-height:1.2}
.pax-name b{display:block;font-family:var(--font-mono,monospace);font-size:13px}
.pax-name span{color:var(--tx-3,#888)}
.pax-modes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
.pax-modes button{min-height:30px;padding:4px 2px;border-radius:8px;border:1px solid var(--border-soft,#333);
  background:transparent;color:var(--tx-2,#bbb);font-size:12px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pax-modes button.sel{background:var(--c-purple,#7B2DFF);border-color:var(--c-purple,#7B2DFF);color:#fff;font-weight:700}
.pax-modes button.sel.off{background:var(--bg-3,#333);border-color:var(--tx-3,#666)}
.pax-modes button:disabled{opacity:.35;cursor:not-allowed}
.pax-fader{grid-column:2;display:flex;align-items:center;gap:8px}
.pax-fader input{flex:1;min-width:0;accent-color:var(--c-purple,#7B2DFF)}
.pax-fader input:disabled{opacity:.35}
.pax-val{font-family:var(--font-mono,monospace);font-size:11px;color:var(--tx-2,#bbb);min-width:62px;text-align:right}
.pax-foot{display:flex;justify-content:space-between;gap:8px;font-size:11px;color:var(--tx-3,#888)}
.pax-foot button{background:none;border:none;color:inherit;text-decoration:underline;cursor:pointer;font-size:11px;padding:0}
.pax-guide-bg{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px}
.pax-guide{max-width:420px;width:100%;max-height:90vh;overflow:auto;background:var(--bg-2,#1C1C24);color:var(--tx-1,#fff);
  border:1px solid var(--border-soft,#333);border-radius:16px;padding:20px;font-size:14px;line-height:1.6}
.pax-guide h3{margin:0 0 10px;font-size:17px}
.pax-guide ul{margin:6px 0 12px;padding-left:18px}
.pax-guide li{margin:3px 0}
.pax-guide button{width:100%;min-height:44px;border:none;border-radius:10px;background:var(--c-purple,#7B2DFF);color:#fff;font-weight:700;font-size:15px;cursor:pointer}
`;
    function injectCss() {
        if (document.getElementById('pax-css')) return;
        const s = document.createElement('style'); s.id = 'pax-css'; s.textContent = CSS;
        document.head.appendChild(s);
    }

    function valueText(axis, st) {
        if (st.effMode === 'off') return '중앙 정지';
        if (st.effMode === 'idle') return '입력 없음';
        if (st.effMode === 'auto') return (axis === 'L0' ? '속도 ' : '비율 ') + st.pct + '%';
        return '크기 ' + st.pct + '%';
    }

    /**
     * 패널을 그린다.
     * @param opts.sourceLabel 첫 칸 이름 ('스크립트' | '스트리머' | '조종 기기')
     * @param opts.sourceDesc  안내 팝업용 설명 (예: '조종 기기가 보내는') — 생략 가능
     */
    function mount(el, fader, opts) {
        if (!el) return null;
        injectCss();
        const srcLabel = (opts && opts.sourceLabel) || '스크립트';
        el.classList.add('pax');
        el.innerHTML = '';
        const rows = {};

        for (const axis of fader.AXES) {
            const row = document.createElement('div');
            row.className = 'pax-row';
            row.innerHTML =
                `<div class="pax-name"><b>${axis}</b><span>${AXIS_NAMES[axis] || ''}</span></div>` +
                `<div class="pax-modes" role="group" aria-label="${axis} 모드">` +
                `<button type="button" data-m="src">${srcLabel}</button>` +
                `<button type="button" data-m="auto">AUTO</button>` +
                `<button type="button" data-m="off" class="off">끄기</button></div>` +
                `<div class="pax-fader"><input type="range" min="0" max="100" step="1" aria-label="${axis} 페이더">` +
                `<span class="pax-val"></span></div>`;
            const input = row.querySelector('input');
            row.querySelectorAll('button').forEach((b) => {
                b.addEventListener('click', () => fader.setMode(axis, b.getAttribute('data-m')));
            });
            input.addEventListener('input', () => fader.setPct(axis, input.value, false));   // 드래그 중: 전송 안 함
            input.addEventListener('change', () => fader.setPct(axis, input.value, true));   // 손 뗌: 1회 전송
            el.appendChild(row);
            rows[axis] = { row, input, val: row.querySelector('.pax-val'), btns: row.querySelectorAll('button') };
        }

        const foot = document.createElement('div');
        foot.className = 'pax-foot';
        foot.innerHTML = '<span>AUTO = 기기가 스스로 움직임</span><button type="button">기본값으로</button>';
        foot.querySelector('button').addEventListener('click', () => fader.resetAll());
        el.appendChild(foot);

        function render() {
            for (const axis of fader.AXES) {
                const st = fader.get(axis), r = rows[axis];
                r.btns.forEach((b) => {
                    const m = b.getAttribute('data-m');
                    const shown = st.effMode === 'idle' ? 'off' : st.mode;   // 입력 없는 src 는 '끄기'처럼 보이게
                    b.classList.toggle('sel', m === shown);
                    if (m === 'src') {
                        b.disabled = !st.available;
                        b.title = st.available ? '' : (srcLabel + '에 이 축이 없습니다');
                    }
                });
                const off = st.effMode === 'off' || st.effMode === 'idle';
                r.input.disabled = off;
                if (document.activeElement !== r.input) r.input.value = st.pct;
                r.val.textContent = valueText(axis, st);
            }
        }
        fader.onChange(render);
        render();
        return { render };
    }

    /** 처음 기기를 작동할 때 1회 띄우는 안내. 확인을 누르면 쿠키에 기록해 다시 안 띄운다 */
    function showGuideOnce(fader, opts) {
        if (fader.guideSeen || document.querySelector('.pax-guide-bg')) return;
        injectCss();
        const src = (opts && opts.sourceLabel) || '스크립트';
        const bg = document.createElement('div');
        bg.className = 'pax-guide-bg';
        bg.innerHTML =
            '<div class="pax-guide" role="dialog" aria-modal="true" aria-labelledby="pax-gt">' +
            '<h3 id="pax-gt">기기 움직임 조절 안내</h3>' +
            '<p>기기는 네 방향으로 움직입니다. 방향마다 따로 정할 수 있어요.</p>' +
            '<ul><li><b>L0</b> 왕복 · <b>R0</b> 회전 · <b>R1</b> 좌우 · <b>R2</b> 앞뒤</li></ul>' +
            '<p>방향마다 세 가지 중 하나를 고르세요.</p>' +
            '<ul>' +
            `<li><b>${src}</b> — ${(opts && opts.sourceDesc) || (src === '스트리머' ? '스트리머가 보내는' : '영상에 맞춘')} 움직임을 따라갑니다. ` +
            '막대로 움직임 <b>크기</b>를 줄일 수 있어요 (100% = 원래 그대로).</li>' +
            '<li><b>AUTO</b> — 기기가 스스로 움직입니다. 막대로 <b>속도</b>를 정해요. 처음에는 중간 속도로 시작합니다.</li>' +
            '<li><b>끄기</b> — 그 방향은 가운데에 멈춰 있습니다.</li>' +
            '</ul>' +
            `<p style="font-size:12px;opacity:.75">${src}에 없는 방향은 ${src} 칸을 고를 수 없어요. 설정은 이 브라우저에 저장됩니다.</p>` +
            '<button type="button">알겠어요</button></div>';
        bg.querySelector('button').addEventListener('click', () => { fader.markGuideSeen(); bg.remove(); });
        document.body.appendChild(bg);
        bg.querySelector('button').focus();
    }

    /**
     * 기기 연결 감지 도우미 — 연결되는 순간 AUTO 축 재전송 + 처음이면 안내.
     * @param dev PulseDevice (onChange/getStatus 를 가진 것)
     */
    function bindDevice(dev, fader, opts) {
        let was = false;
        function on(s) {
            const now = !!(s && s.connected);
            if (now && !was) { fader.onConnect(); showGuideOnce(fader, opts); }
            was = now;
        }
        on(dev.getStatus());
        dev.onChange(on);
    }

    root.PulseAxisUI = { mount, showGuideOnce, bindDevice, cookieStorage, AXIS_NAMES };
})(typeof self !== 'undefined' ? self : this);
