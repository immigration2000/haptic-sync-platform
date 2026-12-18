/**
 * BJ 통화/함께보기/라이브 시그널링 (Socket.IO)
 *
 * 1:1 페어 종류:  call · cowatch · live-priv
 * 1:N 공개 라이브: broadcast
 *
 * BJ 상태 모델:
 *   - available: waitingBJs 에 존재, 매칭 가능
 *   - busy:      busyBJs 에 존재, 통화 중 (종료 시 available 복귀)
 *   - offline:   둘 다 없음 (소켓 끊김)
 */
const { Server } = require('socket.io');
const { stmts } = require('../db');
const activeSessions = require('./active_sessions');

// 방송 기기 신호로 허용하는 줄: 축 위치 명령 1~6개 (L0500I0100 …)
const BCAST_LINE    = /^[LR][0-9]\d{1,4}(?:I\d{1,5})?(?:\s+[LR][0-9]\d{1,4}(?:I\d{1,5})?){0,5}$/;
const BCAST_PER_SEC = 120;
const BCAST_GRACE_MS = Number(process.env.BCAST_GRACE_MS) || 20000;   // 스트리머 재접속을 기다리는 시간
const BCTL_MAX_REQ  = 30;      // 시청자 조종 요청 대기 인원 상한

module.exports = (httpServer, sessionMiddleware) => {
    const io = new Server(httpServer, {
        cors: { origin: '*' },
        maxHttpBufferSize: 1e6,
    });
    require('./io_ref').set(io);   // HTTP 라우트(후원 등)에서 룸 알림을 보낼 수 있게 공유

    // ── 소켓 핸드셰이크에서 Express 세션 검증 ──
    // 클라이언트가 보내는 userId를 신뢰하지 않고, 로그인 세션에서 신원을 끌어온다.
    if (sessionMiddleware) {
        io.engine.use(sessionMiddleware);
    }
    io.use((socket, next) => {
        const sess = socket.request && socket.request.session;
        const uid = sess && sess.userId;
        if (!uid) return next(new Error('unauthorized'));
        const user = stmts.findUserById.get(uid);
        if (!user) return next(new Error('unauthorized'));
        socket.userId = user.id;
        socket.userRole = user.role;
        socket.userNick = user.nickname;
        next();
    });

    let waitingBJs = [];           // [{ socketId, userId, name }] — 매칭 가능
    const busyBJs  = new Map();    // socketId → bj info — 통화 중
    const pairs    = new Map();    // socketId → peerSocketId
    const graces   = new Map();    // 스트리머 userId → 방송 종료 예약 타이머 (재접속 대기 중)

    // 목록 화면이 쓰는 실제 상태 (통화 대기 / 통화 중 / 공개 방송 중)
    require('./presence').set((userId) => ({
        ready: waitingBJs.some(b => b.userId === userId),
        busy:  Array.from(busyBJs.values()).some(b => b.userId === userId),
        live:  Array.from(io.sockets.sockets.values()).some(s => s.broadcasterUserId === userId),
    }));

    function bjListPublic() {
        return waitingBJs.map(b => ({ id: b.socketId, name: b.name, userId: b.userId }));
    }
    function broadcastLobby() {
        io.to('user-lobby').emit('bj-list', bjListPublic());
        io.to('broadcast-lobby').emit('bj-list', bjListPublic());
    }

    // BJ가 통화 종료 후 소켓이 살아있으면 available 복귀
    function returnBJToPool(socketId) {
        if (!busyBJs.has(socketId)) return;
        const live = io.sockets.sockets.get(socketId);
        const bj = busyBJs.get(socketId);
        busyBJs.delete(socketId);
        if (live && !waitingBJs.find(b => b.socketId === socketId)) {
            waitingBJs.push(bj);
        }
    }

    // 결제 세션 정리 — 해당 소켓이 결제 주체였으면 활성 세션에서 제거
    function clearBilling(socketId) {
        const sock = io.sockets.sockets.get(socketId);
        if (!sock || sock.userId == null) return;
        const e = activeSessions.get(sock.userId);
        if (e && e.socketId === socketId) activeSessions.delete(sock.userId);
    }

    // 페어 종료 공통 — 상대에게 알림 + BJ 복귀
    function releasePair(socketId) {
        const peerId = pairs.get(socketId);
        if (peerId === undefined) return;
        io.to(peerId).emit('peer-hangup');
        // 양쪽 결제 세션 정리 (소켓이 사라지기 전에)
        clearBilling(socketId);
        clearBilling(peerId);
        pairs.delete(peerId);
        pairs.delete(socketId);
        // 양쪽 중 BJ였던 쪽을 풀로 복귀
        returnBJToPool(socketId);
        returnBJToPool(peerId);
        broadcastLobby();
    }

    io.on('connection', (socket) => {
        let role = null;
        let rateAt = 0, rateN = 0;      // bcast-tcode 전송 횟수 제한
        let ctlAt = 0, ctlN = 0;        // bctl-tcode(시청자 → 스트리머) 전송 횟수 제한
        let bjUserId = null;

        // 이벤트 등록은 반드시 on() 으로 — 형식이 깨진 요청(값 없음 등) 하나에 처리 중 예외가 나면
        // 서버 프로세스 전체가 꺼진다. 값은 항상 객체로 맞추고 예외는 여기서 막는다.
        function on(ev, fn) {
            socket.on(ev, (arg) => {
                const data = (arg && typeof arg === 'object') ? arg
                           : (ev === 'disconnect' ? arg : {});
                try { fn(data); }
                catch (e) { console.error('[signaling] ' + ev + ' 처리 오류:', e.message); }
            });
        }

        // ── BJ 대기 등록 ── (신원은 세션에서, 클라이언트 userId 무시)
        on('bj-online', () => {
            if (socket.userRole !== 'bj' && socket.userRole !== 'admin') return; // 권한 검증
            const userId = socket.userId;
            const profile = stmts.findBJ.get(userId);
            const name = (profile && profile.stage_name) || socket.userNick || 'BJ';
            role = 'bj';
            bjUserId = userId;
            socket.join('bj-pool');
            // 같은 userId의 이전 대기 항목 제거 (두 탭 중복 누적 방지) + 자기 socket 중복 방지
            waitingBJs = waitingBJs.filter(b => b.userId !== userId && b.socketId !== socket.id);
            if (!busyBJs.has(socket.id)) {
                waitingBJs.push({ socketId: socket.id, userId, name });
            }
            try { stmts.setBJOnline.run(1, userId); } catch (_) {}
            broadcastLobby();
            socket.emit('bj-registered');
        });

        on('user-enter', () => {
            role = 'user';
            socket.join('user-lobby');
            socket.emit('bj-list', bjListPublic());
        });

        // ── 1:1 매칭 ── (socket = 호출자=사용자, bj = 상대 BJ)
        function doMatch(bj, kind, context) {
            waitingBJs = waitingBJs.filter(b => b.socketId !== bj.socketId);
            busyBJs.set(bj.socketId, bj);
            pairs.set(socket.id, bj.socketId);
            pairs.set(bj.socketId, socket.id);
            // 결제 권위 세션 기록: 이 사용자는 이 BJ와 통화 중 (요금은 서버가 이 값으로만 산정)
            // tier = 1:1 서비스 코드(voice_1on1 | video_1on1). 구 값(call/video/cam)도 자동 변환.
            // 요금은 서버가 이 값으로만 산정하므로 여기서 정규화해 저장한다.
            const tier = require('../service_types').normalizeTier(context && context.tier);
            // 요청한 tier를 이 스트리머가 실제로 제공하는지 확인한다.
            // 목록에서 빼는 것만으로는 부족하다 — socketId/userId를 직접 넣어 호출할 수 있다.
            const svcT = require('../service_types');
            const prof = stmts.findBJ.get(bj.userId);
            if (!svcT.has(prof && prof.services, tier)) {
                socket.emit('call-failed', { reason: 'SERVICE_NOT_OFFERED' });
                // 위에서 잡아둔 매칭 상태를 되돌린다
                pairs.delete(socket.id); pairs.delete(bj.socketId);
                busyBJs.delete(bj.socketId);
                if (!waitingBJs.some(b => b.socketId === bj.socketId)) waitingBJs.push(bj);
                broadcastLobby();
                return;
            }
            activeSessions.set(socket.userId, { bjUserId: bj.userId, kind: kind || 'call', socketId: socket.id, tier });
            broadcastLobby();
            const ctx = context || {};
            io.to(bj.socketId).emit('paired', { peerId: socket.id, peerName: socket.userNick || 'User', initiator: false, kind, context: ctx });
            socket.emit         ('paired', { peerId: bj.socketId, peerName: bj.name, initiator: true,  kind, context: ctx });
        }

        on('user-call', ({ bjSocketId, bjUserIdTarget, kind, context }) => {
            // socketId 우선, 없으면 userId로 (목록이 stale해도 매칭되도록)
            let bj = bjSocketId ? waitingBJs.find(b => b.socketId === bjSocketId) : null;
            if (!bj && bjUserIdTarget != null) bj = waitingBJs.find(b => b.userId === bjUserIdTarget);

            if (!bj) {
                // busy인지 offline인지 구분
                const busyMatch = bjUserIdTarget != null
                    ? Array.from(busyBJs.values()).find(b => b.userId === bjUserIdTarget)
                    : (bjSocketId ? busyBJs.get(bjSocketId) : null);
                socket.emit('call-failed', { reason: busyMatch ? 'BJ_BUSY' : 'BJ_OFFLINE' });
                return;
            }
            doMatch(bj, kind, context);
        });

        on('signal', ({ to, data }) => {
            // 자기 페어 상대에게만 릴레이 (임의 소켓에 SDP/ICE 주입 차단)
            if (to && pairs.get(socket.id) === to) io.to(to).emit('signal', { from: socket.id, data });
        });

        on('hangup', () => releasePair(socket.id));

        // ── 공개 라이브 ──
        on('broadcast-start', (opts) => {
            if (socket.userRole !== 'bj' && socket.userRole !== 'admin') return; // 권한 검증
            const userId = socket.userId;
            const profile = stmts.findBJ.get(userId);
            const name = (profile && profile.stage_name) || socket.userNick || 'BJ';

            // 방송 모드(voice=음성방송 · video=영상방송)는 서비스 태그로 서버가 검증한다.
            // 클라이언트가 제공하지 않는 모드를 주장해도 실제 제공 태그로 교정.
            const svcTypes = require('../service_types');
            const svc = profile ? profile.services : '';
            const canVoice = svcTypes.has(svc, 'voice_multi');
            const canVideo = svcTypes.has(svc, 'video_multi');
            let mode = (opts && opts.mode === 'voice') ? 'voice' : 'video';
            if (mode === 'video' && !canVideo) mode = canVoice ? 'voice' : 'video';
            if (mode === 'voice' && !canVoice) mode = canVideo ? 'video' : 'voice';

            role = 'broadcaster';
            // 같은 스트리머의 이전 방송(끊긴 소켓·다른 탭)을 이어받는다
            let resumed = false;
            const g = graces.get(userId);
            if (g) { clearTimeout(g); graces.delete(userId); resumed = true; }
            for (const s of io.sockets.sockets.values()) {
                if (s === socket || s.broadcasterUserId !== userId) continue;
                s.leave(`broadcast-${userId}`);
                s.broadcasterUserId = null;
                s.viewers = null;
                s.bctl = null;
                s.emit('broadcast-taken');
                resumed = true;
            }
            socket.join(`broadcast-${userId}`);
            socket.broadcasterUserId = userId;
            socket.broadcasterName = name;
            socket.broadcastMode = mode;
            socket.viewers = new Set();
            // 시청자 조종 — 방송(소켓)마다 새로 시작하고 **기본 꺼짐**. 재접속으로 이어받아도 다시 꺼진다.
            socket.bctl = { allow: false, holder: null, req: new Set() };
            // is_online 은 통화 대기 상태다 — 공개 방송은 여기서 건드리지 않는다 (presence.js)
            io.to('broadcast-lobby').emit('broadcast-list-update', listBroadcasters());
            socket.emit('broadcast-ready', { mode });
            bctlPush(socket);
            if (resumed) socket.to(`broadcast-${userId}`).emit('broadcast-resumed');   // 시청자가 다시 합류한다
        });
        on('broadcast-stop', () => endBroadcast(socket));

        on('broadcast-lobby-enter', () => {
            socket.join('broadcast-lobby');
            socket.emit('broadcast-list', listBroadcasters());
            // 통화 콘솔을 켠 스트리머도 로비에 보여준다(별도 섹션).
            // 변경분은 broadcastLobby()가 이 룸에도 쏘고 있으므로, 입장 시 첫 목록만 보내면 된다.
            socket.emit('bj-list', bjListPublic());
        });

        on('viewer-join', ({ broadcasterUserId }) => {
            const allSockets = Array.from(io.sockets.sockets.values());
            const bcaster = broadcasterUserId && allSockets.find(s => s.broadcasterUserId === broadcasterUserId);
            if (!bcaster) { socket.emit('viewer-failed', { reason: 'OFFLINE' }); return; }
            bcaster.viewers.add(socket.id);
            socket.broadcasterSocketId = bcaster.id;
            socket.viewingRoom = `broadcast-${broadcasterUserId}`;
            socket.join(socket.viewingRoom);   // 채팅 룸 합류 — 시청자도 chat-msg 수신
            bcaster.emit('viewer-incoming', { viewerId: socket.id });
            socket.emit('viewer-ready', { broadcasterId: bcaster.id, broadcasterName: bcaster.broadcasterName,
                                          mode: bcaster.broadcastMode || 'video' });
            io.to(`broadcast-${broadcasterUserId}`).emit('viewer-count', { count: bcaster.viewers.size });
            bcaster.emit('viewer-count', { count: bcaster.viewers.size });
            bctlSendViewer(bcaster, socket.id);
        });

        on('viewer-leave', () => {
            bctlDrop(socket);
            if (socket.viewingRoom) { socket.leave(socket.viewingRoom); socket.viewingRoom = null; }
            const bcid = socket.broadcasterSocketId;
            const bcaster = bcid ? io.sockets.sockets.get(bcid) : null;
            if (bcaster && bcaster.viewers) {
                bcaster.viewers.delete(socket.id);
                bcaster.emit('viewer-left', { viewerId: socket.id });
                bcaster.emit('viewer-count', { count: bcaster.viewers.size });
            }
        });

        on('bcast-signal', ({ to, data }) => {
            // broadcaster↔viewer 관계인 소켓에게만 릴레이
            const allowed = socket.broadcasterSocketId === to
                || (socket.viewers && socket.viewers.has(to));
            if (allowed) io.to(to).emit('bcast-signal', { from: socket.id, data });
        });

        on('chat-msg', ({ broadcasterUserId, text }) => {
            // sender는 클라이언트 입력을 믿지 않고 세션 닉네임으로 강제, text 길이 제한
            const clean = String(text == null ? '' : text).slice(0, 500);
            if (!clean) return;
            io.to(`broadcast-${broadcasterUserId}`).emit('chat-msg', {
                text: clean, sender: socket.userNick || '익명', ts: Date.now(),
            });
        });

        // ── 방송자 → 시청자 전원 디바이스 제어 (TCode 중계) ──
        // 방송 중인 소켓만 송신 가능. 방 안의 시청자들에게만 전달(발신자 제외).
        on('bcast-tcode', ({ cmd }) => {
            if (!socket.broadcasterUserId) return;
            const c = String(cmd == null ? '' : cmd).trim();
            // 축 위치 명령만. 자르지 않고 통째로 버린다 — 잘린 값은 다른 뜻의 명령이 된다.
            if (c.length > 80 || !BCAST_LINE.test(c)) return;
            // 소켓당 초당 120줄. 정상 사용(연동 30Hz·슬라이더 60Hz)은 걸리지 않는다.
            const now = Date.now();
            if (now - rateAt >= 1000) { rateAt = now; rateN = 0; }
            if (++rateN > BCAST_PER_SEC) return;
            socket.to(`broadcast-${socket.broadcasterUserId}`).emit('bcast-tcode', { cmd: c });
        });

        // ── 시청자 → 스트리머 기기 (2026-12-19) ──
        // 스트리머가 '시청자 조종 허용'을 켜고(기본 꺼짐) 요청한 시청자 중 **한 명**을 골라야만 열린다.
        // 기존 bcast-tcode(스트리머 → 시청자)는 그대로다. 명령은 그 스트리머 소켓 하나에게만 간다.
        on('bctl-request', () => {
            const bc = bctlOf(socket);
            if (!bc || !bc.bctl.allow || bc.bctl.holder === socket.id) return;
            if (bc.bctl.req.size >= BCTL_MAX_REQ && !bc.bctl.req.has(socket.id)) return;
            bc.bctl.req.add(socket.id);
            bctlPush(bc);
        });
        on('bctl-cancel', () => bctlDrop(socket));       // 요청 취소 · 조종 그만하기
        on('bctl-allow', ({ on: want }) => {
            const s = socket.bctl; if (!s || !socket.broadcasterUserId) return;
            s.allow = !!want;
            if (!s.allow) { s.holder = null; s.req.clear(); }
            bctlPush(socket);
        });
        on('bctl-grant', ({ viewerId }) => {
            const s = socket.bctl; if (!s || !s.allow) return;
            if (!socket.viewers || !socket.viewers.has(viewerId)) return;   // 지금 내 방송을 보는 시청자만
            s.holder = viewerId;
            s.req.delete(viewerId);
            bctlPush(socket);
        });
        on('bctl-revoke', () => {
            const s = socket.bctl; if (!s || !s.holder) return;
            s.holder = null;
            bctlPush(socket);
        });
        on('bctl-tcode', ({ cmd }) => {
            const bc = bctlOf(socket);
            if (!bc || !bc.bctl.allow || bc.bctl.holder !== socket.id) return;
            const c = String(cmd == null ? '' : cmd).trim();
            if (c.length > 80 || !BCAST_LINE.test(c)) return;            // bcast-tcode 와 같은 규칙
            const now = Date.now();
            if (now - ctlAt >= 1000) { ctlAt = now; ctlN = 0; }
            if (++ctlN > BCAST_PER_SEC) return;
            bc.emit('bctl-tcode', { cmd: c });
        });

        // ── 단일 disconnect 핸들러 (1:1 + broadcast 통합) ──
        on('disconnect', () => {
            // 1:1 페어 정리 (상대 BJ 복귀 포함)
            releasePair(socket.id);
            // 결제 세션 잔여 정리 (페어가 아니었던 경우 대비)
            if (socket.userId != null) {
                const e = activeSessions.get(socket.userId);
                if (e && e.socketId === socket.id) activeSessions.delete(socket.userId);
            }
            // 자신이 available/busy BJ였으면 제거
            waitingBJs = waitingBJs.filter(b => b.socketId !== socket.id);
            busyBJs.delete(socket.id);
            // 시청자였으면 broadcaster에서 제거
            if (socket.broadcasterSocketId) {
                bctlDrop(socket);
                const bc = io.sockets.sockets.get(socket.broadcasterSocketId);
                if (bc && bc.viewers) {
                    bc.viewers.delete(socket.id);
                    bc.emit('viewer-left', { viewerId: socket.id });
                    bc.emit('viewer-count', { count: bc.viewers.size });
                }
            }
            // BJ 오프라인 처리 (다른 활성 소켓 없을 때만)
            if (role === 'bj' && bjUserId != null) {
                const stillOnline = waitingBJs.some(b => b.userId === bjUserId)
                    || Array.from(busyBJs.values()).some(b => b.userId === bjUserId);
                if (!stillOnline) { try { stmts.setBJOnline.run(0, bjUserId); } catch (_) {} }
            }
            // broadcaster였으면 — 순간 끊김일 수 있으니 잠시 기다렸다가 종료한다 (직접 종료는 broadcast-stop)
            pauseBroadcast(socket);
            broadcastLobby();
        });
    });

    // 스트리머 연결이 끊겼다 — BCAST_GRACE_MS 안에 돌아오면 시청자가 그대로 이어서 본다
    function pauseBroadcast(socket) {
        const userId = socket.broadcasterUserId;
        if (!userId) return;
        const room = `broadcast-${userId}`;
        socket.broadcasterUserId = null;
        socket.viewers = null;
        socket.bctl = null;                 // 시청자 화면은 broadcast-paused 에서 조종을 접는다
        io.to(room).emit('broadcast-paused');
        io.to('broadcast-lobby').emit('broadcast-list-update', listBroadcasters());
        clearTimeout(graces.get(userId));
        graces.set(userId, setTimeout(() => {
            graces.delete(userId);
            io.to(room).emit('broadcast-ended');
        }, BCAST_GRACE_MS));
    }

    function endBroadcast(socket) {
        if (socket.broadcasterUserId) {
            for (const vid of socket.viewers || []) io.to(vid).emit('broadcast-ended');
            socket.leave(`broadcast-${socket.broadcasterUserId}`);
            socket.broadcasterUserId = null;
            socket.viewers = null;
            socket.bctl = null;
            io.to('broadcast-lobby').emit('broadcast-list-update', listBroadcasters());
        }
    }

    // ── 시청자 조종 상태 ──
    /** 이 시청자가 보고 있는 방송의 스트리머 소켓 (조종 상태가 있을 때만) */
    function bctlOf(viewerSock) {
        const bc = viewerSock.broadcasterSocketId && io.sockets.sockets.get(viewerSock.broadcasterSocketId);
        return (bc && bc.broadcasterUserId && bc.bctl && bc.viewers && bc.viewers.has(viewerSock.id)) ? bc : null;
    }
    const nickOf = (id) => { const s = io.sockets.sockets.get(id); return (s && s.userNick) || '시청자'; };
    /** 시청자 한 명에게 — 자기 요청·조종 여부만 알려준다 (다른 시청자의 소켓 id 는 주지 않는다) */
    function bctlSendViewer(bc, vid) {
        const s = bc && bc.bctl;
        if (!s) return;
        io.to(vid).emit('bctl-state', {
            allow: s.allow, mine: s.holder === vid, requested: s.req.has(vid),
            holderNick: s.holder ? nickOf(s.holder) : null,
        });
    }
    /** 스트리머(요청 목록 포함)와 시청자 전원에게 현재 상태 */
    function bctlPush(bc) {
        const s = bc && bc.bctl;
        if (!s) return;
        if (s.holder && !(bc.viewers && bc.viewers.has(s.holder))) s.holder = null;   // 나간 사람
        for (const id of s.req) if (!(bc.viewers && bc.viewers.has(id))) s.req.delete(id);
        bc.emit('bctl-state', {
            allow: s.allow,
            holder: s.holder ? { viewerId: s.holder, nick: nickOf(s.holder) } : null,
            requests: Array.from(s.req).map((id) => ({ viewerId: id, nick: nickOf(id) })),
        });
        for (const vid of bc.viewers || []) bctlSendViewer(bc, vid);
    }
    /** 시청자가 요청을 거두거나 나갔다 */
    function bctlDrop(viewerSock) {
        const bc = bctlOf(viewerSock);
        if (!bc) return;
        const s = bc.bctl;
        const had = s.req.delete(viewerSock.id) || s.holder === viewerSock.id;
        if (s.holder === viewerSock.id) s.holder = null;
        if (had) bctlPush(bc);
    }

    function listBroadcasters() {
        return Array.from(io.sockets.sockets.values())
            .filter(s => s.broadcasterUserId)
            .map(s => ({ broadcasterUserId: s.broadcasterUserId, name: s.broadcasterName,
                          mode: s.broadcastMode || 'video', viewerCount: s.viewers ? s.viewers.size : 0 }));
    }

    console.log('Signaling ready (Socket.IO) — call · cowatch · live-priv · broadcast');
    return io;
};
