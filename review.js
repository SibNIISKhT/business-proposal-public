// Режим согласования: <html class="review">.
// Каждый <mark class="check" data-q="ключ" data-question="текст вопроса"> получает номер-кнопку.
// По наведению или нажатию рядом всплывает текст вопроса, а внизу страницы собирается
// полный список. Повторные маркеры с тем же ключом получают тот же номер.
// Перед публикацией убрать класс review у <html>.
(() => {
  const root = document.documentElement;
  if (!root.classList.contains("review")) return;

  const questions = new Map();
  const tip = document.querySelector("#check-tip");
  let activeRef = null;
  let pinned = false;

  function hideTip() {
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
    if (ref === activeRef) return;

    hideTip();
    activeRef = ref;
    const question = questions.get(ref.dataset.q);
    tip.replaceChildren();
    const label = document.createElement("strong");
    label.textContent = `Вопрос ${question.number}`;
    const text = document.createElement("span");
    text.textContent = question.text;
    tip.append(label, text);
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
        hideTip();
      }
    });
    ref.addEventListener("focus", () => {
      if (ref.matches(":focus-visible")) showTip(ref);
    });
    ref.addEventListener("blur", () => {
      if (activeRef === ref && !pinned) hideTip();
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

  tip.addEventListener("pointerleave", (event) => {
    if (!pinned && !activeRef?.contains(event.relatedTarget) &&
        !activeRef?.matches(":focus-visible")) {
      hideTip();
    }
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
    item.append(text, back);
    list.append(item);
  }

  for (const counter of document.querySelectorAll(".questions-count")) {
    counter.textContent = questions.size;
  }
})();
