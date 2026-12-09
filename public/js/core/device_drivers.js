/* PULSE 하드웨어 드라이버 레지스트리
 *
 * 디바이스별 입출력(프로토콜/연결설정)을 이 파일에 모아둔다.
 * 새 하드웨어(예: 여성용 기기)가 나오면 여기에 드라이버 1개만 register 하면 되고,
 * device.js·앱 나머지(funscript·콘솔·방송 등)는 손대지 않는다.
 *
 * 캐노니컬 명령 = TCode 문자열(예: 'L050I500'). 앱 전체가 이 형식으로 명령을 만든다.
 * 각 드라이버의 encode(cmd)가 캐노니컬 명령을 그 기기의 실제 바이트로 변환한다.
 * (TCode 호환 기기는 그대로 통과, 다른 기기는 여기서 매핑)
 *
 * 드라이버 형태:
 *   {
 *     id, name,
 *     serialBaud,                       // USB 시리얼 통신속도
 *     ble: { service, txChar, rxChar, write, namePrefixes },
 *                                       // txChar: 브라우저→기기 (write)
 *                                       // rxChar: 기기→브라우저 (notify). **생략 가능** —
 *                                       //   비우면 서비스 안에서 notify 되는 캐릭터리스틱을 자동 탐색
 *                                       // write: 'withoutResponse'|'withResponse'
 *                                       // namePrefixes: 기기 선택창 필터용 이름 앞자리 (선택)
 *     init: [캐노니컬 명령...],          // 연결 직후 전송
 *     stop, idle,                       // 정지 명령 / 안전위치 명령 (캐노니컬)
 *     encode(cmd) -> Uint8Array,        // 캐노니컬 → 기기 바이트
 *   }
 */
(function () {
    const drivers = {};
    let activeId = null;
    const enc = (s) => new TextEncoder().encode(s);

    /* 캐노니컬 TCode → 표준 와이어 포맷 정규화
     *   L050I100  →  L0500I0100
     * - 위치는 "0.xx" 소수 표기라 **우측** 패딩 3자리 (50→500, 05→050). padStart 쓰면 50→050(5%)이 되어 완전히 틀림.
     * - 보간 I는 밀리초 **정수**라 좌측 패딩 4자리 + 1~9999 클램프 (긴 공백 구간에서 5자리 나와 파싱 깨지는 것 방지).
     * - D1 / DSTOP 등 축 명령이 아닌 것은 그대로 통과.
     * - 다축 동시 송신("L065I100 R055I100")은 토큰별로 정규화.
     */
    function normTok(tok) {
        const m = /^([A-Z]\d)(\d+)(?:I(\d+))?$/.exec(tok);
        if (!m) return tok;
        const pos = (m[2] + '00').slice(0, 3);
        let iv = '';
        if (m[3]) {
            const ms = Math.min(9999, Math.max(1, parseInt(m[3], 10)));
            iv = 'I' + String(ms).padStart(4, '0');
        }
        return m[1] + pos + iv;
    }
    const normTCode = (cmd) => String(cmd).trim().split(/\s+/).map(normTok).join(' ');

    function register(d) {
        drivers[d.id] = d;
        if (!activeId) activeId = d.id;   // 첫 등록 드라이버가 기본
    }

    // ── 기본 드라이버: TCode V4+ (id 는 저장값 호환 위해 tcode_v3 유지) (OSR2 · SR6 · TempestMAX · PULSE) ─────────────
    register({
        id: 'tcode_v3',
        name: 'TCode V4+ (OSR2 · SR6 · PULSE)',
        serialBaud: 115200,          // TCode 기기 표준. 9600이면 포트는 열리지만 기기가 명령을 못 읽어 안 움직임.
        ble: {
			service: '2d10a187-a483-4a60-8ca2-59b7d1704146', txChar: '216f3732-6f41-4fde-98fa-e3033a2ace80',	// ESP32
		//	service: '6e400001-b5a3-f393-e0a9-e50e24dcca9e', txChar: '6e400002-b5a3-f393-e0a9-e50e24dcca9e',	// NUS; Nordic UART Service		
            // 입력(기기→브라우저) 캐릭터리스틱. ESP32 쪽 UUID 를 아직 못 받아 비워 둔다 →
            // 연결 시 notify 가능한 것을 자동 탐색한다(콘솔에 전체 목록을 찍는다).
            // 확정되면 여기 적는 쪽이 빠르고 확실하다. NUS 라면 6e400003-b5a3-f393-e0a9-e50e24dcca9e.
            rxChar:  null,
            write:   'withoutResponse',
            /* 기기 선택창 필터용 이름 앞자리.
             * 서비스 UUID 필터는 기기가 **광고 패킷에 그 UUID를 실을 때만** 걸린다.
             * 광고하지 않는 펌웨어(우리 ESP32가 그럴 가능성이 높다)는 이름으로 잡는다.
             * 둘 다 안 걸리면 UI의 '모든 기기 보기'로 넘어간다 — device.js `bleRequestOpts()` 주석 참고. */
            namePrefixes: ['OSR', 'SR6', 'SR-6', 'TCODE', 'T-Code', 'PULSE', 'REALHAGE', 'ESP32', 'Haptic'],
        },
        init: ['D1', 'L050I500'],
        stop: 'DSTOP',
        // 페이지를 떠날 때 보내는 안전 위치. 4축 모두 — R축 AUTO 가 페이지를 떠난 뒤에도 도는 것을 막는다(리셋 = AUTO 해제)
        idle: 'L050I300 R050I300 R150I300 R250I300',
        encode(cmd) { return enc(normTCode(cmd) + '\n'); },     // 표준 자릿수로 정규화 후 개행 종단
    });

    /* ── 예시: 여성용 하드웨어 드라이버 ──────────────────────────────────────
     * 기기가 출시되면 아래를 채워 register 하고, 기본으로 쓰려면 setActive 호출.
     * encode()에서 캐노니컬 TCode를 이 기기 프로토콜로 변환만 해주면 나머지는 그대로 동작.
     *
     * register({
     *     id: 'femtech_v1',
     *     name: '여성용 기기',
     *     serialBaud: 115200,
     *     ble: { service: '<기기 BLE 서비스 UUID>', txChar: '<쓰기 캐릭터리스틱 UUID>', write: 'withResponse' },
     *     init: ['<연결 시 보낼 캐노니컬 명령들>'],
     *     stop: '<정지>',
     *     idle: '<안전 위치>',
     *     encode(cmd) {
     *         // 캐노니컬 TCode 파싱 → 기기 프로토콜로 매핑
     *         //   m[1]=축(L0/R0/R2 ...), m[2]=위치(0~99 또는 0~999), m[3]=보간(ms)
     *         const m = cmd.match(/^([A-Z]\d)(\d+)(?:I(\d+))?/);
     *         if (!m) return enc(cmd);                  // 모르는 명령은 통과/무시
     *         const axis = m[1], pos = parseInt(m[2], 10);
     *         // 예) L0(스트로크) → 진동 세기 0~100 으로 변환하는 자체 포맷
     *         return enc(`V:${Math.round(pos / 99 * 100)}\n`);
     *     },
     * });
     * window.PulseDrivers.setActive('femtech_v1');
     * ───────────────────────────────────────────────────────────────────── */

    window.PulseDrivers = {
        register,
        list:      () => Object.values(drivers).map(d => ({ id: d.id, name: d.name })),
        get:       (id) => drivers[id],
        active:    () => drivers[activeId],
        activeId:  () => activeId,
        setActive: (id) => { if (drivers[id]) { activeId = id; return true; } return false; },
    };
})();
