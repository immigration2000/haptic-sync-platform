/* 헤더 디바이스 버튼 — PulseDevice 전역에 바인딩 */
(function () {
    if (typeof window.PulseDevice === 'undefined') return;

    const $ = (id) => document.getElementById(id);
    const btn = $('pulse-device-btn');
    const popover = $('pulse-device-popover');
    if (!btn || !popover) return;

    const label = btn.querySelector('.pulse-device-label');
    const popDisc = $('pulse-pop-disc');
    const popConn = $('pulse-pop-conn');
    const btnUSB = $('pulse-btn-connect-usb');
    const btnBLE = $('pulse-btn-connect-ble');
    const btnDisc = $('pulse-btn-disconnect');
    const kindLbl = $('pulse-kind');
    const portLbl = $('pulse-port');
    const sentLbl = $('pulse-sent');
    const hintLbl = $('pulse-pop-hint');
    // 입력 기기 (두 번째 BLE — 받은 신호를 출력으로 복사)
    const inState   = $('pulse-in-state');
    const inRxRow   = $('pulse-in-rxrow');
    const inRx      = $('pulse-in-rx');
    const inRelay   = $('pulse-in-relay');
    const btnInConn = $('pulse-btn-connect-in');
    const btnInAll  = $('pulse-btn-connect-in-all');
    const btnBLEAll = $('pulse-btn-connect-ble-all');
    const btnInDisc = $('pulse-btn-disconnect-in');
    const inHint    = $('pulse-in-hint');
    const sheetOv   = $('pulse-sheet-ov');
    const sheetX    = $('pulse-sheet-x');

    // 모바일에서는 같은 팝오버가 바텀시트로 뜬다(pulse_device.css). 그때만 배경을 깔고
    // 뒤 스크롤을 잠근다 — 데스크톱 말풍선에서 스크롤을 잠그면 페이지가 멈춘 것처럼 보인다.
    const isSheet = () => window.matchMedia('(max-width: 900px)').matches;

    // 🔴 `position: fixed` 가 화면 기준으로 안 잡힌다 — 헤더에 `backdrop-filter: blur()` 가 걸려 있어서
    //   헤더가 fixed 자손의 **컨테이닝 블록**이 된다(transform/filter/backdrop-filter 다 그렇다).
    //   그래서 `bottom: 0` 이 "헤더 아래쪽"으로 읽혀 바텀시트가 화면 위로 (y≈-615) 올라가 버렸다.
    //   CSS 로는 못 푼다 → 시트 모드일 때만 패널을 body 로 옮기고, 데스크톱에서는 되돌린다.
    //   (데스크톱 말풍선은 `.header-device-wrap` 기준 absolute 라 원래 자리에 있어야 한다)
    const wrap = popover.parentNode;
    function reparent(sheet) {
        if (sheet) { if (popover.parentNode !== document.body) document.body.appendChild(popover); }
        else if (popover.parentNode !== wrap) wrap.appendChild(popover);
    }

    function setOpen(open) {
        const sheet = open && isSheet();
        reparent(sheet);
        popover.hidden = !open;
        btn.setAttribute('aria-expanded', String(open));
        if (sheetOv) sheetOv.classList.toggle('open', sheet);
        document.body.style.overflow = sheet ? 'hidden' : '';
        if (open) popover.scrollTop = 0;
    }
    btn.addEventListener('click', (e) => { e.stopPropagation(); setOpen(popover.hidden); });
    sheetX && sheetX.addEventListener('click', (e) => { e.stopPropagation(); setOpen(false); });
    sheetOv && sheetOv.addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !popover.hidden) setOpen(false); });
    document.addEventListener('click', (e) => {
        if (popover.hidden) return;
        if (popover.contains(e.target) || btn.contains(e.target)) return;
        setOpen(false);
    });
    // 화면이 돌아가거나 창 크기가 바뀌면 말풍선↔바텀시트가 뒤바뀐다 — 잠금 상태를 맞춰준다
    window.addEventListener('resize', () => { if (!popover.hidden) setOpen(true); });

    // 드로어·세션 화면 등 다른 곳에서도 이 패널을 열 수 있게 노출한다
    window.PulseDeviceUI = {
        open:   () => setOpen(true),
        close:  () => setOpen(false),
        toggle: () => setOpen(popover.hidden),
    };

    // 🔴 NotFoundError 는 두 가지다 — **선택 창을 닫은 것**과 **조건에 맞는 기기가 없는 것.**
    //   전엔 둘 다 조용히 무시했다. 그래서 필터 때문에 기기가 안 보이는 상황이
    //   '아무 일도 안 일어남' 으로 보였다. 필터 모드였다면 다음 수를 알려준다.
    function connFail(el, e, filtered) {
        if (e && e.name === 'NotFoundError') {
            if (filtered) el.textContent = '기기가 안 보이면 아래 ‘모든 기기 보기’ 로 다시 찾아보세요';
            return;
        }
        el.textContent = (e && e.message) ? e.message : '연결 실패';
    }

    async function tryConn(method, allDevices) {
        hintLbl.textContent = '';
        try {
            if (method === 'serial')    await window.PulseDevice.connectSerial();
            if (method === 'bluetooth') await window.PulseDevice.connectBluetooth({ allDevices: !!allDevices });
        } catch (e) {
            connFail(hintLbl, e, method === 'bluetooth' && !allDevices);
        }
    }
    btnUSB && btnUSB.addEventListener('click', () => tryConn('serial'));
    btnBLE && btnBLE.addEventListener('click', () => tryConn('bluetooth', false));
    btnBLEAll && btnBLEAll.addEventListener('click', () => tryConn('bluetooth', true));
    btnDisc && btnDisc.addEventListener('click', () => window.PulseDevice.disconnect());

    async function tryConnIn(allDevices) {
        inHint.textContent = '';
        try {
            await window.PulseDevice.connectBluetoothInput({ allDevices: !!allDevices });
        } catch (e) {
            connFail(inHint, e, !allDevices);
        }
    }
    btnInConn && btnInConn.addEventListener('click', () => tryConnIn(false));
    btnInAll  && btnInAll.addEventListener('click',  () => tryConnIn(true));
    btnInDisc && btnInDisc.addEventListener('click', () => window.PulseDevice.disconnectInput());
    inRelay && inRelay.addEventListener('change', () => window.PulseDevice.setRelay(inRelay.checked));

    function renderInput(st) {
        if (!inState) return;
        const i = st.input || { connected: false, rxCount: 0, relay: true };
        if (i.connected) {
            inState.textContent = i.label || '연결됨';
            inState.className = 'pulse-v pulse-ok';
            inRxRow.classList.remove('pulse-hidden');
            // 마지막 줄까지 보여준다 — 신호가 들어오는지 눈으로 확인하는 게 진단의 전부다
            inRx.textContent = i.rxCount.toLocaleString() + '줄'
                + (i.lastLine ? '  ← ' + String(i.lastLine).slice(0, 18) : '')
                + (i.dropped ? '  (생략 ' + i.dropped + ')' : '');
            btnInConn.classList.add('pulse-hidden');
            if (btnInAll) btnInAll.classList.add('pulse-hidden');
            btnInDisc.classList.remove('pulse-hidden');
        } else {
            inState.textContent = i.lastError || '미연결';
            inState.className = 'pulse-v';
            inRxRow.classList.add('pulse-hidden');
            btnInConn.classList.remove('pulse-hidden');
            if (btnInAll) btnInAll.classList.remove('pulse-hidden');
            btnInDisc.classList.add('pulse-hidden');
        }
        if (inRelay) inRelay.checked = !!i.relay;
    }

    function render(status) {
        renderInput(status);
        if (status.connected) {
            btn.classList.add('connected');
            label.textContent = '연결됨';
            popDisc.classList.add('pulse-hidden');
            popConn.classList.remove('pulse-hidden');
            kindLbl.textContent = status.kind === 'serial' ? 'USB Serial' :
                                  status.kind === 'bluetooth' ? 'Bluetooth LE' : '—';
            // 기기 응답이 오면 함께 표시 — 응답이 있다 = baud 맞고 실제 통신 중
            portLbl.textContent = (status.portLabel || '—')
                + (status.deviceInfo ? '  ↩ ' + String(status.deviceInfo).slice(0, 28) : '');
            sentLbl.textContent = status.sentCount.toLocaleString() + ' cmd';
        } else {
            btn.classList.remove('connected');
            label.textContent = status.reconnecting ? '재연결 중…' : '디바이스';
            btn.title = status.lastError || '';
            popDisc.classList.remove('pulse-hidden');
            popConn.classList.add('pulse-hidden');
            portLbl.textContent = status.lastError || '—';
            sentLbl.textContent = '0 cmd';
        }
        if (btnUSB) btnUSB.disabled = !status.serialSupported;
        if (btnBLE) btnBLE.disabled = !status.bluetoothSupported;
        // 지난번에 '모든 기기' 로 성공했으면 그게 기본값이다 — 어느 쪽이 기본인지 보여준다
        [btnBLEAll, btnInAll].forEach((b) => {
            if (!b) return;
            b.disabled = !status.bluetoothSupported;
            b.classList.toggle('pulse-on', !!status.blePickAll);
            b.textContent = status.blePickAll
                ? '모든 기기 보기 (지금 기본)'
                : '기기가 안 보이면 — 모든 기기 보기';
        });
    }
    render(window.PulseDevice.getStatus());
    window.PulseDevice.onChange(render);
})();

