import { squircle, squircleClip, squirclePath } from "./squircle.js";
import "./squircle-comparison.js";
import "./squircle-render.js";
import "./squircle-sizes.js";

const W = 320;
const SIZE = 1000;
const ASPECT = 1.6;

const config = { rMax: 200, zoom: 0.5, follow: "live", ax: 0.83, ay: 0.27, width: 300 };

function record(r, s) {
    const segs = [];
    let p, start;
    const rec = {
        moveTo(x, y) { p = start = [x, y]; },
        lineTo(x, y) { segs.push({ t: "L", a: p, b: [x, y] }); p = [x, y]; },
        bezierCurveTo(x1, y1, x2, y2, x, y) { segs.push({ t: "C", p: [p, [x1, y1], [x2, y2], [x, y]] }); p = [x, y]; },
        arc(cx, cy, rr, a0, a1) { segs.push({ t: "A", cx, cy, r: rr, a0, a1 }); p = [cx + rr * Math.cos(a1), cy + rr * Math.sin(a1)]; },
        closePath() { segs.push({ t: "L", a: p, b: start }); },
    };
    squircle(rec, W - SIZE, 0, SIZE, SIZE, r, s);
    return segs;
}

function sampleSegment(g, push) {
    if (g.t === "L") {
        const [ax, ay] = g.a, [bx, by] = g.b;
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.5));
        for (let i = 0; i <= n; i++) push(ax + (bx - ax) * i / n, ay + (by - ay) * i / n, bx - ax, by - ay, 0);
    } else if (g.t === "A") {
        const n = Math.max(2, Math.ceil(g.r * (g.a1 - g.a0) / 0.25));
        for (let i = 0; i <= n; i++) {
            const a = g.a0 + (g.a1 - g.a0) * i / n;
            push(g.cx + g.r * Math.cos(a), g.cy + g.r * Math.sin(a), -Math.sin(a), Math.cos(a), 1 / g.r);
        }
    } else {
        const [p0, p1, p2, p3] = g.p;
        for (let i = 0; i <= 160; i++) {
            const t = i / 160, u = 1 - t;
            const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
            const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
            const dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
            const dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
            const ddx = 6 * u * (p2[0] - 2 * p1[0] + p0[0]) + 6 * t * (p3[0] - 2 * p2[0] + p1[0]);
            const ddy = 6 * u * (p2[1] - 2 * p1[1] + p0[1]) + 6 * t * (p3[1] - 2 * p2[1] + p1[1]);
            const l = Math.hypot(dx, dy);
            push(x, y, dx, dy, l > 1e-9 ? Math.abs(dx * ddy - dy * ddx) / l ** 3 : 0);
        }
    }
}

function outline(r, s, left, bottom) {
    const pts = [];
    record(r, s).forEach((g, seg) => {
        sampleSegment(g, (x, y, tx, ty, k) => {
            const l = Math.hypot(tx, ty);
            if (l > 1e-9 && x > left && y < bottom) pts.push({ x, y, nx: ty / l, ny: -tx / l, k, seg });
        });
    });
    let d = 0;
    for (let i = 0; i < pts.length; i++) {
        if (i) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        pts[i].d = d;
    }
    return pts;
}

function spaced(pts, step) {
    const res = [];
    let j = 0;
    for (let d = step / 2; d < pts.at(-1).d; d += step) {
        while (j < pts.length - 2 && pts[j + 1].d < d) j++;
        const a = pts[j], b = pts[j + 1];
        if (a.seg !== b.seg) continue;
        const f = b.d > a.d ? (d - a.d) / (b.d - a.d) : 0;
        res.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, nx: a.nx + (b.nx - a.nx) * f, ny: a.ny + (b.ny - a.ny) * f, k: a.k + (b.k - a.k) * f, d });
    }
    return res;
}

const n = v => Math.round(v * 100) / 100;

const SCALE = 26;

const state = { r: 60, s: 0.6 };

