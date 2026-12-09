/* =========================================================
   КОНТАКТЫ — правьте только здесь, на странице они обновятся сами
   ========================================================= */
const CONTACTS = {
  phone: "+998980110001",              // для ссылки «позвонить», без пробелов
  phoneText: "+998 98 011 00 01",      // как показывать на сайте
  email: "datumgeoservice@gmail.com",  // сюда приходят заявки с формы (сервис FormSubmit)
  telegram: "",                        // ник в Telegram без @. Пусто — ссылки на Telegram скрыты
  office: {                            // офис на карте (блок «Контакты»)
    lat: 41.2025329,
    lng: 69.2372588,
    link: "https://maps.app.goo.gl/gsr1jqmmvNHZU4VH9",   // карточка «DATUM инженерная компания» в Google Картах
  },
};

/* ---------- Языки: ru и uz ---------- */
const LANGS = ["ru", "uz"];
const STORE_KEY = "datum-lang";

function pickLang() {
  const fromUrl = new URLSearchParams(location.search).get("lang");
  if (LANGS.includes(fromUrl)) return fromUrl;
  try { const saved = localStorage.getItem(STORE_KEY); if (LANGS.includes(saved)) return saved; } catch {}
  return (navigator.language || "").toLowerCase().startsWith("uz") ? "uz" : "ru";
}

let LANG = pickLang();
// элементы, набранные заголовочным шрифтом (IBM Plex Sans)
const DISPLAY_FONT = "h1, h2, h3, .num, .mark, .stats__num, .svc__idx, .svc__term b, .step__num, .fleet__cap strong, .tag__card b, .pin-label b";
const t = (key) => window.I18N?.[LANG]?.[key] ?? window.I18N?.ru?.[key];

function applyLang(lang) {
  if (LANGS.includes(lang)) LANG = lang;
  document.documentElement.lang = LANG;
  document.title = t("meta.title");
  document.querySelector('meta[name="description"]')?.setAttribute("content", t("meta.desc"));

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    let v = t(el.dataset.i18n);
    if (v == null) return;
    // в заголовочном шрифте нет узбекской «ʻ» (U+02BB) — ставим похожую кавычку «‘», иначе вокруг неё лишний пробел
    if (el.closest(DISPLAY_FONT)) v = v.replace(/ʻ/g, "‘");
    el.textContent = v;
  });
  // data-i18n-attr="placeholder:ключ; alt:ключ"
  document.querySelectorAll("[data-i18n-attr]").forEach((el) => {
    el.dataset.i18nAttr.split(";").forEach((pair) => {
      const [attr, key] = pair.split(":").map((s) => s.trim());
      const v = attr && key ? t(key) : null;
      if (v != null) el.setAttribute(attr, v);
    });
  });
  document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === LANG)));
  try { localStorage.setItem(STORE_KEY, LANG); } catch {}
  document.dispatchEvent(new Event("datum:lang"));
}

