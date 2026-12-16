// Заявка (корзина): «В заявку» сразу добавляет партию, состав открывается в боковой панели.
// Партии описаны в разметке: <li class="lot" data-lot data-price [data-stock]>. Без data-stock
// объём «по запросу» (картофель) — потолка нет. Остаток партии — потолок объёма в заявке.
// Объём необязателен: покупатель вписывает его в панели, если хочет (шага и минимальной партии нет —
// фасовка и вес биг-бэгов разные). Позиция без объёма — kg = null, в суммы она не входит.
// Состав хранится в localStorage этого браузера; цены и остатки всегда берутся из страницы.
// Отправки пока нет: сайт статический, форма заявки — в order-form.js.
(() => {
  const STORAGE_KEY = "catalog-cart-v1";

  const numberFormat = new Intl.NumberFormat("ru-RU");
  const formatKg = (kg) => `${numberFormat.format(kg)} кг`;
  const formatRub = (rub) => `${numberFormat.format(rub)} ₽`;

  const fab = document.querySelector(".cart-fab");
  const panel = document.querySelector(".cart-panel");
  const list = panel.querySelector(".cart-items");
  const lots = readLots();
  const cart = loadCart();
  const rows = new Map();
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Название без номера вопроса режима согласования (кнопка .check-ref внутри заголовка).
  function cleanText(element) {
    const copy = element.cloneNode(true);
    copy.querySelectorAll(".check-ref").forEach((ref) => ref.remove());
    return copy.textContent.trim();
  }

  function readLots() {
    const result = new Map();
    for (const element of document.querySelectorAll(".lot[data-lot]")) {
      const variety = element.closest(".variety");
      const cropHeading = element.closest(".crop")?.querySelector(".crop-heading")
        ?? element.closest(".category").querySelector("h2");
      const stock = Number(element.dataset.stock);
      result.set(element.dataset.lot, {
        id: element.dataset.lot,
        element,
        name: cleanText(variety.querySelector(".variety-name")),
        crop: cleanText(cropHeading),
        code: element.querySelector(".generation-code").textContent.trim(),
        harvest: element.querySelector(".lot-harvest").textContent.trim(),
        price: Number(element.dataset.price),
        stock: stock > 0 ? stock : null,
      });
    }
    return result;
  }

  // Объём в допустимых пределах: целое, не больше остатка. Пусто или 0 — объём не указан (null).
  function clampKg(lot, kg) {
    const value = Math.max(0, Math.round(Number(kg) || 0));
    return (lot.stock === null ? value : Math.min(value, lot.stock)) || null;
  }

  // Из хранилища берём только партии, которые есть на странице, и обрезаем объём по остатку.
  function loadCart() {
    const result = new Map();
    try {
      for (const [id, kg] of JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? []) {
        const lot = lots.get(id);
        if (lot) result.set(id, clampKg(lot, kg));
      }
    } catch {
      // Битые или чужие данные — начинаем с пустой заявки.
    }
    return result;
  }

  function saveCart() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...cart]));
    } catch {
      // Приватный режим или переполнение: заявка живёт до перезагрузки страницы.
    }
  }

  // kg = null — позиция без объёма; undefined — убрать позицию из заявки.
  function setKg(id, kg) {
    if (kg === undefined) cart.delete(id);
    else cart.set(id, clampKg(lots.get(id), kg));
    saveCart();
    render();
  }

  // Поле объёма «[___] кг» с подсказкой об остатке в строке панели. Пустое поле допустимо.
  function createStepper(lot) {
    const stepper = document.createElement("div");
    stepper.className = "qty";
    stepper.setAttribute("role", "group");
    stepper.setAttribute("aria-label", `Объём: ${lot.name}, ${lot.code}`);
    stepper.innerHTML = `
      <label class="qty-field">
        <input class="qty-input" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done">
        <span class="qty-unit">кг</span>
      </label>
      <p class="qty-note"></p>`;
    const input = stepper.querySelector(".qty-input");
    input.setAttribute("aria-label", "Объём, кг");

    // В поле число с пробелами между разрядами; пока человек печатает, оставляем только цифры.
    // Применяем на Enter и при уходе из поля.
    input.addEventListener("input", () => {
      const digits = input.value.replace(/\D/g, "");
      if (digits !== input.value) input.value = digits;
    });
    const commit = () => {
      if (!cart.has(lot.id)) return;
      const typed = Number(input.value.replace(/\D/g, ""));
      setKg(lot.id, typed);
      // Поле в фокусе render() не трогает — показываем принятое значение явно (например, обрезанное по остатку).
      const kg = cart.get(lot.id);
      input.value = kg ? numberFormat.format(kg) : "";
      if (lot.stock !== null && typed > lot.stock) flashNote(stepper, `В наличии только ${formatKg(lot.stock)}`);
    };
    input.addEventListener("change", commit);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        commit();
      }
    });

    const note = stepper.querySelector(".qty-note");
    // Safari не переводит фокус на кнопку при клике: без этого поле потеряло бы фокус раньше клика.
    note.addEventListener("mousedown", (event) => {
      if (event.target.closest(".qty-all")) event.preventDefault();
    });
    note.addEventListener("click", (event) => {
      if (!event.target.closest(".qty-all")) return;
      setKg(lot.id, lot.stock);
      input.focus();
    });
    return stepper;
  }

  function updateStepper(stepper, lot, kg) {
    const input = stepper.querySelector(".qty-input");
    if (document.activeElement !== input || input.value === "") input.value = kg ? numberFormat.format(kg) : "";
    const atMax = lot.stock !== null && kg >= lot.stock;

    // Подпись меняем, только когда меняется её смысл: иначе пропадёт фокус с «весь остаток».
    const note = stepper.querySelector(".qty-note");
    const state = lot.stock === null ? "on-request" : atMax ? "max" : "below";
    if (note.dataset.flash || note.dataset.state === state) return;
    note.dataset.state = state;
    if (state === "on-request") note.textContent = "Объём подтвердит отдел";
    else if (state === "max") note.textContent = "Весь остаток партии";
    else note.innerHTML = `до ${formatKg(lot.stock)} · <button class="qty-all" type="button">весь остаток</button>`;
  }

  // Короткое пояснение, почему объём изменился (вписали больше остатка).
  function flashNote(stepper, text) {
    const note = stepper.querySelector(".qty-note");
    note.dataset.flash = "1";
    note.textContent = text;
    clearTimeout(note.flashTimer);
    note.flashTimer = setTimeout(() => {
      delete note.dataset.flash;
      delete note.dataset.state;
      render();
    }, 2500);
  }

  // Кнопка в каждой плитке партии: «В заявку» добавляет без объёма, «В заявке ✓» открывает панель.
  function mountLotControls(lot) {
    const box = document.createElement("div");
    box.className = "lot-cart";
    const add = document.createElement("button");
    add.type = "button";
    add.className = "lot-add";
    add.addEventListener("click", () => {
      if (cart.has(lot.id)) openPanel(lot.id);
      else setKg(lot.id, null);
    });
    box.append(add);
    lot.element.append(box);
  }

  function renderLot(lot) {
    const added = cart.has(lot.id);
    lot.element.classList.toggle("in-cart", added);
    const button = lot.element.querySelector(".lot-add");
    if (button.classList.contains("is-added") === added && button.textContent) return;
    button.classList.toggle("is-added", added);
    button.textContent = added ? "В заявке ✓" : "В заявку";
    button.setAttribute("aria-label", `${added ? "Открыть заявку" : "Добавить в заявку"}: ${lot.name}, ${lot.code}, ${lot.harvest}`);
  }

  function createRow(lot) {
    const row = document.createElement("li");
    row.className = "cart-item";
    row.innerHTML = `
      <div class="cart-item-head">
        <p class="cart-item-name"></p>
        <p class="cart-item-meta"></p>
      </div>
      <p class="cart-item-sum"></p>
      <button class="cart-item-remove" type="button">Убрать</button>`;
    row.querySelector(".cart-item-name").textContent = lot.name;
    row.querySelector(".cart-item-meta").textContent =
      `${lot.crop} · ${lot.code} · ${lot.harvest} · ${formatRub(lot.price)}/кг`;
    const remove = row.querySelector(".cart-item-remove");
    remove.setAttribute("aria-label", `Убрать из заявки: ${lot.name}, ${lot.code}`);
    remove.addEventListener("click", () => {
      const others = [...list.querySelectorAll(".cart-item:not(.is-leaving)")].filter((item) => item !== row);
      const next = others.find((item) => row.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING) ?? others.at(-1);
      setKg(lot.id, undefined);
      (next?.querySelector(".cart-item-remove") ?? panel.querySelector(".cart-close")).focus();
    });
    row.querySelector(".cart-item-head").after(createStepper(lot));
    return row;
  }

  // Строки панели обновляются на месте, а не пересоздаются: иначе пропадёт фокус в поле объёма.
  function renderPanel() {
    for (const [id, row] of rows) {
      if (!cart.has(id)) {
        rows.delete(id);
        removeRow(row);
      }
    }
    for (const [id, kg] of cart) {
      const lot = lots.get(id);
      if (!rows.has(id)) {
        const row = createRow(lot);
        rows.set(id, row);
        list.append(row);
      }
      const row = rows.get(id);
      updateStepper(row.querySelector(".qty"), lot, kg);
      row.querySelector(".cart-item-sum").textContent = kg ? formatRub(lot.price * kg) : "";
    }
    const empty = cart.size === 0;
    // Пока заявка пустая, форму не показываем: отправлять нечего.
    panel.classList.toggle("is-empty", empty);
    panel.querySelector(".cart-empty").hidden = !empty;
    // Итог считаем только по позициям с объёмом; если объёма нет ни у одной — итога нет.
    const priced = [...cart.values()].filter(Boolean).length;
    panel.querySelector(".cart-summary").hidden = priced === 0;
    panel.querySelector(".cart-sum-partial").hidden = priced === cart.size;
    updateTotal(panel.querySelector(".cart-total"), formatRub(totalRub()));
  }

  // Убранная строка схлопывается по высоте и гаснет, а не исчезает рывком.
  function removeRow(row) {
    // Уходящая строка ещё в DOM, но фокус и клики в неё уже не попадают.
    row.classList.add("is-leaving");
    row.inert = true;
    if (reduceMotion.matches || !panel.open || !row.animate) {
      row.remove();
      return;
    }
    row.style.overflow = "hidden";
    const { height } = row.getBoundingClientRect();
    row.animate(
      [
        { height: `${height}px`, opacity: 1 },
        { height: "0px", opacity: 0, paddingTop: "0px", paddingBottom: "0px", borderBottomWidth: "0px" },
      ],
      { duration: 200, easing: "cubic-bezier(.23, 1, .32, 1)" },
    ).finished.then(() => row.remove(), () => row.remove());
  }

  // Итог меняется с коротким проявлением, чтобы было заметно, что сумма пересчиталась.
  function updateTotal(element, text) {
    if (element.textContent === text) return;
    element.textContent = text;
    if (!reduceMotion.matches && panel.open && element.animate) {
      element.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 150, easing: "ease-out" });
    }
  }

  function totalRub() {
    let total = 0;
    for (const [id, kg] of cart) total += lots.get(id).price * (kg ?? 0);
    return total;
  }

  const plural = (n, one, few, many) => {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  };

  function renderFab() {
    const count = cart.size;
    fab.hidden = count === 0;
    document.documentElement.classList.toggle("has-cart", count > 0);
    const countEl = fab.querySelector(".cart-fab-count");
    if (countEl.textContent !== String(count)) {
      countEl.textContent = String(count);
      // Перезапуск анимации «подпрыгивания» счётчика (стили — в styles.css).
      countEl.classList.remove("is-bumped");
      void countEl.offsetWidth;
      countEl.classList.add("is-bumped");
    }
    const total = totalRub();
    const totalEl = fab.querySelector(".cart-fab-total");
    totalEl.hidden = total === 0;
    totalEl.textContent = formatRub(total);
    fab.setAttribute("aria-label", `Заявка: ${count} ${plural(count, "позиция", "позиции", "позиций")}`
      + (total ? `, примерно ${formatRub(total)}` : ""));
  }

  function render() {
    for (const lot of lots.values()) renderLot(lot);
    renderPanel();
    renderFab();
  }

  // Модальный <dialog> рисуется поверх всего, и подсказки из <body> (коды репродукции,
  // вопросы согласования) оказались бы под затемнением. Пока панель открыта, они живут в ней.
  const floatingTips = [...document.querySelectorAll(".generation-tip, .check-tip")];

  // lotId — партия, у которой нажали «В заявке ✓»: прокручиваем панель к её строке.
  function openPanel(lotId) {
    if (!panel.open) {
      panel.append(...floatingTips);
      panel.showModal();
    }
    rows.get(lotId)?.scrollIntoView({ block: "nearest" });
  }

  function bindPanel() {
    fab.addEventListener("click", () => openPanel());
    panel.querySelector(".cart-close").addEventListener("click", () => panel.close());
    panel.addEventListener("close", () => document.body.append(...floatingTips));
    // Клик по затемнению вокруг панели закрывает её.
    panel.addEventListener("click", (event) => {
      if (event.target === panel) panel.close();
    });
    // «К ассортименту» в пустой заявке: закрыть панель и перейти по якорю.
    panel.querySelector(".cart-empty a").addEventListener("click", () => panel.close());
    // Ссылки «Оставить заявку» и «Отправить заявку» открывают панель; без JS остаются якорем и письмом.
    for (const link of document.querySelectorAll("[data-open-cart]")) {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        openPanel();
      });
    }
  }

  // Кнопка заявки стоит справа в одном ряду с липким меню групп и едет вместе с ним;
  // когда меню уходит вверх (после каталога), кнопка остаётся в правом верхнем углу.
  // Меню сжимается на ширину кнопки (--cart-fab-w), чтобы они не перекрывались.
  const categoryNav = document.querySelector(".category-nav");
  let fabFrame;
  function placeFab() {
    fabFrame = undefined;
    const minTop = parseFloat(getComputedStyle(categoryNav).insetBlockStart) || 0;
    fab.style.top = `${Math.max(minTop, categoryNav.getBoundingClientRect().top)}px`;
  }
  const schedulePlaceFab = () => { fabFrame ??= requestAnimationFrame(placeFab); };
  window.addEventListener("scroll", schedulePlaceFab, { passive: true });
  window.addEventListener("resize", schedulePlaceFab);
  new ResizeObserver(() => {
    document.documentElement.style.setProperty("--cart-fab-w", `${fab.offsetWidth}px`);
    schedulePlaceFab();
  }).observe(fab);
  placeFab();

  // Якорь на элемент внутри панели (например, «Показать на странице» у вопроса согласования):
  // открываем панель и прокручиваем к нему. Скрытый блок формы сначала покажет order-form.js,
  // поэтому прокрутку откладываем на кадр.
  document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    const target = link && link.hash.length > 1 && document.getElementById(link.hash.slice(1));
    if (!target || !panel.contains(target)) return;
    event.preventDefault();
    openPanel();
    requestAnimationFrame(() => target.scrollIntoView({ block: "center" }));
  });

  // Заявку правят в другой вкладке — подхватываем изменения.
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    const fresh = loadCart();
    cart.clear();
    for (const [id, kg] of fresh) cart.set(id, kg);
    render();
  });

  for (const lot of lots.values()) mountLotControls(lot);
  bindPanel();
  render();
  // Счётчик не должен «подпрыгивать» при загрузке страницы с сохранённой заявкой.
  fab.querySelector(".cart-fab-count").classList.remove("is-bumped");

  // Данные заявки для формы (order-form.js): позиции с ценой и объёмом.
  window.catalogCart = {
    items: () => [...cart].map(([id, kg]) => {
      const lot = lots.get(id);
      return {
        lot: id, crop: lot.crop, variety: lot.name, generation: lot.code, harvest: lot.harvest,
        priceRubPerKg: lot.price, kg, sumRub: kg === null ? null : lot.price * kg, volumeOnRequest: lot.stock === null,
      };
    }),
    totalRub,
  };
})();