const figure = document.querySelector(".figure");
const svg = figure.querySelector("svg.corner");
const slider = figure.querySelector("#smoothing");
const output = figure.querySelector("output");
const edgePosition = figure.querySelector("#edge-position");
const edgeOutput = figure.querySelector('output[for="edge-position"]');

let vw = config.width;
const len = p => p.k * state.r * SCALE * vw / config.width;
const tip = p => [p.x + p.nx * len(p), p.y + p.ny * len(p)];
const line = pts => pts.length ? "M" + pts.map(p => `${n(p[0])} ${n(p[1])}`).join("L") : "";
const percent = v => `${Math.round(v * 100)}%`;

const svgNS = "http://www.w3.org/2000/svg";
function node(parent, tag, attrs = {}) {
    const e = document.createElementNS(svgNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.append(e);
    return e;
}

const fig = {};
{
    const defs = node(svg, "defs");
    defs.innerHTML = `
        <linearGradient id="fade-x" x1="0" x2="1" y1="0" y2="0"><stop offset="0" class="fade-stop"/><stop offset="1" class="fade-stop" stop-opacity="0"/></linearGradient>
        <linearGradient id="fade-y" x1="0" x2="0" y1="1" y2="0"><stop offset="0" class="fade-stop"/><stop offset="1" class="fade-stop" stop-opacity="0"/></linearGradient>`;
    fig.area = node(svg, "path", { class: "area" });
    fig.needles = node(svg, "path", { class: "needle" });
    fig.tip = node(svg, "path", { class: "tip" });
    fig.outline = node(svg, "path", { class: "outline" });
    fig.probeLine = node(svg, "path", { class: "probe-line" });
    fig.probe = node(svg, "circle", { class: "probe-dot", r: 3 });
    fig.probeHit = node(svg, "circle", { class: "probe-hit", r: 22 });
    fig.fadeX = node(svg, "rect", { class: "fade", style: "fill: url(#fade-x)" });
    fig.fadeY = node(svg, "rect", { class: "fade", style: "fill: url(#fade-y)" });
    fig.handle = node(svg, "g", { class: "handle", tabindex: 0, role: "slider", "aria-label": "radius", "aria-valuemin": 2 });
    fig.hit = node(fig.handle, "circle", { class: "hit" });
    fig.halo = node(fig.handle, "circle", { class: "halo" });
    fig.dot = node(fig.handle, "circle", { class: "dot" });
    fig.bubble = node(fig.handle, "g", { class: "radius-bubble", "aria-hidden": "true" });
    node(fig.bubble, "path", { d: squirclePath(92, 30, 8), transform: "translate(-46 -62)" });
    fig.radius = node(fig.bubble, "text", { x: 0, y: -47, "text-anchor": "middle", "dominant-baseline": "central" });
}

function setAttrs(e, attrs) {
    for (const k in attrs) e.setAttribute(k, n(attrs[k]));
}

const zoomed = () => config.width * (Math.max(state.r, 10) / 60) ** config.zoom;

function draw() {
    const { r, s } = state;
    slider.value = s;
    slider.style.setProperty("--p", percent(s));
    output.value = percent(s);
    if (config.follow === "live" || (grab === undefined && !zooming)) vw = zoomed();
    const vh = vw / ASPECT, vx = W - config.ax * vw, vy = -config.ay * vh;
    const pts = outline(r, s, vx - 60, vy + vh + 60);
    const tips = pts.map(tip);
    const probe = pts[Math.round(Number(edgePosition.value) / 100 * (pts.length - 1))];
    fig.probeLine.setAttribute("d", line([[probe.x, probe.y], tip(probe)]));
    setAttrs(fig.probe, { cx: probe.x, cy: probe.y, r: 4 * vw / svg.clientWidth });
    setAttrs(fig.probeHit, { cx: probe.x, cy: probe.y, r: 22 * vw / svg.clientWidth });
    edgeOutput.value = `${edgePosition.value}%`;
    edgePosition.style.setProperty("--p", `${edgePosition.value}%`);
    fig.outline.setAttribute("d", line(pts.map(p => [p.x, p.y])));
    fig.tip.setAttribute("d", line(tips));
    fig.needles.setAttribute("d", spaced(pts, 2.4).filter(p => len(p) > 0.1).map(p => `M${n(p.x)} ${n(p.y)}L${tip(p).map(n).join(" ")}`).join(""));
    fig.area.setAttribute("d", line(tips) + "L" + pts.slice().reverse().map(p => `${n(p.x)} ${n(p.y)}`).join("L") + "Z");
    svg.setAttribute("viewBox", [vx, vy, vw, vh].map(n).join(" "));
    setAttrs(fig.fadeX, { x: vx - 4, y: vy - 4, width: 52, height: vh + 8 });
    setAttrs(fig.fadeY, { x: vx - 4, y: vy + vh - 48, width: vw + 8, height: 52 });
    const px = vw / svg.clientWidth;
    fig.hit.setAttribute("r", n(66 * px));
    fig.bubble.setAttribute("transform", `scale(${px})`);
    fig.radius.textContent = `Radius ${Math.round(r)}`;
    fig.halo.setAttribute("r", n(13 * px));
    fig.dot.setAttribute("r", n(6 * px));
    fig.handle.setAttribute("transform", `translate(${n(W - r)} ${n(r)})`);
    fig.handle.setAttribute("aria-valuenow", Math.round(r));
    fig.handle.setAttribute("aria-valuemax", config.rMax);
    const label = `Top right corner of a squircle with radius ${Math.round(r)} and ${percent(s)} smoothing, with lines showing its curvature`;
    if (svg.getAttribute("aria-label") !== label) svg.setAttribute("aria-label", label);
}

let frame;
function render() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
}