/* ---------- Контакты на странице ---------- */
function fillContacts() {
  document.querySelectorAll("[data-phone]").forEach((a) => { a.href = `tel:${CONTACTS.phone}`; a.textContent = CONTACTS.phoneText; });
  document.querySelectorAll("[data-email]").forEach((a) => { a.href = `mailto:${CONTACTS.email}`; a.textContent = CONTACTS.email; });
  const tg = CONTACTS.telegram.replace(/^@/, "");
  document.querySelectorAll("[data-telegram]").forEach((a) => {
    if (!tg) return;
    a.href = `https://t.me/${tg}`;
    a.textContent = `@${tg}`;
    a.hidden = false;
  });
  document.querySelectorAll("[data-phone-link]").forEach((a) => { a.href = `tel:${CONTACTS.phone}`; });
  document.querySelectorAll("[data-telegram-row]").forEach((row) => { row.hidden = !tg; });
  document.querySelectorAll("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });
  const { lat, lng, link } = CONTACTS.office;
  document.querySelectorAll("[data-map-link]").forEach((a) => { a.href = link; a.target = "_blank"; a.rel = "noopener"; });
  document.querySelectorAll("[data-map-route]").forEach((a) => { a.href = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`; });
  document.querySelectorAll("[data-map-yandex]").forEach((a) => { a.href = `https://yandex.uz/maps/?pt=${lng},${lat}&z=17&l=map&rtext=~${lat},${lng}`; });
}

/* ---------- Офис: карточка-карта ----------
   Наклоняется за курсором (пружина), по клику раскрывается: рисуются улицы, падает метка,
   появляются адрес и кнопки маршрута. */
function initLocMap() {
  const box = document.querySelector("[data-locmap]");
  if (!box) return;
  const card = box.querySelector(".locmap__card");
  const links = box.querySelectorAll(".locmap__actions a");
  const setOpen = (open) => {
    box.classList.toggle("is-open", open);
    card.setAttribute("aria-expanded", String(open));
    links.forEach((a) => (a.tabIndex = open ? 0 : -1));
  };
  card.addEventListener("click", () => setOpen(!box.classList.contains("is-open")));

  if (matchMedia("(prefers-reduced-motion: reduce), (hover: none)").matches) return;
  // пружина: как useSpring(stiffness 300, damping 30)
  const st = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 };
  let raf = 0, last = 0;
  const tick = (now) => {
    const dt = Math.min(0.032, (now - (last || now)) / 1000 || 0.016); last = now;
    for (const k of ["x", "y"]) {
      const v = "v" + k, f = 300 * (st["t" + k] - st[k]) - 30 * st[v];
      st[v] += f * dt; st[k] += st[v] * dt;
    }
    card.style.transform = `perspective(1000px) rotateX(${st.x.toFixed(2)}deg) rotateY(${st.y.toFixed(2)}deg)`;
    const moving = Math.abs(st.tx - st.x) + Math.abs(st.ty - st.y) + Math.abs(st.vx) + Math.abs(st.vy) > 0.01;
    raf = moving ? requestAnimationFrame(tick) : 0;
    if (!raf) last = 0;
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  box.addEventListener("pointermove", (e) => {
    const r = card.getBoundingClientRect();
    const dx = clamp((e.clientX - (r.left + r.width / 2)) / 50), dy = clamp((e.clientY - (r.top + r.height / 2)) / 50);
    st.tx = -dy * 8; st.ty = dx * 8; kick();
  });
  box.addEventListener("pointerleave", () => { st.tx = 0; st.ty = 0; kick(); });
}

/* ---------- Форма заявки → почта (FormSubmit) ----------
   ВАЖНО: после первой заявки FormSubmit пришлёт на почту письмо
   «Activate Form» — по ссылке в нём нужно один раз нажать «Activate».
   До этого заявки на почту не приходят. */
function initForm() {
  const form = document.getElementById("lead-form");
  if (!form) return;
  const status = form.querySelector(".form__status");
  const submit = form.querySelector(".form__submit");

  const check = (input, ok) => {
    input.setAttribute("aria-invalid", String(!ok));
    input.closest(".field").querySelector(".field__err").hidden = ok;
    return ok;
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    status.textContent = ""; status.classList.remove("is-error");

    const name = form.elements.name;
    const phone = form.elements.phone;
    const okName = check(name, name.value.trim().length > 1);
    const okPhone = check(phone, phone.value.replace(/\D/g, "").length >= 9);
    if (!okName || !okPhone) { (okName ? phone : name).focus(); return; }

    submit.disabled = true;
    submit.textContent = t("form.sending");
    let sent = false;
    try {
      const res = await fetch(`https://formsubmit.co/ajax/${CONTACTS.email}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          _subject: window.I18N.ru["lead.subject"],
          _template: "table",
          _captcha: "false",
          "Имя": name.value.trim(),
          "Телефон": phone.value.trim(),
          "Что нужно": form.elements.service.value,
          "Об объекте": form.elements.comment.value.trim() || "—",
          "Язык сайта": LANG.toUpperCase(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      sent = res.ok && String(data.success) !== "false";
    } catch (err) { console.warn("FormSubmit:", err); }

    submit.disabled = false;
    submit.textContent = t("form.submit");
    if (sent) {
      form.reset();
      status.textContent = t("form.ok");
    } else {
      status.textContent = t("form.fail");
      status.classList.add("is-error");
    }
  });

  // кнопка «Оставить заявку» в карточке услуги сразу выбирает эту услугу в форме
  document.querySelectorAll("[data-service]").forEach((a) => a.addEventListener("click", () => {
    form.elements.service.value = a.dataset.service;
  }));

  ["name", "phone"].forEach((n) => form.elements[n].addEventListener("input", (e) => {
    if (e.target.getAttribute("aria-invalid") === "true") check(e.target, true);
  }));
}

/* ---------- Появление блоков при прокрутке ---------- */
function initReveal() {
  const items = document.querySelectorAll("[data-reveal]");
  if (!("IntersectionObserver" in window)) { items.forEach((el) => el.classList.add("is-in")); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      // соседние карточки появляются чуть по очереди
      const siblings = [...e.target.parentElement.children].filter((n) => n.hasAttribute("data-reveal"));
      e.target.style.transitionDelay = `${Math.max(0, siblings.indexOf(e.target)) * 90}ms`;
      e.target.classList.add("is-in");
      io.unobserve(e.target);
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
  items.forEach((el) => io.observe(el));
}

/* ---------- Активный пункт меню: красная вкладка «переезжает» к разделу на экране ---------- */
function initSpy() {
  const links = [...document.querySelectorAll('.nav a[href^="#"], .tabbar a[href^="#"]')];
  const nav = document.querySelector(".nav");
  const pill = nav?.querySelector(".nav__pill");
  const ids = [...new Set(links.map((a) => a.hash.slice(1)))];
  const sections = ids.map((id) => document.getElementById(id)).filter(Boolean);
  if (!sections.length) return;

  const movePill = () => {
    const on = nav?.querySelector('a[aria-current="true"]');
    if (!pill) return;
    if (!on) { pill.style.opacity = "0"; return; }
    pill.style.opacity = "1";
    pill.style.width = `${on.offsetWidth}px`;
    pill.style.transform = `translateX(${on.offsetLeft}px)`;
  };
  let current = "";
  const update = () => {
    const line = innerHeight * 0.35;
    let id = "";
    sections.forEach((s) => { if (s.getBoundingClientRect().top <= line) id = s.id; });
    // ниже последнего раздела из меню (подвал) оставляем «Контакты»
    if (id === current) return;
    current = id;
    links.forEach((a) => a.setAttribute("aria-current", String(a.hash === `#${id}`)));
    movePill();
  };
  let ticking = false;
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { update(); ticking = false; }); } }, { passive: true });
  addEventListener("resize", movePill);
  document.fonts?.ready.then(movePill);
  document.addEventListener("datum:lang", movePill);
  update();
}

/* ---------- Цифры «набегают» от нуля, когда появляются на экране ---------- */
function initCount() {
  const nums = document.querySelectorAll("[data-count]");
  if (!nums.length || !("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    const el = e.target, end = Number(el.dataset.count), t0 = performance.now(), dur = 900 + end * 120;
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      el.textContent = Math.round(end * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(tick);
    };
    el.textContent = "0";
    requestAnimationFrame(tick);
  }), { threshold: 0.6 });
  nums.forEach((n) => io.observe(n));
}

