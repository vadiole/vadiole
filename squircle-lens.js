import { lensRenderer } from "./squircle-lens-renderer.js";

export function addLens(figure) {
    const stage = figure.querySelector(".comparison-stage");
    const source = stage.querySelector("svg");
    const shapes = [...source.querySelector(".comparison-shapes").children];
    const lens = document.createElement("div");
    lens.className = "comparison-lens";
    lens.setAttribute("aria-hidden", "true");
    const glass = document.createElement("div");
    glass.className = "comparison-lens-glass";
    const content = document.createElement("canvas");
    glass.append(content);
    lens.append(glass);
    stage.append(lens);

    const resizeContent = lensRenderer(source, content, figure);
    const hover = matchMedia("(any-hover: hover) and (any-pointer: fine)");
    const view = source.viewBox.baseVal;
    const maxZoom = 4;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let zoom = 2;
    let zoomFrame = 0;
    let zoomed = false;
    let geometry = null;
    let frame = 0;
    let pending = null;
    let point = null;
    let touch = null;
    let pinned = false;
    let drag = null;
    let pressTimer = 0;

    function measure() {
        const bounds = source.getBoundingClientRect();
        geometry = { bounds, shapes: shapes.map(shape => shape.getBoundingClientRect()), size: lens.offsetWidth, scale: bounds.width / view.width };
        resizeContent(bounds.width * maxZoom, bounds.height * maxZoom);
        return geometry;
    }

    function hide() {
        cancelAnimationFrame(zoomFrame);
        zoomFrame = 0;
        zoom = 2;
        zoomed = false;
        cancelAnimationFrame(frame);
        frame = 0;
        pending = null;
        if (lens.hasAttribute("data-active")) lens.removeAttribute("data-active");
        lens.removeAttribute("data-draggable");
        pinned = false;
        drag = null;
        clearTimeout(pressTimer);
    }

    function isShape(x, y) {
        return (geometry || measure()).shapes.some(bounds => x >= bounds.left - 24 && x <= bounds.right + 24 && y >= bounds.top - 24 && y <= bounds.bottom + 24);
    }

    function position(animate = false) {
        if (!point) return;
        const { scale, size } = geometry || measure();
        const lift = lens.hasAttribute("data-draggable") ? size / 2 + 24 : 0;
        const x = (point.x - view.x) * scale - size / 2;
        const y = (point.y - view.y) * scale - size / 2 - lift;
        lens.toggleAttribute("data-moving", animate && lens.hasAttribute("data-active"));
        lens.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        content.style.transform = `translate3d(${size / 2 - (point.x - view.x) * scale * zoom}px, ${size / 2 - (point.y - view.y) * scale * zoom}px, 0) scale(${zoom / maxZoom})`;
        if (!lens.hasAttribute("data-active")) lens.setAttribute("data-active", "");
    }

    function show(x, y, animate) {
        const { bounds, scale } = geometry || measure();
        point = { x: view.x + (x - bounds.left) / scale, y: view.y + (y - bounds.top) / scale };
        position(animate);
    }

    source.addEventListener("pointerenter", () => { geometry = null; });

    source.addEventListener("pointermove", e => {
        if (drag?.id === e.pointerId) return move(e);
        if (touch && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > 8) touch = null;
        if (e.pointerType !== "mouse" || !hover.matches) return;
        pending = { x: e.clientX, y: e.clientY };
        if (frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            const { x, y } = pending;
            pending = null;
            pinned = false;
            if (isShape(x, y)) show(x, y, false);
            else hide();
        });
    });

    source.addEventListener("pointerleave", () => {
        if (!pinned) hide();
    });

    source.addEventListener("pointerdown", e => {
        if (e.pointerType === "mouse" && e.button === 0 && hover.matches && lens.hasAttribute("data-active") && isShape(e.clientX, e.clientY)) {
            e.preventDefault();
            source.focus({ preventScroll: true });
            zoomed = true;
            zoomTo(maxZoom);
        } else if (e.pointerType !== "mouse" && e.isPrimary && lens.hasAttribute("data-draggable")) {
            startDrag(e, source, 0, 0);
            move(e);
        } else if (e.pointerType !== "mouse" && e.isPrimary) touch = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });

    source.addEventListener("webkitmouseforcewillbegin", e => {
        if (isShape(e.clientX, e.clientY)) e.preventDefault();
    });

    source.addEventListener("webkitmouseforcedown", e => {
        if (!hover.matches || !lens.hasAttribute("data-active") || !isShape(e.clientX, e.clientY)) return;
        e.preventDefault();
        zoomed = true;
        zoomTo(8);
    });

    source.addEventListener("webkitmouseforceup", () => {
        if (lens.hasAttribute("data-active")) zoomTo(zoomed ? maxZoom : 2);
    });

    source.addEventListener("pointerup", e => {
        if (touch?.id !== e.pointerId) return;
        touch = null;
        if (!isShape(e.clientX, e.clientY)) {
            hide();
            return;
        }
        pinned = true;
        lens.setAttribute("data-draggable", "");
        show(e.clientX, e.clientY, true);
    });

    glass.addEventListener("pointerdown", e => {
        if (!lens.hasAttribute("data-draggable") || !e.isPrimary) return;
        const { bounds, scale } = geometry || measure();
        startDrag(e, glass, e.clientX - (bounds.left + (point.x - view.x) * scale), e.clientY - (bounds.top + (point.y - view.y) * scale));
    });

    function startDrag(e, target, dx, dy) {
        drag = { id: e.pointerId, dx, dy, x: e.clientX, y: e.clientY };
        target.setPointerCapture(e.pointerId);
        clearTimeout(pressTimer);
        if (target === glass) pressTimer = setTimeout(() => {
            if (!drag) return;
            navigator.vibrate?.(10);
            zoomTo(zoom < maxZoom ? maxZoom : 2);
        }, 450);
    }

    function move(e) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) clearTimeout(pressTimer);
        const { bounds } = geometry || measure();
        show(Math.max(bounds.left, Math.min(bounds.right, e.clientX - drag.dx)), Math.max(bounds.top, Math.min(bounds.bottom, e.clientY - drag.dy)), false);
    }

    glass.addEventListener("pointermove", e => {
        if (drag?.id === e.pointerId) move(e);
    });

    for (const target of [source, glass]) for (const type of ["pointerup", "pointercancel"]) target.addEventListener(type, e => {
        if (drag?.id !== e.pointerId) return;
        drag = null;
        clearTimeout(pressTimer);
    });

    function zoomTo(to) {
        cancelAnimationFrame(zoomFrame);
        const from = zoom;
        if (reducedMotion.matches) {
            zoom = to;
            position();
            return;
        }
        const start = performance.now();
        const step = now => {
            const t = Math.min(1, (now - start) / 180);
            zoom = from + (to - from) * (1 - (1 - t) ** 3);
            position();
            zoomFrame = t < 1 ? requestAnimationFrame(step) : 0;
        };
        zoomFrame = requestAnimationFrame(step);
    }

    document.addEventListener("pointerup", e => {
        if (e.pointerType !== "mouse" || e.button !== 0 || !zoomed) return;
        zoomed = false;
        zoomTo(2);
    });
    window.addEventListener("blur", hide);

    source.addEventListener("pointercancel", () => {
        touch = null;
        hide();
    });

    document.addEventListener("pointerdown", e => {
        stage.removeAttribute("data-keyboard-focus");
        if (!figure.contains(e.target)) hide();
    });

    source.addEventListener("keydown", e => {
        stage.setAttribute("data-keyboard-focus", "");
        if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (lens.hasAttribute("data-active")) hide();
            else {
                pinned = true;
                const box = shapes[0].getBBox(), transform = shapes[0].transform.baseVal.consolidate()?.matrix;
                point = { x: (transform?.e ?? 0) + box.x + box.width * 0.08, y: (transform?.f ?? 0) + box.y + box.width * 0.08 };
                position();
            }
            return;
        }
        const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        const direction = directions[e.key];
        if (!direction || !lens.hasAttribute("data-active")) return;
        e.preventDefault();
        point.x = Math.max(view.x, Math.min(view.x + view.width, point.x + direction[0] * 12));
        point.y = Math.max(view.y, Math.min(view.y + view.height, point.y + direction[1] * 12));
        position();
    });

    document.addEventListener("keydown", e => {
        if (e.key === "Tab") stage.setAttribute("data-keyboard-focus", "");
        if (e.key === "Escape") hide();
    });

    new ResizeObserver(() => {
        measure();
        if (lens.hasAttribute("data-active")) position();
    }).observe(stage);

    window.addEventListener("scroll", () => {
        geometry = null;
        hide();
    }, { passive: true });
}
