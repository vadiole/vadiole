import { squirclePath, squircleClip } from "./squircle.js";
import { setupCompareSound } from "./squircle-sound.js";

const playCompareSound = setupCompareSound();
const controls = [];

document.addEventListener("keydown", e => {
    if (e.key === "Escape") controls.forEach(({ compare }) => compare.dataset.tooltipDismissed = "");
    if (e.key.toLowerCase() !== "d" || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.repeat) return;
    if (e.target.isContentEditable || e.target.closest?.('input:not([type="range"]), textarea, select, [role="textbox"]')) return;
    e.preventDefault();
    controls.forEach(({ compare, toggle }, index) => {
        compare.parentElement.dataset.shortcutUsed = "";
        const active = toggle(false);
        if (index === 0) playCompareSound(active);
    });
});

export function setupCompareButton(figure, onToggle) {
    const compare = figure.querySelector(".compare");
    const compareVerb = compare.querySelector(".compare-verb");
    const compareObject = compare.querySelector(".compare-object");
    const keycap = compare.querySelector("kbd");
    const tooltip = figure.querySelector(".compare-tooltip");
    squircleClip(tooltip, { radii: parseFloat(getComputedStyle(tooltip).borderTopLeftRadius) });
    tooltip.style.borderRadius = "0";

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

    let buttonAnimations = [];
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const buttonSurface = compare.querySelector(":scope > .compare-outline");

    const toggle = sound => {
        const before = [buttonSurface, compareObject, keycap].map(node => node.getBoundingClientRect());
        buttonAnimations.forEach(animation => animation.cancel());
        const oldWord = compareVerb.querySelector(".compare-current")?.textContent ?? compareVerb.textContent;
        const active = figure.toggleAttribute("data-comparing");
        compare.setAttribute("aria-pressed", String(active));
        onToggle?.(active);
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
                buttonSurface.animate({ transform: [`translate3d(${x}px, 0, 0) scaleX(${before[0].width / after[0].width})`, "translate3d(0, 0, 0) scaleX(1)"] }, timing),
                ...[compareVerb, compareObject, keycap].map((node, i) => {
                    const index = i === 2 ? 2 : 1;
                    return node.animate({
                        transform: [`translate3d(${before[index].left - after[index].left}px, 0, 0)`, "translate3d(0, 0, 0)"],
                    }, timing);
                }),
                currentWord.animate({ opacity: [0, 1] }, timing),
                previousWord.animate({ opacity: [1, 0] }, timing),
            ];
        } else buttonAnimations = [];
        if (sound) playCompareSound(active);
        return active;
    };
    compare.addEventListener("click", () => toggle(true));
    controls.push({ compare, toggle });

    let tooltipWarm = false;
    let tooltipOpenTimer;
    let tooltipCooldownTimer;
    const tooltipGroup = compare.parentElement;
    tooltipGroup.addEventListener("pointerenter", () => {
        if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
        clearTimeout(tooltipCooldownTimer);
        tooltipGroup.toggleAttribute("data-tooltip-instant", tooltipWarm);
        tooltipOpenTimer = setTimeout(() => {
            if (!tooltipGroup.hasAttribute("data-shortcut-used") && !compare.hasAttribute("data-tooltip-dismissed")) tooltipWarm = true;
        }, tooltipWarm ? 0 : 200);
    });
    tooltipGroup.addEventListener("pointerleave", () => {
        clearTimeout(tooltipOpenTimer);
        tooltipCooldownTimer = setTimeout(() => {
            tooltipWarm = false;
            delete tooltipGroup.dataset.tooltipInstant;
        }, 300);
        delete compare.dataset.tooltipDismissed;
    });
    compare.addEventListener("blur", () => delete compare.dataset.tooltipDismissed);

}
