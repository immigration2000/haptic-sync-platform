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
 * ── AUTO 규칙 (2026-12-09 대표님 확정) ─────────────────────────────────────
 *   · 축에 데이터가 **없으면** 기본 AUTO (스크립트 파일이 아예 없으면 4축 모두 AUTO).
 *     이용자가 그 축을 끄면 '끄기'를 기억 → 다음 콘텐츠에서도 데이터 없는 동안 끄기 유지.  [저장]
 *   · 축에 데이터가 **있으면** 스크립트를 따라간다. 이용자가 AUTO·끄기를 골라도 **이번 콘텐츠에서만**. [저장 안 함]
 *   · AUTO 는 **재생 중에만** 움직인다: play() 때 보내고, 재생 중 모드·속도가 바뀌면 1회.
 *     pause()/end() 에서는 AUTO 축도 리셋으로 멈춘다.
 *
 * ── T-Code 명령 (두 저장소 계약 — 바꾸면 AI_NOTES RULES R-4 갱신) ───────────
 *   L0 AUTO : L0AUTOI#### — ms = 2000 − %×18 (0%=2000ms 가장 느림, 100%=200ms), 4자리 0채움
 *   R  AUTO : R0AUTOA##   — % 그대로, 2자리 0채움, 상한 99 (A100 은 펌웨어 미확인이라 보내지 않는다)
 *   리셋    : L050I1000 (1초에 걸쳐 중앙). 드라이버 normTok 이 L0500I1000 으로 정규화한다.
 *   AUTO 해제 전용 명령은 없다 — 그 축 리셋값을 보내면 해제된다 (2026-12-09 실기기 확인).
 *   AUTO 명령은 반복 전송하지 않는다.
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
    const PAUSE_MS = 300;           // 일시정지 때 스크립트 축 중앙 복귀
    const AUTO_FIRST_PCT = 50;      // AUTO 처음 시작값 (갑자기 최고속으로 움직이지 않게)
    const SRC_DEFAULT_PCT = 100;    // 100% = 원본 그대로
    const STORE_KEY = 'pulse_axes';
    const STORE_VER = 2;

    const clampPct = (v) => { if (v == null || v === '') return null; v = Math.round(Number(v)); return isNaN(v) ? null : Math.max(0, Math.min(100, v)); };

    /** AUTO 명령 */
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

    // 저장: 축별 { noData: 데이터 없을 때 'auto'|'off', src: 크기%, auto: 속도%|null }
    function defaultState() {
        const axes = {};
        for (const a of AXES) axes[a] = { noData: 'auto', src: SRC_DEFAULT_PCT, auto: null };
        return { v: STORE_VER, axes, guideSeen: false };
    }

    function sanitize(raw) {
        const st = defaultState();
        if (!raw || typeof raw !== 'object' || !raw.axes) return st;
        for (const a of AXES) {
            const r = raw.axes[a]; if (!r) continue;
            // v1(모드 하나만 저장)에서 온 값은 크기·속도만 살리고 모드는 새 규칙으로 다시 정한다
            if (raw.v === STORE_VER && (r.noData === 'auto' || r.noData === 'off')) st.axes[a].noData = r.noData;
            const s = clampPct(r.src);  if (s != null) st.axes[a].src = s;
            const u = clampPct(r.auto); if (u != null) st.axes[a].auto = u;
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

        // 이번 콘텐츠 한정 (저장하지 않는다)
        const available = {};      // 축 → 입력 데이터 있음
        const override = {};       // 데이터 있는 축에서 이용자가 고른 모드
        let playing = false;

        function save() { if (storage) { try { storage.set(STORE_KEY, JSON.stringify(st)); } catch (_) {} } }
        function emit() { for (const cb of listeners) { try { cb(api); } catch (_) {} } }
        function tx(line) { if (line) { try { opts.send(line); } catch (_) {} } }

        /** 지금 실제로 적용되는 모드 */
        function modeOf(axis) {
            if (available[axis]) return override[axis] || 'src';
            return st.axes[axis].noData;
        }
        function autoPct(axis) { const v = st.axes[axis].auto; return v == null ? AUTO_FIRST_PCT : v; }
        function pctOf(axis) { return modeOf(axis) === 'auto' ? autoPct(axis) : st.axes[axis].src; }

        /** 모드가 바뀐 축을 재생 중이면 기기에 반영 (멈춘 동안은 보내지 않는다 — 기기는 이미 중앙) */
        function applyChange(axis, before) {
            const after = modeOf(axis);
            if (!playing || before === after) return;
            if (after === 'auto') tx(autoCmd(axis, autoPct(axis)));
            else if (before === 'auto' || after === 'off') tx(resetCmd(axis));   // AUTO 해제·끄기 = 리셋
        }

        const api = {
            AXES: AXES.slice(),

            get(axis) {
                if (!st.axes[axis]) return null;
                return { axis, mode: modeOf(axis), pct: pctOf(axis), available: !!available[axis] };
            },
            list() { return AXES.map((a) => api.get(a)); },
            get playing() { return playing; },

            setMode(axis, mode) {
                if (!st.axes[axis] || MODES.indexOf(mode) < 0) return;
                const before = modeOf(axis);
                if (available[axis]) {
                    if (mode === 'src') delete override[axis]; else override[axis] = mode;   // 이번 콘텐츠만
                } else {
                    if (mode === 'src') return;                       // 데이터 없는 축은 src 불가
                    st.axes[axis].noData = mode;                      // 기억
                    save();
                }
                if (mode === 'auto' && st.axes[axis].auto == null) { st.axes[axis].auto = AUTO_FIRST_PCT; save(); }
                applyChange(axis, before);
                emit();
            },

            /**
             * 페이더 값 변경.
             * @param commit false = 드래그 중(저장·전송 안 함), true = 손을 뗐을 때(저장 + 재생 중 AUTO면 1회 전송)
             */
            setPct(axis, pct, commit) {
                const a = st.axes[axis]; const p = clampPct(pct);
                if (!a || p == null) return;
                const m = modeOf(axis);
                if (m === 'off') return;
                if (m === 'auto') {
                    a.auto = p;
                    if (commit && playing) tx(autoCmd(axis, p));      // 드래그 중에는 보내지 않는다
                } else {
                    a.src = p;
                }
                if (commit) save();
                emit();
            },

            /** 이 축에 입력 데이터(스크립트/스트리머)가 있는지. 데이터가 생기면 스크립트를 따라간다 */
            setAvailable(axis, on) {
                if (!st.axes[axis] || !!available[axis] === !!on) return;
                const before = modeOf(axis);
                available[axis] = !!on;
                delete override[axis];
                applyChange(axis, before);
                emit();
            },
            /**
             * 새 콘텐츠를 열 때 — 데이터 있는 축 목록을 한 번에 정하고, 이전 콘텐츠의 일시 선택을 지운다.
             * @param present { L0: true, ... } 또는 ['L0', ...]
             */
            setContent(present) {
                const has = Array.isArray(present) ? (a) => present.indexOf(a) >= 0 : (a) => !!(present && present[a]);
                const before = {}; for (const a of AXES) before[a] = modeOf(a);
                for (const a of AXES) { available[a] = has(a); delete override[a]; }
                for (const a of AXES) applyChange(a, before[a]);
                emit();
            },

            /** src 모드 축의 증폭 비율. null 이면 이 축 입력을 버린다(AUTO·끄기). 페이더 없는 축(L1·L2)은 1 */
            ratio(axis) {
                if (!st.axes[axis]) return 1;
                if (modeOf(axis) !== 'src') return null;
                return st.axes[axis].src / 100;
            },

            /** 위치(0~100) 하나 성형. 중심 50 기준: out = 50 + (v − 50) × % */
            scale(axis, pos) {
                const r = api.ratio(axis);
                if (r == null) return null;
                return 50 + (pos - 50) * r;
            },

            /**
             * 입력 한 줄(다축 가능)을 걸러 낸다. 반환 '' 이면 보낼 것 없음.
             *   - AUTO·끄기 축 토큰은 버린다 / src 축은 증폭(줄이기) / 축 위치 토큰이 아닌 것(D1 등)은 그대로
             * @param markAvailable true 면 입력에 나온 축을 '데이터 있음'으로 표시 (스트리머 축 자동 감지)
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

            // ── 재생 상태 — 화면이 부른다. 명령은 여기서 직접 보낸다 ──
            /** 재생 시작. 처음 시작(fromStart)이면 AUTO 아닌 축을 리셋하고, AUTO 축에 명령 1회씩 */
            play(fromStart) {
                if (playing) return;
                playing = true;
                if (fromStart) tx(AXES.filter((a) => modeOf(a) !== 'auto').map((a) => resetCmd(a)).join(' '));
                for (const a of AXES) if (modeOf(a) === 'auto') tx(autoCmd(a, autoPct(a)));
                emit();
            },
            /** 일시정지 — 스크립트 축은 빠르게 중앙, AUTO 축은 리셋으로 멈춘다. 끄기 축은 이미 중앙 */
            pause() {
                if (!playing) return;
                playing = false;
                const toks = [];
                for (const a of AXES) {
                    const m = modeOf(a);
                    if (m === 'src' && available[a]) toks.push(resetCmd(a, PAUSE_MS));
                    else if (m === 'auto') toks.push(resetCmd(a));
                }
                tx(toks.join(' '));
                emit();
            },
            /** 끝 — 4축 모두 리셋 */
            end() {
                playing = false;
                tx(AXES.map((a) => resetCmd(a)).join(' '));
                emit();
            },
            /** 기기가 (다시) 연결됐을 때 — 재생 중이면 AUTO 축에 1회씩 */
            onConnect() {
                if (!playing) return;
                for (const a of AXES) if (modeOf(a) === 'auto') tx(autoCmd(a, autoPct(a)));
            },

            /** 기본값으로 — 데이터 없는 축 AUTO, 크기 100%, 속도 미정(처음 50%) */
            resetAll() {
                const before = {}; for (const a of AXES) before[a] = modeOf(a);
                st = Object.assign(defaultState(), { guideSeen: st.guideSeen });
                for (const a of AXES) delete override[a];
                for (const a of AXES) applyChange(a, before[a]);
                save(); emit();
            },

            get guideSeen() { return st.guideSeen; },
            markGuideSeen() { st.guideSeen = true; save(); },

            onChange(cb) { if (typeof cb === 'function') listeners.push(cb); },
            /** 디버그·테스트용 스냅샷 */
            snapshot() { return JSON.parse(JSON.stringify({ st, available, override, playing })); },
        };
        return api;
    }

    return {
        createFader, autoCmd, resetCmd, parseTok, fmtTok,
        AXES, MODES, RESET_MS, PAUSE_MS, AUTO_FIRST_PCT, SRC_DEFAULT_PCT, STORE_KEY,
    };
});
