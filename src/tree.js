'use strict';
// The window with the tree. It grows upwards from the first project.
const RemixTree = (() => {
  const korean = (document.documentElement.lang || navigator.language).startsWith('ko');
  const say = (ko, en) => (korean ? ko : en);
  const page = 12, cardWidth = 180, cardHeight = 196, gapX = 24, gapY = 84;
  const make = (tag, name, text) => {
    const e = document.createElement(tag);
    if (name) e.className = name;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  function open(id) {
    const host = make('div');
    const shadow = host.attachShadow({mode: 'open'});
    const style = make('link');
    style.rel = 'stylesheet';
    style.href = chrome.runtime.getURL('src/tree.css');
    const box = make('div', 'box');
    box.tabIndex = -1;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', say('리믹스 트리', 'Remix tree'));
    const world = make('div', 'world'), note = make('div', 'note'), bar = make('div', 'bar');
    const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    world.append(lines);
    box.append(world, make('div', 'title', say('리믹스 트리', 'Remix tree')), note, bar);
    shadow.append(style, box);

    const nodes = new Map(); // by project id
    let root = null, closed = false, zoom = 1, panX = 0, panY = 0;
    const tell = (text, again, label = say('다시 시도', 'Try again')) => {
      note.replaceChildren(text);
      note.hidden = !text;
      if (again) {
        const b = make('button', '', label);
        b.onclick = again;
        note.append(b);
      }
    };
    const failed = again => tell(say('스크래치에서 불러오지 못했어요.', 'Scratch did not answer.'), again);

    // ---- the view
    const place = () => { world.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`; };
    const zoomTo = (z, x = box.clientWidth / 2, y = box.clientHeight / 2) => {
      z = Math.min(2, Math.max(0.01, z));
      panX = x - (x - panX) * z / zoom;
      panY = y - (y - panY) * z / zoom;
      zoom = z;
      place();
    };
    const center = (node, z) => {
      zoom = z;
      panX = box.clientWidth / 2 - node.x * z;
      panY = box.clientHeight / 2 - node.y * z;
      place();
    };
    const fit = least => {
      const all = seen();
      if (!all.length) return;
      const xs = all.map(n => n.x), ys = all.map(n => n.y);
      const left = Math.min(...xs) - cardWidth / 2, right = Math.max(...xs) + cardWidth / 2;
      const top = Math.min(...ys) - cardHeight / 2, bottom = Math.max(...ys) + cardHeight / 2;
      const z = Math.min(1, (box.clientWidth - 60) / (right - left), (box.clientHeight - 150) / (bottom - top));
      if (z < least) return center(nodes.get(id) ?? root, least);
      center({x: (left + right) / 2, y: (top + bottom) / 2}, Math.max(0.01, z));
    };

    // ---- the tree
    const add = (key, info, parent) => {
      const node = {id: key, info, parent, children: [], offset: 0, end: false, open: false, loading: false, x: 0, y: 0};
      nodes.set(key, node);
      if (parent) parent.children.push(node);
      return node;
    };
    const seen = (node = root, out = []) => {
      if (!node) return out;
      out.push(node);
      if (node.open) node.children.forEach(c => seen(c, out));
      return out;
    };
    const arrange = () => {
      let next = 0;
      const put = (node, depth) => {
        node.y = -depth * (cardHeight + gapY);
        const shown = node.open ? node.children : [];
        if (!shown.length) {
          node.x = next;
          next += cardWidth + gapX;
          return;
        }
        shown.forEach(c => put(c, depth + 1));
        node.x = (shown[0].x + shown.at(-1).x) / 2;
      };
      put(root, 0);
    };
    const draw = still => {
      if (closed || !root) return;
      const before = still && {x: still.x, y: still.y};
      arrange();
      const all = seen(), shown = new Set(all);
      for (const node of nodes.values())
        if (!shown.has(node)) node.card?.remove();
      lines.replaceChildren();
      for (const node of all) {
        node.card ??= card(node);
        fill(node);
        node.card.style.left = node.x - cardWidth / 2 + 'px';
        node.card.style.top = node.y - cardHeight / 2 + 'px';
        if (!node.card.isConnected) world.append(node.card);
        if (node.parent) {
          const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          const y0 = node.parent.y - cardHeight / 2, y1 = node.y + cardHeight / 2, m = (y0 + y1) / 2;
          path.setAttribute('d', `M${node.parent.x},${y0} C${node.parent.x},${m} ${node.x},${m} ${node.x},${y1}`);
          if (node.gap) path.setAttribute('class', 'gap');
          lines.append(path);
        }
      }
      // What was clicked stays under the mouse.
      if (before) {
        panX += (before.x - still.x) * zoom;
        panY += (before.y - still.y) * zoom;
      }
      place();
    };
    const card = node => {
      const e = make('div', 'card');
      if (!node.info) {
        e.classList.add('missing');
        node.button = make('button', 'more');
        node.button.onclick = () => toggle(node);
        e.append(make('p', '', say('볼 수 없는 작품', 'Project not available')),
                 make('small', '', say('삭제됐거나 공유가 취소됐어요', 'Deleted or not shared')), node.button);
        return e;
      }
      if (node.id === id) e.classList.add('current');
      const link = make('a', 'name', node.info.title);
      link.href = 'https://scratch.mit.edu/projects/' + node.id + '/';
      link.target = '_blank';
      link.rel = 'noopener';
      link.title = node.info.title;
      const picture = make('img');
      picture.src = node.info.image;
      picture.alt = '';
      picture.draggable = false;
      node.button = make('button', 'more');
      node.button.onclick = () => toggle(node);
      e.append(picture, link, make('div', 'by', node.info.author + '  ♥ ' + node.info.loves.toLocaleString()), node.button);
      return e;
    };
    const whole = node => node.end || !!node.info && node.children.filter(c => c.info && !c.gap).length >= node.info.remixes;
    const fill = node => {
      if (!node.button) return;
      const n = node.info?.remixes, b = node.button;
      const known = node.children.length;
      if (!node.info) { // the number is not known, only the list
        b.disabled = node.loading;
        b.textContent = node.loading ? say('불러오는 중…', 'Loading…')
          : !node.open ? say('리믹스 보기', 'Show remixes')
          : !node.end ? say('다른 리믹스 찾기', 'Find other remixes')
          : say('접기', 'Hide remixes');
        return;
      }
      b.disabled = node.loading || (!n && !known);
      b.textContent = node.loading ? say('불러오는 중…', 'Loading…')
        : !n && !known ? say('리믹스 없음', 'No remixes')
        : !node.open ? say(`리믹스 ${n.toLocaleString()}개 보기`, n === 1 ? 'Show 1 remix' : `Show ${n.toLocaleString()} remixes`)
        : !whole(node) ? say(`더 보기 (전체 ${n.toLocaleString()}개)`, `Show more (${n.toLocaleString()} in all)`)
        : say('접기', 'Hide remixes');
    };
    const toggle = async node => {
      touched = true;
      if (node.loading) return;
      if (node.open && whole(node)) {
        node.open = false;
        return draw(node);
      }
      if (!node.open && node.children.length) {
        node.open = true;
        return draw(node);
      }
      await load(node);
    };
    const load = async (node, quiet) => {
      node.loading = true;
      fill(node);
      try {
        const list = await RemixApi.remixes(node.id, node.offset, page);
        if (closed) return;
        node.offset += list.length;
        node.end = list.length < page;
        const added = list.filter(p => !nodes.has(p.id)).map(p => add(p.id, p, node));
        node.children.sort((a, b) => a.id - b.id);
        node.open = node.children.length > 0;
        if (!node.open && node.info) node.info.remixes = 0;
        added.forEach(count);
        if (!quiet) tell('');
      } catch (e) {
        if (quiet) throw e;
        if (!closed) failed(() => load(node));
      } finally {
        node.loading = false;
        draw(quiet ? null : node);
      }
    };
    // The numbers of remixes in Scratch's lists are always 0, so each project is asked.
    const count = node => {
      node.counted = (async () => {
        if (node.info.remixes) return;
        try {
          const info = await RemixApi.project(node.id);
          if (closed || !info) return;
          node.info.remixes = info.remixes;
          if (node.card) fill(node);
        } catch {} // it only stays without a number
      })();
    };
    // Puts a project into the tree together with all that is between it and what is there.
    const attach = async info => {
      const line = [];
      let base = null;
      for (let p = info; !base;) {
        if (nodes.has(p.id)) {
          base = nodes.get(p.id);
          break;
        }
        line.unshift({key: p.id, info: p});
        const up = p.parent;
        if (nodes.has(up)) {
          base = nodes.get(up);
          break;
        }
        const next = up && !line.some(x => x.key === up) ? await RemixApi.project(up) : null;
        if (closed) return;
        if (next) {
          p = next;
          continue;
        }
        // From a missing project only the way to the very first one is known.
        if (up && !line.some(x => x.key === up)) line.unshift({key: up, info: null});
        line[0].gap = true;
        base = root;
      }
      for (const x of line) {
        let node = nodes.get(x.key);
        if (!node) {
          node = add(x.key, x.info, base);
          node.gap = x.gap;
          base.children.sort((a, b) => a.id - b.id);
          if (x.info) count(node);
        }
        base.open = true;
        base = node;
      }
    };
    // Opens every branch, until there are too many new projects. Crowded ones can be left closed.
    const grow = async (most, crowd = Infinity) => {
      const enough = nodes.size + most;
      for (let i = 0, all = [root]; i < all.length; ++i) {
        const node = all[i];
        await node.counted;
        while (!closed && !whole(node) && (node.info?.remixes ?? 0) <= crowd) {
          if (nodes.size >= enough) return false;
          tell(say(`가지를 펼치는 중… ${nodes.size}개`, `Opening branches… ${nodes.size}`));
          await load(node, true);
        }
        if (closed) return true;
        if (node.children.length && !(node.info?.remixes > crowd && node !== nodes.get(id))) node.open = true;
        all.push(...node.children);
      }
      return true;
    };
    // A branch above a missing project cannot be reached from below. But its projects know the
    // first one too, and mostly keep its title, so Scratch's search finds them.
    const searched = new Set();
    const title = node => node.info?.title.replace(/([\s-]*(remix|리믹스)(-\d+)?)+\s*$/i, '').trim();
    const search = async () => {
      const before = nodes.size;
      for (;;) {
        // The first project and this one come before the others.
        const text = [root, nodes.get(id), ...nodes.values()].map(title).find(t => t && !searched.has(t));
        if (!text || searched.size >= 4 || closed) break;
        searched.add(text);
        tell(say('끊긴 가지를 찾는 중…', 'Looking for cut off branches…'));
        for (let offset = 0; offset < 200; offset += 40) {
          const list = await RemixApi.search(text, offset, 40);
          const ours = list.filter(p => p.root === root.id);
          const found = await Promise.all(ours.filter(p => !nodes.has(p.id)).map(p => RemixApi.project(p.id)));
          for (const info of found) {
            if (closed) return false;
            if (info) await attach(info);
          }
          if (closed) return false;
          if (list.length < 40 || !ours.length) break;
        }
        draw();
      }
      return nodes.size > before;
    };
    // Everything that can be found, as far as it is not too much at once.
    let working = false, wanted = null, touched = false;
    const showAll = async (most, crowd, then) => {
      if (!root) return;
      if (working) {
        if (crowd === Infinity) wanted = () => showAll(most, crowd, then);
        return;
      }
      working = true;
      try {
        let all = await grow(most, crowd);
        if (all && !closed && (root.info?.remixes ?? 0) <= 100 && await search()) all = await grow(most, crowd);
        if (closed) return;
        if (all) tell('');
        else tell(say(`${nodes.size}개까지 펼쳤어요. `, `${nodes.size} projects are open. `), () => showAll(most, crowd, then), say('더 펼치기', 'Open more'));
        draw();
        then();
      } catch {
        if (!closed) failed(() => showAll(most, crowd, then));
      } finally {
        working = false;
        const next = wanted;
        wanted = null;
        if (next && !closed) next();
      }
    };
    const start = async () => {
      tell(say('원본을 찾는 중…', 'Looking for the first project…'));
      try {
        const info = await RemixApi.project(id);
        if (closed) return;
        if (!info) return tell(say('공유된 작품만 볼 수 있어요.', 'Only shared projects have a tree.'));
        const first = info.root ?? info.id;
        const top = await RemixApi.project(first);
        if (closed) return;
        root = add(first, top, null);
        await attach(info);
        if (closed) return;
        draw();
        const current = nodes.get(id);
        if (info.remixes) await load(current, true);
        if (closed) return;
        fit(0.6);
      } catch {
        if (closed) return;
        nodes.clear();
        root = null;
        world.replaceChildren(lines);
        return failed(start);
      }
      showAll(30, page, () => touched || fit(0.6));
    };

    // ---- mouse and keys
    let grip = null;
    box.addEventListener('pointerdown', e => {
      if (e.button || e.target.closest('button, a')) return;
      grip = {x: e.clientX - panX, y: e.clientY - panY};
      box.setPointerCapture(e.pointerId);
      box.classList.add('held');
      touched = true;
    });
    box.addEventListener('pointermove', e => {
      if (!grip) return;
      panX = e.clientX - grip.x;
      panY = e.clientY - grip.y;
      place();
    });
    for (const type of ['pointerup', 'pointercancel'])
      box.addEventListener(type, () => {
        grip = null;
        box.classList.remove('held');
      });
    box.addEventListener('wheel', e => {
      e.preventDefault();
      touched = true;
      zoomTo(zoom * Math.exp(-Math.max(-100, Math.min(100, e.deltaY * (e.deltaMode ? 30 : 1))) / 500), e.clientX, e.clientY);
    }, {passive: false});
    const keys = e => {
      if (e.key === 'Escape') close();
      e.stopPropagation(); // the project below does not get them
    };
    window.addEventListener('keydown', keys, true);
    const scroll = document.documentElement.style.overflow;
    const close = () => {
      closed = true;
      window.removeEventListener('keydown', keys, true);
      document.documentElement.style.overflow = scroll;
      host.remove();
    };
    for (const [text, label, act] of [['−', say('축소', 'Zoom out'), () => zoomTo(zoom / 1.3)],
                                      ['+', say('확대', 'Zoom in'), () => zoomTo(zoom * 1.3)],
                                      [say('전체 보기', 'Show all'), '', () => {
                                        fit(0);
                                        showAll(50, Infinity, () => fit(0));
                                      }],
                                      [say('지금 작품', 'This project'), '', () => {
                                        const node = nodes.get(id);
                                        if (!node) return;
                                        for (let up = node.parent; up; up = up.parent) up.open = true;
                                        draw();
                                        center(node, 1);
                                      }],
                                      [say('닫기', 'Close'), '', close]]) {
      const b = make('button', '', text);
      if (label) b.title = label, b.setAttribute('aria-label', label);
      b.onclick = () => {
        touched = act !== close;
        act();
      };
      bar.append(b);
    }
    document.documentElement.style.overflow = 'hidden';
    document.body.append(host);
    box.focus();
    start();
  }
  return {open, say};
})();
