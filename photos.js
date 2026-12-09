const photoViewer = document.querySelector(".photo-viewer");
const photoTitle = document.querySelector("#photo-viewer-title");
const photoImage = photoViewer.querySelector(".photo-viewer-image");
const photoClose = photoViewer.querySelector(".photo-viewer-close");
let photoTrigger;

for (const preview of document.querySelectorAll(".photo-preview")) {
  preview.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    event.preventDefault();
    photoTrigger = preview;
    photoTitle.textContent = preview.closest("figure").querySelector("figcaption").textContent;
    photoImage.alt = preview.querySelector("img").alt;
    photoImage.src = preview.href;
    photoViewer.showModal();
  });
}

photoClose.addEventListener("click", () => photoViewer.close());
photoViewer.addEventListener("click", (event) => {
  if (event.target === photoViewer) photoViewer.close();
});
photoViewer.addEventListener("close", () => {
  photoTrigger.focus({ preventScroll: true });
});
