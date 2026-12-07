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

    // ── 명령 형식 ──
    eq('L0 60% → I0920', C.autoCmd('L0', 60), 'L0AUTOI0920');
    eq('L0 0% → I2000', C.autoCmd('L0', 0), 'L0AUTOI2000');
    eq('L0 100% → I0200', C.autoCmd('L0', 100), 'L0AUTOI0200');
    eq('R0 50%', C.autoCmd('R0', 50), 'R0AUTOA50');
    eq('R1 44%', C.autoCmd('R1', 44), 'R1AUTOA44');
    eq('R2 100% → A99 상한', C.autoCmd('R2', 100), 'R2AUTOA99');
    eq('R0 5% → A05', C.autoCmd('R0', 5), 'R0AUTOA05');
    eq('리셋', C.resetCmd('R0'), 'R050I1000');

    // ── 기본값·모드 ──
    let { f, sent } = mk();
    eq('기본 src 100%', f.get('L0').pct, 100);
    eq('입력 없는 축은 idle', f.get('R0').effMode, 'idle');
    f.setMode('R0', 'src');
    eq('입력 없는 축 src 선택 불가 → 전송 없음', sent.length, 0);
    f.setMode('R0', 'auto');
    eq('AUTO 처음 → 50%로 1회', sent, ['R0AUTOA50']);
    f.setPct('R0', 70, false); f.setPct('R0', 80, false);
    eq('드래그 중 전송 없음', sent.length, 1);
    f.setPct('R0', 80, true);
    eq('손 뗄 때 1회', sent[1], 'R0AUTOA80');
    f.setMode('R0', 'off');
    eq('끄기 = 리셋', sent[2], 'R050I1000');
    f.setMode('R0', 'auto');
    eq('AUTO 값 기억', sent[3], 'R0AUTOA80');

    // ── 필터 ──
    ({ f, sent } = mk());
    f.setAvailable('L0', true); f.setAvailable('R1', true);
    eq('100% 원본 그대로', f.filterLine('L0900I100 R1200I100'), 'L0900I100 R1200I100');
    f.setPct('L0', 50, true);
    eq('50% → 중심 기준 절반', f.filterLine('L090I100'), 'L0700I100');
    eq('4자리 입력도 해석', f.filterLine('L09000I100'), 'L0700I100');
    f.setMode('R1', 'auto');
    eq('AUTO 축 입력 버림', f.filterLine('L050I100 R190I100'), 'L0500I100');
    eq('제어 명령 통과', f.filterLine('D1'), 'D1');
    eq('AUTO 토큰은 위치 토큰 아님', C.parseTok('L0AUTOI0920'), null);

    // ── 스트리머 축 자동 감지 ──
    ({ f, sent } = mk());
    f.filterLine('R2300I50', true);
    eq('입력에 나온 축 available', f.get('R2').available, true);

    // ── 리셋·일시정지 ──
    ({ f, sent } = mk());
    f.setAvailable('L0', true);
    eq('시작·끝 리셋 4축', f.resetLine(), 'L050I1000 R050I1000 R150I1000 R250I1000');
    f.setMode('R0', 'auto');
    eq('AUTO 축은 리셋에서 제외', f.resetLine(), 'L050I1000 R150I1000 R250I1000');
    eq('일시정지 = src 축만', f.pauseLine(), 'L050I300');
    f.setMode('L0', 'off');
    eq('일시정지 보낼 것 없음', f.pauseLine(), '');
    sent.length = 0; f.onConnect();
    eq('연결 시 AUTO 재전송', sent, ['R0AUTOA50']);

    // ── 저장 ──
    const store = memStore();
    ({ f } = mk(store));
    f.setMode('R1', 'auto'); f.setPct('R1', 30, true); f.markGuideSeen();
    const g = mk(store).f;
    eq('저장 복원 모드', g.get('R1').mode, 'auto');
    eq('저장 복원 값', g.get('R1').pct, 30);
    eq('안내 본 기록', g.guideSeen, true);
    eq('깨진 저장값 → 기본값', mk({ get: () => '{bad', set() {} }).f.get('L0').pct, 100);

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
