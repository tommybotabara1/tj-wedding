// tj-album: serves the album media (static assets) and share links.
// album.tomyjeyan.com/s/<id> -> a tiny page whose link preview is that photo, then on to tomyjeyan.com/album/#p=<id>.
// Chat apps (Messenger, Viber, Facebook) read og:image from this page; people are sent on by script.
// No meta refresh or canonical: Facebook's crawler follows those and would show the album's generic picture instead.
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/s\/(\d{1,7})\/?$/);
    if (!m) return env.ASSETS.fetch(req);
    const id = m[1];
    const photo = await env.ASSETS.fetch(new Request(`${url.origin}/p/${id}.jpg`, { method: 'HEAD' }));
    const album = 'https://tomyjeyan.com/album/';
    if (!photo.ok) return Response.redirect(album, 302);
    const img = `${url.origin}/p/${id}.jpg`, go = `${album}#p=${id}`;
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>A photo from Tommy &amp; Jeyan's wedding</title>
<meta property="og:site_name" content="Tommy &amp; Jeyan · #SoaringWithTJ">
<meta property="og:title" content="A photo from Tommy &amp; Jeyan's wedding">
<meta property="og:description" content="December 27, 2026 · Our Official Wedding Album">
<meta property="og:type" content="website">
<meta property="og:url" content="${url.origin}/s/${id}">
<meta property="og:image" content="${img}">
<meta property="og:image:alt" content="A photo from Tommy and Jeyan's wedding">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${img}">
</head><body style="background:#1d1420;color:#f4eddd;font-family:sans-serif;text-align:center;padding:40px">
<p><a href="${go}" style="color:#e8c98f">Open the photo in our wedding album</a></p>
<script>location.replace(${JSON.stringify(go)})</script></body></html>`;
    return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=86400' } });
  },
};
