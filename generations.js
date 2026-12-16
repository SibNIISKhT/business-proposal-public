// Коды репродукции в партиях («С/Э», «ПР-2»…): по наведению, фокусу или нажатию
// всплывает расшифровка (tooltip.js).
(() => {
  // name — короткое название для скринридера: «С/Э» иначе читается как «эс слэш э»;
  // text — расшифровка в подсказке.
  const generations = {
    "ПР-1": { name: "питомник размножения первого года", text: "Питомник размножения первого года." },
    "ПР-2": { name: "питомник размножения второго года", text: "Питомник размножения второго года." },
    "ПР-3": { name: "питомник размножения третьего года", text: "Питомник размножения третьего года." },
    "С/Э": { name: "суперэлита", text: "Суперэлита. Ступень размножения перед элитой." },
    "Э": { name: "элита", text: "Элита. При дальнейшем размножении из неё получают первую репродукцию." },
    "РС-4": { name: "четвёртая репродукция", text: "Репродукционные семена четвёртой репродукции." },
  };

  const codeOf = (button) => button.textContent.trim();
  const tip = document.querySelector("#generation-tip");
  const tooltip = createTooltip({
    tip,
    render: (button) => { tip.textContent = generations[codeOf(button)]?.text; },
    offset: { x: 0, y: 6 },
  });

  for (const button of document.querySelectorAll(".generation-code")) {
    const code = codeOf(button);
    button.setAttribute("aria-label", `Репродукция ${code}: ${generations[code]?.name ?? code}`);
    tooltip.bind(button);
  }
})();
