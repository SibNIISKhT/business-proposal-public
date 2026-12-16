const categoryNav = document.querySelector(".category-nav");
const categories = [...categoryNav.querySelectorAll("a")].map((link) => ({
  link,
  section: document.getElementById(link.hash.slice(1)),
}));

const cropHeadings = [...document.querySelectorAll(".crop-heading")];
const root = document.documentElement;

let currentLink;
let frame;
let navBottom = 0;

// Нижняя граница липкого меню: под неё прилипают заголовки культур, от неё считаются якоря.
function measureNav() {
  const top = parseFloat(getComputedStyle(categoryNav).insetBlockStart) || 0;
  navBottom = top + categoryNav.offsetHeight;
  root.style.setProperty("--nav-bottom", `${navBottom}px`);
}

// Тень и фон у заголовка культуры — только пока он прилип под меню.
function markStuckHeadings() {
  for (const heading of cropHeadings) {
    const group = heading.parentElement.getBoundingClientRect();
    const stuck = heading.getBoundingClientRect().top <= navBottom + 1 && group.bottom > navBottom;
    heading.classList.toggle("is-stuck", stuck && group.top < navBottom);
  }
}

// Меню прокручивается вбок на узких экранах: затемняем правый край, пока справа есть пункты.
function showOverflowHint() {
  const rest = categoryNav.scrollWidth - categoryNav.clientWidth - categoryNav.scrollLeft;
  categoryNav.classList.toggle("has-more", rest > 2);
}

function showCurrentCategory() {
  frame = undefined;
  const offset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const current = categories.findLast(({ section }) => section.getBoundingClientRect().top <= offset + 2);
  const link = (current ?? categories[0]).link;

  if (link !== currentLink) {
    currentLink?.removeAttribute("aria-current");
    currentLink = link;
    link.setAttribute("aria-current", "location");

    const item = link.getBoundingClientRect();
    const bar = categoryNav.getBoundingClientRect();
    const inset = parseFloat(getComputedStyle(categoryNav).paddingInlineStart);
    if (item.left < bar.left + inset || item.right > bar.right - inset) {
      categoryNav.scrollBy({ left: (item.left + item.right - bar.left - bar.right) / 2 });
    }
  }
  showOverflowHint();
  markStuckHeadings();
}

function scheduleCategoryUpdate() {
  frame ??= requestAnimationFrame(showCurrentCategory);
}

window.addEventListener("scroll", scheduleCategoryUpdate, { passive: true });
window.addEventListener("resize", scheduleCategoryUpdate);
window.addEventListener("pageshow", scheduleCategoryUpdate);
categoryNav.addEventListener("scroll", showOverflowHint, { passive: true });
new ResizeObserver(() => {
  measureNav();
  scheduleCategoryUpdate();
}).observe(categoryNav);
measureNav();
showCurrentCategory();
