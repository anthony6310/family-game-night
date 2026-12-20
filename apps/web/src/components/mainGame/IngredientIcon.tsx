import { useId, type ReactNode } from 'react';
import type { IngredientId } from '@fgn/shared';

/**
 * The picture of each ingredient, drawn in code (no image files, no emojis): a small flat illustration on a 64 by 64 board. Used by the recipe card, the hand and the leaderboard.
 * `dim` draws it faded (an ingredient a player does not have yet).
 */
const ART: Record<IngredientId, ReactNode> = {
  flour: <><path d="M16 20 L48 20 L52 54 Q32 60 12 54 Z" fill="#f4e6c8" stroke="#b89a62" strokeWidth="2" /><path d="M16 20 Q32 10 48 20 L44 26 Q32 20 20 26 Z" fill="#e7d3a6" stroke="#b89a62" strokeWidth="2" /><circle cx="32" cy="40" r="7" fill="#e86a5e" /><circle cx="22" cy="12" r="2" fill="#fff" /><circle cx="42" cy="9" r="1.6" fill="#fff" /><circle cx="33" cy="6" r="1.4" fill="#fff" /></>,
  egg: <><ellipse cx="32" cy="35" rx="15" ry="19" fill="#fbf3e2" stroke="#d9c7a0" strokeWidth="2" /><ellipse cx="26" cy="27" rx="4" ry="7" fill="#fff" opacity="0.8" /></>,
  butter: <><path d="M10 30 L42 30 L54 22 L22 22 Z" fill="#fff0a6" stroke="#d4b13a" strokeWidth="2" /><rect x="10" y="30" width="32" height="20" fill="#ffe27a" stroke="#d4b13a" strokeWidth="2" /><path d="M42 30 L54 22 L54 42 L42 50 Z" fill="#f3cf55" stroke="#d4b13a" strokeWidth="2" /><path d="M10 38 L42 38" stroke="#d4b13a" strokeWidth="1.5" /></>,
  sugar: <><rect x="10" y="30" width="22" height="22" rx="2" fill="#fff" stroke="#aab7c7" strokeWidth="2" /><rect x="30" y="20" width="22" height="22" rx="2" fill="#f7fbff" stroke="#aab7c7" strokeWidth="2" /><circle cx="20" cy="42" r="1.5" fill="#cbd5e1" /><circle cx="40" cy="30" r="1.5" fill="#cbd5e1" /><circle cx="46" cy="52" r="1.6" fill="#cbd5e1" /></>,
  milk: <><path d="M18 20 L32 8 L46 20 Z" fill="#6b9bd6" stroke="#4d78b0" strokeWidth="2" /><rect x="18" y="20" width="28" height="36" fill="#fff" stroke="#6b9bd6" strokeWidth="2" /><ellipse cx="32" cy="38" rx="9" ry="7" fill="#9cc2ee" /></>,
  tomato: <><circle cx="32" cy="36" r="19" fill="#e04a3a" stroke="#a8281c" strokeWidth="2" /><path d="M32 16 L36 24 L44 20 L38 28 L32 26 L26 28 L20 20 L28 24 Z" fill="#4c9a3f" stroke="#2f6f27" strokeWidth="1.5" /><ellipse cx="25" cy="32" rx="3" ry="5" fill="#fff" opacity="0.35" /></>,
  cheese: <><path d="M8 46 L56 46 L56 28 L8 16 Z" fill="#ffd54a" stroke="#cf9f1c" strokeWidth="2" /><path d="M8 46 L56 46 L56 52 L8 52 Z" fill="#f2b92a" stroke="#cf9f1c" strokeWidth="2" /><circle cx="22" cy="34" r="4" fill="#f2b92a" /><circle cx="38" cy="38" r="3" fill="#f2b92a" /><circle cx="46" cy="32" r="2.5" fill="#f2b92a" /></>,
  basil: <><path d="M32 56 L32 30" stroke="#3f7d32" strokeWidth="3" /><path d="M32 34 C12 30 10 10 28 12 C34 20 34 28 32 34 Z" fill="#58b34a" stroke="#2f6f27" strokeWidth="2" /><path d="M32 30 C52 26 54 8 36 10 C30 18 30 24 32 30 Z" fill="#6ac75b" stroke="#2f6f27" strokeWidth="2" /></>,
  onion: <><path d="M32 8 L36 18 L28 18 Z" fill="#9fc46a" stroke="#6b8f3a" strokeWidth="1.5" /><path d="M32 16 C54 26 54 54 32 56 C10 54 10 26 32 16 Z" fill="#e9c6ee" stroke="#a66fb3" strokeWidth="2" /><path d="M32 18 C24 30 24 44 32 55 M32 18 C40 30 40 44 32 55" fill="none" stroke="#a66fb3" strokeWidth="1.5" /></>,
  garlic: <><path d="M32 8 L35 18 L29 18 Z" fill="#e8dfc4" stroke="#b9ab84" strokeWidth="1.5" /><path d="M32 16 C52 24 54 52 32 56 C10 52 12 24 32 16 Z" fill="#f7f1e1" stroke="#b9ab84" strokeWidth="2" /><path d="M32 18 C26 30 26 44 32 55 M32 18 C38 30 38 44 32 55 M32 18 C20 28 20 42 24 52 M32 18 C44 28 44 42 40 52" fill="none" stroke="#b9ab84" strokeWidth="1.4" /></>,
  potato: <><ellipse cx="32" cy="36" rx="22" ry="16" transform="rotate(-18 32 36)" fill="#c39257" stroke="#8d6434" strokeWidth="2" /><circle cx="24" cy="34" r="1.8" fill="#8d6434" /><circle cx="36" cy="40" r="1.8" fill="#8d6434" /><circle cx="42" cy="30" r="1.6" fill="#8d6434" /></>,
  carrot: <><path d="M18 24 L44 20 L14 58 Z" transform="rotate(8 30 40)" fill="#f08a2c" stroke="#b85f10" strokeWidth="2" /><path d="M40 20 C40 8 48 6 50 10 C46 12 46 16 44 20 Z M44 22 C54 14 60 18 58 22 C54 22 50 22 44 22 Z" fill="#58b34a" stroke="#2f6f27" strokeWidth="1.5" /></>,
  chicken: <><ellipse cx="26" cy="28" rx="16" ry="14" transform="rotate(-30 26 28)" fill="#c9783a" stroke="#8d4b1d" strokeWidth="2" /><path d="M34 38 L50 52" stroke="#f3ead6" strokeWidth="5" strokeLinecap="round" /><circle cx="50" cy="54" r="4" fill="#f3ead6" stroke="#cbbd9a" strokeWidth="1.5" /><circle cx="54" cy="48" r="4" fill="#f3ead6" stroke="#cbbd9a" strokeWidth="1.5" /></>,
  rice: <><path d="M8 34 L56 34 C56 52 44 58 32 58 C20 58 8 52 8 34 Z" fill="#d7e1ee" stroke="#8da4c0" strokeWidth="2" /><path d="M12 34 C14 18 50 18 52 34 Z" fill="#fff" stroke="#cbd5e1" strokeWidth="2" /><circle cx="26" cy="28" r="1.4" fill="#cbd5e1" /><circle cx="36" cy="25" r="1.4" fill="#cbd5e1" /><circle cx="42" cy="30" r="1.4" fill="#cbd5e1" /></>,
  chili: <><path d="M16 22 C44 18 54 40 40 56 C38 46 28 36 16 30 Z" fill="#d8352a" stroke="#8f1d14" strokeWidth="2" /><path d="M16 22 C12 18 12 12 16 10 C18 14 20 16 22 20 Z" fill="#4c9a3f" stroke="#2f6f27" strokeWidth="1.5" /></>,
  lemon: <><ellipse cx="32" cy="34" rx="22" ry="15" transform="rotate(-20 32 34)" fill="#ffe14a" stroke="#d1a914" strokeWidth="2" /><circle cx="12" cy="42" r="3" fill="#ffe14a" stroke="#d1a914" strokeWidth="1.5" /><circle cx="52" cy="26" r="3" fill="#ffe14a" stroke="#d1a914" strokeWidth="1.5" /><path d="M44 14 C52 8 58 12 56 18 C50 18 46 18 44 14 Z" fill="#58b34a" stroke="#2f6f27" strokeWidth="1.5" /></>,
};

/** Every picture is drawn as a "sticker": a white border round it, a soft shadow, and a small tilt. (The border is a filter, so it follows the shape of each ingredient.) */
export function IngredientIcon({ id, size = 48, dim = false }: { id: IngredientId; size?: number; dim?: boolean }) {
  const key = `sticker${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg className="ingredient-icon" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" style={dim ? { filter: 'grayscale(1)', opacity: 0.35 } : undefined}>
      <defs>
        <filter id={key} x="-25%" y="-25%" width="150%" height="150%">
          <feMorphology in="SourceAlpha" operator="dilate" radius="2.4" result="d" />
          <feFlood floodColor="#ffffff" />
          <feComposite in2="d" operator="in" result="w" />
          <feGaussianBlur in="d" stdDeviation="1.4" result="b" />
          <feOffset in="b" dx="1" dy="2" result="o" />
          <feFlood floodColor="#000000" floodOpacity="0.35" />
          <feComposite in2="o" operator="in" result="sh" />
          <feMerge><feMergeNode in="sh" /><feMergeNode in="w" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <g filter={`url(#${key})`} transform="rotate(-7 32 32) translate(4 4) scale(0.875)">{ART[id]}</g>
    </svg>
  );
}
