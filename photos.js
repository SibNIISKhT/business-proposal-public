// Фото сортов: каждая миниатюра в карточке открывает просмотр PhotoSwipe (vendor/photoswipe).
// Снимки берутся из photos/manifest.js (собирается tools/build_photos.py).
// Пока у сорта снимков нет, миниатюра — заглушка с иконкой культуры, а в просмотре
// показывается слайд «Фото сорта появится позже».
(() => {
  // Версия в адресе сбрасывает кэш браузера при обновлении библиотеки, как у photoswipe.css.
  const PHOTOSWIPE = "./vendor/photoswipe/photoswipe.esm.min.js?v=5.4.4";
  // Размер превью, как THUMB_SIZE в tools/build_photos.py.
  const THUMB_WIDTH = 480;
  const THUMB_HEIGHT = 360;
  const manifest = window.CATALOG_PHOTOS ?? {};
  let loadPhotoSwipe;
  // Просмотрщик один на страницу: занят, пока модуль грузится и пока просмотр открыт.
  let viewerBusy = false;

  const i18n = {
    closeTitle: "Закрыть",
    zoomTitle: "Увеличить",
    arrowPrevTitle: "Предыдущее фото",
    arrowNextTitle: "Следующее фото",
    errorMsg: "Не удалось загрузить фото",
    indexIndicatorSep: " из ",
  };

  function escapeHtml(text) {
    return text.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
  }

  // Название сорта без номера вопроса режима согласования (кнопка .check-ref внутри заголовка).
  function varietyName(variety) {
    const heading = variety.querySelector(".variety-name").cloneNode(true);
    heading.querySelectorAll(".check-ref").forEach((ref) => ref.remove());
    return heading.textContent.trim();
  }

  function placeholderSlide(name) {
    return {
      html: `<div class="photo-placeholder-slide">
      <div class="photo-placeholder-art" aria-hidden="true"></div>
      <p class="photo-placeholder-name">${escapeHtml(name)}</p>
      <p class="photo-placeholder-note">Фото сорта появится позже</p>
    </div>`,
      caption: "",
    };
  }

  function toSlides(photos, name) {
    if (!photos.length) return [placeholderSlide(name)];
    return photos.map((photo, index) => ({
      src: photo.full,
      width: photo.w,
      height: photo.h,
      thumb: photo.thumb,
      alt: photo.caption || `${name}, фото ${index + 1}`,
      caption: photo.caption ?? "",
    }));
  }

  // Кнопка на месте заглушки: превью первого снимка и счётчик остальных
  // или подпись «Фото», если снимков нет.
  function createPhotoButton(name, photos) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "variety-photo";
    button.setAttribute("aria-label", photos.length
      ? `Фото сорта ${name}${photos.length > 1 ? `, ${photos.length} шт.` : ""}`
      : `Фото сорта ${name}: пока нет`);

    if (photos.length) {
      button.classList.add("has-photo");
      const img = document.createElement("img");
      img.src = photos[0].thumb;
      img.alt = "";
      img.width = THUMB_WIDTH;
      img.height = THUMB_HEIGHT;
      img.loading = "lazy";
      img.decoding = "async";
      button.append(img);
      if (photos.length > 1) {
        const count = document.createElement("span");
        count.className = "variety-photo-count";
        count.textContent = `+${photos.length - 1}`;
        button.append(count);
      }
    } else {
      const label = document.createElement("span");
      label.className = "variety-photo-label";
      label.textContent = "Фото";
      button.append(label);
    }
    return button;
  }

  // Библиотека просмотра грузится один раз: заранее, пока браузер простаивает
  // (см. warmUpViewer), или по первому клику. При ошибке сети следующий вызов пробует снова.
  function getPhotoSwipe() {
    loadPhotoSwipe ??= import(PHOTOSWIPE)
      .then((module) => module.default)
      .catch((error) => {
        loadPhotoSwipe = undefined;
        throw error;
      });
    return loadPhotoSwipe;
  }

  // Без прогрева первый клик по фото ждал загрузки модуля (около 1,7 с на GitHub Pages).
  // Грузим его после загрузки страницы в простое, а при наведении или фокусе на фото — сразу.
  function warmUpViewer() {
    const warm = () => getPhotoSwipe().catch(() => {});
    const whenIdle = window.requestIdleCallback ?? ((callback) => setTimeout(callback, 1500));
    if (document.readyState === "complete") whenIdle(warm);
    else window.addEventListener("load", () => whenIdle(warm), { once: true });
    return warm;
  }

  async function openViewer(slides, name, button, cropIcon) {
    // Повторные клики, пока модуль догружается или просмотр открыт, второй просмотрщик не создают.
    if (viewerBusy) return;
    viewerBusy = true;
    button.setAttribute("aria-busy", "true");
    let PhotoSwipe;
    try {
      PhotoSwipe = await getPhotoSwipe();
    } catch {
      viewerBusy = false;
      return;
    } finally {
      button.removeAttribute("aria-busy");
    }
    const hasPhotos = slides.some((slide) => slide.src);

    const pswp = new PhotoSwipe({
      ...i18n,
      dataSource: slides,
      index: 0,
      bgOpacity: 0.92,
      showHideAnimationType: hasPhotos ? "zoom" : "fade",
      mainClass: hasPhotos ? "" : "pswp--placeholder",
    });

    // Анимация «зум от миниатюры» и размытое превью, пока грузится большой снимок.
    const thumb = button.querySelector("img");
    pswp.addFilter("thumbEl", (thumbEl, data, index) => (index === 0 && thumb ? thumb : thumbEl));
    pswp.addFilter("placeholderSrc", (src, slide) => slide.data.thumb ?? src);

    pswp.on("uiRegister", () => {
      pswp.ui.registerElement({
        name: "variety-caption",
        order: 9,
        isButton: false,
        appendTo: "root",
        onInit: (element) => {
          const update = () => {
            const caption = pswp.currSlide?.data.caption;
            element.replaceChildren();
            const title = document.createElement("strong");
            title.textContent = name;
            element.append(title);
            if (caption) element.append(` — ${caption}`);
          };
          pswp.on("change", update);
          update();
        },
      });
    });

    // Иконка культуры для слайда-заглушки берётся из CSS-переменной раздела.
    pswp.on("firstUpdate", () => pswp.element.style.setProperty("--crop-icon", cropIcon));
    pswp.on("destroy", () => { viewerBusy = false; });
    pswp.init();
  }

  const warm = warmUpViewer();
  for (const variety of document.querySelectorAll("[data-variety]")) {
    const placeholder = variety.querySelector(".variety-photo");
    if (!placeholder) continue;

    const name = varietyName(variety);
    const photos = manifest[variety.dataset.variety] ?? [];
    const slides = toSlides(photos, name);
    const button = createPhotoButton(name, photos);
    button.addEventListener("click", () => {
      const cropIcon = getComputedStyle(button).getPropertyValue("--crop-icon");
      openViewer(slides, name, button, cropIcon);
    });
    for (const type of ["pointerenter", "focus", "touchstart"]) {
      button.addEventListener(type, warm, { once: true, passive: true });
    }
    placeholder.replaceWith(button);
  }
})();
