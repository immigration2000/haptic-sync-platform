/* PULSE 라이브 기기 연동 — 화면 공용 부분 (공개 방송 · 1:1 통화 · 함께보기 · 비공개)
 *   로직은 live_link.js, 마크업은 views/components/live_follow.ejs · live_send.ejs
 */
(function () {
    const Link = window.PulseLiveLink, Dev = window.PulseDevice;
    const $ = (id) => document.getElementById(id);

    /**
     * 시청자·이용자 쪽 '따라하기'. 기본 꺼짐 — 직접 켜야만 기기가 움직인다.
     *   onToggle(on)  켜고 끌 때 (스크립트 엔진도 같이 멈춰야 하는 화면용)
     */
    function createFollow(opts) {
        opts = opts || {};
        const btn = $('w-follow'), stEl = $('w-follow-state'), power = $('w-power'), powerV = $('w-power-v');
        if (!Link || !Dev || !btn) return { on: false, recv: 0, ratio: 1, feed() {}, set() {}, stop() {} };
        let note = '';
        const rx = Link.createReceiver({
            send: (line) => Dev.sendRemote(line),
            busy: () => Dev.getStatus().queued > 1,
        });
        const toggled = () => { if (opts.onToggle) { try { opts.onToggle(rx.on); } catch (e) { console.warn(e); } } };
        function render() {
            btn.disabled = !Dev.isConnected && !rx.on;
            btn.textContent = rx.on ? '■ 즉시 정지' : '▶ 따라하기';
            btn.className = 'btn btn-sm ' + (rx.on ? 'btn-secondary' : 'btn-primary');
            const live = rx.lastAt && Date.now() - rx.lastAt < 3000;
            stEl.textContent = rx.on ? (live ? '● 스트리머를 따라 움직이는 중' : '스트리머 신호를 기다리는 중…')
                : note || (!Dev.isConnected ? '상단 메뉴에서 기기를 연결하면 켤 수 있습니다'
                : live ? '● 스트리머가 기기 신호를 보내고 있어요' : '');
        }
        function set(on) {
            if (on === rx.on || (on && !Dev.isConnected)) return;
            note = '';
            rx.set(on);
            toggled();
            render();
        }
        /** 멈춤 — 다른 움직임(스크립트 등)을 먼저 끊고 기기를 정지시킨다 */
        function stop(msg) {
            if (!rx.on) return;
            set(false);
            note = msg || '';
            if (Dev.isConnected) Dev.send('DSTOP');
            render();
        }
        btn.addEventListener('click', () => { if (rx.on) stop('정지했습니다'); else set(true); });
        const applyPower = () => { rx.setRatio(power.value); powerV.textContent = power.value + '%'; };
        power.addEventListener('input', applyPower);
        applyPower();
        // 기기가 끊기면 따라하기도 끈다 — 자동으로 다시 붙는 순간 갑자기 움직이지 않게
        Dev.onChange((s) => {
            if (!s.connected && rx.on) { set(false); note = '기기 연결이 끊겨 따라하기를 껐습니다'; }
            render();
        });
        setInterval(render, 500);
        render();
        return {
            get on() { return rx.on; },
            get recv() { return rx.recv; },
            get ratio() { return Number(power.value) / 100; },
            feed: (line) => rx.feed(line),
            set, stop,
        };
    }

    /**
     * 스트리머 쪽 '내 기기 신호 보내기'.
     *   send(line)   상대에게 보낸다
     *   ready()      지금 보낼 수 있는가 (송출 중 / 통화 연결됨)
     *   waitText     아직 못 보낼 때 안내
     *   hint()       선택. 켜져 있어도 상대가 안 움직이는 사유
     * 본인 출력 기기로는 device.js 릴레이가 이미 복사하므로 여기서 보내지 않는다(두 번 나간다).
     */
    function createSend(opts) {
        const btn = $('bl-toggle'), stEl = $('bl-state');
        if (!Link || !Dev || !btn) return { on: false, set() {}, render() {} };
        const tx = Link.createSender({ send: (line) => { if (opts.ready()) opts.send(line); } });
        let timer = null;
        function render() {
            const inp = Dev.getInputStatus(), ready = opts.ready();
            btn.textContent = tx.on ? '■ 신호 보내기 중지' : '▶ 내 기기 신호 보내기';
            btn.className = 'btn btn-sm ' + (tx.on ? 'btn-secondary' : 'btn-primary');
            btn.disabled = !tx.on && !(ready && inp.connected);
            const why = tx.on && opts.hint && opts.hint();
            let msg;
            if (!inp.connected) msg = tx.on ? '⚠ 기기 연결이 끊겼습니다 — 다시 연결되면 이어서 보냅니다'
                                            : '상단 기기 메뉴의 "입력 기기"로 내 기기를 먼저 연결하세요';
            else if (!tx.on) msg = '● ' + inp.label + (ready ? ' 준비됨' : ' — ' + opts.waitText);
            else if (why) msg = '⚠ ' + why;
            else if (!tx.sent && tx.unsupported) msg = '⚠ 이 기기가 보내는 값은 아직 지원하지 않는 형식입니다: ' + String(inp.lastLine).slice(0, 40);
            else if (!tx.sent) msg = '기기 신호를 기다리는 중…';
            else msg = '● 상대에게 보내는 중 · ' + tx.sent.toLocaleString() + '회';
            stEl.textContent = msg;
        }
        function set(v) {
            if (tx.on === v) return;
            tx.set(v);
            clearInterval(timer); timer = null;
            if (v) timer = setInterval(render, 500);
            else if (opts.ready()) opts.send('L050I1000 R050I1000 R150I1000 R250I1000');   // 상대 기기를 천천히 중앙으로
            render();
        }
        btn.addEventListener('click', () => set(!tx.on));
        Dev.onInput((line) => tx.feed(line));
        Dev.onChange(render);
        render();
        return { get on() { return tx.on; }, set, render };
    }

    window.PulseLiveUI = { createFollow, createSend };
})();
