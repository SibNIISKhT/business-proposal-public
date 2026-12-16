// Всплывающая подсказка у кнопки: общая логика для кодов репродукции (generations.js)
// и вопросов режима согласования (review.js).
// Мышь: наведение показывает, уход скрывает. Клик закрепляет, повторный клик снимает.
// Клавиатура: фокус показывает, blur скрывает. Escape и нажатие вне кнопки и подсказки закрывают.
//
// Параметры:
//   tip          — элемент подсказки (position: fixed, изначально hidden);
//   render       — (trigger) => void, заполняет подсказку; вызывается уже после показа,
//                  чтобы скринридер прочитал живой регион;
//   offset       — {x, y}: сдвиг подсказки от кнопки по горизонтали и зазор по вертикали;
//   hideDelay    — задержка скрытия при уходе мыши, мс: успеть перевести курсор на подсказку;
//   interactive  — в подсказке есть кнопки: закреплённая подсказка не закрывается
//                  на blur, а фокус может уходить внутрь неё.
// Возвращает { bind(trigger) }.
function createTooltip({ tip, render, offset = { x: 0, y: 0 }, hideDelay = 0, interactive = false }) {
  const root = document.documentElement;
  let active = null;
  let pinned = false;
  let hideTimer = 0;

  function hide() {
    clearTimeout(hideTimer);
    active?.removeAttribute("aria-describedby");
    active?.setAttribute("aria-expanded", "false");
    active = null;
    pinned = false;
    tip.hidden = true;
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    if (hideDelay) hideTimer = setTimeout(hide, hideDelay);
    else hide();
  }

  // Под кнопкой, а если снизу не помещается — над ней; не ближе 8 px к краям окна.
  function position() {
    if (!active) return;

    const rect = active.getBoundingClientRect();
    const width = root.clientWidth;
    const height = root.clientHeight;
    if (rect.bottom < 0 || rect.top > height) {
      hide();
      return;
    }

    const left = Math.max(8, Math.min(rect.left + offset.x, width - tip.offsetWidth - 8));
    const below = rect.bottom + offset.y;
    const top = below + tip.offsetHeight <= height - 8
      ? below
      : Math.max(8, rect.top - tip.offsetHeight - offset.y);
    tip.style.left = left + "px";
    tip.style.top = top + "px";
  }

  function show(trigger) {
    clearTimeout(hideTimer);
    if (trigger === active) return;

    hide();
    active = trigger;
    tip.hidden = false;
    render(trigger);
    trigger.setAttribute("aria-describedby", tip.id);
    trigger.setAttribute("aria-expanded", "true");
    position();
  }

  // Курсор ушёл с кнопки или подсказки: скрыть, если подсказка не закреплена,
  // курсор не перешёл на парный элемент и фокус не стоит на кнопке с клавиатуры.
  function leaveUnlessPinned(target) {
    if (!pinned && !active?.contains(target) && !tip.contains(target) &&
        !active?.matches(":focus-visible")) {
      scheduleHide();
    }
  }

  function bind(trigger) {
    trigger.setAttribute("aria-expanded", "false");
    trigger.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse" && !pinned) show(trigger);
    });
    trigger.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "mouse" && active === trigger) leaveUnlessPinned(event.relatedTarget);
    });
    trigger.addEventListener("focus", () => {
      if (trigger.matches(":focus-visible")) show(trigger);
    });
    trigger.addEventListener("blur", (event) => {
      if (active !== trigger) return;
      if (!interactive || (!pinned && !tip.contains(event.relatedTarget))) hide();
    });
    trigger.addEventListener("click", () => {
      if (active === trigger && pinned) {
        hide();
        return;
      }
      show(trigger);
      pinned = true;
    });
  }

  tip.addEventListener("pointerenter", () => clearTimeout(hideTimer));
  tip.addEventListener("pointerleave", (event) => leaveUnlessPinned(event.relatedTarget));
  if (interactive) {
    tip.addEventListener("focusout", (event) => {
      if (!pinned && active && !tip.contains(event.relatedTarget) && event.relatedTarget !== active) hide();
    });
  }
  document.addEventListener("pointerdown", (event) => {
    if (active && !active.contains(event.target) && !tip.contains(event.target)) hide();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && active) hide();
  });
  window.addEventListener("scroll", position, { passive: true });
  window.addEventListener("resize", position);

  return { bind };
}
