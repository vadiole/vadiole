import { squirclePath } from "./squircle.js";
import { addLens } from "./squircle-lens.js";
import { setupCompareButton } from "./squircle-compare-button.js";

const figure = document.querySelector(".comparison");
const shapes = figure.querySelector(".comparison-shapes");
setupCompareButton(figure);

function element(tag, attrs, parent) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    parent.append(node);
    return node;
}

const smooth = element("path", { style: "fill: var(--comparison-shape)" }, element("g", {}, shapes));
const rounded = element("path", { class: "comparison-rounded", "fill-rule": "evenodd" }, smooth.parentNode);
smooth.before(rounded);

const svg = figure.querySelector("#comparison-corner");
const grid = svg.querySelector(".comparison-grid");
const bottom = svg.querySelector(".comparison-grid-bottom");
const minor = svg.querySelector("#comparison-grid");
const major = svg.querySelector("#comparison-grid-major");

const CELL = 15, MAJOR = 4, WIDTH = 0.85, HEIGHT = 0.4, INSET = 1, HEADER = 1;

function layout() {
    const width = svg.clientWidth, content = figure.clientWidth;
    const m = CELL, cell = MAJOR * m, inset = INSET * m;
    const size = Math.max(1, Math.round((WIDTH * content + 2 * inset) / cell)) * cell - 2 * inset;
    const header = HEADER * cell;
    const height = header + Math.max(1, Math.round((inset + HEIGHT * size) / cell)) * cell;
    const left = Math.round((width - size) / 2);
    minor.setAttribute("width", m);
    minor.setAttribute("height", m);
    minor.firstElementChild.setAttribute("d", `M${m} 0H0V${m}`);
    major.setAttribute("width", cell);
    major.setAttribute("height", cell);
    major.setAttribute("x", ((left - inset) % cell + cell) % cell);
    major.firstElementChild.setAttribute("width", cell);
    major.firstElementChild.setAttribute("height", cell);
    major.lastElementChild.setAttribute("d", `M${cell} 0H0V${cell}`);
    grid.setAttribute("width", width);
    grid.setAttribute("height", height);
    bottom.setAttribute("d", `M0 ${height - 0.5}H${width}`);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.style.aspectRatio = `${width} / ${height}`;
    figure.style.setProperty("--comparison-header", `${header}px`);
    smooth.parentNode.setAttribute("transform", `translate(${left} ${header + inset})`);
    const radius = size * 136 / 583.2, path = squirclePath(size, size, radius, 0.6);
    smooth.setAttribute("d", path);
    rounded.setAttribute("d", squirclePath(size, size, radius, 0) + path);
}

layout();
new ResizeObserver(layout).observe(figure);

addLens(figure);
