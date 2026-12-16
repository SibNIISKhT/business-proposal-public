// Режим согласования: <html class="review">.
// Каждый <mark class="check" data-q="ключ" data-question="текст вопроса"> получает номер,
// а внизу страницы собирается список вопросов. Повторные маркеры с тем же ключом
// получают тот же номер. Перед публикацией убрать класс review у <html>.
const root = document.documentElement;

if (root.classList.contains("review")) {
  const questions = new Map();

  for (const mark of document.querySelectorAll("mark.check")) {
    const key = mark.dataset.q;
    let question = questions.get(key);
    if (!question) {
      question = { number: questions.size + 1, text: "", anchor: `check-${key}` };
      questions.set(key, question);
      mark.id = question.anchor;
    }
    question.text ||= mark.dataset.question ?? "";

    const ref = document.createElement("a");
    ref.className = "check-ref";
    ref.href = `#question-${key}`;
    ref.textContent = question.number;
    ref.setAttribute("aria-label", `Вопрос ${question.number}`);
    mark.after(ref);
  }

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
}
