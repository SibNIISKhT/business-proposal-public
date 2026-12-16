// Режим согласования: <html class="review">.
// Каждый <mark class="check" data-q="ключ" data-question="текст вопроса"> получает номер-кнопку.
// По наведению или нажатию рядом всплывает текст вопроса (tooltip.js), а внизу страницы собирается
// полный список. Повторные маркеры с тем же ключом получают тот же номер.
// Кнопка «Копировать» (в подсказке и в списке) кладёт в буфер «Вопрос N. Текст»,
// чтобы вопрос можно было вставить в общий чат и ответить на него.
// Перед публикацией убрать класс review у <html>.
(() => {
  if (!document.documentElement.classList.contains("review")) return;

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

  const questions = new Map();
  const tip = document.querySelector("#check-tip");

  // Подсказка: «Вопрос N» с кнопкой копирования, под ними текст вопроса.
  function renderTip(ref) {
    const question = questions.get(ref.dataset.q);
    const label = document.createElement("strong");
    label.textContent = `Вопрос ${question.number}`;
    const text = document.createElement("span");
    text.textContent = question.text;
    const head = document.createElement("div");
    head.className = "check-tip-head";
    head.append(label, copyButton(() => formatQuestion(question)));
    tip.replaceChildren(head, text);
  }

  const tooltip = createTooltip({
    tip,
    render: renderTip,
    offset: { x: -12, y: 6 },
    hideDelay: 300,
    interactive: true,
  });

  // Нумерует вопросы в порядке первого появления на странице и ставит кнопку-номер
  // после каждого выделения. Якорь для «Показать на странице» — первое выделение.
  function collectQuestions() {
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
      tooltip.bind(ref);
      mark.after(ref);
    }
  }

  function renderQuestionList() {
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
  }

  function fillCounters() {
    for (const counter of document.querySelectorAll(".questions-count")) {
      counter.textContent = questions.size;
    }
  }

  collectQuestions();
  renderQuestionList();
  fillCounters();
})();
