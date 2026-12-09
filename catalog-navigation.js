const categoryNav = document.querySelector(".category-nav");
const categories = [...categoryNav.querySelectorAll("a")].map((link) => ({
  link,
  section: document.getElementById(link.hash.slice(1)),
}));

let currentLink;
let frame;

function showCurrentCategory() {
  frame = undefined;
  const offset = parseFloat(getComputedStyle(categories[0].section).scrollMarginTop);
  const current = categories.findLast(({ section }) => section.getBoundingClientRect().top <= offset + 2);
  const link = (current ?? categories[0]).link;

  if (link === currentLink) return;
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

function scheduleCategoryUpdate() {
  frame ??= requestAnimationFrame(showCurrentCategory);
}

window.addEventListener("scroll", scheduleCategoryUpdate, { passive: true });
window.addEventListener("resize", scheduleCategoryUpdate);
window.addEventListener("pageshow", scheduleCategoryUpdate);
showCurrentCategory();
