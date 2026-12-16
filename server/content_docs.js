/**
 * 콘텐츠 심의·등급 서류 (2026-12-16)
 *
 * 영상 상세(플레이어) 하단에 등급분류필증 같은 심의 서류를 붙여 이용자가 안심하고 보게 한다.
 *
 * 어디에 두는가 — DB 가 아니라 **영상과 같은 이름의 목록 파일**:
 *   영상   content/vods/rh_jp30.mp4
 *   목록   content/certs/rh_jp30.json   ← 이 파일이 있으면 표시, 없으면 아무것도 안 나온다
 *   서류   content/certs/rh_jp30-kmrb.jpg (+ 원본 pdf)
 *   스키마를 늘리지 않으려는 것이다(멀티축 스크립트를 같은 이름으로 찾는 것과 같은 방식).
 *
 * 목록 형식:
 *   { "docs": [ { "issuer": "영상물등급위원회", "title": "...", "no": "2025-VA06618",
 *                 "result": "유해성 없음", "date": "2025-10-20",
 *                 "img": "rh_jp30-kmrb.jpg", "pdf": "rh_jp30-kmrb.pdf" } ] }
 *   img·pdf 는 certs/ 안의 파일 이름만. 경로·URL 은 받지 않는다(publicUrl 로 만든다).
 *
 * ⚠ 서류가 무엇에 대한 것인지 **제목에 그대로** 적는다. 예) 포스터 확인서를 영상 등급처럼 쓰지 않는다.
 */
const fs   = require('fs');
const path = require('path');
const storage = require('./storage');

const SAFE_BASE = /^[\w.-]{1,80}$/;
const SAFE_IMG  = /^[\w.-]{1,120}\.(jpe?g|png|webp)$/i;
const SAFE_PDF  = /^[\w.-]{1,120}\.pdf$/i;
const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

/** 콘텐츠의 서류 목록. 없거나 깨졌으면 [] */
function forItem(item) {
    if (!item || !item.video_path) return [];
    const base = path.basename(String(item.video_path), path.extname(String(item.video_path)));
    if (!SAFE_BASE.test(base)) return [];
    let raw;
    try { raw = fs.readFileSync(storage.localPathOf(`certs/${base}.json`), 'utf8'); }
    catch (_) { return []; }                       // 서류 없는 콘텐츠가 대부분이다
    let list;
    try { list = JSON.parse(raw.replace(/^﻿/, '')).docs; }
    catch (e) { console.warn(`[content_docs] ${base}.json 형식 오류: ${e.message}`); return []; }
    if (!Array.isArray(list)) return [];
    return list
        .filter((d) => d && SAFE_IMG.test(d.img || ''))
        .slice(0, 6)
        .map((d) => ({
            issuer: str(d.issuer, 40),
            title:  str(d.title, 80),
            no:     str(d.no, 40),
            result: str(d.result, 30),
            date:   str(d.date, 20),
            img:    storage.publicUrl(`certs/${d.img}`),
            pdf:    SAFE_PDF.test(d.pdf || '') ? storage.publicUrl(`certs/${d.pdf}`) : '',
        }));
}

module.exports = { forItem };