let tween;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");

function animateTo(key, to) {
    cancelAnimationFrame(tween);
    const from = state[key];
    if (reduce.matches || from === to) {
        state[key] = to;
        return render();
    }
    const t0 = performance.now();
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const step = now => {
        const t = Math.min(1, (now - t0) / 400);
        state[key] = from + (to - from) * ease(t);
        draw();
        if (t < 1) tween = requestAnimationFrame(step);
    };
    tween = requestAnimationFrame(step);
}

addEventListener("resize", render);

document.addEventListener("keydown", e => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || e.isComposing) return;
    if (e.target.isContentEditable || e.target.closest?.('input:not([type="range"]), textarea, select, [role="textbox"]')) return;
    const index = "`1234567890".indexOf(e.key);
    if (e.key.length !== 1 || index < 0) return;
    e.preventDefault();
    cancelAnimationFrame(tween);
    state.s = index / 10;
    render();
});

edgePosition.addEventListener("input", render);
fig.probeHit.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    fig.probeHit.setPointerCapture(event.pointerId);
});
fig.probeHit.addEventListener("pointermove", event => {
    if (!fig.probeHit.hasPointerCapture(event.pointerId)) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const box = svg.viewBox.baseVal;
    const pts = outline(state.r, state.s, box.x - 60, box.y + box.height + 60);
    let closest = 0;
    for (let i = 1; i < pts.length; i++) {
        if (Math.hypot(pts[i].x - point.x, pts[i].y - point.y) < Math.hypot(pts[closest].x - point.x, pts[closest].y - point.y)) closest = i;
    }
    edgePosition.value = closest / (pts.length - 1) * 100;
    render();
});
fig.probeHit.addEventListener("pointerup", event => {
    if (fig.probeHit.hasPointerCapture(event.pointerId)) fig.probeHit.releasePointerCapture(event.pointerId);
});

slider.addEventListener("pointerdown", () => cancelAnimationFrame(tween));
slider.addEventListener("input", () => {
    cancelAnimationFrame(tween);
    state.s = Number(slider.value);
    render();
});

function setR(v) {
    cancelAnimationFrame(tween);
    state.r = Math.max(2, Math.min(config.rMax, v));
    render();
}

let grab, zooming;

