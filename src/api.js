'use strict';
// Reads projects from Scratch's public API, a few at a time.
const RemixApi = (() => {
  const base = 'https://api.scratch.mit.edu/';
  const most = 4;
  // Scratch allows 10 requests in a second, and its own page needs some of them.
  const pause = 160;
  const sleep = ms => new Promise(go => setTimeout(go, ms));
  let busy = 0, next = 0;
  const waiting = [];

  async function get(path) {
    if (busy >= most) await new Promise(go => waiting.push(go));
    else busy++;
    try {
      for (let tries = 0; ; ++tries) {
        const now = Date.now(), turn = Math.max(now, next);
        next = turn + pause;
        await sleep(turn - now);
        const answer = await fetch(base + path, {credentials: 'omit', signal: AbortSignal.timeout(20000)});
        if (answer.status === 429 && tries < 2) { // too many requests: everything waits
          next = Math.max(next, Date.now() + 5000 * (tries + 1));
          continue;
        }
        if (answer.status === 404) return null;
        if (!answer.ok) throw new Error('HTTP ' + answer.status);
        return await answer.json();
      }
    } finally {
      if (waiting.length) waiting.shift()();
      else busy--;
    }
  }
  const tidy = p => ({
    id: p.id,
    title: p.title,
    author: p.author?.username ?? '',
    image: p.images?.['282x218'] ?? p.image,
    loves: p.stats?.loves ?? 0,
    remixes: p.stats?.remixes ?? 0,
    parent: p.remix?.parent ?? null,
    root: p.remix?.root ?? null
  });
  const known = new Map();
  const list = async (path, offset, limit, more = '') => {
    const all = await get(path + '?limit=' + limit + '&offset=' + offset + more);
    return Array.isArray(all) ? all : [];
  };
  return {
    // null when the project is deleted or not shared.
    project(id) {
      if (!known.has(id)) {
        const answer = get('projects/' + id).then(p => (p?.id ? tidy(p) : null));
        answer.catch(() => known.delete(id));
        known.set(id, answer);
      }
      return known.get(id);
    },
    remixes: async (id, offset, limit) => (await list('projects/' + id + '/remixes', offset, limit)).map(tidy),
    // Where search results come from is only known by the number of the first project.
    search: async (text, offset, limit) => (await list('search/projects', offset, limit, '&mode=popular&language=' + (navigator.language.split('-')[0] || 'en') + '&q=' + encodeURIComponent(text)))
      .map(p => ({id: p.id, root: p.remix?.root ?? null}))
  };
})();
