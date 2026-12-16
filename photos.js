// Фото сортов и групп: превью в каталоге, полноразмерные снимки — только в просмотрщике.
// Список фото сортов приходит из photos/manifest.js (собирается tools/build_photos.py).
const viewer = document.querySelector(".photo-viewer");
const viewerTitle = viewer.querySelector("#photo-viewer-title");
const viewerCounter = viewer.querySelector(".photo-viewer-counter");
const viewerFrame = viewer.querySelector(".photo-viewer-frame");
const viewerImage = viewer.querySelector(".photo-viewer-image");
const viewerCaption = viewer.querySelector(".photo-viewer-caption");
const prevButton = viewer.querySelector(".photo-viewer-prev");
const nextButton = viewer.querySelector(".photo-viewer-next");

let gallery = [];
let current = 0;
let trigger;
let swipeStart;

function preload(photo) {
  if (photo) new Image().src = photo.full;
}

function show(index) {
  current = (index + gallery.length) % gallery.length;
  const photo = gallery[current];

  // Пока грузится большой файл, под ним видно размытое превью.
  viewerFrame.classList.add("is-loading");
  viewerFrame.style.setProperty("--thumb", `url("${photo.thumb}")`);
  viewerFrame.style.aspectRatio = photo.w && photo.h ? `${photo.w} / ${photo.h}` : "";
  viewerImage.alt = photo.alt;
  viewerImage.src = photo.full;
  viewerCaption.textContent = photo.caption;
  viewerCaption.hidden = !photo.caption;
  viewerCounter.textContent = gallery.length > 1 ? `${current + 1} / ${gallery.length}` : "";
}

function open(photos, title, from) {
  gallery = photos;
  trigger = from;
  viewerTitle.textContent = title;
  viewer.classList.toggle("is-single", photos.length < 2);
  show(0);
  viewer.showModal();
}

viewerImage.addEventListener("load", () => {
  viewerFrame.classList.remove("is-loading");
  preload(gallery[(current + 1) % gallery.length]);
});

prevButton.addEventListener("click", () => show(current - 1));
nextButton.addEventListener("click", () => show(current + 1));
viewer.querySelector(".photo-viewer-close").addEventListener("click", () => viewer.close());
viewer.addEventListener("click", (event) => {
  if (event.target === viewer) viewer.close();
});
viewer.addEventListener("keydown", (event) => {
  if (gallery.length < 2) return;
  if (event.key === "ArrowLeft") show(current - 1);
  if (event.key === "ArrowRight") show(current + 1);
});
viewerFrame.addEventListener("pointerdown", (event) => {
  swipeStart = event.clientX;
});
viewerFrame.addEventListener("pointerup", (event) => {
  const distance = event.clientX - (swipeStart ?? event.clientX);
  swipeStart = undefined;
  if (gallery.length > 1 && Math.abs(distance) > 40) show(current + (distance < 0 ? 1 : -1));
});
viewer.addEventListener("close", () => {
  viewerImage.removeAttribute("src");
  trigger?.focus({ preventScroll: true });
});

// Групповые архивные фото у заголовков разделов: один кадр.
for (const preview of document.querySelectorAll(".photo-preview")) {
  preview.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const image = preview.querySelector("img");
    const caption = preview.closest("figure").querySelector("figcaption").textContent;
    open([{ full: preview.href, thumb: image.currentSrc || image.src, alt: image.alt, caption: "" }], caption, preview);
  });
}

// Фото сортов: заменяем заглушку кнопкой с превью, если в манифесте есть снимки.
const manifest = window.CATALOG_PHOTOS ?? {};
for (const variety of document.querySelectorAll("[data-variety]")) {
  const photos = manifest[variety.dataset.variety];
  const placeholder = variety.querySelector(".variety-photo");
  if (!photos?.length || !placeholder) continue;

  const name = variety.querySelector(".identity :is(h3, h4)").textContent.trim();
  const items = photos.map((photo, index) => ({
    ...photo,
    alt: photo.caption || `${name}, фото ${index + 1}`,
  }));

  const button = document.createElement("button");
  button.type = "button";
  button.className = "variety-photo has-photo";
  button.setAttribute("aria-label", `Фото сорта ${name}${items.length > 1 ? `, ${items.length} шт.` : ""}`);

  const thumb = document.createElement("img");
  thumb.src = items[0].thumb;
  thumb.alt = "";
  thumb.width = 96;
  thumb.height = 72;
  thumb.loading = "lazy";
  thumb.decoding = "async";
  button.append(thumb);

  if (items.length > 1) {
    const count = document.createElement("span");
    count.className = "variety-photo-count";
    count.textContent = `+${items.length - 1}`;
    button.append(count);
  }

  button.addEventListener("click", () => open(items, name, button));
  placeholder.replaceWith(button);
}
