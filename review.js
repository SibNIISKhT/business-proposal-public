// Режим согласования: <html class="review">.
// Каждый <mark class="check" data-q="ключ" data-question="текст вопроса"> получает номер-кнопку.
// По наведению или нажатию рядом всплывает текст вопроса, а внизу страницы собирается
// полный список. Повторные маркеры с тем же ключом получают тот же номер.
// Кнопка «Копировать» (в подсказке и в списке) кладёт в буфер «Вопрос N. Текст»,
// чтобы вопрос можно было вставить в общий чат и ответить на него.
// Перед публикацией убрать класс review у <html>.
(() => {
  const root = document.documentElement;
  if (!root.classList.contains("review")) return;

  const questions = new Map();
  const tip = document.querySelector("#check-tip");
  let activeRef = null;
  let pinned = false;
  let hideTimer = 0;

  const copyIcon = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>';
  const doneIcon = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  const formatQuestion = (question) => `Вопрос ${question.number}. ${question.text}`;

  async function writeClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.cssText = "position:fixed;opacity:0;pointer-events:none";
      document.body.append(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    }
  }

  function copyButton(getText, label = "Копировать") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "copy-question";
    const idle = () => { button.innerHTML = `${copyIcon}<span>${label}</span>`; };
    idle();
    let timer = 0;
    button.addEventListener("click", async () => {
      const ok = await writeClipboard(getText());
      button.innerHTML = ok ? `${doneIcon}<span>Скопировано</span>` : `<span>Не удалось скопировать</span>`;
      button.classList.toggle("is-done", ok);
      clearTimeout(timer);
      timer = setTimeout(() => { idle(); button.classList.remove("is-done"); }, 1800);
    });
    return button;
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hideTip, 300);
  }

  function hideTip() {
    clearTimeout(hideTimer);
    activeRef?.removeAttribute("aria-describedby");
    activeRef?.setAttribute("aria-expanded", "false");
    activeRef = null;
    pinned = false;
    tip.hidden = true;
  }

  function positionTip() {
    if (!activeRef) return;

    const rect = activeRef.getBoundingClientRect();
    const width = root.clientWidth;
    const height = root.clientHeight;
    if (rect.bottom < 0 || rect.top > height) {
      hideTip();
      return;
    }

    const left = Math.max(8, Math.min(rect.left - 12, width - tip.offsetWidth - 8));
    const top = rect.bottom + 6 + tip.offsetHeight <= height - 8
      ? rect.bottom + 6
      : Math.max(8, rect.top - tip.offsetHeight - 6);
    tip.style.left = left + "px";
    tip.style.top = top + "px";
  }

  function showTip(ref) {
    clearTimeout(hideTimer);
    if (ref === activeRef) return;

    hideTip();
    activeRef = ref;
    const question = questions.get(ref.dataset.q);
    tip.replaceChildren();
    const label = document.createElement("strong");
    label.textContent = `Вопрос ${question.number}`;
    const text = document.createElement("span");
    text.textContent = question.text;
    const head = document.createElement("div");
    head.className = "check-tip-head";
    head.append(label, copyButton(() => formatQuestion(question)));
    tip.append(head, text);
    tip.hidden = false;
    ref.setAttribute("aria-describedby", tip.id);
    ref.setAttribute("aria-expanded", "true");
    positionTip();
  }

  function bindRef(ref) {
    ref.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse" && !pinned) showTip(ref);
    });
    ref.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "mouse" && activeRef === ref && !pinned &&
          !tip.contains(event.relatedTarget) && !ref.matches(":focus-visible")) {
        scheduleHide();
      }
    });
    ref.addEventListener("focus", () => {
      if (ref.matches(":focus-visible")) showTip(ref);
    });
    ref.addEventListener("blur", (event) => {
      if (activeRef === ref && !pinned && !tip.contains(event.relatedTarget)) hideTip();
    });
    ref.addEventListener("click", () => {
      if (activeRef === ref && pinned) {
        hideTip();
        return;
      }
      showTip(ref);
      pinned = true;
    });
  }

  for (const mark of document.querySelectorAll("mark.check")) {
    const key = mark.dataset.q;
    let question = questions.get(key);
    if (!question) {
      question = { number: questions.size + 1, text: "", anchor: `check-${key}` };
      questions.set(key, question);
      mark.id = question.anchor;
    }
    question.text ||= mark.dataset.question ?? "";

    const ref = document.createElement("button");
    ref.type = "button";
    ref.className = "check-ref";
    ref.dataset.q = key;
    ref.textContent = question.number;
    ref.setAttribute("aria-label", `Вопрос ${question.number} на согласование`);
    ref.setAttribute("aria-expanded", "false");
    bindRef(ref);
    mark.after(ref);
  }

  tip.addEventListener("pointerenter", () => clearTimeout(hideTimer));
  tip.addEventListener("pointerleave", (event) => {
    if (!pinned && !activeRef?.contains(event.relatedTarget) &&
        !activeRef?.matches(":focus-visible")) {
      scheduleHide();
    }
  });
  tip.addEventListener("focusout", (event) => {
    if (!pinned && activeRef && !tip.contains(event.relatedTarget) && event.relatedTarget !== activeRef) hideTip();
  });
  document.addEventListener("pointerdown", (event) => {
    if (activeRef && !activeRef.contains(event.target) && !tip.contains(event.target)) {
      hideTip();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && activeRef) hideTip();
  });
  window.addEventListener("scroll", positionTip, { passive: true });
  window.addEventListener("resize", positionTip);

  const list = document.querySelector("#questions-list");
  for (const [key, question] of questions) {
    if (!question.text) console.warn(`[review] нет текста вопроса для «${key}»`);

    const item = document.createElement("li");
    item.id = `question-${key}`;
    const text = document.createElement("p");
    text.textContent = question.text;
    const back = document.createElement("a");
    back.href = `#${question.anchor}`;
    back.textContent = "Показать на странице";
    const actions = document.createElement("div");
    actions.className = "question-actions";
    actions.append(copyButton(() => formatQuestion(question)), back);
    item.append(text, actions);
    list.append(item);
  }

  const copyAll = copyButton(
    () => [...questions.values()].map(formatQuestion).join("\n\n"),
    "Скопировать все вопросы",
  );
  copyAll.classList.add("copy-all");
  list.before(copyAll);

  for (const counter of document.querySelectorAll(".questions-count")) {
    counter.textContent = questions.size;
  }
})();
