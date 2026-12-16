// Заявка (корзина): покупатель выбирает партии и объём, состав открывается в боковой панели.
// Партии описаны в разметке: <li class="lot" data-lot data-price [data-stock]>. Без data-stock
// объём «по запросу» (картофель) — потолка нет. Остаток партии — потолок объёма в заявке.
// Состав хранится в localStorage этого браузера; цены и остатки всегда берутся из страницы.
// Отправки пока нет: сайт статический, форма заявки — в order-form.js.
(() => {
  const STORAGE_KEY = "catalog-cart-v1";
  // Шаг кнопок «−»/«+» по разделу каталога; в поле можно вписать любое целое число.
  const STEP_BY_CATEGORY = { grain: 1000, potatoes: 100, flax: 10, grasses: 10 };
  const DEFAULT_STEP = 10;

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
        step: STEP_BY_CATEGORY[element.closest(".category").id] ?? DEFAULT_STEP,
      });
    }
    return result;
  }

  // Объём в допустимых пределах: целое, не больше остатка. 0 — позиции нет.
  function clampKg(lot, kg) {
    const value = Math.max(0, Math.round(Number(kg) || 0));
    return lot.stock === null ? value : Math.min(value, lot.stock);
  }

  // Из хранилища берём только партии, которые есть на странице, и обрезаем объём по остатку.
  function loadCart() {
    const result = new Map();
    try {
      for (const [id, kg] of JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? []) {
        const lot = lots.get(id);
        const value = lot && clampKg(lot, kg);
        if (value) result.set(id, value);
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

  function setKg(id, kg) {
    const value = clampKg(lots.get(id), kg);
    if (value) cart.set(id, value);
    else cart.delete(id);
    saveCart();
    render();
  }

  // Степпер «− [поле] кг +». Один и тот же вид в плитке партии и в строке панели.
  function createStepper(lot) {
    const stepper = document.createElement("div");
    stepper.className = "qty";
    stepper.setAttribute("role", "group");
    stepper.setAttribute("aria-label", `Объём: ${lot.name}, ${lot.code}`);
    stepper.innerHTML = `
      <button class="qty-btn" type="button" data-delta="-1"><span aria-hidden="true">−</span></button>
      <label class="qty-field">
        <input class="qty-input" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done">
        <span class="qty-unit">кг</span>
      </label>
      <button class="qty-btn" type="button" data-delta="1"><span aria-hidden="true">+</span></button>
      <p class="qty-note"></p>`;
    const [minus, plus] = stepper.querySelectorAll(".qty-btn");
    const input = stepper.querySelector(".qty-input");
    minus.setAttribute("aria-label", `Меньше на ${formatKg(lot.step)}`);
    plus.setAttribute("aria-label", `Больше на ${formatKg(lot.step)}`);
    input.setAttribute("aria-label", "Объём, кг");

    const step = (delta) => {
      const current = cart.get(lot.id) ?? 0;
      const next = current + delta * lot.step;
      // «−» с минимального объёма убирает позицию; «+» у потолка встаёт ровно на остаток.
      setKg(lot.id, next);
      if (!cart.has(lot.id)) afterRemove(lot, stepper);
    };
    minus.addEventListener("click", () => step(-1));
    plus.addEventListener("click", () => step(1));

    // В поле число с пробелами между разрядами; пока человек печатает, оставляем только цифры.
    // Применяем на Enter и при уходе из поля.
    input.addEventListener("input", () => {
      const digits = input.value.replace(/\D/g, "");
      if (digits !== input.value) input.value = digits;
    });
    const commit = () => {
      const typed = Number(input.value.replace(/\D/g, ""));
      setKg(lot.id, typed);
      // Поле в фокусе render() не трогает — показываем принятое значение явно (например, обрезанное по остатку).
      input.value = cart.has(lot.id) ? numberFormat.format(cart.get(lot.id)) : "";
      if (!cart.has(lot.id)) afterRemove(lot, stepper);
      else if (lot.stock !== null && typed > lot.stock) flashNote(stepper, `В наличии только ${formatKg(lot.stock)}`);
    };
    input.addEventListener("change", commit);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        commit();
      }
    });

    stepper.querySelector(".qty-note").addEventListener("click", (event) => {
      if (!event.target.closest(".qty-all")) return;
      setKg(lot.id, lot.stock);
      stepper.querySelector(".qty-input").focus();
    });
    return stepper;
  }

  function updateStepper(stepper, lot, kg) {
    const input = stepper.querySelector(".qty-input");
    if (document.activeElement !== input || input.value === "") input.value = numberFormat.format(kg);
    const [, plus] = stepper.querySelectorAll(".qty-btn");
    const atMax = lot.stock !== null && kg >= lot.stock;
    plus.disabled = atMax;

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

  // Позиция убрана: в плитке снова кнопка «В заявку», фокус переводим на неё,
  // чтобы клавиатура не потерялась на исчезнувшем степпере.
  function afterRemove(lot, stepper) {
    if (lot.element.contains(stepper)) lot.element.querySelector(".lot-add").focus();
    else (list.querySelector(".cart-item:not(.is-leaving) .qty-input") ?? panel.querySelector(".cart-close")).focus();
  }

  // Кнопка «В заявку» и степпер в каждой плитке партии.
  function mountLotControls(lot) {
    const box = document.createElement("div");
    box.className = "lot-cart";
    const add = document.createElement("button");
    add.type = "button";
    add.className = "lot-add";
    add.textContent = "В заявку";
    add.setAttribute("aria-label", `Добавить в заявку: ${lot.name}, ${lot.code}, ${lot.harvest}`);
    add.addEventListener("click", () => {
      setKg(lot.id, lot.step);
      lot.element.querySelector(".qty-input").focus();
      lot.element.querySelector(".qty-input").select();
    });
    box.append(add, createStepper(lot));
    lot.element.append(box);
  }

  function renderLot(lot) {
    const kg = cart.get(lot.id);
    lot.element.classList.toggle("in-cart", Boolean(kg));
    lot.element.querySelector(".lot-add").hidden = Boolean(kg);
    const stepper = lot.element.querySelector(".qty");
    stepper.hidden = !kg;
    if (kg) updateStepper(stepper, lot, kg);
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
      setKg(lot.id, 0);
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
      row.querySelector(".cart-item-sum").textContent = formatRub(lot.price * kg);
    }
    const empty = cart.size === 0;
    // Пока заявка пустая, форму не показываем: отправлять нечего.
    panel.classList.toggle("is-empty", empty);
    panel.querySelector(".cart-empty").hidden = !empty;
    panel.querySelector(".cart-summary").hidden = empty;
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
    for (const [id, kg] of cart) total += lots.get(id).price * kg;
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
    fab.querySelector(".cart-fab-total").textContent = formatRub(totalRub());
    fab.setAttribute("aria-label",
      `Заявка: ${count} ${plural(count, "позиция", "позиции", "позиций")}, примерно ${formatRub(totalRub())}`);
  }

  function render() {
    for (const lot of lots.values()) renderLot(lot);
    renderPanel();
    renderFab();
  }

  // Модальный <dialog> рисуется поверх всего, и подсказки из <body> (коды репродукции,
  // вопросы согласования) оказались бы под затемнением. Пока панель открыта, они живут в ней.
  const floatingTips = [...document.querySelectorAll(".generation-tip, .check-tip")];

  function openPanel() {
    if (panel.open) return;
    panel.append(...floatingTips);
    panel.showModal();
  }

  function bindPanel() {
    fab.addEventListener("click", openPanel);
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
        priceRubPerKg: lot.price, kg, sumRub: lot.price * kg, volumeOnRequest: lot.stock === null,
      };
    }),
    totalRub,
  };
})();
