/* pulse-axis-core 테스트 — 브라우저·Node 어디서든 돈다 (외부 라이브러리 없음)
 *   Node:     node tests/axis-core.test.js
 *   브라우저: tests/axis-core.test.html 을 연다 (드라이버 정규화까지 함께 확인)
 */
(function () {
    const C = (typeof PulseAxisCore !== 'undefined') ? PulseAxisCore
        : require('../public/js/core/pulse-axis-core.js');
    const results = [];
    function eq(name, got, want) {
        const ok = JSON.stringify(got) === JSON.stringify(want);
        results.push({ name, ok, got, want });
    }
    function memStore() { const m = {}; return { get: (k) => (k in m ? m[k] : null), set: (k, v) => { m[k] = v; }, m }; }
    function mk(store) { const sent = []; const f = C.createFader({ send: (l) => sent.push(l), storage: store || memStore() }); return { f, sent }; }
    const modes = (f) => f.AXES.map((a) => f.get(a).mode).join(',');

    // ── 명령 형식 ──
    eq('L0 60% → I0920', C.autoCmd('L0', 60), 'L0AUTOI0920');
    eq('L0 0% → I2000', C.autoCmd('L0', 0), 'L0AUTOI2000');
    eq('L0 100% → I0200', C.autoCmd('L0', 100), 'L0AUTOI0200');
    eq('R0 50%', C.autoCmd('R0', 50), 'R0AUTOA50');
    eq('R2 100% → A99 상한', C.autoCmd('R2', 100), 'R2AUTOA99');
    eq('R0 5% → A05', C.autoCmd('R0', 5), 'R0AUTOA05');
    eq('리셋', C.resetCmd('R0'), 'R050I1000');
    eq('AUTO 토큰은 위치 토큰 아님', C.parseTok('L0AUTOI0920'), null);

    // ── 규칙 1: 데이터 없으면 AUTO, 있으면 스크립트 ──
    let { f, sent } = mk();
    eq('스크립트 없음 → 4축 AUTO', modes(f), 'auto,auto,auto,auto');
    f.setContent(['L0']);
    eq('L0 만 있음 → L0 스크립트, 나머지 AUTO', modes(f), 'src,auto,auto,auto');
    eq('멈춘 동안은 아무것도 안 보냄', sent.length, 0);

    // ── 규칙 2: AUTO 는 재생 중에만 ──
    f.play(true);
    eq('재생 시작 → 리셋(AUTO 아닌 축) + AUTO 1회씩', sent, ['L050I1000', 'R0AUTOA50', 'R1AUTOA50', 'R2AUTOA50']);
    sent.length = 0;
    f.setPct('R0', 70, false); f.setPct('R0', 80, false);
    eq('드래그 중 전송 없음', sent.length, 0);
    f.setPct('R0', 80, true);
    eq('재생 중 손 뗄 때 1회', sent, ['R0AUTOA80']);
    sent.length = 0;
    f.pause();
    eq('일시정지 → 스크립트 축 빠르게, AUTO 축 리셋', sent, ['L050I300 R050I1000 R150I1000 R250I1000']);
    sent.length = 0;
    f.setPct('R0', 30, true);
    eq('멈춘 동안 속도 바꿔도 안 보냄', sent.length, 0);
    f.play();
    eq('이어서 재생 → 리셋 없이 AUTO 만', sent, ['R0AUTOA30', 'R1AUTOA50', 'R2AUTOA50']);
    sent.length = 0;
    f.end();
    eq('끝 → 4축 리셋', sent, ['L050I1000 R050I1000 R150I1000 R250I1000']);

    // ── 규칙 3: 데이터 없는 축에서 끄면 기억 ──
    const store = memStore();
    ({ f, sent } = mk(store));
    f.setContent([]);
    f.play(true); sent.length = 0;
    f.setMode('R1', 'off');
    eq('재생 중 AUTO 끄기 = 리셋', sent, ['R150I1000']);
    let g = mk(store).f;
    g.setContent(['L0']);
    eq('다음 콘텐츠에도 R1 끄기 유지', g.get('R1').mode, 'off');
    g.setContent(['L0', 'R1']);
    eq('R1 데이터 있는 콘텐츠에선 스크립트', g.get('R1').mode, 'src');
    g.setContent(['L0']);
    eq('다시 데이터 없으면 끄기로', g.get('R1').mode, 'off');
    g.setMode('R1', 'auto');
    eq('AUTO 다시 켜면 그것도 기억', mk(store).f.get('R1').mode, 'auto');

    // ── 규칙 4: 데이터 있는 축의 AUTO·끄기는 이번 콘텐츠만 ──
    ({ f, sent } = mk(store));
    f.setContent(['L0']);
    f.setMode('L0', 'auto');
    eq('L0 AUTO (이번 콘텐츠)', f.get('L0').mode, 'auto');
    eq('src 선택 막힘(데이터 없는 축)', (f.setMode('R0', 'src'), f.get('R0').mode), 'auto');
    eq('새로 열면 L0 스크립트로', mk(store).f.get('L0').mode, 'auto');   // L0 데이터 없는 상태(기본) → AUTO
    f.setContent(['L0']);
    eq('같은 화면 새 콘텐츠 → L0 스크립트로 돌아감', f.get('L0').mode, 'src');

    // ── 재생 중 모드 전환 ──
    ({ f, sent } = mk());
    f.setContent(['L0', 'R0', 'R1', 'R2']);
    f.play(true); sent.length = 0;
    f.setMode('L0', 'auto');
    eq('재생 중 스크립트→AUTO', sent, ['L0AUTOI1100']);
    f.setMode('L0', 'src');
    eq('재생 중 AUTO→스크립트 = 리셋', sent[1], 'L050I1000');
    f.setMode('R2', 'off');
    eq('재생 중 끄기 = 리셋', sent[2], 'R250I1000');
    f.setMode('R2', 'src');
    eq('끄기→스크립트는 전송 없음', sent.length, 3);

    // ── 스트리머 축 자동 감지 (재생 중) ──
    ({ f, sent } = mk());
    f.setContent(['L0']);
    f.play(true); sent.length = 0;
    eq('입력 줄 필터 + 감지', f.filterLine('L090I100 R2300I50', true), 'L090I100 R2300I50');
    eq('R2 데이터 생김 → AUTO 해제 리셋', sent, ['R250I1000']);
    eq('R2 이제 스크립트', f.get('R2').mode, 'src');

    // ── 필터 ──
    ({ f } = mk());
    f.setContent(['L0', 'R1']);
    f.setPct('L0', 50, true);
    eq('50% → 중심 기준 절반', f.filterLine('L090I100'), 'L0700I100');
    eq('4자리 입력도 해석', f.filterLine('L09000I100'), 'L0700I100');
    eq('AUTO 축(R0) 입력 버림', f.filterLine('L050I100 R090I100'), 'L0500I100');
    eq('제어 명령 통과', f.filterLine('D1'), 'D1');

    // ── 연결 ──
    ({ f, sent } = mk());
    f.onConnect();
    eq('멈춘 동안 연결 → 안 보냄', sent.length, 0);
    f.play(true); sent.length = 0; f.onConnect();
    eq('재생 중 연결 → AUTO 4개', sent.length, 4);

    // ── 저장 ──
    eq('v1 쿠키 → 크기 살리고 모드는 새 규칙',
        mk({ get: () => JSON.stringify({ v: 1, axes: { R0: { mode: 'off', src: 40, auto: 70 } } }), set() {} }).f.get('R0'),
        { axis: 'R0', mode: 'auto', pct: 70, available: false });
    eq('깨진 저장값 → 기본값', mk({ get: () => '{bad', set() {} }).f.get('L0').pct, 50);
    const s2 = memStore(); const h = mk(s2).f; h.markGuideSeen();
    eq('안내 본 기록', mk(s2).f.guideSeen, true);

    // ── 드라이버 정규화 (브라우저에서 device_drivers.js 를 같이 불렀을 때) ──
    if (typeof window !== 'undefined' && window.PulseDrivers) {
        const d = window.PulseDrivers.get('tcode_v3');
        const wire = (s) => new TextDecoder().decode(d.encode(s)).trim();
        eq('와이어: L0 AUTO 그대로', wire('L0AUTOI0920'), 'L0AUTOI0920');
        eq('와이어: R AUTO 그대로', wire('R0AUTOA50'), 'R0AUTOA50');
        eq('와이어: 리셋 3자리', wire('L050I1000 R050I1000'), 'L0500I1000 R0500I1000');
    }

    const fail = results.filter((r) => !r.ok);
    const summary = `${results.length - fail.length}/${results.length} 통과`;
    if (typeof module === 'object' && module.exports && typeof window === 'undefined') {
        for (const r of fail) console.error('✗', r.name, '받음', r.got, '기대', r.want);
        console.log(summary); if (fail.length) process.exitCode = 1;
    } else if (typeof window !== 'undefined') {
        window.__AXIS_TEST__ = { summary, fail };
    }
})();
