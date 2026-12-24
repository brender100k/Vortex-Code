export interface VortexCursorDef {
  id: string;
  name: string;
  styleNote: string;
  hotspotX: number;
  hotspotY: number;
  svg: string;
}

const makeArrow = (fill: string, stroke: string, accent?: string) => `
<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <path d="M5 3L5 25L10.8 19.6L15 28L18.2 26.4L14 18.2L22 18.2Z" fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>
  ${accent ? `<circle cx="9.5" cy="11.5" r="2.2" fill="${accent}"/>` : ''}
</svg>`.trim();

const makeBlade = (fill: string, stroke: string, glow: string) => `
<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <path d="M4 3L25 14.5L14.5 16.5L11.5 27Z" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M7.5 6.8L18.5 13L13 14.3Z" fill="${glow}" opacity="0.85"/>
</svg>`.trim();

const makeCross = (color: string, inner: string) => `
<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <circle cx="16" cy="16" r="9" fill="none" stroke="${color}" stroke-width="2"/>
  <line x1="16" y1="3" x2="16" y2="10" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
  <line x1="16" y1="22" x2="16" y2="29" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
  <line x1="3" y1="16" x2="10" y2="16" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
  <line x1="22" y1="16" x2="29" y2="16" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
  <circle cx="16" cy="16" r="2.5" fill="${inner}"/>
</svg>`.trim();

export const VORTEX_CURSORS: VortexCursorDef[] = [
  { id: 'default', name: 'Padrão do Sistema', styleNote: 'Cursor original', hotspotX: 4, hotspotY: 3, svg: '' },
  { id: 'vortex_crimson', name: 'Vortex Carmesim', styleNote: 'Grafite + núcleo vermelho', hotspotX: 5, hotspotY: 3, svg: makeArrow('#16171A', '#F2F3F5', '#E53935') },
  { id: 'obsidian_edge', name: 'Obsidian Edge', styleNote: 'Lâmina escura minimal', hotspotX: 4, hotspotY: 3, svg: makeBlade('#111215', '#E4E7EC', '#EF4444') },
  { id: 'ghost_white', name: 'Ghost White', styleNote: 'Branco puro contrastado', hotspotX: 5, hotspotY: 3, svg: makeArrow('#FFFFFF', '#0F1012') },
  { id: 'cyber_blade', name: 'Cyber Blade', styleNote: 'Azul elétrico geométrico', hotspotX: 4, hotspotY: 3, svg: makeBlade('#0E1726', '#38BDF8', '#7DD3FC') },
  { id: 'emerald_pulse', name: 'Esmeralda Live', styleNote: 'Verde nítido com borda escura', hotspotX: 5, hotspotY: 3, svg: makeArrow('#22C55E', '#052E16') },
  { id: 'gold_minimal', name: 'Ouro Minimal', styleNote: 'Dourado metálico refinado', hotspotX: 5, hotspotY: 3, svg: makeArrow('#F59E0B', '#1C1917', '#FEF3C7') },
  { id: 'sapphire_pro', name: 'Safira Pro', styleNote: 'Azul profundo acetinado', hotspotX: 5, hotspotY: 3, svg: makeArrow('#2563EB', '#EFF6FF') },
  { id: 'katana_silver', name: 'Katana Prata', styleNote: 'Corte angular prateado', hotspotX: 4, hotspotY: 3, svg: makeBlade('#E2E8F0', '#0F172A', '#FFFFFF') },
  { id: 'crimson_blade', name: 'Lâmina Rubra', styleNote: 'Vermelho intenso esportivo', hotspotX: 4, hotspotY: 3, svg: makeBlade('#DC2626', '#FFF1F2', '#FCA5A5') },
  { id: 'violet_spark', name: 'Violeta Neon', styleNote: 'Roxo elétrico moderno', hotspotX: 5, hotspotY: 3, svg: makeArrow('#7C3AED', '#F5F3FF', '#C4B5FD') },
  { id: 'graphite_precision', name: 'Grafite Precisão', styleNote: 'Mira tática cinza e branca', hotspotX: 16, hotspotY: 16, svg: makeCross('#E4E7EC', '#E53935') },
  { id: 'crimson_cross', name: 'Mira Carmesim', styleNote: 'Retículo vermelho de precisão', hotspotX: 16, hotspotY: 16, svg: makeCross('#EF4444', '#FFFFFF') },
  { id: 'emerald_reticle', name: 'Retículo Verde', styleNote: 'Mira esmeralda de alto contraste', hotspotX: 16, hotspotY: 16, svg: makeCross('#22C55E', '#052E16') },
  {
    id: 'plasma_ring',
    name: 'Anel Plasma',
    styleNote: 'Anel circular futurista',
    hotspotX: 16,
    hotspotY: 16,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><circle cx="16" cy="16" r="10" fill="rgba(229,57,53,0.16)" stroke="#E53935" stroke-width="2.2"/><circle cx="16" cy="16" r="3" fill="#FFFFFF"/></svg>`,
  },
  {
    id: 'ruby_dot',
    name: 'Ponto Rubi',
    styleNote: 'Minimalismo extremo em ponto',
    hotspotX: 16,
    hotspotY: 16,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><circle cx="16" cy="16" r="7" fill="#E53935" stroke="#F2F3F5" stroke-width="2"/></svg>`,
  },
];

export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
}

const STYLE_TAG_ID = 'vortex-custom-cursor-style';

export function applyAppCursor(cursorId: string | undefined) {
  const existing = document.getElementById(STYLE_TAG_ID);
  const found = VORTEX_CURSORS.find((c) => c.id === cursorId);
  if (!found || !found.svg) {
    existing?.remove();
    return;
  }

  const url = svgToDataUrl(found.svg);
  const css = `
    html, body, body * {
      cursor: url("${url}") ${found.hotspotX} ${found.hotspotY}, auto !important;
    }
    input[type="text"], input[type="email"], input[type="password"], textarea {
      cursor: text !important;
    }
  `;

  if (existing) {
    existing.textContent = css;
  } else {
    const style = document.createElement('style');
    style.id = STYLE_TAG_ID;
    style.textContent = css;
    document.head.appendChild(style);
  }
}

/**
 * Generates a real Windows `.cur` file (PNG-encoded CUR container, supported since Windows Vista+)
 * so Electron can apply the selected custom cursor permanently in Windows.
 */
export async function buildWindowsCurBase64(cursorId: string): Promise<string | null> {
  const found = VORTEX_CURSORS.find((c) => c.id === cursorId);
  if (!found || !found.svg) return null;

  const img = new Image();
  const dataUrl = svgToDataUrl(found.svg);

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Falha ao renderizar cursor.'));
    img.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, 32, 32);

  const pngBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!pngBlob) return null;

  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
  const headerSize = 6 + 16;
  const out = new Uint8Array(headerSize + pngBytes.length);
  const view = new DataView(out.buffer);

  // ICONDIR header (CUR type = 2)
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 2, true); // type: cursor
  view.setUint16(4, 1, true); // count: 1 image

  // ICONDIRENTRY
  out[6] = 32; // width
  out[7] = 32; // height
  out[8] = 0; // color count
  out[9] = 0; // reserved
  view.setUint16(10, found.hotspotX, true); // hotspot X
  view.setUint16(12, found.hotspotY, true); // hotspot Y
  view.setUint32(14, pngBytes.length, true); // image size
  view.setUint32(18, headerSize, true); // offset

  out.set(pngBytes, headerSize);

  let binary = '';
  for (let i = 0; i < out.length; i++) {
    binary += String.fromCharCode(out[i]);
  }
  return btoa(binary);
}