/* ---------- Огромные надписи-подложки плавно плывут при прокрутке ---------- */
function initScrollFx() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const marks = [...document.querySelectorAll(".mark")];
  let ticking = false;
  const run = () => {
    const h = innerHeight;
    marks.forEach((m) => {
      const r = m.parentElement.getBoundingClientRect();
      if (r.bottom < 0 || r.top > h) return;
      const p = (h - r.top) / (h + r.height); // 0 → 1, пока раздел проходит через экран
      m.style.setProperty("--sx", (p - 0.5).toFixed(3));
    });
    ticking = false;
  };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(run); } }, { passive: true });
  run();
}

/* ---------- «Как мы работаем»: процесс заполняется до этапа под курсором ----------
   Курсор на 2-м этапе → красная линия доходит до конца 2-го, цифры 01–02 красные, 03–05 серые.
   На телефоне (без курсора) этапы заполняются по мере прокрутки. */
function initSteps() {
  const steps = document.querySelector(".steps");
  if (!steps) return;
  const items = [...steps.children];
  const show = (n) => { // n — сколько этапов пройдено (0…5)
    steps.style.setProperty("--p", (n / items.length).toFixed(3));
    items.forEach((li, i) => li.classList.toggle("is-on", i < n));
  };

  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    show(1); // по умолчанию — первый этап
    items.forEach((li, i) => {
      li.addEventListener("mouseenter", () => show(i + 1));
      li.addEventListener("focusin", () => show(i + 1));
    });
    return;
  }

  let ticking = false;
  const run = () => {
    const r = steps.getBoundingClientRect(), h = innerHeight;
    const p = Math.min(1, Math.max(0, (h * 0.8 - r.top) / r.height));
    show(Math.min(items.length, Math.ceil(p * items.length)));
    ticking = false;
  };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(run); } }, { passive: true });
  run();
}

