// Experiences: what users write about the apps. Each comment is approved by hand before it shows.
// Home page: <div data-say-strip> scrolls the approved ones. experiences.html: <div data-say-list> lists them all
// and <form data-say-form> sends a new one.
(() => {
  const API = 'https://llemonai-comments.llemonai-us.workers.dev/api/comments';

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text; // always as text: what people write is never read as HTML
    return e;
  };

  function card(c) {
    const box = el('figure', 'say');
    const stars = el('div', 'stars');
    stars.setAttribute('aria-label', `${c.stars} out of 5 stars`);
    stars.append('★'.repeat(c.stars));
    if (c.stars < 5) stars.append(el('span', 'off', '★'.repeat(5 - c.stars)));
    box.append(stars, el('blockquote', '', c.text));
    const who = el('figcaption', 'who-said');
    who.append(el('b', '', c.name));
    if (c.role) who.append(`, ${c.role}`);
    box.append(who, el('span', 'app-tag', c.app));
    return box;
  }

  async function load() {
    const r = await fetch(API);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return (await r.json()).comments || [];
  }

  // Home page: a row that scrolls on its own and stops while the mouse or a finger is on it.
  async function strip(host) {
    let list = [];
    try { list = await load(); } catch { /* not reachable: shown as if there were none */ }
    if (!list.length) { host.hidden = true; return; } // no comments yet: only the invitation shows
    const track = el('div', 'say-track');
    if (list.length < 3) {
      // one or two comments: shown side by side, standing still (a loop of the same card looks odd)
      host.classList.add('still');
      for (const c of list) track.append(card(c));
      host.replaceChildren(track);
      return;
    }
    // enough cards to fill a wide screen, then the same again so the loop has no seam
    let row = list.slice(0, 20);
    while (row.length < 6) row = row.concat(list);
    for (const c of row) track.append(card(c));
    for (const c of row) { const copy = card(c); copy.setAttribute('aria-hidden', 'true'); track.append(copy); }
    track.style.setProperty('--say-time', `${row.length * 7}s`);
    host.replaceChildren(track);
    // a tap on a phone pauses it too
    host.addEventListener('touchstart', () => track.style.animationPlayState = 'paused', { passive: true });
    host.addEventListener('touchend', () => setTimeout(() => track.style.animationPlayState = '', 2500));
  }

  async function fullList(host) {
    let list;
    try { list = await load(); } catch {
      host.replaceChildren(el('p', 'say-empty', 'The comments could not be loaded just now. Please try again in a little while.'));
      return;
    }
    if (!list.length) { host.replaceChildren(el('p', 'say-empty', 'No comments yet. Be the first to share yours.')); return; }
    const grid = el('div', 'say-list');
    for (const c of list) grid.append(card(c));
    host.replaceChildren(grid);
  }

  function form(f) {
    const msg = f.querySelector('.say-msg');
    const labels = [...f.querySelectorAll('.star-pick label')];
    const show = (n) => labels.forEach((l, i) => l.classList.toggle('on', i < n));
    const chosen = () => Number(f.querySelector('.star-pick input:checked')?.value || 0);
    labels.forEach((l, i) => {
      l.addEventListener('mouseenter', () => show(i + 1));
      l.addEventListener('mouseleave', () => show(chosen()));
    });
    f.querySelectorAll('.star-pick input').forEach((r) => r.addEventListener('change', () => show(chosen())));

    // Captcha: the server draws five letters and signs a token for them; a picture works for 10 minutes.
    const capImg = f.querySelector('[data-captcha-img]');
    const capInput = f.querySelector('input[name="captcha"]');
    let capToken = '';
    async function newCaptcha() {
      capToken = '';
      if (capInput) capInput.value = '';
      if (!capImg) return;
      capImg.textContent = 'Loading…';
      try {
        const r = await fetch(API.replace(/\/comments$/, '/captcha'), { cache: 'no-store' });
        const out = await r.json();
        capToken = out.token;
        // the picture is SVG made by our own server; shown as an image, so nothing in it can run
        const img = new Image(200, 64);
        img.alt = '';
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(out.svg);
        capImg.replaceChildren(img);
      } catch {
        capImg.textContent = 'Could not load the picture. Tap New letters.';
      }
    }
    f.querySelector('[data-captcha-new]')?.addEventListener('click', newCaptcha);
    newCaptcha();

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const say = (text, ok) => { msg.textContent = text; msg.className = `say-msg ${ok ? 'ok' : 'err'}`; };
      const data = Object.fromEntries(new FormData(f));
      data.stars = chosen();
      if (!data.stars) { say('Please choose 1 to 5 stars.', false); return; }
      if (capImg) {
        if (!String(data.captcha || '').trim()) { say('Please type the letters in the picture.', false); capInput?.focus(); return; }
        data.captchaToken = capToken;
      }
      const btn = f.querySelector('button[type="submit"]');
      btn.disabled = true;
      say('Sending…', true);
      try {
        const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        const out = await r.json().catch(() => ({}));
        if (!r.ok) {
          say(out.error || 'Could not send it. Please try again.', false);
          if (out.captcha) { newCaptcha(); capInput?.focus(); }
          return;
        }
        f.reset();
        show(0);
        newCaptcha();
        say('Thank you! Your comment will appear here once it has been checked, usually within a day.', true);
      } catch {
        say('Could not send it. Please check your internet connection and try again.', false);
      } finally {
        btn.disabled = false;
      }
    });
  }

  document.querySelectorAll('[data-say-strip]').forEach(strip);
  document.querySelectorAll('[data-say-list]').forEach(fullList);
  document.querySelectorAll('form[data-say-form]').forEach(form);
})();
