/**
 * PULSE 축별 AUTO 페이더 — 순수 로직 (DOM·쿠키·브라우저 의존 없음)
 *
 * 이 파일 하나로 다른 프로젝트(데스크톱 앱, 다른 콘텐츠 사이트, Node)에 그대로 넣을 수 있다.
 * 브라우저 <script> 면 window.PulseAxisCore, CommonJS(require)면 module.exports.
 * 사용법·명령 형식: docs/axis-core.md
 *
 * 축 4개: L0(왕복, 기준축) · R0(회전) · R1(좌우) · R2(앞뒤)
 * 모드:  'src'  스크립트/스트리머 입력을 따라감 (페이더 = 증폭량, 100% = 원본, 줄이기만)
 *        'auto' 기기 자체 자동 움직임. 입력 무시 (페이더 = L0 속도 / R축 L0 연동 비율)
 *        'off'  중앙 정지. 입력 무시
 *
 * ── T-Code 명령 (두 저장소 계약 — 바꾸면 AI_NOTES RULES R-4 갱신) ───────────
 *   L0 AUTO : L0AUTOI#### — ms = 2000 − %×18 (0%=2000ms 가장 느림, 100%=200ms), 4자리 0채움
 *   R  AUTO : R0AUTOA##   — % 그대로, 2자리 0채움, 상한 99 (A100 은 펌웨어 미확인이라 보내지 않는다)
 *   리셋    : L050I1000 (1초에 걸쳐 중앙). 드라이버 normTok 이 L0500I1000 으로 정규화한다.
 *   AUTO 해제 전용 명령은 없다 — 그 축 리셋값을 보내면 해제된다.
 *   AUTO 명령은 반복 전송하지 않는다: AUTO 선택 시 / AUTO 상태에서 페이더 확정 시 / 기기 연결 시 1회.
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.PulseAxisCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const AXES = ['L0', 'R0', 'R1', 'R2'];
    const MODES = ['src', 'auto', 'off'];
    const RESET_MS = 1000;          // 리셋 이동 시간 — 순간이동 방지
    const PAUSE_MS = 300;
    const AUTO_FIRST_PCT = 50;      // AUTO 를 처음 고를 때 시작값 (갑자기 최고속으로 움직이지 않게)
    const SRC_DEFAULT_PCT = 100;    // 100% = 원본 그대로
    const STORE_KEY = 'pulse_axes';
    const STORE_VER = 1;

    const clampPct = (v) => { v = Math.round(Number(v)); return isNaN(v) ? null : Math.max(0, Math.min(100, v)); };

    /** L0 AUTO 명령 */
    function autoCmd(axis, pct) {
        const p = clampPct(pct); if (p == null) return '';
        if (axis === 'L0') return 'L0AUTOI' + String(2000 - p * 18).padStart(4, '0');
        return axis + 'AUTOA' + String(Math.min(99, p)).padStart(2, '0');
    }
    /** 리셋(중앙) 명령. 위치는 캐노니컬 2자리 — 드라이버가 와이어 자릿수로 정규화한다 */
    function resetCmd(axis, ms) { return axis + '50I' + (ms || RESET_MS); }

    /**
     * T-Code 위치 토큰 해석. 위치 숫자는 소수점 아래 자리다: L05=0.5, L050=0.50, L05000=0.5
     * 반환: { axis, pos(0~100 실수), iv(ms 문자열|null) } 또는 null(축 위치 토큰 아님 — AUTO·D1 등)
     */
    const TOK = /^([LR][0-9])(\d+)(?:I(\d+))?$/;
    function parseTok(tok) {
        const m = TOK.exec(tok);
        if (!m) return null;
        return { axis: m[1], pos: parseFloat('0.' + m[2]) * 100, iv: m[3] || null };
    }
    function fmtTok(axis, pos, iv) {
        const p = Math.max(0, Math.min(99.9, pos));
        return axis + String(Math.round(p * 10)).padStart(3, '0') + (iv ? 'I' + iv : '');
    }

    function defaultState() {
        const axes = {};
        for (const a of AXES) axes[a] = { mode: 'src', src: SRC_DEFAULT_PCT, auto: null };
        return { v: STORE_VER, axes, guideSeen: false };
    }

    function sanitize(raw) {
        const st = defaultState();
        if (!raw || typeof raw !== 'object' || !raw.axes) return st;
        for (const a of AXES) {
            const r = raw.axes[a]; if (!r) continue;
            if (MODES.indexOf(r.mode) >= 0) st.axes[a].mode = r.mode;
            const s = clampPct(r.src);  if (s != null) st.axes[a].src = s;
            const u = clampPct(r.auto); if (u != null && r.auto != null) st.axes[a].auto = u;
        }
        st.guideSeen = !!raw.guideSeen;
        return st;
    }

    /**
     * @param {object} opts
     *   send(line)        필수. 기기로 한 줄 보낸다 (예: PulseDevice.send)
     *   storage           선택. { get(key) → string|null, set(key, string) } — 쿠키·파일·localStorage 등
     *   onChange(fader)   선택. 상태가 바뀔 때마다 (UI 다시 그리기)
     */
    function createFader(opts) {
        opts = opts || {};
        if (typeof opts.send !== 'function') throw new Error('PulseAxisCore: send 함수가 필요합니다');
        const storage = opts.storage || null;
        const listeners = [];
        if (typeof opts.onChange === 'function') listeners.push(opts.onChange);

        let st = defaultState();
        if (storage) { try { st = sanitize(JSON.parse(storage.get(STORE_KEY) || 'null')); } catch (_) {} }

        // 이번 화면에서 입력이 있는 축 (스크립트에 있는 축 / 스트리머가 보내는 축). 저장하지 않는다.
        const available = {};

        function save() { if (storage) { try { storage.set(STORE_KEY, JSON.stringify(st)); } catch (_) {} } }
        function emit() { for (const cb of listeners) { try { cb(api); } catch (_) {} } }
        function tx(line) { if (line) { try { opts.send(line); } catch (_) {} } }

        /** 지금 실제로 적용되는 모드. src 인데 입력이 없는 축은 'idle'(아무것도 안 함) */
        function effMode(axis) {
            const m = st.axes[axis].mode;
            return (m === 'src' && !available[axis]) ? 'idle' : m;
        }

        /** 지금 페이더에 보이는 값 (모드별로 따로 기억한다) */
        function pctOf(axis) {
            const a = st.axes[axis];
            if (a.mode === 'auto') return a.auto == null ? AUTO_FIRST_PCT : a.auto;
            return a.src;
        }

        const api = {
            AXES: AXES.slice(),

            get(axis) {
                const a = st.axes[axis]; if (!a) return null;
                return { axis, mode: a.mode, effMode: effMode(axis), pct: pctOf(axis), available: !!available[axis] };
            },
            list() { return AXES.map((a) => api.get(a)); },

            setMode(axis, mode) {
                const a = st.axes[axis];
                if (!a || MODES.indexOf(mode) < 0) return;
                if (mode === 'src' && !available[axis]) return;      // 입력 없는 축은 src 선택 불가
                if (a.mode === mode) return;
                a.mode = mode;
                if (mode === 'auto') {
                    if (a.auto == null) a.auto = AUTO_FIRST_PCT;
                    tx(autoCmd(axis, a.auto));
                } else {
                    tx(resetCmd(axis));                              // AUTO 해제·끄기·입력 복귀 = 리셋
                }
                save(); emit();
            },

            /**
             * 페이더 값 변경.
             * @param commit false = 드래그 중(저장·전송 안 함), true = 손을 뗐을 때(저장 + AUTO면 1회 전송)
             */
            setPct(axis, pct, commit) {
                const a = st.axes[axis]; const p = clampPct(pct);
                if (!a || p == null || a.mode === 'off') return;
                if (a.mode === 'auto') {
                    a.auto = p;
                    if (commit) tx(autoCmd(axis, p));             // 드래그 중에는 보내지 않는다
                } else {
                    a.src = p;
                }
                if (commit) save();
                emit();
            },

            /** 이 축에 입력(스크립트/스트리머)이 있는지 화면이 알려준다 */
            setAvailable(axis, on) {
                if (!st.axes[axis] || !!available[axis] === !!on) return;
                available[axis] = !!on;
                emit();
            },

            /**
             * src 모드 축의 증폭 비율. null 이면 이 축 입력을 버린다(AUTO·끄기·미지원 축).
             * L1·L2 처럼 페이더가 없는 축은 1(원본 그대로).
             */
            ratio(axis) {
                const a = st.axes[axis];
                if (!a) return 1;
                if (a.mode !== 'src') return null;
                return a.src / 100;
            },

            /** 위치(0~100) 하나 성형. 중심 50 기준: out = 50 + (v − 50) × % */
            scale(axis, pos) {
                const r = api.ratio(axis);
                if (r == null) return null;
                return 50 + (pos - 50) * r;
            },

            /**
             * 입력 한 줄(다축 가능)을 걸러 낸다. 반환 '' 이면 보낼 것 없음.
             *   - AUTO·끄기 축 토큰은 버린다
             *   - src 축은 증폭(줄이기)
             *   - 축 위치 토큰이 아닌 것(D1 등)은 그대로 둔다
             * 입력에 등장한 축은 available 로 표시한다 (스트리머가 잡은 축 자동 감지).
             */
            filterLine(line, markAvailable) {
                const out = [];
                const toks = String(line == null ? '' : line).trim().split(/\s+/);
                for (const t of toks) {
                    if (!t) continue;
                    const p = parseTok(t);
                    if (!p) { out.push(t); continue; }
                    if (markAvailable && st.axes[p.axis] && !available[p.axis]) api.setAvailable(p.axis, true);
                    const v = api.scale(p.axis, p.pos);
                    if (v == null) continue;
                    out.push(api.ratio(p.axis) === 1 ? t : fmtTok(p.axis, v, p.iv));
                }
                return out.join(' ');
            },

            /** 스크립트 시작·끝 리셋 줄. AUTO 축은 빼고(풀리지 않게) 나머지 4축 전부 */
            resetLine(ms) {
                return AXES.filter((a) => st.axes[a].mode !== 'auto').map((a) => resetCmd(a, ms)).join(' ');
            },
            /** 일시정지 줄 — 입력을 따라가던 축만 중앙으로. AUTO·끄기 축에는 아무것도 보내지 않는다 */
            pauseLine(ms) {
                return AXES.filter((a) => effMode(a) === 'src').map((a) => resetCmd(a, ms || PAUSE_MS)).join(' ');
            },
            /** 기기가 (다시) 연결됐을 때 — AUTO 축에 AUTO 명령 1회씩 */
            onConnect() {
                for (const a of AXES) if (st.axes[a].mode === 'auto') tx(autoCmd(a, pctOf(a)));
            },

            /** 4축 모두 기본값으로 (스크립트 100%) — 리셋 줄도 보낸다 */
            resetAll() {
                st = Object.assign(defaultState(), { guideSeen: st.guideSeen });
                tx(AXES.map((a) => resetCmd(a)).join(' '));        // 리셋 줄이 AUTO 도 푼다
                save(); emit();
            },

            get guideSeen() { return st.guideSeen; },
            markGuideSeen() { st.guideSeen = true; save(); },

            onChange(cb) { if (typeof cb === 'function') listeners.push(cb); },
            /** 디버그·테스트용 스냅샷 */
            snapshot() { return JSON.parse(JSON.stringify(st)); },
        };
        return api;
    }

    return {
        createFader, autoCmd, resetCmd, parseTok, fmtTok,
        AXES, MODES, RESET_MS, AUTO_FIRST_PCT, SRC_DEFAULT_PCT, STORE_KEY,
    };
});
