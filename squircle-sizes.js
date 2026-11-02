import { squirclePath } from "./squircle.js";

const figure = document.querySelector(".size-demo");
const svg = figure.querySelector("svg");
const preset = figure.querySelector("select");
const width = figure.querySelector("#size-width");
const radius = figure.querySelector("#size-radius");
const smoothing = figure.querySelector("#size-smoothing");
const presets = { icon: [256, 256, 56], card: [400, 240, 40], button: [320, 80, 40] };
let height = 256;

const handle = document.createElementNS("http://www.w3.org/2000/svg", "g");
handle.setAttribute("class", "size-handle");
handle.setAttribute("aria-hidden", "true");
handle.innerHTML = '<rect x="-22" y="-32" width="44" height="64" fill="transparent"/><path d="M0 -12V12"/>';
svg.append(handle);

function draw() {
    const w = Number(width.value), r = Number(radius.value), s = Number(smoothing.value) / 100;
    const x = (640 - w) / 2, y = (320 - height) / 2;
    const rounded = squirclePath(w, height, r, 0);
    const smoothed = squirclePath(w, height, r, s);
    for (const [selector, path] of [[".size-fill", smoothed], [".size-ordinary", rounded], [".size-smoothed", smoothed]]) {
        const element = svg.querySelector(selector);
        element.setAttribute("d", path);
        element.setAttribute("transform", `translate(${x} ${y})`);
    }
    handle.setAttribute("transform", `translate(${x + w} 160) scale(${640 / svg.clientWidth})`);
    const fittedRadius = Math.min(r, w / 2, height / 2);
    const available = fittedRadius ? Math.min(s, Math.min(w, height) / (2 * fittedRadius) - 1) : 0;
    figure.querySelector("#size-budget").textContent = `Requested ${Math.round(s * 100)}% · available ${Math.round(available * 100)}%`;
    svg.setAttribute("aria-label", `${w} by ${height}, radius ${r}, requested smoothing ${Math.round(s * 100)}%, available ${Math.round(available * 100)}%. Dashed outline: ordinary corners. Solid outline: smoothed corners.`);
    for (const input of [width, radius, smoothing]) {
        figure.querySelector(`output[for="${input.id}"]`).value = `${input.value}${input === smoothing ? "%" : "px"}`;
        input.style.setProperty("--p", `${(input.value - input.min) / (input.max - input.min) * 100}%`);
    }
}

preset.addEventListener("change", () => {
    const [w, h, r] = presets[preset.value];
    width.value = w;
    height = h;
    radius.value = r;
    draw();
});
for (const input of [width, radius, smoothing]) input.addEventListener("input", draw);
handle.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    handle.setPointerCapture(event.pointerId);
});
handle.addEventListener("pointermove", event => {
    if (!handle.hasPointerCapture(event.pointerId)) return;
    const bounds = svg.getBoundingClientRect();
    width.value = Math.max(48, Math.min(560, ((event.clientX - bounds.left) / bounds.width * 640 - 320) * 2));
    draw();
});
handle.addEventListener("pointerup", event => {
    if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
});
figure.querySelector(".demo-controls").hidden = false;
new ResizeObserver(draw).observe(svg);
draw();
