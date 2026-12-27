/** A bubble whose words wrap is as wide as its widest line, not as wide as it may get: `--hug`, in its
 *  own ems, so the same bubble keeps its shape at any text size. */
export function hug(el: HTMLElement) {
  const fit = () => {
    el.style.removeProperty("--hug");
    const range = document.createRange();
    range.selectNode(el.lastChild!);
    const lines = [...range.getClientRects()].map((r) => r.width);
    const css = getComputedStyle(el);
    // It may be on its way up, drawn smaller than it is.
    const drawn = el.getBoundingClientRect().width / el.offsetWidth;
    const wide = Math.max(...lines) / drawn + parseFloat(css.paddingLeft) + parseFloat(css.paddingRight);
    el.style.setProperty("--hug", `${wide / parseFloat(css.fontSize) + 0.03}em`);
  };
  let width = 0;
  const again = () => innerWidth !== width && ((width = innerWidth), fit());
  again();
  if (document.fonts.status !== "loaded") void document.fonts.ready.then(fit);
  addEventListener("resize", again);
  return () => removeEventListener("resize", again);
}
