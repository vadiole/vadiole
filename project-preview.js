const projects = document.querySelector(".projects");
const canPreview = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 800px)");

if (projects) {
    document.documentElement.classList.add("preview-js");

    const followTheme = () => {
        const forced = document.documentElement.style.colorScheme;
        for (const source of projects.querySelectorAll("source[data-scheme]")) {
            source.media = forced ? (forced === source.dataset.scheme ? "all" : "not all") : `(prefers-color-scheme: ${source.dataset.scheme})`;
        }
    };
    document.addEventListener("themechange", followTheme);
    let active = null;
    let pending = null;
    let anchor = null;
    let timer = 0;

    const show = item => {
        if (item === active) return;
        active?.classList.remove("active");
        active = item;
        active?.classList.add("active");
    };

    const side = (p, a, b) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

    const isAiming = p => {
        if (!active || !anchor) return false;
        const r = active.querySelector(".preview").getBoundingClientRect();
        const edge = r.left > anchor.x ? r.left : r.right;
        if (r.left > anchor.x ? p.x >= r.left : p.x <= r.right) return false;
        const top = { x: edge, y: r.top };
        const bottom = { x: edge, y: r.bottom };
        const d1 = side(p, anchor, top);
        const d2 = side(p, top, bottom);
        const d3 = side(p, bottom, anchor);
        return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
    };

    document.addEventListener("pointermove", e => {
        if (e.pointerType !== "mouse" || !canPreview.matches) return;
        const p = { x: e.clientX, y: e.clientY };
        const item = e.target.closest(".projects .item");
        clearTimeout(timer);
        if (item === active) {
            anchor = p;
            return;
        }
        if (isAiming(p)) {
            pending = item;
            timer = setTimeout(() => {
                show(pending);
                anchor = null;
            }, 120);
            return;
        }
        show(item);
        anchor = p;
    });

    document.documentElement.addEventListener("pointerleave", () => {
        clearTimeout(timer);
        show(null);
        anchor = null;
    });
}
