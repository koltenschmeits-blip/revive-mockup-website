// Page logic: opener scroll scene, configurator panel, live estimate, share link and the demo form.
import { builder, shapes, ledges } from '../config';
import { decode, defaultDesign, encode, estimate, sanitize, shapeDef, summary, type Design, type TimeOfDay } from '../design';
import { PoolScene, type Label } from '../scene/index';

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => Array.from(r.querySelectorAll(s)) as T[];
const fmt = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

export function initApp() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const mobile = () => innerWidth <= 860;
  const quality = coarse || innerWidth < 900 ? 'low' : 'high';
  const canvas = $<HTMLCanvasElement>('#stage');

  let scene: PoolScene;
  try {
    scene = new PoolScene(canvas, { quality, reducedMotion: reduced });
  } catch (e) {
    console.error(e);
    document.body.classList.add('no-webgl');
    $('#vp-hint').textContent = 'Your browser could not start the 3D view. Your choices and price still work.';
    return;
  }

  // ---------- state ----------
  const fromUrl = new URLSearchParams(location.search).get('d');
  let design: Design = (fromUrl && decode(fromUrl)) || defaultDesign();
  let time: TimeOfDay = 'afternoon';
  const history: Design[] = [];
  let cut = false;

  const commit = (next: Design, push = true) => {
    next = sanitize(next);
    if (JSON.stringify(next) === JSON.stringify(design)) return;
    if (push) history.push(design);
    if (history.length > 60) history.shift();
    design = next;
    queueBuild();
    syncUI();
  };

  let buildQueued = false;
  const queueBuild = () => {
    if (buildQueued) return;
    buildQueued = true;
    requestAnimationFrame(() => {
      buildQueued = false;
      scene.setDesign(design);
    });
  };

  scene.setDesign(design);
  scene.setTimeBlend(0);

  // ---------- labels (cutaway) ----------
  const labelsEl = $('#labels');
  scene.onFrame = (labels: Label[] | null) => {
    if (!labels) {
      if (labelsEl.childElementCount) labelsEl.innerHTML = '';
      return;
    }
    if (labelsEl.childElementCount !== labels.length) labelsEl.innerHTML = labels.map(() => '<span></span>').join('');
    labels.forEach((l, i) => {
      const el = labelsEl.children[i] as HTMLElement;
      el.textContent = l.text;
      el.style.left = l.x + 'px';
      el.style.top = l.y + 'px';
    });
  };

  // ---------- scroll: opener and modes ----------
  const hero = $('#hero');
  const config = $('#design');
  const top = $('#top');
  const clock = $('#hero-clock');
  let mode: 'hero' | 'config' | 'off' = 'hero';
  let offset = { x: 0, y: 0 }, offsetTarget = { x: 0, y: 0 };

  const configOffset = () => {
    const o = mobile() ? { x: 0, y: innerHeight * 0.27 } : { x: ($('#panel').offsetWidth || 440) / 2, y: 0 };
    scene.setFrameInset(o.x);
    return o;
  };

  const setMode = (m: typeof mode) => {
    if (m === mode) return;
    const prev = mode;
    mode = m;
    if (m === 'config') {
      scene.setInteractive(true);
      offsetTarget = configOffset();
      scene.setTime(time);
      if (prev === 'hero') scene.frameDefault(1.1);
      scene.start();
    } else if (m === 'hero') {
      scene.setInteractive(false);
      if (cut) toggleCut(false);
      offsetTarget = { x: 0, y: 0 };
      scene.start();
    } else scene.pause();
  };

  const onScroll = () => {
    const y = scrollY;
    top.classList.toggle('scrolled', y > 40);
    const heroEnd = hero.offsetHeight - innerHeight;
    const cfgTop = config.getBoundingClientRect().top;
    const cfgBottom = config.getBoundingClientRect().bottom;
    if (cfgTop > innerHeight * 0.45) {
      setMode('hero');
      const p = Math.min(1, Math.max(0, y / Math.max(1, heroEnd)));
      scene.setHeroProgress(p);
      scene.setTimeBlend(p);
      const minutes = 6.5 * 60 + p * (7.5 * 60);
      const h = Math.floor(minutes / 60), mm = Math.floor(minutes % 60);
      clock.textContent = `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
    } else if (cfgBottom > innerHeight * 0.15) setMode('config');
    else setMode('off');
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => {
    if (mode === 'config') offsetTarget = configOffset();
    onScroll();
  });
  // ease the camera's view offset between modes
  const offsetLoop = () => {
    const k = reduced ? 1 : 0.12;
    const nx = offset.x + (offsetTarget.x - offset.x) * k, ny = offset.y + (offsetTarget.y - offset.y) * k;
    if (Math.abs(nx - offset.x) > 0.3 || Math.abs(ny - offset.y) > 0.3 || (nx !== offsetTarget.x && Math.abs(nx - offsetTarget.x) < 0.3)) {
      offset = Math.abs(nx - offsetTarget.x) < 0.3 && Math.abs(ny - offsetTarget.y) < 0.3 ? { ...offsetTarget } : { x: nx, y: ny };
      scene.setViewOffset(offset.x, offset.y);
    }
    requestAnimationFrame(offsetLoop);
  };
  requestAnimationFrame(offsetLoop);
  scene.start();
  onScroll();

  // ---------- panel controls ----------
  const panelBody = $('#panel-body');

  $$('[data-pick]').forEach((b) =>
    b.addEventListener('click', () => {
      const key = b.dataset.pick as keyof Design;
      const v = b.dataset.value!;
      let next: Design = { ...design, [key]: v } as Design;
      if (key === 'shape') {
        const s = shapeDef(v);
        next = { ...next, L: s.L.def, W: s.W.def };
      }
      pop(b);
      commit(next);
      hideHint();
    }),
  );
  $$('[data-toggle]').forEach((b) =>
    b.addEventListener('click', () => {
      const v = b.dataset.value!;
      const has = design.features.includes(v);
      pop(b);
      commit({ ...design, features: has ? design.features.filter((f) => f !== v) : [...design.features, v] });
    }),
  );
  const rL = $<HTMLInputElement>('#r-L'), rW = $<HTMLInputElement>('#r-W');
  let dragStart: Design | null = null;
  for (const [el, key] of [[rL, 'L'], [rW, 'W']] as const) {
    el.addEventListener('pointerdown', () => (dragStart = design));
    el.addEventListener('input', () => {
      if (!dragStart) dragStart = design;
      commit({ ...design, [key]: +el.value }, false);
    });
    el.addEventListener('change', () => {
      if (dragStart && JSON.stringify(dragStart) !== JSON.stringify(design)) history.push(dragStart);
      dragStart = null;
      syncUI();
    });
  }

  // shape filters
  let family = 'All';
  const tags = new Set<string>();
  const applyFilters = () => {
    let shown = 0;
    $$('.shape-card').forEach((c) => {
      const okF = family === 'All' || c.dataset.family === family;
      const ct = (c.dataset.tags || '').split('|');
      const okT = [...tags].every((t) => ct.includes(t));
      c.hidden = !(okF && okT);
      if (!c.hidden) shown++;
    });
    $('#shape-empty').hidden = shown > 0;
  };
  $$('[data-family]').forEach((b) => {
    if (!b.classList.contains('chip')) return;
    b.addEventListener('click', () => {
      family = b.dataset.family!;
      $$('.chip[data-family]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      applyFilters();
    });
  });
  $$('[data-tag]').forEach((b) =>
    b.addEventListener('click', () => {
      const t = b.dataset.tag!;
      tags.has(t) ? tags.delete(t) : tags.add(t);
      b.setAttribute('aria-pressed', String(tags.has(t)));
      applyFilters();
    }),
  );
  $('#clear-filters').addEventListener('click', () => {
    family = 'All';
    tags.clear();
    $$('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.family === 'All')));
    applyFilters();
  });

  // step tabs scroll the panel, not the page
  const stepLinks = $$<HTMLAnchorElement>('.steps a');
  stepLinks.forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const t = $(a.getAttribute('href')!);
      panelBody.scrollTo({ top: t.offsetTop - panelBody.offsetTop - 4, behavior: reduced ? 'auto' : 'smooth' });
    }),
  );
  const markStep = () => {
    const y = panelBody.scrollTop + 40;
    let cur = stepLinks[0];
    for (const a of stepLinks) if ($(a.getAttribute('href')!).offsetTop - panelBody.offsetTop <= y) cur = a;
    stepLinks.forEach((a) => a.classList.toggle('on', a === cur));
    if (mobile()) {
      const row = cur.parentElement!;
      const l = cur.offsetLeft - row.offsetLeft, r = l + cur.offsetWidth;
      if (l < row.scrollLeft) row.scrollLeft = l - 12;
      else if (r > row.scrollLeft + row.clientWidth) row.scrollLeft = r - row.clientWidth + 12;
    }
  };
  panelBody.addEventListener('scroll', markStep, { passive: true });
  markStep();

  // time of day
  $$<HTMLButtonElement>('#time-seg button').forEach((b) =>
    b.addEventListener('click', () => {
      time = b.dataset.time as TimeOfDay;
      scene.setTime(time);
      syncTime();
      hideHint();
    }),
  );
  const syncTime = () => $$('#time-seg button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.time === time)));

  // tools
  const toggleCut = (on = !cut) => {
    cut = on;
    scene.setCutaway(cut);
    $('#t-cut').setAttribute('aria-pressed', String(cut));
  };
  $('#t-cut').addEventListener('click', () => {
    toggleCut();
    hideHint();
  });
  $('#t-undo').addEventListener('click', () => {
    const prev = history.pop();
    if (prev) {
      design = prev;
      queueBuild();
      syncUI();
    }
  });
  $('#t-reset').addEventListener('click', () => {
    commit(defaultDesign());
    toast('Started over. Tap undo to go back.');
  });
  $('#t-share').addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}?d=${encode(design)}#design`;
    try {
      if (navigator.share && coarse) await navigator.share({ title: `My ${builder.short} pool design`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast('Link copied. It opens this exact design.');
      }
    } catch {
      prompt('Copy this link to your design:', url);
    }
  });

  const hint = $('#vp-hint');
  let hinted = false;
  const hideHint = () => {
    if (hinted) return;
    hinted = true;
    setTimeout(() => (hint.style.opacity = '0'), 2500);
  };
  canvas.addEventListener('pointerdown', () => mode === 'config' && hideHint());

  // ---------- estimate ----------
  const priceEl = $('#price-range');
  let shown = { low: 0, high: 0 };
  let priceAnim = 0;
  const showPrice = (low: number, high: number) => {
    const from = { ...shown };
    const t0 = performance.now();
    cancelAnimationFrame(priceAnim);
    const step = (now: number) => {
      const k = reduced ? 1 : Math.min(1, (now - t0) / 500);
      const e = 1 - Math.pow(1 - k, 3);
      shown = { low: from.low + (low - from.low) * e, high: from.high + (high - from.high) * e };
      const txt = `${fmt(Math.round(shown.low / 100) * 100)} – ${fmt(Math.round(shown.high / 100) * 100)}`;
      priceEl.textContent = txt;
      if (k < 1) priceAnim = requestAnimationFrame(step);
      else priceEl.textContent = `${fmt(low)} – ${fmt(high)}`;
    };
    priceAnim = requestAnimationFrame(step);
  };

  const sheet = $('#estimate');
  let lastFocus: HTMLElement | null = null;
  const openSheet = () => {
    const est = estimate(design);
    const groups = [...new Set(est.lines.map((l) => l.group))];
    $('#est-lines').innerHTML = groups
      .map((g) => `<div class="est-group"><h4>${g}</h4>${est.lines.filter((l) => l.group === g).map((l) => `<div class="est-line"><span>${l.name}${l.detail ? `<small>${l.detail}</small>` : ''}</span><span>${fmt(l.amount)}</span></div>`).join('')}</div>`)
      .join('');
    $('#est-range').textContent = `${fmt(est.low)} – ${fmt(est.high)}`;
    lastFocus = document.activeElement as HTMLElement;
    sheet.hidden = false;
    $('#est-close').focus();
  };
  const closeSheet = () => {
    sheet.hidden = true;
    lastFocus?.focus();
  };
  $('#price-open').addEventListener('click', openSheet);
  $('#est-close').addEventListener('click', closeSheet);
  sheet.addEventListener('click', (e) => e.target === sheet && closeSheet());
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !sheet.hidden) closeSheet();
    if (e.key === 'Tab' && !sheet.hidden) {
      const f = $$('button, a, input', sheet);
      if (f.length) {
        e.preventDefault();
        f[0].focus();
      }
    }
  });

  // ---------- sync UI with the design ----------
  const syncUI = () => {
    const s = shapeDef(design.shape);
    $$('[data-pick]').forEach((b) => {
      const key = b.dataset.pick as keyof Design;
      b.setAttribute('aria-checked', String(design[key] === b.dataset.value));
    });
    $$('[data-toggle]').forEach((b) => b.setAttribute('aria-pressed', String(design.features.includes(b.dataset.value!))));
    $('#shape-blurb').textContent = `${s.name}: ${s.blurb}`;
    for (const [el, key, range] of [[rL, 'L', s.L], [rW, 'W', s.W]] as const) {
      el.min = String(range.min);
      el.max = String(range.max);
      el.value = String(design[key]);
      el.style.setProperty('--p', `${((design[key] - range.min) / (range.max - range.min)) * 100}%`);
      $(`#o-${key}`).textContent = `${design[key]} ft`;
    }
    const flat = !!s.flat;
    $$<HTMLButtonElement>('#ledge-cards .opt').forEach((b) => (b.disabled = flat && b.dataset.value !== 'none'));
    $('#ledge-note').hidden = !flat;
    const est = estimate(design);
    $('#st-area').textContent = `${Math.round(est.geo.waterArea).toLocaleString()} sq ft`;
    $('#st-gal').textContent = `${(Math.round(est.geo.gallons / 500) * 500).toLocaleString()} gal`;
    $('#st-depth').textContent = flat ? `${s.deep} ft` : `${s.shallow}–${s.deep} ft`;
    showPrice(est.low, est.high);
    $<HTMLButtonElement>('#t-undo').disabled = history.length === 0;
    updateSummary(est);
  };

  const updateSummary = (est = estimate(design)) => {
    $('#summary-range').textContent = `${fmt(est.low)} – ${fmt(est.high)}`;
    $('#summary-list').innerHTML = summary(design).map((x) => `<li>${x}</li>`).join('');
  };
  const takeShot = () => {
    if (!scene) return;
    try {
      $<HTMLImageElement>('#summary-shot').src = scene.snapshot();
    } catch {
      /* ignore */
    }
  };
  $('#go-consult').addEventListener('click', takeShot);
  new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && !$<HTMLImageElement>('#summary-shot').src && takeShot()), { threshold: 0.1 }).observe($('#consult'));

  // ---------- consultation form (demo: nothing is sent) ----------
  const form = $<HTMLFormElement>('#consult-form');
  const msg = $('#form-msg');
  const check = (el: HTMLInputElement) => {
    let ok = true;
    if (el.name === 'name') ok = el.value.trim().length > 1;
    if (el.name === 'phone') ok = el.value.replace(/\D/g, '').length >= 10;
    if (el.name === 'email') ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim());
    el.setAttribute('aria-invalid', String(!ok));
    return ok;
  };
  $$<HTMLInputElement>('input[required]', form).forEach((el) => {
    el.addEventListener('blur', () => el.value && check(el));
    el.addEventListener('input', () => el.getAttribute('aria-invalid') === 'true' && check(el));
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const bad = $$<HTMLInputElement>('input[required]', form).filter((el) => !check(el));
    if (bad.length) {
      msg.className = 'form-msg err';
      msg.textContent = 'Please add your name, a 10-digit phone number and an email.';
      bad[0].focus();
      return;
    }
    const data = Object.fromEntries(new FormData(form));
    if (data.company) return;
    const est = estimate(design);
    const payload = { contact: data, design, designLink: `${location.origin}${location.pathname}?d=${encode(design)}`, summary: summary(design), estimate: { low: est.low, high: est.high, lines: est.lines } };
    console.info('[demo] consultation request payload (not sent):', payload);
    msg.className = 'form-msg';
    msg.textContent = `Demo only: on a live site, ${builder.name} would now get your design, price range and contact info.`;
    form.reset();
  });

  // ---------- small helpers ----------
  const toastEl = $('#toast');
  let toastT = 0;
  function toast(t: string) {
    toastEl.textContent = t;
    toastEl.classList.add('on');
    clearTimeout(toastT);
    toastT = window.setTimeout(() => toastEl.classList.remove('on'), 2600);
  }
  function pop(el: HTMLElement) {
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  // reveal on scroll
  const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))), { threshold: 0.15 });
  $$('.proc li, .pitch .wrap > *, .consult .grid2 > *').forEach((el) => {
    el.classList.add('reveal');
    io.observe(el);
  });

  syncTime();
  syncUI();
  if (fromUrl) requestAnimationFrame(() => config.scrollIntoView({ behavior: 'auto' }));
  // expose for debugging in the console
  (window as unknown as { pool: unknown }).pool = { scene, get design() { return design; }, shapes, ledges };
}
