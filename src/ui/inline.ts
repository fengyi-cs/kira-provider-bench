import indexHtml from "../../web/dist/index.html" with { type: "text" };
import indexJs from "../../web/dist/assets/index-B-D6EK1j.js" with { type: "text" };
import indexCss from "../../web/dist/assets/index-Cz4yGBxV.css" with { type: "text" };
interface StaticAsset {
  content: string;
  contentType: string;
  cacheControl: string;
}
export const SPA_INDEX_HTML = indexHtml as unknown as string;
export const STATIC_ASSETS: Record<string, StaticAsset> = {
  "/assets/index-B-D6EK1j.js": {
    content: indexJs as unknown as string,
    contentType: "application/javascript; charset=utf-8",
    cacheControl: "public, max-age=31536000, immutable",
  },
  "/assets/index-Cz4yGBxV.css": {
    content: indexCss as unknown as string,
    contentType: "text/css; charset=utf-8",
    cacheControl: "public, max-age=31536000, immutable",
  },
};
