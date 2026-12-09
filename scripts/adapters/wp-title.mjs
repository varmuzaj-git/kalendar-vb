// WordPress příspěvky, kde je akce celá v názvu: "17. 12. 2026 – Název – 16:00 – Místo" (např. ZUŠ Rožnov).
// options.placeInclude = regulární výrazy (bez diakritiky, malými) – akce se bere jen tehdy, když místo některému odpovídá.
import { fetchJson, decodeHtml, stripHtml, truncate, normalize, fmt, parseWall } from '../lib.mjs';

const RE = /^\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})\s*[–—-]\s*(.+?)\s*[–—-]\s*(\d{1,2})[:.](\d{2})\s*(?:[–—-]\s*(.+?))?\s*$/;

export async function collectWpTitle(source) {
  const o = source.options || {};
  const inc = (o.placeInclude || []).map((r) => new RegExp(r));
  const cat = o.category ? `&categories=${o.category}` : '';
  const out = [];
  for (let page = 1; page <= 5; page++) {
    let posts;
    try {
      posts = await fetchJson(`${source.url}/wp-json/wp/v2/posts?per_page=50&page=${page}${cat}&_fields=id,link,title,content`);
    } catch (e) {
      if (page > 1) break; // za poslední stránkou vrací WP 400
      throw e;
    }
    if (!Array.isArray(posts) || !posts.length) break;
    for (const p of posts) {
      const title = decodeHtml(p.title?.rendered || '').replace(/\s+/g, ' ');
      const m = title.match(RE);
      if (!m) continue;
      const [, d, mo, y, name, h, mi, place = ''] = m;
      const text = stripHtml(p.content?.rendered || '');
      const where = normalize(place || text); // místo z názvu; text jen když místo chybí (jinak by prošly i akce, kde se Bystřice jen zmiňuje)
      if (inc.length && !inc.some((r) => r.test(where))) continue;
      const start = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}T${h.padStart(2, '0')}:${mi}`;
      const end = fmt(new Date(parseWall(start).getTime() + (o.durationMinutes || 120) * 60000));
      const img = (p.content?.rendered || '').match(/<img[^>]+src="([^"]+)"/i);
      out.push({
        uid: String(p.id),
        title: name.trim(),
        start, end, allDay: false,
        location: place.trim(),
        description: truncate(text.split('\n').map((l) => l.trim()).filter((l) => l && !/^další akce$/i.test(l) && normalize(l) !== normalize(name) && normalize(l) !== normalize(place) && !/^\d{1,2}\.\s*\d{1,2}\.\s*\d{4}\b/.test(l)).join('\n')),
        url: p.link,
        image: img ? img[1] : '',
        recurring: false,
      });
    }
    if (posts.length < 50) break;
  }
  return out;
}
