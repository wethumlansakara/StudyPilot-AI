import { getPageImage } from "../api/api";

// Pictures of PDF pages, as blob: URLs an <img> can show. The latest ones are
// kept, so going back a page or to a list is instant.
const MAX_KEPT = 80;

const images = new Map();

const release = (image) => image.then(URL.revokeObjectURL, () => {});

export function pageImage(documentId, page, width) {
  const key = `${documentId}:${page}:${width}`;
  const image = images.get(key) || getPageImage(documentId, page, width).then((blob) => URL.createObjectURL(blob));

  // To the end of the line, as the latest one used
  images.delete(key);
  images.set(key, image);

  // One that failed is fetched again the next time
  image.catch(() => images.delete(key));

  if (images.size > MAX_KEPT) {
    const [oldest] = images.keys();

    release(images.get(oldest));
    images.delete(oldest);
  }

  return image;
}

export function clearPageImages() {
  images.forEach(release);
  images.clear();
}
