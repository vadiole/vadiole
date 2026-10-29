/**
 * Adds a squircle, a rectangle with smoothed corners, to a canvas or a Path2D.
 * Works like `roundRect`, plus `smoothing`. Pass `smoothing` 0 to get exactly what `roundRect` draws.
 *
 * ```js
 * ctx.beginPath();
 * squircle(ctx, 10, 10, 200, 120, 24);
 * ctx.fill();
 * ```
 *
 * @param {CanvasRenderingContext2D | Path2D} path
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @param {number | DOMPointInit | (number | DOMPointInit)[]} [radii] 1–4 radii in the same order as `roundRect`. Corners are circular, so `{x, y}` uses `x`.
 * @param {number} [smoothing] Figma's corner smoothing, from 0 to 1. 0 is a plain rounded rectangle, 0.6 is close to iOS.
 * Smoothing needs room along the edges, so it's reduced on crowded corners and a pill stays a pill.
 */
export function squircle(path, x, y, width, height, radii = 0, smoothing = 0.6) {
    if (!(smoothing >= 0 && smoothing <= 1)) throw new RangeError("smoothing must be from 0 to 1");
    let [topLeft, topRight, bottomRight, bottomLeft] = expand(radii);
    if (![x, y, width, height].every(Number.isFinite) || width === 0 || height === 0) return;
    if (width < 0) [x, width, topLeft, topRight, bottomRight, bottomLeft] = [x + width, -width, topRight, topLeft, bottomLeft, bottomRight];
    if (height < 0) [y, height, topLeft, topRight, bottomRight, bottomLeft] = [y + height, -height, bottomLeft, bottomRight, topRight, topLeft];
    const scale = Math.min(1, fit(width, topLeft + topRight), fit(height, topRight + bottomRight), fit(width, bottomRight + bottomLeft), fit(height, bottomLeft + topLeft));
    const [r0, r1, r2, r3] = [topLeft * scale, topRight * scale, bottomRight * scale, bottomLeft * scale];
    corner(path, 0, x, y, r0, Math.min(share(height, r0, r3), share(width, r0, r1)), smoothing);
    corner(path, 1, x + width, y, r1, Math.min(share(width, r1, r0), share(height, r1, r2)), smoothing);
    corner(path, 2, x + width, y + height, r2, Math.min(share(height, r2, r1), share(width, r2, r3)), smoothing);
    corner(path, 3, x, y + height, r3, Math.min(share(width, r3, r2), share(height, r3, r0)), smoothing);
    path.closePath();
}

/**
 * Returns squircle path data for SVG or CSS `clip-path: path()`.
 *
 * ```js
 * pathElement.setAttribute("d", squirclePath(200, 120, 24));
 * ```
 *
 * @param {number} width
 * @param {number} height
 * @param {number | DOMPointInit | (number | DOMPointInit)[]} [radii]
 * @param {number} [smoothing]
 * @returns {string}
 */
export function squirclePath(width, height, radii = 0, smoothing = 0.6) {
    const svg = new SvgPath();
    squircle(svg, 0, 0, width, height, radii, smoothing);
    return svg.d;
}

/**
 * Clips an element to a squircle and keeps the clip in sync with its size.
 * Without `radii`, it reads the element's `border-radius`, so without JavaScript the element keeps its plain rounded corners.
 * Call it again to apply new options or a changed `border-radius`.
 *
 * The clip also cuts off `box-shadow`, `outline`, and the outer edge of a `border` near the corners.
 * Put those on a wrapper element, or draw the shape with `squirclePath` in an SVG.
 *
 * ```js
 * document.querySelectorAll(".card").forEach(card => squircleClip(card));
 * ```
 *
 * @param {Element} element
 * @param {{ radii?: number | DOMPointInit | (number | DOMPointInit)[], smoothing?: number }} [options]
 * @returns {() => void} removes the clip and restores the previous inline `clip-path`
 */
