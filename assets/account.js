(function () {
  const $ = id => document.getElementById(id);
  const PLAN = { "7d": "7 дней", "30d": "30 дней", "90d": "90 дней", forever: "Навсегда", hwid: "Сброс привязки ПК", beta: "Beta" };
  const AUTH_ERR = {
    deleted: "Этот аккаунт удалён администрацией. Ник зарезервирован; обратись в поддержку",
    wrong: "Неверный пароль", none: "Такого профиля нет — зарегистрируйся",
    locked: "Слишком много попыток — подожди 10 минут", banned: "Аккаунт заблокирован администрацией", bad: "Ник: 3–16 символов, латиница, цифры, _",
  };
  const KEY_ERR = {
    bad_key: "Ключ или промокод не найден — проверь, что ввёл без ошибок", used: "Этот ключ уже активирован",
    promo_used: "Ты уже активировал этот промокод", promo_limit: "Промокод закончился — лимит активаций исчерпан",
    promo_expired: "Срок действия промокода истёк", promo_ip: "С этой сети промокод уже активировали",
    promo_new_only: "Этот промокод только для новых игроков",
    locked: "Слишком много неверных ключей — подожди 10 минут", ...AUTH_ERR,
  };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtDate = s => new Date(s).toLocaleString("ru-RU", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  let session = null, mode = "login";

  const qs = new URLSearchParams(location.search);
  const wantPlan = qs.get("buy"), payBack = qs.get("pay");
  if (wantPlan || payBack) history.replaceState(null, "", location.pathname);
  const PAY_ERR = {
    too_many: "Слишком много попыток оплаты — подожди час", bad_plan: "Неизвестный тариф",
    not_configured: "Оплата ещё не настроена — напиши в поддержку", pay_error: "Платёжная система не ответила — попробуй через минуту",
    net: "Нет связи с сервером — попробуй ещё раз", no_device: "ПК не привязан — сбрасывать нечего", ...AUTH_ERR,
  };

  function busy(btn, on) { btn.disabled = on; btn.classList.toggle("busy", on); }
  function msg(el, text, kind) { el.textContent = text || ""; el.className = "msg" + (kind ? " " + kind : ""); }

  // вкладки
  document.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => {
    mode = b.dataset.tab;
    document.querySelectorAll("[data-tab]").forEach(x => x.setAttribute("aria-selected", x === b));
    $("pass2wrap").hidden = mode !== "register";
    $("pass").autocomplete = mode === "register" ? "new-password" : "current-password";
    $("authBtn").querySelector(".t").textContent = mode === "register" ? "Создать профиль" : "Войти";
    msg($("authMsg"));
  }));

  let lastLic = null;
  function render(lic) {
    lastLic = lic;
    const deviceCount = Number(lic.devices), maxDevices = Number(lic.max_devices);
    window.dispatchEvent(new CustomEvent("niksos:license", { detail: {
      devices: Number.isFinite(deviceCount) ? Math.max(0, deviceCount) : null,
      maxDevices: Number.isFinite(maxDevices) ? Math.max(0, maxDevices) : null
    }}));
    $("who").textContent = lic.name || session.name;
    $("adminLink").hidden = lic.role !== "admin" && !lic.owner;
    $("testWrap").style.display = (lic.role === "admin" || lic.owner) && PROVS.includes("rollypay") ? "block" : "none";
    const on = !!lic.active;
    $("pill").classList.toggle("on", on);
    $("pillText").textContent = on ? "Подписка активна" : "Нет подписки";
    if (lic.forever) {
      $("statusBig").textContent = "Навсегда"; $("statusSmall").textContent = "Доступ без ограничения по времени";
    } else if (on) {
      const left = Math.max(0, Math.ceil((new Date(lic.expires) - Date.now()) / 864e5));
      $("statusBig").textContent = "Осталось " + left + " " + (left % 10 === 1 && left % 100 !== 11 ? "день" : (left % 10 >= 2 && left % 10 <= 4 && (left % 100 < 10 || left % 100 >= 20)) ? "дня" : "дней");
      $("statusSmall").textContent = "Действует до " + fmtDate(lic.expires);
    } else {
      $("statusBig").textContent = lic.expires ? "Подписка закончилась" : "Подписки нет";
      $("statusSmall").textContent = lic.expires ? "Закончилась " + fmtDate(lic.expires) + ". Продли ниже." : "Купи подписку ниже или активируй ключ/промокод справа.";
    }
    $("dlBtn").disabled = !on;
    const betaOwned = lic.beta === true, betaActive = lic.beta_active === true && on;
    $("betaState").textContent = betaActive ? (lic.beta_admin === true ? "Бета выдана администратором · доступ активен" : "Бета куплена · доступ активен") : betaOwned
      ? (lic.beta_admin === true ? "Бета выдана администратором · нужна основная подписка" : "Бета куплена · продли основную подписку для доступа") : "Бета не куплена";
    $("betaBuy").disabled = betaOwned || !on;
    $("betaBuy").querySelector(".t").textContent = betaOwned ? "Бета уже доступна" : "Купить Бету — 50 ₽";
    // привязка к ПК
    const dev = lic.devices || 0, maxDev = lic.max_devices || 1;
    $("devCount").textContent = dev + " / " + maxDev;
    $("devText").textContent = dev
      ? "Клиент привязан к ПК. Чтобы играть на другом компьютере, сбрось привязку — новый ПК привяжется при первом запуске."
      : "ПК пока не привязан — привяжется автоматически при первом запуске клиента с активной подпиской.";
    const price = lic.hwid_price || 69, free = lic.hwid_free !== false || (lic.hwid_credits || 0) > 0;
    $("resetBtn").disabled = !dev;
    $("resetBtn").querySelector(".t").textContent = free ? "Сбросить привязку" : "Сбросить привязку — " + price + " ₽";
    $("resetNote").textContent = lic.hwid_credits > 0 ? "Оплаченных сбросов: " + lic.hwid_credits + "."
      : lic.hwid_free !== false ? "Первый сброс — бесплатно, каждый следующий — " + price + " ₽."
      : "Бесплатный сброс уже использован. Каждый следующий — " + price + " ₽.";
    const h = lic.history || [];
    $("hist").innerHTML = h.length
      ? "<table><thead><tr><th>Тариф</th><th>Дата активации</th></tr></thead><tbody>" +
        h.map(x => `<tr><td>${x.plan === "promo" ? "Промокод " + esc(x.code) + " (" + (x.days ? "+" + x.days + " дн." : "навсегда") + ")"
          : (PLAN[x.plan] || esc(x.plan)) + (x.via === "pay" ? " — оплата " + esc(x.amount) + " ₽" + (x.test ? " (тест)" : "")
          + (x.state === "refunded" ? " · возврат, доступ пересчитан" : x.state === "chargeback" ? " · отменена банком, доступ пересчитан" : "") : "")}</td><td>${fmtDate(x.at)}</td></tr>`).join("") + "</tbody></table>"
      : '<div class="empty">Пока нет покупок и активаций</div>';
  }

  function showDash(lic) {
    $("auth").style.display = "none"; $("dash").style.display = "block"; render(lic);
    window.dispatchEvent(new Event("niksos:account-ready"));
    if (wantPlan && !afterLogin.done) {
      afterLogin.done = true;
      const b = document.querySelector(`[data-plan="${CSS.escape(wantPlan)}"]`);
      if (b) { b.classList.add("pick"); $("buyBox").scrollIntoView({ behavior: "smooth", block: "center" }); b.click(); }
    }
    if (payBack && !afterPay.done) { afterPay.done = true; checkPaid(); }
  }
  const afterLogin = {}, afterPay = {};
  const PROVS = (NIKSOS.pay && NIKSOS.pay.length ? NIKSOS.pay : ["anypay"]);
  document.querySelectorAll('input[name="prov"]').forEach(r => { r.parentElement.style.display = PROVS.includes(r.value) ? "" : "none"; r.checked = r.value === PROVS[0]; });
  $("provWrap").style.display = PROVS.length > 1 ? "block" : "none";

  // Вернулись со страницы оплаты: ждём колбэк, заодно сверяем платёж сами
  async function checkPaid() {
    if (sessionStorage.getItem("niksos_pay_kind") === "hwid") { sessionStorage.removeItem("niksos_pay_kind"); return checkHwidPaid(); }
    const buyingBeta = sessionStorage.getItem("niksos_pay_kind") === "beta";
    if (payBack === "fail") return msg($("buyMsg"), "Оплата не прошла или отменена. Деньги не списаны — можно попробовать ещё раз.", "err");
    const was = lastLic ? (lastLic.forever ? Infinity : +new Date(lastLic.expires || 0)) : 0;
    msg($("buyMsg"), "Проверяем оплату…");
    $("buyBox").scrollIntoView({ behavior: "smooth", block: "center" });
    for (let i = 0; i < 12; i++) {
      if (i % 3 === 1) await NiksosApi.paySync(session.name, session.hash);
      try {
        const lic = await NiksosApi.license(session.name, session.hash);
        if (lic.status === "ok") {
          if (buyingBeta && lic.beta === true) {
            render(lic); sessionStorage.removeItem("niksos_pay_kind");
            return msg($("buyMsg"), "Бета куплена! Лаунчер получит доступ при следующей серверной проверке. Если основная подписка закончилась — сначала продли её.", "ok");
          }
          if (buyingBeta && (lic.history || []).some(x => x.plan === "beta" && x.test === true && x.state === "paid")) {
            render(lic); sessionStorage.removeItem("niksos_pay_kind");
            return msg($("buyMsg"), "Тестовый платёж обработан. Настоящий Beta-доступ не выдаётся.", "ok");
          }
          const now = lic.forever ? Infinity : +new Date(lic.expires || 0);
          if (!buyingBeta && now > was) { render(lic); return msg($("buyMsg"), "Оплата прошла, подписка начислена 🎉 Можно скачивать клиент.", "ok"); }
        }
      } catch (e) {}
      await new Promise(r => setTimeout(r, 5000));
    }
    msg($("buyMsg"), "Платёж ещё обрабатывается — обнови страницу через пару минут. Если деньги списались, а подписки нет — напиши в поддержку.", "err");
  }

  async function checkHwidPaid() {
    const m = $("resetMsg");
    if (payBack === "fail") return msg(m, "Оплата не прошла или отменена. Деньги не списаны.", "err");
    msg(m, "Проверяем оплату сброса…"); $("resetBtn").scrollIntoView({ behavior: "smooth", block: "center" });
    for (let i = 0; i < 12; i++) {
      if (i % 3 === 1) await NiksosApi.paySync(session.name, session.hash);
      try {
        const lic = await NiksosApi.license(session.name, session.hash);
        if (lic.status === "ok" && (!lic.devices || lic.hwid_credits > 0)) {
          render(lic); return msg(m, lic.devices ? "Оплата прошла — нажми «Сбросить привязку»" : "Оплата прошла, привязка сброшена — запусти клиент на нужном ПК", "ok");
        }
      } catch (e) {}
      await new Promise(r => setTimeout(r, 5000));
    }
    msg(m, "Платёж ещё обрабатывается — обнови страницу через пару минут. Если деньги списались, а сброса нет — напиши в поддержку.", "err");
  }

  document.querySelectorAll("[data-plan]").forEach(b => b.addEventListener("click", () => {
    if (!session) return;
    const prov = (document.querySelector('input[name="prov"]:checked') || {}).value || PROVS[0];
    NiksosCheckout.open({ session: { ...session }, plan: b.dataset.plan, test: $("testPay").checked, provider: b.dataset.plan === "beta" ? "rollypay" : prov });
  }));
  function showAuth() { NiksosCheckout.close(); $("dash").style.display = "none"; $("auth").style.display = "block"; }

  $("authForm").addEventListener("submit", async e => {
    e.preventDefault();
    const name = $("name").value.trim(), pass = $("pass").value;
    if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) return msg($("authMsg"), AUTH_ERR.bad, "err");
    if (pass.length < 4) return msg($("authMsg"), "Пароль слишком короткий", "err");
    if (mode === "register" && pass !== $("pass2").value) return msg($("authMsg"), "Пароли не совпадают", "err");
    busy($("authBtn"), true); msg($("authMsg"), "Проверяем…");
    try {
      const hash = await NiksosApi.authHash(name, pass);
      if (mode === "register") {
        const r = await NiksosApi.register(name, hash);
        if (r === "taken") throw new Error("Ник занят. Если это твой — войди на вкладке «Вход»");
        if (r !== "created") throw new Error(AUTH_ERR.bad);
      }
      const lic = await NiksosApi.license(name, hash);
      if (lic.status !== "ok") throw new Error(AUTH_ERR[lic.status] || "Не удалось войти");
      session = { name, hash };
      sessionStorage.setItem("niksos", JSON.stringify(session));
      // ключ облака для страницы «Друзья» (считается локально, живёт до закрытия вкладки)
      if (window.NiksosCloud) NiksosCloud.derive(name, pass).then(d => {
        sessionStorage.setItem("niksos_ck", JSON.stringify({ name, d: NiksosCloud.b64(d) }));
        if (qs.get("next") === "friends") location.href = "friends.html";
      }).catch(() => {});
      $("pass").value = $("pass2").value = "";
      msg($("authMsg"));
      showDash(lic);
    } catch (err) {
      msg($("authMsg"), err.message.startsWith("HTTP") || err.name === "TypeError" ? "Нет связи с сервером — попробуй ещё раз" : err.message, "err");
    } finally { busy($("authBtn"), false); }
  });

  $("keyForm").addEventListener("submit", async e => {
    e.preventDefault();
    const key = $("key").value.trim();
    if (key.replace(/[^A-Za-z0-9]/g, "").length < 3) return msg($("keyMsg"), "Введи ключ или промокод", "err");
    busy($("keyBtn"), true); msg($("keyMsg"), "Активируем…");
    try {
      const r = await NiksosApi.activate(session.name, session.hash, key);
      if (r.status !== "ok") throw new Error(KEY_ERR[r.status] || "Не удалось активировать");
      $("key").value = "";
      msg($("keyMsg"), r.activated === "promo"
        ? "Промокод " + r.promo + " активирован: " + (r.promo_days ? "+" + r.promo_days + " дн." : "доступ навсегда") + " 🎉"
        : "Готово! Активирован тариф «" + (PLAN[r.activated] || r.activated) + "»", "ok");
      render(r);
    } catch (err) {
      msg($("keyMsg"), err.message.startsWith("HTTP") || err.name === "TypeError" ? "Нет связи с сервером — попробуй ещё раз" : err.message, "err");
    } finally { busy($("keyBtn"), false); }
  });

  $("dlBtn").addEventListener("click", async () => {
    busy($("dlBtn"), true); msg($("dlMsg"), "Готовим файл…");
    try {
      const r = await NiksosApi.download(session.name, session.hash,
        (loaded, total) => {
          const pct = total ? Math.min(100, Math.floor(loaded / total * 100)) : 0;
          const mb = (loaded / 1048576).toFixed(1).replace(".", ","), all = (total / 1048576).toFixed(1).replace(".", ",");
          msg($("dlMsg"), `Загружаем установщик: ${pct}% (${mb} из ${all} МБ)… Не закрывай страницу.`);
        });
      if (r.status === "ok" && r.blob) {
        const url = URL.createObjectURL(r.blob), a = document.createElement("a");
        a.href = url; a.download = r.filename; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        msg($("dlMsg"), "Скачивание установщика началось. Для запуска понадобится аккаунт с активной подпиской.", "ok");
      }
      else if (r.status === "no_license") msg($("dlMsg"), "Нет активной подписки", "err");
      else if (r.status === "limit") msg($("dlMsg"), "Лимит скачиваний на сегодня исчерпан — попробуй завтра", "err");
      else if (r.status === "no_file") msg($("dlMsg"), "Одна из частей установщика недоступна — напиши в поддержку", "err");
      else if (r.status === "integrity") msg($("dlMsg"), "Установщик повреждён: проверка файла не прошла. Напиши в поддержку.", "err");
      else if (r.status === "bad_download") msg($("dlMsg"), "Неверные данные загрузки — обнови страницу Ctrl+F5. Если не помогло, напиши в поддержку.", "err");
      else if (r.status === "download_error") msg($("dlMsg"), "Загрузка прервалась. Проверь соединение и попробуй снова.", "err");
      else msg($("dlMsg"), AUTH_ERR[r.status] || "Не удалось скачать — попробуй позже", "err");
    } catch (err) { msg($("dlMsg"), "Нет связи с сервером — попробуй ещё раз", "err"); }
    finally { busy($("dlBtn"), false); $("dlBtn").disabled = !$("pill").classList.contains("on"); }
  });

  $("resetBtn").addEventListener("click", async () => {
    const free = !lastLic || lastLic.hwid_free !== false || (lastLic.hwid_credits || 0) > 0, price = (lastLic && lastLic.hwid_price) || 69;
    if (!confirm(free ? "Сбросить привязку к ПК? Это бесплатно. Каждый следующий сброс — " + price + " ₽."
                      : "Сброс привязки стоит " + price + " ₽. Перейти к оплате? После оплаты ПК сбросится сам.")) return;
    busy($("resetBtn"), true); msg($("resetMsg"), free ? "Сбрасываем…" : "Создаём платёж…");
    try {
      if (free) {
        const r = await NiksosApi.hwidReset(session.name, session.hash);
        if (r.status === "ok") { render(r); msg($("resetMsg"), "Готово — запусти клиент на нужном ПК", "ok"); return; }
        if (r.status !== "pay") { msg($("resetMsg"), AUTH_ERR[r.status] || "Не удалось сбросить", "err"); return; }
        if (lastLic) lastLic.hwid_free = false;
        if (!confirm("Бесплатный сброс уже использован. Оплатить " + (r.price || price) + " ₽?")) { render(lastLic); return; }
      }
      const prov = (document.querySelector('input[name="prov"]:checked') || {}).value || PROVS[0];
      const p = await NiksosApi.buy(session.name, session.hash, "hwid", $("testPay").checked, prov);
      if (p.status === "ok" && p.pay_url) { sessionStorage.setItem("niksos_pay_kind", "hwid"); msg($("resetMsg"), "Переходим к оплате…", "ok"); location.href = p.pay_url; return; }
      msg($("resetMsg"), PAY_ERR[p.status] || "Не удалось создать платёж — попробуй позже", "err");
    } catch (err) { msg($("resetMsg"), "Нет связи с сервером — попробуй ещё раз", "err"); }
    finally { busy($("resetBtn"), false); $("resetBtn").disabled = !(lastLic && lastLic.devices); }
  });

  $("logout").addEventListener("click", () => { sessionStorage.removeItem("niksos"); sessionStorage.removeItem("niksos_ck"); session = null; showAuth(); });

  // восстановление сессии вкладки
  (async () => {
    try {
      const s = JSON.parse(sessionStorage.getItem("niksos") || "null");
      if (!s) return;
      const lic = await NiksosApi.license(s.name, s.hash);
      if (lic.status === "ok") { session = s; showDash(lic); } else sessionStorage.removeItem("niksos");
    } catch (e) {}
  })();
})();