/* 모바일 슬라이드 메뉴 (햄버거 드로어) 토글 */
(function () {
    var burger = document.getElementById('m-burger');
    var drawer = document.getElementById('m-drawer');
    var ov     = document.getElementById('m-drawer-ov');
    if (!burger || !drawer || !ov) return;
    var x = document.getElementById('m-drawer-x');
    function open()  { drawer.classList.add('open');    ov.classList.add('open');    document.body.style.overflow = 'hidden'; }
    function close() { drawer.classList.remove('open'); ov.classList.remove('open'); document.body.style.overflow = ''; }
    burger.addEventListener('click', open);
    ov.addEventListener('click', close);
    if (x) x.addEventListener('click', close);

    // 드로어 내 디바이스 항목 → **기기 패널을 연다** (연결·상태·입력기기·복사·진단 전부 거기서)
    //
    // 🔴 전엔 이 항목이 누르는 즉시 연결/해제였다. 연결된 상태에서 잘못 누르면 그대로 끊겼고,
    //   실패해도 `.catch(function(){})` 로 사유를 삼켰다 — 폰에서 "눌렀는데 아무 일도 안 난다"의
    //   정체가 이것이었다. 이제 패널을 열고, 실패 사유는 패널 안에 글로 남는다.
    var dev = document.getElementById('m-dev-connect');
    var devState = document.getElementById('m-dev-state');
    if (dev && window.PulseDevice) {
        function syncState(s) {
            if (!devState) return;
            var i = s.input || {};
            devState.textContent = (s.connected ? '● 연결됨' : s.reconnecting ? '◌ 재연결 중…' : '○ 미연결')
                                 + (i.connected ? ' · 입력 ●' : '');
            devState.style.color = s.connected ? 'var(--c-green)' : 'var(--tx-3)';
        }
        syncState(window.PulseDevice.getStatus());
        window.PulseDevice.onChange(syncState);
        dev.addEventListener('click', function (e) {
            e.preventDefault();
            // ⚠ 막지 않으면 이 클릭이 document 까지 올라가 '패널 밖 클릭' 으로 읽혀 방금 연 패널이 닫힌다
            e.stopPropagation();
            close();
            if (window.PulseDeviceUI) { window.PulseDeviceUI.open(); return; }
            // 패널이 없는 화면(헤더를 안 쓰는 페이지)에서는 종전처럼 바로 연결을 시도한다
            var st = window.PulseDevice.getStatus();
            if (st.connected) return;
            var fn = st.bluetoothSupported ? window.PulseDevice.connectBluetooth
                   : st.serialSupported   ? window.PulseDevice.connectSerial : null;
            if (!fn) { alert('이 브라우저는 디바이스 연결을 지원하지 않습니다. (안드로이드 Chrome 또는 PC를 사용하세요)'); return; }
            fn().catch(function (err) { console.warn('[PulseDevice] 연결 실패', err); });
        });
    }
})();
