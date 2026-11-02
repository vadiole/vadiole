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

function shape(x, y, width, height, radius, fill, parent = shapes) {
    const group = element("g", { transform: `translate(${x} ${y})` }, parent);
    const smooth = squirclePath(width, height, radius, 0.6);
    element("path", {
        class: "comparison-rounded",
        "fill-rule": "evenodd",
        d: squirclePath(width, height, radius, 0) + smooth,
    }, group);
    element("path", { d: smooth, style: `fill: var(--comparison-${fill})` }, group);
}

shape(72, 84, 240, 240, 56, "shape");
const phoneBounds = { x: 38.27, y: 22.55, width: 658, height: 1427.17 };
const phone = element("g", { transform: `translate(384 24) scale(${168 / 170})` }, shapes);
function phoneShape(x, y, width, height, radius, fill) {
    const scale = 170 / phoneBounds.width;
    shape((x - phoneBounds.x) * scale, (y - phoneBounds.y) * scale, width * scale, height * scale, radius, fill, phone);
}
phoneShape(phoneBounds.x, phoneBounds.y, phoneBounds.width, phoneBounds.height, 28, "screen");
phoneShape(264, 45, 207, 60, 30 * 170 / phoneBounds.width, "dock");
phoneShape(83.5, 170.42, 267, 267, 12, "app");
phoneShape(385, 170.42, 267, 267, 12, "app");
for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) phoneShape(88 + col * 151.5, 495.25 + row * 164, 105.2, 105.2, 8, "app");
}
phoneShape(304, 1174, 128, 48, 24 * 170 / phoneBounds.width, "dock");
phoneShape(65, 1254, 605, 171, 18, "dock");
for (let col = 0; col < 4; col++) phoneShape(94 + col * 146.5, 1286, 105.2, 105.2, 8, "app");

addLens(figure);
