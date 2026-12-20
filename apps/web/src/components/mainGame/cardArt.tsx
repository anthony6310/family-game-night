import { renderToStaticMarkup } from 'react-dom/server';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { ingredientName, type IngredientId } from '@fgn/shared';
import { IngredientIcon } from './IngredientIcon';

/**
 * The look of a card in 3D (the deck, the cards flying out of it, the top of the discard pile), drawn as SVG on a 100 by 140 board and turned into a texture, so the table matches the cards in the hand.
 * The back is the "tile medallion": cream and red kitchen tile with a red medallion holding a crossed fork and knife.
 */
const CREAM = '#fbf1e2', RED = '#d4453f', CHROME = '#e4e9ed', STEEL = '#9aa6b2', TAN = '#cbb994';
const XMLNS = 'xmlns="http://www.w3.org/2000/svg"';

const TOOLS = `<g transform="rotate(32 50 70)"><g fill="${CHROME}" stroke="${STEEL}" stroke-width=".8"><rect x="46.8" y="62" width="6.4" height="46" rx="3.2"/><path d="M40 34h4v14q0 6 6 6t6-6V34h4v14q0 11-10 11t-10-11z"/><rect x="48" y="34" width="4" height="22" rx="1"/></g></g><g transform="rotate(-32 50 70)"><g fill="${CHROME}" stroke="${STEEL}" stroke-width=".8"><rect x="46.8" y="76" width="6.4" height="32" rx="3.2"/><path d="M50 30q10 4 8 26l-2 22h-6z"/></g></g><circle cx="50" cy="70" r="4" fill="${STEEL}"/>`;

export const CARD_BACK_SVG = `<svg ${XMLNS} viewBox="0 0 100 140" width="400" height="560"><defs><pattern id="k" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${CREAM}"/><rect width="5" height="5" fill="${RED}" opacity=".4"/><rect x="5" y="5" width="5" height="5" fill="${RED}" opacity=".4"/></pattern><clipPath id="c"><rect x="6" y="6" width="88" height="128" rx="5"/></clipPath></defs><rect width="100" height="140" rx="9" fill="${CREAM}" stroke="${TAN}" stroke-width="1.5"/><g clip-path="url(#c)"><rect width="100" height="140" fill="url(#k)"/><circle cx="50" cy="70" r="34" fill="${RED}" stroke="${CREAM}" stroke-width="3"/><g transform="translate(50 70) scale(.62) translate(-50 -70)">${TOOLS}</g></g><rect x="6" y="6" width="88" height="128" rx="5" fill="none" stroke="${CREAM}" stroke-width="1"/></svg>`;

/** The face of a card, like the one in the hand: cream with the name in the corners and the picture of the ingredient. */
export function cardFaceSvg(id: IngredientId): string {
  const icon = renderToStaticMarkup(<IngredientIcon id={id} size={64} />);
  const band = `<pattern id="t" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="${CREAM}"/><rect width="4" height="4" fill="${RED}" opacity=".45"/><rect x="4" y="4" width="4" height="4" fill="${RED}" opacity=".45"/></pattern>`;
  return `<svg ${XMLNS} viewBox="0 0 100 140" width="400" height="560"><defs><linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffdf6"/><stop offset="1" stop-color="#f6ecd3"/></linearGradient>${band}<clipPath id="c"><rect x="1.5" y="1.5" width="97" height="137" rx="9"/></clipPath></defs><g clip-path="url(#c)"><rect width="100" height="140" fill="url(#p)"/><rect width="100" height="9" fill="url(#t)"/><rect y="131" width="100" height="9" fill="url(#t)"/><rect x="5" y="14" width="90" height="112" rx="4" fill="none" stroke="${RED}" stroke-width="1.2"/><g transform="translate(18 29)">${icon}</g><text x="50" y="116" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="900" font-size="11" fill="#3a2a1a">${ingredientName(id)}</text><rect x="1.5" y="1.5" width="97" height="137" rx="9" fill="none" stroke="${TAN}" stroke-width="3"/></g></svg>`;
}

/** An svg drawn onto a canvas texture; the picture is blank for a moment while it loads, then fills in. */
export function svgTexture(svg: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 400;
  canvas.height = 560;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const img = new Image();
  img.onload = () => { canvas.getContext('2d')!.drawImage(img, 0, 0, 400, 560); texture.needsUpdate = true; };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return texture;
}
