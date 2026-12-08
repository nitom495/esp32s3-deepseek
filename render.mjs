import { Resvg } from '@resvg/resvg-js';

export const MAX_FORMULA_BYTES = 3072;
const MAX_WIDTH = 148;
const MAX_HEIGHT = 206;
const FONT_SIZE = 14;
const CACHE_LIMIT = 128;
const cache = new Map();

globalThis.MathJax = {
  loader: {
    paths: { mathjax: '@mathjax/src/bundle' },
    load: ['adaptors/liteDOM', 'input/tex-base', 'output/svg', '[tex]/ams', '[tex]/newcommand',
      '[tex]/mathtools', '[tex]/boldsymbol', '[tex]/cancel', '[tex]/textmacros'],
    require: (file) => import(file),
  },
  tex: {
    packages: ['base', 'ams', 'newcommand', 'mathtools', 'boldsymbol', 'cancel', 'textmacros'],
    maxBuffer: 6144,
    maxMacros: 300,
    formatError: (_jax, error) => { throw error; },
  },
  output: {
    font: 'mathjax-newcm',
    displayOverflow: 'linebreak',
    linebreaks: { inline: false, width: '100%' },
  },
  svg: { fontCache: 'local' },
};

await import('@mathjax/src/bundle/startup.js');
await MathJax.startup.promise;

export async function renderFormula(latex) {
  const cached = cache.get(latex);
  if (cached) {
    cache.delete(latex);
    cache.set(latex, cached);
    return cached;
  }

  const node = await MathJax.tex2svgPromise(latex, {
    display: true,
    em: FONT_SIZE,
    ex: FONT_SIZE / 2,
    containerWidth: MAX_WIDTH,
  });
  const adaptor = MathJax.startup.adaptor;
  const [svg] = adaptor.tags(node, 'svg');
  if (!svg) throw new Error('MathJax returned no image.');

  const [, , unitsWide, unitsHigh] = adaptor.getAttribute(svg, 'viewBox').split(/\s+/).map(Number);
  if (!(unitsWide > 0 && unitsHigh > 0) || !Number.isFinite(unitsWide + unitsHigh)) {
    throw new Error('Formula has invalid dimensions.');
  }
  const scale = Math.min(FONT_SIZE / 1000, MAX_WIDTH / unitsWide, MAX_HEIGHT / unitsHigh);
  const width = Math.min(MAX_WIDTH, Math.max(1, Math.ceil(unitsWide * scale)));
  const height = Math.min(MAX_HEIGHT, Math.max(1, Math.ceil(unitsHigh * scale)));
  adaptor.setAttribute(svg, 'xmlns', 'http://www.w3.org/2000/svg');
  adaptor.setAttribute(svg, 'width', String(width));
  adaptor.setAttribute(svg, 'height', String(height));
  const image = new Resvg(adaptor.serializeXML(svg), {
    font: { loadSystemFonts: true, defaultFontFamily: 'Noto Sans CJK SC' },
  }).render();

  const rowBytes = Math.ceil(width / 8);
  const packet = Buffer.alloc(8 + rowBytes * height);
  packet.write('FM01', 0, 'ascii');
  packet.writeUInt16LE(width, 4);
  packet.writeUInt16LE(height, 6);
  const rgba = image.pixels;
  let hasInk = false;
  for (let y = 0; y < height; ++y) {
    for (let x = 0; x < width; ++x) {
      if (rgba[4 * (y * width + x) + 3] >= 80) {
        packet[8 + y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
        hasInk = true;
      }
    }
  }
  if (!hasInk) throw new Error('Formula produced no visible ink.');
  if (cache.size === CACHE_LIMIT) cache.delete(cache.keys().next().value);
  cache.set(latex, packet);
  return packet;
}
