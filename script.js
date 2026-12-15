/* =========================================================
   КОНТАКТЫ — правьте только здесь, на странице они обновятся сами
   ========================================================= */
const CONTACTS = {
  phone: "+998980110001",              // для ссылки «позвонить», без пробелов
  phoneText: "+998 98 011 00 01",      // как показывать на сайте
  email: "datumgeoservice@gmail.com",  // запасной адрес для заявок (сервис FormSubmit), если Telegram не ответил
  // адрес Cloudflare Worker, который пересылает заявки в Telegram-группу @datum_uz (папка telegram-bot).
  // Пусто — заявки идут только на почту.
  leadEndpoint: "https://datum-leads.datum-geo.workers.dev",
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
const DISPLAY_FONT = "h1, h2, h3, .num, .mark, .stats__num, .svc__idx, .svc__term b, .step__num, .fleet__cap strong, .pin-label b, .uzmap";
const t = (key) => window.I18N?.[LANG]?.[key] ?? window.I18N?.ru?.[key];

function applyLang(lang) {
  if (LANGS.includes(lang)) LANG = lang;
  document.documentElement.lang = LANG;
  document.title = t("meta.title");
  document.querySelector('meta[name="description"]')?.setAttribute("content", t("meta.desc"));
  // адрес страницы для поисковиков: у каждой языковой версии свой
  const pageUrl = LANG === "uz" ? "https://datumgeo.uz/?lang=uz" : "https://datumgeo.uz/";
  document.querySelector('link[rel="canonical"]')?.setAttribute("href", pageUrl);
  document.querySelector('meta[property="og:url"]')?.setAttribute("content", pageUrl);
  document.querySelector('meta[property="og:title"]')?.setAttribute("content", t("meta.title"));
  document.querySelector('meta[property="og:description"]')?.setAttribute("content", t("meta.desc"));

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

/* ---------- Форма заявки → Telegram, запасной путь — почта ----------
   Заявка уходит на CONTACTS.leadEndpoint (Cloudflare Worker → бот → группа @datum_uz).
   Если Worker не настроен или не ответил, та же заявка уходит на почту через FormSubmit.
   ВАЖНО для почты: после первой заявки FormSubmit пришлёт письмо «Activate Form» —
   по ссылке в нём нужно один раз нажать «Activate». До этого письма не приходят. */
async function sendToTelegram(lead) {
  if (!CONTACTS.leadEndpoint) return false;
  try {
    const res = await fetch(CONTACTS.leadEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(lead),
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && data.ok === true;
  } catch (err) { console.warn("Telegram:", err); return false; }
}

async function sendToEmail(lead) {
  try {
    const res = await fetch(`https://formsubmit.co/ajax/${CONTACTS.email}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        _subject: window.I18N.ru["lead.subject"],
        _template: "table",
        _captcha: "false",
        "Имя": lead.name,
        "Телефон": lead.phone,
        "Что нужно": lead.service,
        "Об объекте": lead.comment || "—",
        "Язык сайта": lead.lang.toUpperCase(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && String(data.success) !== "false";
  } catch (err) { console.warn("FormSubmit:", err); return false; }
}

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

    const lead = {
      name: name.value.trim(),
      phone: phone.value.trim(),
      service: form.elements.service.value,
      comment: form.elements.comment.value.trim(),
      lang: LANG,
      website: form.elements.website.value,   // поле-ловушка: человек его не видит, спам-боты заполняют
    };
    if (lead.website) { form.reset(); status.textContent = t("form.ok"); return; }

    submit.disabled = true;
    submit.textContent = t("form.sending");
    const sent = (await sendToTelegram(lead)) || (await sendToEmail(lead));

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

/* ---------- Остров на первом экране чуть наклоняется за курсором ---------- */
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


/* ---------- Карта выездов на первом экране ----------
   Наведение на карту — видны границы областей; область под курсором краснеет.
   Клик — над городом открывается окошко: сколько раз ездили в эту область.
   ⚠ ЧИСЛА ПРИМЕРНЫЕ — заменить настоящими (ключи: kk — Каракалпакстан, xo — Хорезм, bu — Бухара, na — Навои,
   sa — Самарканд, qa — Кашкадарья, su — Сурхандарья, ji — Джизак, si — Сырдарья, tr — Ташкент и область,
   nm — Наманган, an — Андижан, fe — Фергана). */
const MAP_TRIPS = { kk: 4, xo: 3, bu: 6, na: 5, sa: 9, qa: 4, su: 3, ji: 5, si: 7, tr: 28, nm: 6, an: 5, fe: 7 };

function plural(n, forms) {
  const [one, few, many] = forms.split("|");
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
  return many;
}

function initMap() {
  const box = document.querySelector(".uzstage");
  if (!box) return;
  const svg = box.querySelector(".uzmap");
  const pop = box.querySelector(".uzpop");
  const layer = box.querySelector(".uzlabels");
  let hot = null;
  let open = null;

  // чёткие подписи: обычный текст поверх наклонённой карты (см. styles.css → .uzlabel)
  const labels = [...svg.querySelectorAll(".city")].map((city) => {
    const el = document.createElement("span");
    el.className = city.classList.contains("city--hq") ? "uzlabel uzlabel--hq" : "uzlabel";
    el.dataset.r = city.dataset.r;
    layer.append(el);
    return { el, src: city.querySelector("text"), size: 0 };
  });
  box.classList.add("has-labels");

  const dotAt = (id) => {
    const r = svg.querySelector(`.city[data-r="${id}"] .city__dot`).getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  };
  const placePop = (b) => {
    const [cx, cy] = dotAt(open);
    const x = cx - b.left, y = cy - b.top;
    // у краёв карты окошко сдвигаем внутрь, хвостик остаётся над городом
    const p = (x / b.width) * 100;
    const tx = p < 22 ? 15 : p > 78 ? 85 : 50;
    pop.style.setProperty("--px", `${Math.round(x)}px`);
    pop.style.setProperty("--py", `${Math.round(y)}px`);
    pop.style.setProperty("--tx", `-${tx}%`);
    pop.style.setProperty("--ax", `${tx}%`);
  };
  // ставит подписи (и окошко) туда, где сейчас на наклонённой карте стоят города
  const sync = () => {
    const b = box.getBoundingClientRect();
    const u = svg.clientWidth / svg.viewBox.baseVal.width;
    const spots = labels.map(({ src }) => {
      const cs = getComputedStyle(src);
      if (cs.display === "none") return null;
      const r = src.getBoundingClientRect();
      return [r.left + r.width / 2 - b.left, r.top + r.height / 2 - b.top, parseFloat(cs.fontSize) * u];
    });
    labels.forEach((l, i) => {
      const s = spots[i];
      l.el.hidden = !s;
      if (!s) return;
      if (l.el.textContent !== l.src.textContent) l.el.textContent = l.src.textContent;
      if (Math.abs(l.size - s[2]) > 0.05) { l.size = s[2]; l.el.style.fontSize = `${s[2].toFixed(2)}px`; }
      l.el.style.transform = `translate(${Math.round(s[0])}px, ${Math.round(s[1])}px) translate(-50%, -50%)`;
    });
    if (open) placePop(b);
  };
  // пока карта поворачивается или город приподнимается — подписи едут следом
  let until = 0, raf = 0;
  const tick = () => { sync(); raf = performance.now() < until ? requestAnimationFrame(tick) : 0; };
  const follow = (ms) => { until = Math.max(until, performance.now() + ms); if (!raf) raf = requestAnimationFrame(tick); };

  const regOf = (el) => (el instanceof Element ? el.closest("[data-r]")?.dataset.r : null) || null;
  // is-hot — под курсором, is-open — область с открытым окошком (обе красные)
  const mark = (cls, id) => {
    box.querySelectorAll(`.${cls}`).forEach((el) => el.classList.remove(cls));
    if (id) box.querySelectorAll(`[data-r="${id}"]`).forEach((el) => el.classList.add(cls));
    // выделенную область рисуем последней, чтобы её красную границу не перекрывали соседние
    [open, hot].forEach((r) => { const g = r && svg.querySelector(`.reg[data-r="${r}"]`); if (g) g.parentNode.appendChild(g); });
    follow(400);
  };
  const setHot = (id) => { if (id !== hot) { hot = id; mark("is-hot", id); } };

  const fill = (id) => {
    const n = MAP_TRIPS[id] ?? 0;
    pop.querySelector(".uzpop__reg").textContent = t(`map.r.${id}`).replace(/ʻ/g, "‘");
    pop.querySelector(".uzpop__num b").textContent = n;
    pop.querySelector(".uzpop__num span").textContent = plural(n, t("map.trips"));
    pop.querySelector(".uzpop__sub").textContent = id === "tr" ? `${t("map.sub")} · ${t("map.hq")}` : t("map.sub");
  };
  const show = (id) => {
    open = id;
    fill(id);
    placePop(box.getBoundingClientRect());
    pop.hidden = false;
    pop.style.animation = "none"; void pop.offsetWidth; pop.style.animation = "";
    mark("is-open", id);
  };
  const hide = () => { open = null; pop.hidden = true; mark("is-open", null); };

  svg.addEventListener("pointerover", (e) => setHot(regOf(e.target)));
  svg.addEventListener("pointerleave", () => setHot(null));
  svg.addEventListener("focusin", (e) => setHot(regOf(e.target)));
  svg.addEventListener("focusout", () => setHot(null));
  svg.addEventListener("click", (e) => {
    const id = regOf(e.target);
    if (id && id !== open) show(id); else hide();
  });
  svg.addEventListener("keydown", (e) => {
    const id = regOf(e.target);
    if (id && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); show(id); }
  });
  pop.querySelector(".uzpop__x").addEventListener("click", hide);
  pop.querySelector(".uzpop__cta").addEventListener("click", hide);
  document.addEventListener("click", (e) => { if (open && !box.contains(e.target)) hide(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) hide(); });
  document.addEventListener("datum:lang", () => { if (open) fill(open); requestAnimationFrame(sync); });
  box.closest(".hero")?.addEventListener("pointermove", () => follow(700), { passive: true });
  addEventListener("resize", sync);
  document.fonts?.ready.then(sync);
  sync();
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
initMap();
initSpy();
initCount();
initScrollFx();
initSteps();
initCases();
initLocMap();
