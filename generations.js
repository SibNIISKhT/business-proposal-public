const definitions = {
  "ПР-1": "Питомник размножения первого года.",
  "ПР-2": "Питомник размножения второго года.",
  "ПР-3": "Питомник размножения третьего года.",
  "С/Э": "Суперэлита. Ступень размножения перед элитой.",
  "Э": "Элита. При дальнейшем размножении из неё получают первую репродукцию.",
  "РС-4": "Репродукционные семена четвёртой репродукции.",
};

// Короткие названия для скринридера: «С/Э» иначе читается как «эс слэш э».
const names = {
  "ПР-1": "питомник размножения первого года",
  "ПР-2": "питомник размножения второго года",
  "ПР-3": "питомник размножения третьего года",
  "С/Э": "суперэлита",
  "Э": "элита",
  "РС-4": "четвёртая репродукция",
};

const tip = document.querySelector("#generation-tip");
let activeButton = null;
let pinned = false;

function hideTip() {
  activeButton?.removeAttribute("aria-describedby");
  activeButton?.setAttribute("aria-expanded", "false");
  activeButton = null;
  pinned = false;
  tip.hidden = true;
}

function positionTip() {
  if (!activeButton) return;

  const rect = activeButton.getBoundingClientRect();
  const width = document.documentElement.clientWidth;
  const height = document.documentElement.clientHeight;
  if (rect.bottom < 0 || rect.top > height) {
    hideTip();
    return;
  }

  const left = Math.max(8, Math.min(rect.left, width - tip.offsetWidth - 8));
  const top = rect.bottom + tip.offsetHeight <= height - 8
    ? rect.bottom
    : Math.max(8, rect.top - tip.offsetHeight);
  tip.style.left = left + "px";
  tip.style.top = top + "px";
}

function showTip(button) {
  if (button === activeButton) return;

  hideTip();
  activeButton = button;
  // Сначала показываем живой регион, потом пишем текст, чтобы скринридер его прочитал.
  tip.hidden = false;
  tip.textContent = definitions[button.textContent.trim()];
  button.setAttribute("aria-describedby", tip.id);
  button.setAttribute("aria-expanded", "true");
  positionTip();
}

for (const button of document.querySelectorAll(".generation-code")) {
  const code = button.textContent.trim();
  button.setAttribute("aria-label", `Репродукция ${code}: ${names[code] ?? code}`);
  button.setAttribute("aria-expanded", "false");
  button.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse" && !pinned) showTip(button);
  });
  button.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse" && activeButton === button && !pinned &&
        !tip.contains(event.relatedTarget) && !button.matches(":focus-visible")) {
      hideTip();
    }
  });
  button.addEventListener("focus", () => {
    if (button.matches(":focus-visible")) showTip(button);
  });
  button.addEventListener("blur", () => {
    if (activeButton === button) hideTip();
  });
  button.addEventListener("click", () => {
    if (activeButton === button && pinned) {
      hideTip();
      return;
    }
    showTip(button);
    pinned = true;
  });
}

tip.addEventListener("pointerleave", (event) => {
  if (!pinned && !activeButton?.contains(event.relatedTarget) &&
      !activeButton?.matches(":focus-visible")) {
    hideTip();
  }
});
document.addEventListener("pointerdown", (event) => {
  if (activeButton && !activeButton.contains(event.target) && !tip.contains(event.target)) {
    hideTip();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && activeButton) hideTip();
});
window.addEventListener("scroll", positionTip, { passive: true });
window.addEventListener("resize", positionTip);
