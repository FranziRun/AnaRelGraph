function svgContent(content: string, color = "white") {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${color}">${content}</svg>`;
}

function svgDataUri(content: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgContent(content))}`;
}

const SVG_SOURCES: Record<string, string> = {
  person: svgContent(
    `<circle cx="12" cy="7" r="4"/>
     <path d="M5.5 21c0-3.59 2.91-6.5 6.5-6.5s6.5 2.91 6.5 6.5H5.5z"/>`
  ),
  phone: svgContent(
    `<path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.39 21 3 13.61 3 4.5a1 1 0 0 1 1-1H7.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57.11.35.03.74-.24 1.02l-2.21 2.2z"/>`
  ),
  bank: svgContent(
    `<path d="M11.5 1L2 6v2h19V6L11.5 1zM4.5 10v7H2v2h20v-2h-2.5v-7h-3v7h-4v-7h-3v7H7v-7H4.5z"/>`
  ),
  location: svgContent(
    `<path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>`
  ),
  document: svgContent(
    `<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm4 18H6V4h7v5h5v11zM8 15h8v2H8zm0-4h8v2H8zm0-4h4v2H8z"/>`
  ),
  org: svgContent(
    `<path d="M12 3l-9 4v2h18V7l-9-4zm-1 13H9v-5h2v5zm4 0h-2v-5h2v5zm4 0h-2v-5h2v5zm2 2H3v2h18v-2z"/>`
  ),
  vehicle: svgContent(
    `<path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/>`
  ),
};

// Pre-rendered PNG cache. Icons are converted to PNG so the Sigma WebGL
// texture atlas can draw them reliably (SVG data URIs fail on OffscreenCanvas).
const PNG_CACHE: Record<string, string> = {};

export async function preloadIcons(size = 64): Promise<void> {
  const entries = Object.entries(SVG_SOURCES);
  await Promise.all(
    entries.map(
      ([key, svgStr]) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext("2d")!;
            ctx.drawImage(img, 0, 0, size, size);
            PNG_CACHE[key] = canvas.toDataURL("image/png");
            resolve();
          };
          img.onerror = () => resolve();
          img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
        })
    )
  );
}

export function getEntityIcon(entityType: string): string | undefined {
  return PNG_CACHE[entityType.toLowerCase()];
}
