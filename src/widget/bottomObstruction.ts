/**
 * Keep the launcher and the open chat clear of a host page's bottom-anchored overlay.
 *
 * Dealer CMS cookie notices (Apollo's `.cookie-disclaimer`, for one) are fixed to the bottom of
 * the viewport at z-index 2147483647, above anything the widget can stack over. Out-ranking them
 * would hide a notice the site is required to show, so instead the widget measures the overlay
 * and lifts itself above it. When the notice is dismissed the offset drops back to zero.
 *
 * The geometry rules are pure (and unit tested); `watchBottomObstruction` is the thin DOM glue.
 */

/** One fixed- or sticky-positioned host element found at the bottom edge of the viewport. */
export interface BottomLayer {
  top: number;
  bottom: number;
  height: number;
}

/** Gap kept between the overlay and the launcher. */
export const OBSTRUCTION_GAP_PX = 12;
/** An overlay taller than this share of the viewport is a modal, not a bar: never chase it. */
export const MAX_OBSTRUCTION_SHARE = 0.45;

/**
 * Pixels the widget must sit above the viewport bottom to clear the given layers, or 0.
 * Layers that do not touch the bottom edge, that are not visible, or that cover most of the
 * screen (a modal or a full-page takeover) are ignored.
 */
export function obstructionOffset(layers: readonly BottomLayer[], viewportHeight: number): number {
  if (!(viewportHeight > 0)) return 0;
  let tallest = 0;
  for (const layer of layers) {
    if (!(layer.height > 0)) continue;
    // Must reach the bottom edge (allow sub-pixel rounding and safe-area slack).
    if (layer.bottom < viewportHeight - 4) continue;
    const covered = viewportHeight - Math.max(0, layer.top);
    if (covered <= 0) continue;
    if (covered > viewportHeight * MAX_OBSTRUCTION_SHARE) continue;
    tallest = Math.max(tallest, covered);
  }
  return tallest > 0 ? Math.ceil(tallest + OBSTRUCTION_GAP_PX) : 0;
}

function fixedAncestor(el: Element | null, stopAt: Element, styleOf: (e: Element) => CSSStyleDeclaration): Element | null {
  let node: Element | null = el;
  while (node && node !== document.documentElement && node !== document.body) {
    if (node === stopAt) return null;
    const pos = styleOf(node).position;
    if (pos === 'fixed' || pos === 'sticky') return node;
    node = node.parentElement;
  }
  return null;
}

/**
 * Fixed/sticky host-page elements stacked against the viewport's bottom edge. Samples a few points
 * just above the bottom; when a bar is found, samples again just above that bar, so a promo or
 * call bar sitting on top of a cookie notice is counted as one combined obstruction.
 */
export function measureBottomLayers(host: Element): BottomLayer[] {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const xs = [w - 40, w - 120, Math.round(w / 2), 40].filter((x) => x > 0 && x < w);
  const styles = new Map<Element, CSSStyleDeclaration>();
  const styleOf = (e: Element) => {
    let st = styles.get(e);
    if (!st) styles.set(e, (st = getComputedStyle(e)));
    return st;
  };
  const seen = new Set<Element>();
  const layers: BottomLayer[] = [];
  let edge = h; // top of the stack found so far
  for (let pass = 0; pass < 3; pass++) {
    const y = edge - 2;
    if (y < h * (1 - MAX_OBSTRUCTION_SHARE)) break;
    let nextEdge = edge;
    for (const x of xs) {
      for (const el of document.elementsFromPoint(x, y)) {
        if (el === host || host.contains(el)) continue;
        const layer = fixedAncestor(el, host, styleOf);
        if (!layer || seen.has(layer)) continue;
        seen.add(layer);
        const style = styleOf(layer);
        if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) continue;
        const r = layer.getBoundingClientRect();
        // Only bars that reach down to the current stack edge belong to the stack.
        if (r.bottom < edge - 4 || r.height <= 0) continue;
        // Report a stacked bar as if it reached the viewport bottom: it is part of one obstruction.
        layers.push({ top: r.top, bottom: Math.max(r.bottom, h), height: Math.max(r.bottom, h) - r.top });
        nextEdge = Math.min(nextEdge, r.top);
      }
    }
    if (nextEdge >= edge) break;
    edge = nextEdge;
  }
  return layers;
}

/**
 * Track the offset and write it to `--amqur-obstruction-bottom` on `target` (a px length, or
 * removed when nothing is in the way). Returns a cleanup function.
 */
export function watchBottomObstruction(target: HTMLElement): () => void {
  const root = target.getRootNode();
  const host = root instanceof ShadowRoot ? root.host : target;
  let frame = 0;
  let last = -1;

  const apply = () => {
    frame = 0;
    let offset = 0;
    try {
      offset = obstructionOffset(measureBottomLayers(host), window.innerHeight);
    } catch {
      offset = 0;
    }
    if (offset === last) return;
    last = offset;
    if (offset > 0) target.style.setProperty('--amqur-obstruction-bottom', `${offset}px`);
    else target.style.removeProperty('--amqur-obstruction-bottom');
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(apply);
  };

  schedule();
  window.addEventListener('resize', schedule, { passive: true });
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
  // Consent banners often arrive late from a tag manager: re-check for the first 20 seconds.
  let checks = 0;
  const timer = window.setInterval(() => {
    schedule();
    if (++checks >= 10) window.clearInterval(timer);
  }, 2000);

  return () => {
    window.removeEventListener('resize', schedule);
    observer.disconnect();
    window.clearInterval(timer);
    if (frame) cancelAnimationFrame(frame);
    target.style.removeProperty('--amqur-obstruction-bottom');
  };
}
