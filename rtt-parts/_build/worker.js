// lldworks-rtt · serve rtt.lldworks.com.br a partir do GitHub (LucasLDiogo/portfolio, branch rtt-site, pasta rtt-parts)
const RAW = 'https://raw.githubusercontent.com/LucasLDiogo/portfolio/rtt-site';
const BUST = '3'; // troque para invalidar o cache da borda
const PAGES = {
  '/': 'index.html', '/index.html': 'index.html',
  '/apresentacao': 'apresentacao.html', '/apresentacao.html': 'apresentacao.html', '/apresentacao-rtt.html': 'apresentacao.html',
  '/curriculo': 'curriculo.html', '/curriculo.html': 'curriculo.html',
  '/design-system': 'design-system.html', '/design-system.html': 'design-system.html',
  '/curriculo-lucas-diogo-rtt.pdf': 'curriculo-lucas-diogo-rtt.pdf', '/curriculo.pdf': 'curriculo-lucas-diogo-rtt.pdf',
  '/v1': '_v1/index.html', '/v1/apresentacao': '_v1/apresentacao-rtt.html'
};
const TYPES = { html: 'text/html; charset=utf-8', pdf: 'application/pdf', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json' };
export default {
  async fetch(req) {
    const url = new URL(req.url); const p = decodeURIComponent(url.pathname);
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Método não permitido', { status: 405 });
    let src = null;
    if (PAGES[p]) src = `${RAW}/rtt-parts/${PAGES[p]}`;
    else if (/^\/assets\/[\w.-]+$/.test(p)) src = `${RAW}/rtt-parts${p}`;
    else if (/^\/p\/[\w-]+\/[\w.-]+$/.test(p)) src = `${RAW}/assets/${p.slice(3)}`;
    if (!src) return Response.redirect(url.origin + '/', 302);
    const ext = src.split('.').pop().toLowerCase();
    const isHtml = ext === 'html';
    const short = isHtml || ext === 'pdf' || src.endsWith('og-rtt.jpg');
    const h = new Headers();
    const range = req.headers.get('range'); if (range) h.set('range', range);
    const up = await fetch(`${src}?v=${BUST}`, { headers: h, cf: { cacheEverything: true, cacheTtl: isHtml ? 60 : (short ? 300 : 3600) } });
    if (!up.ok && up.status !== 206) return new Response('Não encontrado', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    const out = new Headers();
    out.set('content-type', TYPES[ext] || 'application/octet-stream');
    out.set('cache-control', isHtml ? 'no-cache, must-revalidate' : (short ? 'public, max-age=300' : 'public, max-age=86400'));
    out.set('x-content-type-options', 'nosniff');
    out.set('referrer-policy', 'strict-origin-when-cross-origin');
    out.set('x-frame-options', 'SAMEORIGIN');
    out.set('accept-ranges', 'bytes');
    for (const k of ['content-length', 'content-range', 'etag']) { const v = up.headers.get(k); if (v) out.set(k, v); }
    if (ext === 'pdf') out.set('content-disposition', 'inline; filename="Lucas-Diogo-Curriculo-RTT.pdf"');
    return new Response(req.method === 'HEAD' ? null : up.body, { status: up.status, headers: out });
  }
};
