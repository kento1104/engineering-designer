/* Page interactions: nav, flip cards, lightbox, copy buttons, skill layers */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* nav: solid background once scrolling starts, mobile menu */
  const nav = $('#nav'), menu = $('#menu'), links = $('#links');
  const onScroll = () => nav.classList.toggle('solid', scrollY > 40);
  onScroll();
  addEventListener('scroll', onScroll, { passive: true });
  const setMenu = open => {
    links.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'メニューを閉じる' : 'メニューを開く');
  };
  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  links.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  /* lightbox */
  const lb = $('#lb'), lbImg = $('#lbImg'), lbCap = $('#lbCap');
  let set = [], cur = 0;
  const show = i => {
    cur = (i + set.length) % set.length;
    lbImg.src = set[cur].src; lbImg.alt = set[cur].alt; lbCap.textContent = set[cur].cap;
  };
  const openLb = (items, i) => {
    set = items; show(i);
    if (typeof lb.showModal === 'function') lb.showModal(); else lb.setAttribute('open', '');
  };
  const close = () => { if (lb.open && lb.close) lb.close(); else lb.removeAttribute('open'); };
  $('#lbClose').addEventListener('click', close);
  $('#lbPrev').addEventListener('click', () => show(cur - 1));
  $('#lbNext').addEventListener('click', () => show(cur + 1));
  lb.addEventListener('click', e => { if (e.target === lb) close(); });
  lb.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') show(cur + 1);
    if (e.key === 'ArrowLeft') show(cur - 1);
  });

  /* flip cards: finished piece / software workspace, both viewable in the lightbox */
  $$('.dcard').forEach(card => {
    const btn = $('.flipbtn', card), imgs = $$('.face img', card);
    const title = $('h3', card).textContent;
    const items = imgs.map((im, i) => ({
      src: im.getAttribute('src'), alt: im.alt,
      cap: title + (i ? '：作業画面' : '：完成イメージ')
    }));
    btn.addEventListener('click', () => {
      const on = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? '完成品を見る' : '作業画面を見る';
      card.classList.toggle('ws', on);
    });
    const open = () => openLb(items, card.classList.contains('ws') ? 1 : 0);
    $('.zoom', card).addEventListener('click', open);
    imgs.forEach(im => im.addEventListener('click', open));
  });

  /* copy buttons (clipboard may be refused: fall back to selecting the text) */
  const toast = $('#toast');
  let tId = 0;
  const say = msg => {
    toast.textContent = msg; toast.classList.add('show');
    clearTimeout(tId); tId = setTimeout(() => toast.classList.remove('show'), 1800);
  };
  $$('.copy').forEach(btn => btn.addEventListener('click', async () => {
    const text = btn.dataset.copy;
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = 'コピーしました';
      setTimeout(() => { btn.textContent = 'コピー'; }, 1600);
      say('コピーしました：' + text);
    } catch (err) {
      const val = $('.val', btn.closest('li'));
      const range = document.createRange(); range.selectNodeContents(val);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
      say('選択しました。Ctrl+C（⌘C）でコピーしてください');
    }
  }));

  /* skill list lifts the matching plate in the 3D stack */
  const plates = $$('#stack .plate'), items = $$('#layers li');
  const lift = p => {
    plates.forEach(el => el.classList.toggle('on', el.dataset.p === p));
    items.forEach(el => el.classList.toggle('on', el.dataset.p === p));
  };
  let touched = false;
  items.forEach(li => {
    li.addEventListener('pointerenter', () => { touched = true; lift(li.dataset.p); });
    li.addEventListener('focus', () => { touched = true; lift(li.dataset.p); });
    li.addEventListener('click', () => { touched = true; lift(li.dataset.p); });
  });
  $('#layers').addEventListener('pointerleave', () => lift(null));
  let auto = 0;
  if (!reduce) setInterval(() => {
    if (touched || document.hidden) return;
    lift(String(auto)); auto = (auto + 1) % plates.length;
  }, 1800);
})();
