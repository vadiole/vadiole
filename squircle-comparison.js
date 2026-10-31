import { squirclePath, squircleClip } from "./squircle.js";
import { addLens } from "./squircle-lens.js";
import { setupCompareSound } from "./squircle-sound.js";

const figure = document.querySelector(".comparison");
const shapes = figure.querySelector(".comparison-shapes");
const compare = figure.querySelector(".compare");
const compareVerb = compare.querySelector(".compare-verb");
const compareObject = compare.querySelector(".compare-object");
const keycap = compare.querySelector("kbd");
const playCompareSound = setupCompareSound();

for (const control of [compare, compare.querySelector("kbd")]) {
    const radius = parseFloat(getComputedStyle(control).borderTopLeftRadius);
    if (control !== compare) squircleClip(control, { radii: radius });
    control.style.borderRadius = "0";
    const outline = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    outline.classList.add("compare-outline");
    outline.setAttribute("aria-hidden", "true");
    outline.setAttribute("preserveAspectRatio", "none");
    const border = document.createElementNS("http://www.w3.org/2000/svg", "path");
    border.setAttribute("transform", "translate(0.5 0.5)");
    border.setAttribute("vector-effect", "non-scaling-stroke");
    outline.append(border);
    control.append(outline);
    new ResizeObserver(([entry]) => {
        const { inlineSize: width, blockSize: height } = entry.borderBoxSize[0];
        outline.setAttribute("viewBox", `0 0 ${width} ${height}`);
        border.setAttribute("d", squirclePath(width - 1, height - 1, radius - 0.5));
    }).observe(control);
}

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

let buttonAnimations = [];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const buttonSurface = compare.querySelector(":scope > .compare-outline");

compare.addEventListener("click", event => {
    const prototype = document.documentElement.dataset.buttonPrototype;
    if (prototype && prototype !== "current") {
        const active = figure.toggleAttribute("data-comparing");
        let current = compareVerb.querySelector(".compare-current");
        if (!current) {
            current = document.createElement("span");
            current.className = "compare-current";
            current.textContent = compareVerb.textContent;
            compareVerb.replaceChildren(current);
        }
        buttonAnimations.forEach(animation => animation.cancel());
        const previous = document.createElement("span");
        previous.className = "compare-previous";
        previous.setAttribute("aria-hidden", "true");
        previous.textContent = current.textContent;
        current.textContent = active ? "hide" : "show";
        compareVerb.querySelector(".compare-previous")?.remove();
        compareVerb.append(previous);
        if (!reducedMotion.matches && event.detail > 0) {
            const style = getComputedStyle(document.documentElement);
            const duration = parseFloat(style.getPropertyValue("--swap-time")) || 150;
            const blur = document.documentElement.dataset.buttonPrototype === "blur" ? parseFloat(style.getPropertyValue("--swap-blur") || "2") : 0;
            const timing = { duration, easing: "cubic-bezier(0.23, 1, 0.32, 1)" };
            buttonAnimations = [
                current.animate({ opacity: [0, 1], filter: [`blur(${blur}px)`, "blur(0px)"] }, timing),
                previous.animate({ opacity: [1, 0], filter: ["blur(0px)", `blur(${blur}px)`] }, timing)
            ];
        } else buttonAnimations = [];
        playCompareSound(active);

        return;
    }
    const before = [buttonSurface, compareObject, keycap].map(node => node.getBoundingClientRect());
    buttonAnimations.forEach(animation => animation.cancel());
    const oldWord = compareVerb.querySelector(".compare-current")?.textContent ?? compareVerb.textContent;
    const active = figure.toggleAttribute("data-comparing");
    const currentWord = document.createElement("span");
    currentWord.className = "compare-current";
    currentWord.textContent = active ? "hide" : "show";
    const previousWord = document.createElement("span");
    previousWord.className = "compare-previous";
    previousWord.setAttribute("aria-hidden", "true");
    previousWord.textContent = oldWord;
    compareVerb.replaceChildren(currentWord, previousWord);
    const after = [buttonSurface, compareObject, keycap].map(node => node.getBoundingClientRect());
    if (!reducedMotion.matches) {
        const x = before[0].left - after[0].left;
        const timing = { duration: 120, easing: "cubic-bezier(0.23, 1, 0.32, 1)" };
        buttonAnimations = [
            compare.animate({ transform: [`translate3d(${x}px, 0, 0)`, "translate3d(0, 0, 0)"] }, timing),
            buttonSurface.animate({ transform: [`scaleX(${before[0].width / after[0].width})`, "scaleX(1)"] }, timing),
            ...[compareVerb, compareObject, keycap].map((node, i) => {
                const index = i === 2 ? 2 : 1;
                return node.animate({
                    transform: [`translate3d(${before[index].left - after[index].left - x}px, 0, 0)`, "translate3d(0, 0, 0)"],
                }, timing);
            }),
            currentWord.animate({ opacity: [0, 1] }, timing),
            previousWord.animate({ opacity: [1, 0] }, timing),
        ];
    } else buttonAnimations = [];
    playCompareSound(active);
});

addLens(figure);

compare.parentElement.addEventListener("pointerleave", () => delete compare.dataset.tooltipDismissed);
compare.addEventListener("blur", () => delete compare.dataset.tooltipDismissed);

document.addEventListener("keydown", e => {
    if (e.key === "Escape") compare.dataset.tooltipDismissed = "";
    if (e.key.toLowerCase() !== "d" || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.repeat) return;
    if (e.target.isContentEditable || e.target.closest?.('input:not([type="range"]), textarea, select, [role="textbox"]')) return;
    e.preventDefault();
    compare.parentElement.dataset.shortcutUsed = "";
    compare.click();
});
