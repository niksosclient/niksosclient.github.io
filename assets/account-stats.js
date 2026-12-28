// Niksos кабинет: раздел «Статистика» на реальных данных niksos_public_profile (Supabase RPC)
(function () {
  const $ = id => document.getElementById(id);
  const ACH = {
    first_blood: ["Первая кровь", "PvP"], pvp_10: ["Головорез", "PvP"], pvp_50: ["Боец", "PvP"],
    pvp_100: ["Дуэлянт", "PvP"], pvp_250: ["Наёмник", "PvP"], pvp_500: ["Гладиатор", "PvP"],
    killer: ["Убийца", "PvP"], pvp_2500: ["Полководец", "PvP"], pvp_5000: ["Легенда PvP", "PvP"],
    pvp_10000: ["Истребитель", "PvP"], kd_1: ["В плюсе", "PvP"], kd_2: ["Хищник", "PvP"],
    kd_3: ["Доминатор", "PvP"], kd_5: ["Неудержимый", "PvP"],
    blocks_100: ["Камнелом", "PvE"], blocks_1k: ["Землекоп", "PvE"], blocks_10k: ["Шахтёр-стажёр", "PvE"],
    blocks_50k: ["Рудокоп", "PvE"], miner: ["Шахтёр", "PvE"], blocks_500k: ["Горный король", "PvE"],
    blocks_1m: ["Покоритель недр", "PvE"], blocks_5m: ["Властелин глубин", "PvE"],
    death_10: ["Неуклюжий", "PvE"], death_50: ["Частый гость", "PvE"], death_500: ["Вечный путник", "PvE"],
    death_1000: ["Тысяча жизней", "PvE"],
    true_adam: ["Тру Адам", "Активность"], session_10: ["Заглянул", "Активность"],
    regular: ["Постоянный", "Активность"], session_100: ["Завсегдатай", "Активность"],
    session_500: ["Долгожитель", "Активность"], hours_1: ["Первый час", "Активность"],
    hours_10: ["Втянулся", "Активность"], hours_100: ["Опытный", "Активность"],
    veteran: ["Ветеран", "Активность"], hours_1000: ["Легенда времени", "Активность"],
    hours_2500: ["Хранитель времени", "Активность"], afk_master: ["АФК-чел", "Активность"],
    funtime_50: ["FunTime-новичок", "Серверы"], funtime_fan: ["FunTime-фанат", "Серверы"],
    funtime_500: ["FunTime-легенда", "Серверы"], holyworld_50: ["HolyWorld-новобранец", "Серверы"],
    holyworld_200: ["Ветеран HolyWorld", "Серверы"], reallyworld_50: ["ReallyWorld-житель", "Серверы"],
    reallyworld_200: ["Старожил ReallyWorld", "Серверы"], other_50: ["Искатель приключений", "Серверы"],
    other_200: ["Путешественник", "Серверы"], traveler: ["Полиглот серверов", "Серверы"],
    polyglot: ["Всеяден", "Серверы"],
  };
  const fmt = n => (Number(n) || 0).toLocaleString("ru-RU");
  const f1 = n => { const v = Number(n) || 0; return v % 1 === 0 ? String(v) : v.toFixed(1).replace(".", ","); };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let loading = false, loadedFor = "";

  function sessionName() {
    try {
      const s = JSON.parse(sessionStorage.getItem("niksos") || "null");
      return s && s.name ? String(s.name) : "";
    } catch (e) { return ""; }
  }

  function renderAch(ach) {
    const box = $("stAchList");
    const total = Object.keys(ACH).length;
    $("stAch").textContent = `${ach.length} / ${total}`;
    if (!ach.length) {
      box.innerHTML = '<div class="small muted">Пока ни одного достижения — они откроются, когда клиент отправит статистику (niksos_stats_push).</div>';
      return;
    }
    const groups = {};
    ach.forEach(a => {
      const meta = ACH[a.slug] || [a.slug, "Другое"];
      (groups[meta[1]] = groups[meta[1]] || []).push(meta[0]);
    });
    box.innerHTML = Object.entries(groups).map(([cat, names]) =>
      `<div style="margin-bottom:8px"><div class="small muted" style="text-transform:uppercase;letter-spacing:.06em;font-size:11px;margin-bottom:4px">${esc(cat)} · ${names.length}</div>` +
      `<div style="display:flex;flex-wrap:wrap;gap:6px">${names.map(n => `<span class="pill">${esc(n)}</span>`).join("")}</div></div>`
    ).join("");
  }

  function renderServers(d) {
    const rows = [
      ["FunTime", d.srv_funtime], ["HolyWorld", d.srv_holyworld],
      ["ReallyWorld", d.srv_reallyworld], ["Другой", d.srv_other],
    ];
    const box = $("stSrvs");
    if (!box) return;
    box.innerHTML = rows.map(([name, h]) =>
      `<div style="display:flex;justify-content:space-between;gap:12px;padding:4px 0;border-bottom:1px solid var(--line)"><span>${name}</span><b>${f1(h)} ч</b></div>`
    ).join("");
  }

  async function load() {
    const name = sessionName();
    if (!$("stHours")) return;
    if (!name) {
      ["stHours", "stKills", "stDeaths", "stBlocks", "stSessions", "stKd", "stAch", "stFav"].forEach(id => { const el = $(id); if (el) el.textContent = "—"; });
      const l = $("stAchList"); if (l) l.innerHTML = '<div class="small muted">Войди в аккаунт, чтобы увидеть статистику.</div>';
      const s = $("stSrvs"); if (s) s.innerHTML = '<div class="small muted">—</div>';
      return;
    }
    if (loading || loadedFor === name) return;
    loading = true;
    let d = null;
    try {
      if (window.NiksosApi && NiksosApi.publicProfile) d = await NiksosApi.publicProfile(name);
    } catch (e) { d = null; }
    loading = false;
    if (!d) {
      $("stAchList").innerHTML = '<div class="small muted">Не удалось загрузить статистику. Попробуй открыть профиль.</div>';
      return;
    }
    loadedFor = name;
    $("stHours").textContent = f1(d.hours);
    $("stKills").textContent = fmt(d.kills);
    $("stDeaths").textContent = fmt(d.deaths);
    $("stBlocks").textContent = fmt(d.blocks);
    $("stSessions").textContent = fmt(d.sessions);
    const kd = d.deaths > 0 ? d.kills / d.deaths : (d.kills > 0 ? d.kills : 0);
    $("stKd").textContent = kd ? kd.toFixed(2).replace(".", ",") : "0";
    $("stFav").textContent = d.fav_server || "—";
    renderServers(d);
    renderAch(Array.isArray(d.achievements) ? d.achievements : []);
    const link = $("stProfileLink");
    if (link) link.href = "u.html?u=" + encodeURIComponent(d.name || name);
    const chState = $("settingsCrosshairState");
    if (chState) chState.textContent = d.crosshair ? "Сохранён" : "Не сохранён";
  }

  document.addEventListener("niksos:view", e => { if (e.detail === "stats") load(); });
  window.addEventListener("load", () => {
    const cur = (location.hash || "").slice(1);
    if (cur === "stats") load();
  });
})();