function zoomToFit() {
    const from = vw, to = zoomed();
    if (reduce.matches || Math.abs(from - to) < 0.01) return render();
    const t0 = performance.now();
    const ease = t => 1 - (1 - t) ** 3;
    const step = now => {
        const t = Math.min(1, (now - t0) / 500);
        vw = from + (to - from) * ease(t);
        zooming = t < 1;
        draw();
        if (zooming) requestAnimationFrame(step);
    };
    zooming = true;
    requestAnimationFrame(step);
}

const diagonal = e => {
    const box = svg.getBoundingClientRect();
    return (box.left + config.ax * box.width - e.clientX + e.clientY - box.top - config.ay * box.height) / 2 / box.width;
};

function radiusAt(q) {
    if (config.follow === "release") return q * vw;
    const z = config.zoom, floor = config.width * (10 / 60) ** z;
    return q <= 10 / floor ? q * floor : (q * config.width / 60 ** z) ** (1 / (1 - z));
}

fig.handle.addEventListener("pointerdown", e => {
    e.preventDefault();
    fig.handle.setPointerCapture(e.pointerId);
    fig.handle.focus({ preventScroll: true });
    grab = diagonal(e) - state.r / vw;
    fig.handle.classList.add("dragging");
});
fig.handle.addEventListener("pointermove", e => {
    if (grab !== undefined) setR(radiusAt(Math.max(0, diagonal(e) - grab)));
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    fig.handle.addEventListener(type, () => {
        if (grab === undefined) return;
        grab = undefined;
        fig.handle.classList.remove("dragging");
        if (config.follow === "release") zoomToFit();
    });
}
fig.handle.addEventListener("keydown", e => {
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (e.key === "Home") setR(2);
    else if (e.key === "End") setR(config.rMax);
    else if (step) setR(Math.round(state.r) + step);
    else return;
    e.preventDefault();
});

for (const span of document.querySelectorAll("[data-smoothing]")) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `${span.className} inline`;
    button.textContent = span.textContent;
    span.replaceWith(button);
    button.addEventListener("click", () => animateTo("s", Number(span.dataset.smoothing)));
}

const draftStatus = document.querySelector("#draft-status");
const drafts = [...document.querySelectorAll("[data-draft]")];
for (const element of drafts) {
    const key = `squircle-draft-${element.dataset.draft}`;
    element.setAttribute("contenteditable", "plaintext-only");
    element.setAttribute("aria-label", `Draft: ${element.textContent.trim().slice(0, 80)}`);
    try {
        const saved = localStorage.getItem(key);
        if (saved !== null) element.innerHTML = saved;
    } catch {
        draftStatus.textContent = "Browser storage is unavailable. Export drafts to keep your edits.";
    }
    element.addEventListener("input", () => {
        try {
            localStorage.setItem(key, element.innerHTML);
            draftStatus.textContent = "Draft saved in this browser only. Export drafts to keep a file.";
        } catch {
            draftStatus.textContent = "Could not save in this browser. Export drafts to keep your edits.";
        }
    });
}

const exportDrafts = document.querySelector("#export-drafts");
exportDrafts.hidden = false;
exportDrafts.addEventListener("click", () => {
    const content = Object.fromEntries(drafts.map(element => [element.dataset.draft, element.innerHTML]));
    const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "squircle-drafts.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
});

for (const block of document.querySelectorAll(".prompt")) {
    squircleClip(block);
    const button = block.querySelector(".copy");
    const code = block.querySelector("code");
    const status = block.querySelector("[role=status]");
    let timer;
    button.hidden = false;
    button.addEventListener("click", async () => {
        clearTimeout(timer);
        try {
            await navigator.clipboard.writeText(code.textContent.trim());
            button.dataset.copied = "";
            status.textContent = "Copied";
        } catch {
            getSelection().selectAllChildren(code);
            status.textContent = "Selected, press copy";
        }
        timer = setTimeout(() => {
            delete button.dataset.copied;
            status.textContent = "";
        }, 2000);
    });
}

draw();
