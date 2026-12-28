// Niksos кабинет: раздел «Статистика» на реальных данных nik_public_profile (то, что реально отдаёт сервер)
(function () {
  const $ = id => document.getElementById(id);
  const ACH_NAMES = {
    true_adam: "Тру Адам", afk_master: "АФК-чел", veteran: "Ветеран", killer: "Убийца",
    miner: "Шахтёр", regular: "Постоянный", funtime_fan: "FunTime-фанат",
  };
  const fmt = n => {
    n = Number(n) || 0;
    return n.toLocaleString("ru-RU");
  };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let loading = false, loadedFor = "";

  function sessionName() {
    try {
      const s = JSON.parse(sessionStorage.getItem("niksos") || "null");
      return s && s.name ? String(s.name) : "";
    } catch (e) { return ""; }
  }

  async function load() {
    const name = sessionName();
    const box = $("stHours");
    if (!box) return;
    if (!name) {
      $("stHours").textContent = "—"; $("stKills").textContent = "—"; $("stSessions").textContent = "—";
      $("stAch").textContent = "—"; $("stFav").textContent = "—";
      $("stAchList").innerHTML = '<div class="small muted">Войди в аккаунт, чтобы увидеть статистику.</div>';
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
    $("stHours").textContent = fmt(d.hours);
    $("stKills").textContent = fmt(d.kills);
    $("stSessions").textContent = fmt(d.sessions);
    $("stFav").textContent = d.fav_server || "—";
    const ach = Array.isArray(d.achievements) ? d.achievements : [];
    $("stAch").textContent = ach.length ? String(ach.length) : "0";
    if (!ach.length) {
      $("stAchList").innerHTML = '<div class="small muted">Пока ни одного достижения — оно появится после игры с клиентом.</div>';
    } else {
      $("stAchList").innerHTML = '<div style="display:flex;flex-wrap:wrap;gap:6px">' +
        ach.map(a => `<span class="pill" title="${esc(a.slug)}">${esc(ACH_NAMES[a.slug] || a.slug)}</span>`).join("") +
        "</div>";
    }
    const link = $("stProfileLink");
    if (link) link.href = "u.html?u=" + encodeURIComponent(d.name || name);
  }

  document.addEventListener("niksos:view", e => { if (e.detail === "stats") load(); });
  window.addEventListener("load", () => {
    const cur = (location.hash || "").slice(1);
    if (cur === "stats") load();
  });
})();
