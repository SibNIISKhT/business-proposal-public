// Липкое меню групп: подсветка раздела, который сейчас на экране, подкрутка меню
// к активному пункту на узких экранах и тёмная плашка у прилипшего заголовка культуры.
(() => {
  const root = document.documentElement;
  const categoryNav = document.querySelector(".category-nav");
  const categories = [...categoryNav.querySelectorAll("a")].map((link) => ({
    link,
    section: document.getElementById(link.hash.slice(1)),
  }));
  const cropHeadings = [...document.querySelectorAll(".crop-heading")];

  let currentLink;
  let frame;
  let navBottom = 0;

  // Нижняя граница липкого меню вместе с зазором под ним: под неё прилипают заголовки культур,
  // от неё считаются якоря. Зазор равен отступу меню от верха окна: 8 / меню / 8 / заголовок.
  // Высоту меню берёт и кнопка заявки, чтобы стоять с ним вровень.
  function measureNav() {
    const top = parseFloat(getComputedStyle(categoryNav).insetBlockStart) || 0;
    const height = categoryNav.getBoundingClientRect().height;
    navBottom = top + height + top;
    root.style.setProperty("--nav-height", `${height}px`);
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

  // Если активный пункт не виден целиком, прокручиваем меню так, чтобы он встал по центру.
  function revealInNav(link) {
    const item = link.getBoundingClientRect();
    const bar = categoryNav.getBoundingClientRect();
    const inset = parseFloat(getComputedStyle(categoryNav).paddingInlineStart);
    if (item.left < bar.left + inset || item.right > bar.right - inset) {
      categoryNav.scrollBy({ left: (item.left + item.right - bar.left - bar.right) / 2 });
    }
  }

  function setCurrentLink(link) {
    if (link === currentLink) return;
    currentLink?.removeAttribute("aria-current");
    currentLink = link;
    link.setAttribute("aria-current", "location");
    revealInNav(link);
  }

  // Текущий раздел — последний, чей верх уже прошёл под меню (с учётом scroll-padding).
  function showCurrentCategory() {
    frame = undefined;
    const offset = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
    const current = categories.findLast(({ section }) => section.getBoundingClientRect().top <= offset + 2);
    setCurrentLink((current ?? categories[0]).link);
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
})();