export function squircleClip(element, { radii, smoothing = 0.6 } = {}) {
    if (!(smoothing >= 0 && smoothing <= 1)) throw new RangeError("smoothing must be from 0 to 1");
    if (radii != null) expand(radii);
    if (typeof ResizeObserver === "undefined") return () => {};
    observer ??= new ResizeObserver(entries => {
        const resized = [];
        for (const { target, borderBoxSize: [size] } of entries) {
            const clip = clips.get(target);
            if (!clip) continue;
            clip.width = size.inlineSize;
            clip.height = size.blockSize;
            resized.push([target, clip, clipRadii(target, clip)]);
        }
        for (const [target, clip, radii] of resized) applyClip(target, clip, radii);
    });
    const clip = clips.get(element);
    if (clip) applyClip(element, Object.assign(clip, { radii, smoothing }));
    else {
        clips.set(element, { radii, smoothing, width: 0, height: 0, previous: element.style.clipPath });
        observer.observe(element);
    }
    return () => {
        const clip = clips.get(element);
        if (!clip) return;
        clips.delete(element);
        observer.unobserve(element);
        element.style.clipPath = clip.previous;
    };
}

const clips = new WeakMap();
let observer;

function applyClip(element, clip, radii = clipRadii(element, clip)) {
    if (clip.width > 0 && clip.height > 0) element.style.clipPath = `path("${squirclePath(clip.width, clip.height, radii, clip.smoothing)}")`;
}

function clipRadii(element, { width, height, radii }) {
    if (radii != null) return radii;
    const style = getComputedStyle(element);
    return [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius]
        .map(value => (value.split(" ")[0].endsWith("%") ? parseFloat(value) * Math.min(width, height) / 100 : parseFloat(value)) || 0);
}

const INWARD = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function corner(path, index, cornerX, cornerY, radius, budget, smoothing) {
    const r = Math.min(radius, budget);
    if (r <= 0) return index ? path.lineTo(cornerX, cornerY) : path.moveTo(cornerX, cornerY);
    const [ix, iy] = INWARD[index];
    const s = Math.min(smoothing, budget / r - 1);
    const p = (1 + s) * r;
    const angle = Math.PI / 4 * s;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tangent = r * sin / (1 + cos);
    const c = tangent * cos;
    const d = tangent * sin;
    const b = (p - r * (cos - sin) - c - d) / 3;
    const a = 2 * b;
    const startX = cornerX - p * ix;
    const startY = cornerY - p * iy;
    const endX = cornerX - p * iy;
    const endY = cornerY + p * ix;
    index ? path.lineTo(startX, startY) : path.moveTo(startX, startY);
    if (s > 0) path.bezierCurveTo(startX + a * ix, startY + a * iy, startX + (a + b) * ix, startY + (a + b) * iy, startX + (a + b + c) * ix - d * iy, startY + (a + b + c) * iy + d * ix);
    if (s < 1) {
        const start = Math.PI * (1 + index / 2) + angle;
        path.arc(cornerX - r * ix - r * iy, cornerY - r * iy + r * ix, r, start, start + Math.PI / 2 - 2 * angle);
    }
    if (s > 0) path.bezierCurveTo(endX + (a + b) * iy, endY - (a + b) * ix, endX + a * iy, endY - a * ix, endX, endY);
}

function expand(radii) {
    const list = Array.isArray(radii) ? radii : [radii];
    const a = radiusAt(list, 0), b = radiusAt(list, 1) ?? a, c = radiusAt(list, 2) ?? a, d = radiusAt(list, 3) ?? b;
    if (list.length < 1 || list.length > 4) throw new RangeError("radii must have 1 to 4 values");
    if (invalid(a) || invalid(b) || invalid(c) || invalid(d)) throw new RangeError("radii must be non-negative numbers");
    return [a, b, c, d];
}

function radiusAt(list, index) {
    if (!(index in list)) return undefined;
    const r = list[index];
    return Number(typeof r === "object" && r !== null ? r.x ?? 0 : r);
}

function invalid(r) {
    return r < 0 || Number.isNaN(r);
}

function fit(side, sum) {
    return sum > 0 ? side / sum : 1;
}

function share(side, radius, other) {
    return radius > 0 ? side * radius / (radius + other) : 0;
}

class SvgPath {
    d = "";
    moveTo(x, y) {
        this.d += `M${n(x)} ${n(y)}`;
    }
    lineTo(x, y) {
        this.d += `L${n(x)} ${n(y)}`;
    }
    bezierCurveTo(x1, y1, x2, y2, x, y) {
        this.d += `C${n(x1)} ${n(y1)} ${n(x2)} ${n(y2)} ${n(x)} ${n(y)}`;
    }
    arc(cx, cy, r, start, end) {
        this.d += `A${n(r)} ${n(r)} 0 0 1 ${n(cx + r * Math.cos(end))} ${n(cy + r * Math.sin(end))}`;
    }
    closePath() {
        this.d += "Z";
    }
}

function n(v) {
    return Math.round(v * 1000) / 1000 || 0;
}
