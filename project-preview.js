const projects = document.querySelector(".projects");
const canPreview = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 800px)");
const REST = 150;
const AIM = 120;
const WARM = 300;
const SLOW = 0.3;

if (projects) {
    document.documentElement.classList.add("preview-js");

    const followTheme = () => {
        const forced = document.documentElement.style.colorScheme;
        for (const source of projects.querySelectorAll("source[data-scheme]")) {
            source.media = forced ? (forced === source.dataset.scheme ? "all" : "not all") : `(prefers-color-scheme: ${source.dataset.scheme})`;
        }
    };
    document.addEventListener("themechange", followTheme);

    const still = matchMedia("(prefers-reduced-motion: reduce)");
    for (const preview of projects.querySelectorAll(".preview")) {
        preview.addEventListener("pointermove", e => {
            if (still.matches) return;
            const r = preview.getBoundingClientRect();
            const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
            const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
            preview.style.setProperty("--ry", ((x - 0.5) * 2).toFixed(2) + "deg");
            preview.style.setProperty("--rx", ((y - 0.5) * -2).toFixed(2) + "deg");
        });
        preview.addEventListener("pointerleave", () => {
            preview.style.removeProperty("--ry");
            preview.style.removeProperty("--rx");
        });
    }

    let pressed = false;
    projects.addEventListener("pointerdown", e => (pressed = !!e.target.closest(".preview")));
    projects.addEventListener("dragstart", e => {
        if (pressed || e.target.closest(".preview")) e.preventDefault();
    });

    const warm = () => {
        if (!canPreview.matches) return;
        for (const img of projects.querySelectorAll(".preview img")) {
            img.loading = "eager";
            img.decode().catch(() => {});
        }
    };
    if (document.readyState === "complete") warm();
    else addEventListener("load", warm, { once: true });
    canPreview.addEventListener("change", warm);

    let active = null;
    let pending = null;
    let anchor = null;
    let timer = 0;
    let hiddenAt = -Infinity;
    let last = null;
    let speed = Infinity;

    let awaiting = null;
    let typed = null;
    const ready = item => {
        const img = item.querySelector(".preview img");
        return img.complete && img.naturalWidth > 0;
    };

    const show = item => {
        if (item && !ready(item)) {
            if (active) show(null);
            awaiting = item;
            const img = item.querySelector(".preview img");
            const settle = e => {
                img.removeEventListener("load", settle);
                img.removeEventListener("error", settle);
                if (awaiting !== item) return;
                awaiting = null;
                if (e.type === "load") show(item);
            };
            img.addEventListener("load", settle);
            img.addEventListener("error", settle);
            return;
        }
        awaiting = null;
        if (item === active) return;
        if (active && !item) hiddenAt = performance.now();
        active?.classList.remove("active");
        active = item;
        active?.classList.add("active");
    };

    const wait = (item, delay) => {
        clearTimeout(timer);
        pending = item;
        timer = setTimeout(() => {
            timer = 0;
            show(pending);
            anchor = last && { x: last.x, y: last.y };
        }, delay);
    };

    const cancel = () => {
        clearTimeout(timer);
        timer = 0;
        pending = null;
        awaiting = null;
    };

    const side = (p, a, b) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

    const inside = (p, a, b, c) => {
        const d1 = side(p, a, b);
        const d2 = side(p, b, c);
        const d3 = side(p, c, a);
        return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
    };

    const towards = (p, from, r) => {
        if (p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom) return false;
        if (from.x < r.left) return inside(p, from, { x: r.left, y: r.top }, { x: r.left, y: r.bottom });
        if (from.x > r.right) return inside(p, from, { x: r.right, y: r.top }, { x: r.right, y: r.bottom });
        if (from.y < r.top) return inside(p, from, { x: r.left, y: r.top }, { x: r.right, y: r.top });
        return inside(p, from, { x: r.left, y: r.bottom }, { x: r.right, y: r.bottom });
    };

    let exit = null;
    const MARGIN = 32;
    const zone = item => {
        const r = item.querySelector(".preview").getBoundingClientRect();
        const row = item.getBoundingClientRect();
        const z = { left: r.left - MARGIN, right: r.right + MARGIN, top: r.top - MARGIN, bottom: r.bottom + MARGIN };
        if (z.right < row.left) z.right = row.left;
        return z;
    };
    const near = p => {
        const z = zone(active);
        return p.x >= z.left && p.x <= z.right && p.y >= z.top && p.y <= z.bottom;
    };
    const isAiming = p => !!active && !!anchor && towards(p, anchor, zone(active));
    const isReturning = p => !!active && !!exit && towards(p, exit, active.getBoundingClientRect());

    const onBridge = p => {
        if (!active) return false;
        const r = zone(active);
        const row = active.getBoundingClientRect();
        const left = Math.min(r.right, row.right);
        const right = Math.max(r.left, row.left);
        return p.y >= r.top && p.y <= r.bottom && p.x >= Math.min(left, right) && p.x <= Math.max(left, right);
    };

    document.addEventListener("pointermove", e => {
        if (e.pointerType !== "mouse" || !canPreview.matches) return;
        const p = { x: e.clientX, y: e.clientY };
        if (typed) {
            if (Math.hypot(p.x - typed.x, p.y - typed.y) < 2) return;
            typed = null;
        }
        const item = e.target.closest(".projects .item");
        const now = performance.now();
        if (!last || now - last.t > 100) {
            speed = Infinity;
        } else if (now > last.t) {
            const v = Math.hypot(p.x - last.x, p.y - last.y) / (now - last.t);
            speed = speed === Infinity ? v : speed * 0.5 + v * 0.5;
        }
        last = { ...p, t: now };

        if (active) {
            if (item === active) {
                cancel();
                if (e.target.closest(".preview")) {
                    exit = p;
                } else {
                    anchor = p;
                    exit = null;
                }
            } else if (isAiming(p) || isReturning(p) || near(p)) {
                wait(item, AIM);
            } else if (!item && onBridge(p)) {
                cancel();
            } else {
                cancel();
                show(item);
                anchor = p;
            }
            return;
        }

        if (!item) return cancel();
        if (now - hiddenAt < WARM || speed < SLOW) {
            cancel();
            show(item);
            anchor = p;
            return;
        }
        if (item !== pending || !timer) wait(item, REST);
    });

    projects.addEventListener("focusin", e => {
        const item = e.target.closest(".item");
        if (!canPreview.matches || !item?.matches(":focus-visible")) return;
        cancel();
        show(item);
        typed = last ?? { x: -1, y: -1 };
    });

    projects.addEventListener("focusout", e => {
        if (active === e.target.closest(".item") && !active.matches(":hover")) show(null);
    });

    document.documentElement.addEventListener("pointerleave", () => {
        cancel();
        show(null);
        anchor = null;
    });
}