/* ---------- Лёгкий параллакс 3D-сцены за курсором ---------- */
function initScene() {
  const scene = document.querySelector(".scene");
  if (!scene || matchMedia("(prefers-reduced-motion: reduce), (hover: none)").matches) return;
  let frame = 0;
  scene.closest(".hero").addEventListener("pointermove", (e) => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      const r = scene.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      const y = ((e.clientY - r.top) / r.height - 0.5) * 2;
      scene.style.setProperty("--mx", Math.max(-1, Math.min(1, x)).toFixed(3));
      scene.style.setProperty("--my", Math.max(-1, Math.min(1, y)).toFixed(3));
      frame = 0;
    });
  });
}

/* ---------- Бурение на первом экране ----------
   Видео не проигрывается, а «прокручивается» скриптом: бур идёт за курсором по вертикали —
   курсор ниже, бур глубже; курсор выше или ушёл с картинки — бур поднимается. На планшете бур опускается один раз, когда остров
   показался на экране, а касание запускает его снова. На телефоне блок скрыт (styles.css),
   и видео не загружается вовсе. */
function initDrill() {
  const scene = document.querySelector(".scene");
  const v = scene?.querySelector(".scene__video");
  if (!v || getComputedStyle(scene).display === "none") return;

  // без анимаций — сразу финальный кадр со скважиной
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    v.poster = "assets/3d/drill-end.jpg?v=2";
    return;
  }

  const mouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
  v.muted = true;
  v.preload = "auto";
  v.src = mouse && !navigator.connection?.saveData ? v.dataset.src : v.dataset.srcSm;

  let dur = 5.04;
  v.addEventListener("loadedmetadata", () => { dur = v.duration || dur; });

  // Где кончик бура в кадре (доля высоты кадра сверху) на каждой секунде видео — замерено по кадрам.
  // По этой таблице курсор «ведёт» кончик бура: выше поверхности земли — бур убран, ниже — бур
  // доходит до высоты курсора, а у дна острова заходит полностью.
  const TIP = [[0, 0.46], [1, 0.50], [1.5, 0.51], [2, 0.546], [2.5, 0.597], [3, 0.648],
               [3.5, 0.699], [4, 0.755], [4.5, 0.806], [5.04, 0.824]];
  const timeForY = (f) => {
    if (f <= TIP[0][1]) return 0;
    for (let i = 1; i < TIP.length; i++) {
      const [t0, y0] = TIP[i - 1], [t1, y1] = TIP[i];
      if (f <= y1) return t0 + ((f - y0) / (y1 - y0)) * (t1 - t0);
    }
    return dur;                          // ниже последней точки — бур до конца
  };

  // t — показанная секунда, target — куда идём. Плавно догоняем: на мыши быстро, на планшете медленно.
  let t = 0, target = 0, raf = 0, last = 0, rate = 9;
  const step = (now) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    t += (target - t) * (1 - Math.exp(-rate * dt));
    if (Math.abs(target - t) < 0.005) t = target;
    const want = Math.min(t, dur - 0.02);
    if (v.readyState >= 1 && !v.seeking && Math.abs(v.currentTime - want) > 0.01) v.currentTime = want;
    if (t !== target || v.seeking || Math.abs(v.currentTime - want) > 0.01) raf = requestAnimationFrame(step);
    else { raf = 0; last = 0; }
  };
  const go = (to) => { target = to; if (!raf) raf = requestAnimationFrame(step); };

  if (mouse) {
    // работает только над картинкой: блок .scene; координата считается по кадру видео
    scene.classList.add("is-interactive");
    scene.addEventListener("pointermove", (e) => {
      const r = v.getBoundingClientRect();
      go(timeForY((e.clientY - r.top) / r.height));
    });
    scene.addEventListener("pointerleave", () => go(0));
    return;
  }

  // планшет: бур медленно опускается один раз, когда остров показался; касание — вверх/вниз
  rate = 1.4;
  new IntersectionObserver((entries, io) => {
    if (entries[0].isIntersecting) { go(dur); io.disconnect(); }
  }, { threshold: 0.6 }).observe(scene);
  scene.addEventListener("click", () => go(target ? 0 : dur));
}

