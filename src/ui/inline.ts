import indexHtml from "../../web/dist/index.html" with { type: "text" };
import indexJs from "../../web/dist/assets/index-DbH4fdcG.js" with { type: "text" };
import indexCss from "../../web/dist/assets/index-BFY8cA8K.css" with { type: "text" };
interface StaticAsset {
  content: string;
  contentType: string;
  cacheControl: string;
}
export const SPA_INDEX_HTML = indexHtml as unknown as string;
export const STATIC_ASSETS: Record<string, StaticAsset> = {
  "/assets/index-DbH4fdcG.js": {
    content: indexJs as unknown as string,
    contentType: "application/javascript; charset=utf-8",
    cacheControl: "public, max-age=31536000, immutable",
  },
  "/assets/index-BFY8cA8K.css": {
    content: indexCss as unknown as string,
    contentType: "text/css; charset=utf-8",
    cacheControl: "public, max-age=31536000, immutable",
  },
};
