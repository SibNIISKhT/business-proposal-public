// Регионы допуска сорта: кнопка «3 региона допуска» с data-regions="2,3,4"
// (номера регионов по Госреестру). По наведению, фокусу или нажатию всплывает
// список названий (tooltip.js).
(() => {
  const regions = {
    1: "Северный",
    2: "Северо‑Западный",
    3: "Центральный",
    4: "Волго‑Вятский",
    5: "Центрально‑Черноземный",
    6: "Северо‑Кавказский",
    7: "Средневолжский",
    8: "Нижневолжский",
    9: "Уральский",
    10: "Западно‑Сибирский",
    11: "Восточно‑Сибирский",
    12: "Дальневосточный",
  };

  const namesOf = (button) => button.dataset.regions.split(",").map((number) => regions[number.trim()]);
  const tip = document.querySelector("#region-tip");
  const tooltip = createTooltip({
    tip,
    render: (button) => { tip.textContent = `Регионы допуска: ${namesOf(button).join(", ")}.`; },
    offset: { x: 0, y: 6 },
  });

  for (const button of document.querySelectorAll(".region-count")) {
    button.setAttribute("aria-label", `Регионы допуска: ${namesOf(button).join(", ")}`);
    tooltip.bind(button);
  }
})();