/* ---------- Проекты клиентов: клик по логотипу открывает карточку ----------
   Тексты — в texts.js («cases»), логотип берётся из самой кнопки. */
function initCases() {
  const dlg = document.getElementById("case");
  const buttons = [...document.querySelectorAll(".client[data-case]")];
  if (!dlg || !buttons.length) return;
  const $ = (sel) => dlg.querySelector(sel);
  const disp = (v) => v.replace(/ʻ/g, "‘");            // в заголовочном шрифте нет «ʻ»
  const esc = (v) => v.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  let cur = 0, opener = null;

  function render() {
    const list = t("cases") || [];
    const c = list[cur];
    if (!c) return;
    const img = buttons[cur].querySelector("img");
    $(".case__logo img").src = img.getAttribute("src");
    $(".case__client").textContent = disp(c.client);
    $(".case__meta").textContent = `${c.place} · ${c.year}`;
    $(".case__count").textContent = `${cur + 1} / ${buttons.length}`;
    $(".case__title").textContent = disp(c.title);
    $(".case__task").textContent = c.task;
    $(".case__works").innerHTML = c.works.map((w) => `<li>${esc(w)}</li>`).join("");
    $(".case__nums").innerHTML = c.nums.map(([n, l]) => `<li><b>${esc(disp(n))}</b><span>${esc(l)}</span></li>`).join("");
    const main = $(".case__main");
    main.scrollTop = 0;
    main.classList.remove("is-swap"); void main.offsetWidth; main.classList.add("is-swap");
  }
  function open(i) {
    cur = i; render();
    if (!dlg.open) dlg.showModal();
  }
  function step(d) { cur = (cur + d + buttons.length) % buttons.length; render(); }

  buttons.forEach((b, i) => b.addEventListener("click", () => { opener = b; open(i); }));
  dlg.querySelectorAll("[data-case-step]").forEach((b) => b.addEventListener("click", () => step(+b.dataset.caseStep)));
  $("[data-case-close]").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });   // клик по затемнению
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") step(1);
    if (e.key === "ArrowLeft") step(-1);
  });
  dlg.addEventListener("close", () => opener?.focus({ preventScroll: true }));
  $("[data-case-cta]").addEventListener("click", (e) => {
    e.preventDefault();
    opener = null;
    dlg.close();
    const comment = document.querySelector('#lead-form [name="comment"]');
    const c = (t("cases") || [])[cur];
    if (comment && c && !comment.value) comment.value = `${t("case.similar")}: ${c.title}`;
    document.getElementById("contacts").scrollIntoView({ behavior: "smooth" });
  });
  document.addEventListener("datum:lang", () => { if (dlg.open) render(); });
}

/* ---------- Запуск ---------- */
document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => applyLang(b.dataset.lang)));
fillContacts();
applyLang(LANG);
initForm();
initReveal();
initScene();
initDrill();
initSpy();
initCount();
initScrollFx();
initSteps();
initCases();
initLocMap();
