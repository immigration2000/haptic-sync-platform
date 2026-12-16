// 최소 MP4(H.264) 만들기 — 영상 트랙 하나, moov 를 앞에 둔다(faststart)
function muxMp4(chunks, avcC, w, h, fps) {
  var E = new TextEncoder();
  function cat(a) { var n = 0; a.forEach(function (x) { n += x.length; }); var o = new Uint8Array(n), p = 0; a.forEach(function (x) { o.set(x, p); p += x.length; }); return o; }
  function u32(v) { return new Uint8Array([v >>> 24, v >>> 16 & 255, v >>> 8 & 255, v & 255]); }
  function u16(v) { return new Uint8Array([v >> 8 & 255, v & 255]); }
  function b() { return new Uint8Array([].slice.call(arguments)); }
  function z(n) { return new Uint8Array(n); }
  function box(t) { var a = [].slice.call(arguments, 1), c = cat(a); return cat([u32(c.length + 8), E.encode(t), c]); }
  var ts = fps * 1000, dur = chunks.length * 1000, mdur = Math.round(dur / ts * 1000), M = cat([u32(0x10000), z(12), u32(0x10000), z(12), u32(0x40000000)]);
  function build(off) {
    var per = 1, stco = chunks.map(function (c) { var o = u32(off); off += c.data.length; return o; });
    var keys = []; chunks.forEach(function (c, i) { if (c.key) keys.push(u32(i + 1)); });
    var avc1 = box('avc1', z(6), u16(1), z(16), u16(w), u16(h), u32(0x480000), u32(0x480000), z(4), u16(1), z(32), u16(24), u16(0xffff), box('avcC', avcC), box('colr', E.encode('nclx'), u16(1), u16(1), u16(1), b(0)));
    var stbl = box('stbl', box('stsd', u32(0), u32(1), avc1), box('stts', u32(0), u32(1), u32(chunks.length), u32(1000)), box('stss', u32(0), u32(keys.length), cat(keys)), box('stsc', u32(0), u32(1), u32(1), u32(per), u32(1)), box('stsz', u32(0), u32(0), u32(chunks.length), cat(chunks.map(function (c) { return u32(c.data.length); }))), box('stco', u32(0), u32(stco.length), cat(stco)));
    var minf = box('minf', box('vmhd', u32(1), z(8)), box('dinf', box('dref', u32(0), u32(1), box('url ', u32(1)))), stbl);
    var mdia = box('mdia', box('mdhd', u32(0), z(8), u32(ts), u32(dur), u16(0x55c4), u16(0)), box('hdlr', u32(0), z(4), E.encode('vide'), z(12), E.encode('VideoHandler'), b(0)), minf);
    var trak = box('trak', box('tkhd', u32(7), z(8), u32(1), z(4), u32(mdur), z(8), u16(0), u16(0), u16(0), u16(0), M, u32(w << 16), u32(h << 16)), mdia);
    return box('moov', box('mvhd', u32(0), z(8), u32(1000), u32(mdur), u32(0x10000), u16(0x100), z(10), M, z(24), u32(2)), trak);
  }
  var ftyp = box('ftyp', E.encode('isom'), u32(512), E.encode('isomiso2avc1mp41')), size = build(0).length, data = cat(chunks.map(function (c) { return c.data; }));
  return cat([ftyp, build(ftyp.length + size + 8), u32(data.length + 8), E.encode('mdat'), data]);
}
