export function lensRenderer(source, canvas, figure) {
    const context = canvas.getContext("2d");
    let width = 0;
    let height = 0;
    let version = 0;
    let images = null;

    function paint() {
        if (!images) return;
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(images[Number(figure.hasAttribute("data-comparing"))], 0, 0);
    }

    async function refresh() {
        if (!width || !height) return;
        const current = ++version;
        const scale = Math.min(devicePixelRatio || 1, 2);
        const pixelWidth = Math.ceil(width * scale);
        const pixelHeight = Math.ceil(height * scale);
        const snapshot = source.cloneNode(true);
        snapshot.setAttribute("width", pixelWidth);
        snapshot.setAttribute("height", pixelHeight);
        const originals = source.querySelectorAll("path, rect, stop");
        const copies = snapshot.querySelectorAll("path, rect, stop");
        originals.forEach((node, i) => {
            const style = getComputedStyle(node);
            for (const property of ["fill", "stroke", "stroke-width", "stroke-opacity", "fill-opacity", "opacity", "vector-effect", "stop-color", "stop-opacity"]) {
                const value = style.getPropertyValue(property);
                if (!value.startsWith("url(")) copies[i].style.setProperty(property, value);
            }
            if (style.vectorEffect === "non-scaling-stroke") copies[i].style.strokeWidth = `${parseFloat(style.strokeWidth) * scale}px`;
        });
        const render = comparing => new Promise((resolve, reject) => {
            snapshot.querySelectorAll(".comparison-rounded").forEach(path => path.style.opacity = comparing);
            const blob = new Blob([new XMLSerializer().serializeToString(snapshot)], { type: "image/svg+xml" });
            const url = URL.createObjectURL(blob);
            const image = new Image();
            image.onload = () => {
                URL.revokeObjectURL(url);
                const bitmap = document.createElement("canvas");
                bitmap.width = pixelWidth;
                bitmap.height = pixelHeight;
                bitmap.getContext("2d").drawImage(image, 0, 0, pixelWidth, pixelHeight);
                resolve(bitmap);
            };
            image.onerror = () => {
                URL.revokeObjectURL(url);
                reject(new Error("Could not render magnifier"));
            };
            image.src = url;
        });
        const next = await Promise.all([render(0), render(1)]);
        if (current !== version) return;
        images = next;
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        paint();
    }

    new MutationObserver(paint).observe(figure, { attributes: true, attributeFilter: ["data-comparing"] });
    document.addEventListener("themechange", refresh);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", refresh);

    return (nextWidth, nextHeight) => {
        if (width === nextWidth && height === nextHeight) return;
        width = nextWidth;
        height = nextHeight;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        refresh();
    };
}
