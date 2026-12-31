(function (root) {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function format(t) {
    t = Math.max(0, Number(t) || 0);
    const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60;
    return (h ? h + ':' : '') + String(m).padStart(2, '0') + ':' + (ms / 1000 % 60).toFixed(3).padStart(6, '0');
  }
  function parse(value) {
    const s = String(value).trim();
    if (!/^\d+(?::\d{1,2}){0,2}(?:\.\d{1,3})?$/.test(s)) return NaN;
    const p = s.split(':').map(Number);
    if (p.slice(1).some(n => n >= 60)) return NaN;
    return p.reduce((n, v) => n * 60 + v, 0);
  }
  function range(start, end, duration) {
    return Number.isFinite(start) && Number.isFinite(end) && Number.isFinite(duration) && start >= 0 && end <= duration + .001 && end - start >= .1 - 1e-8 && end - start <= 600;
  }
  function videoId(url) {
    try { const u = new URL(url); return u.pathname === '/watch' && /^[\w-]{11}$/.test(u.searchParams.get('v') || '') ? u.searchParams.get('v') : null; } catch { return null; }
  }
  const api = {clamp, format, parse, range, videoId};
  root.ClipCore = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
