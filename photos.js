// Фото сортов: каждая миниатюра в карточке открывает просмотр PhotoSwipe (vendor/photoswipe).
// Снимки берутся из photos/manifest.js (собирается tools/build_photos.py).
// Пока у сорта снимков нет, миниатюра — заглушка с иконкой культуры, а в просмотре
// показывается слайд «Фото сорта появится позже».
const PHOTOSWIPE = "./vendor/photoswipe/photoswipe.esm.min.js";
const manifest = window.CATALOG_PHOTOS ?? {};
let loadPhotoSwipe;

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

async function openViewer(slides, name, button, cropIcon) {
  loadPhotoSwipe ??= import(PHOTOSWIPE).then((module) => module.default);
  const PhotoSwipe = await loadPhotoSwipe;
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
  pswp.init();
}

for (const variety of document.querySelectorAll("[data-variety]")) {
  const placeholder = variety.querySelector(".variety-photo");
  if (!placeholder) continue;

  const name = varietyName(variety);
  const photos = manifest[variety.dataset.variety] ?? [];
  const slides = photos.length
    ? photos.map((photo, index) => ({
      src: photo.full,
      width: photo.w,
      height: photo.h,
      thumb: photo.thumb,
      alt: photo.caption || `${name}, фото ${index + 1}`,
      caption: photo.caption ?? "",
    }))
    : [placeholderSlide(name)];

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
    img.width = 480;
    img.height = 360;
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

  button.addEventListener("click", () => {
    const cropIcon = getComputedStyle(button).getPropertyValue("--crop-icon");
    openViewer(slides, name, button, cropIcon);
  });
  placeholder.replaceWith(button);
}
