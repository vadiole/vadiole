import { squircle } from "./squircle.js";
import { setupCompareButton } from "./squircle-compare-button.js";

const SCENE = {
    slab: { size: 2, radius: 0.5, height: 0.42, smoothing: 0.6 },
    camera: { target: [0, 0.1, 0], azimuth: 150, elevation: 30, distance: 5.2, fov: 30, yaw: 110.8, pitch: -7.3 },
    light: { azimuth: 153, elevation: 14, elevationLimits: [2, 88], distance: 2.3, maxIntensity: 1.4 },
    material: { roughness: 0.12, grain: 0.2, grainScale: 260, grainTilt: 0.18, grainRoughness: 0.15, grainTone: 0.25 },
    shadow: { mapSize: 2048, fov: 140, near: 0.3, far: 8, softness: 0.00028, groundSoftness: 0.0007, bias: 0.0006, slopeOffset: [1.5, 3], normalOffset: [0.004, 0.02], grazingFade: 0.08, groundBias: 0.0012, groundFade: [1.6, 3.2] },
    drag: { yaw: 10, pitch: 4, degreesPerWidth: 60, pitchFactor: 0.5, overshoot: 0.25, settleMs: 250 },
    hover: { yaw: 20, pitch: 10, follow: 0.16 },
    contact: { tightRadius: 0.01, wideRadius: 0.12, wallHeight: 0.09, fieldSize: 128, fieldExtent: 1.7 },
    palette: {
        light: { albedo: [0.83, 0.81, 0.77], sky: [0.36, 0.36, 0.36], ground: [0.2, 0.19, 0.18], key: 0.95, exposure: 1.3, shade: [0.08, 0.07, 0.05], shadow: 0.22, contactTight: 0.66, contactWide: 0.07, wallOcclusion: 0.2 },
        dark: { albedo: [0.2, 0.19, 0.175], sky: [0.32, 0.31, 0.3], ground: [0.12, 0.115, 0.11], key: 0.95, exposure: 1.2, shade: [0, 0, 0], shadow: 0.5, contactTight: 0.55, contactWide: 0.2, wallOcclusion: 0.31 },
    },
    maxPixelRatio: 2,
};

const figure = document.querySelector(".render");
const stage = figure?.querySelector(".render-stage");
const canvas = stage?.querySelector("canvas");
const compare = figure?.querySelector(".render-compare");
const gl = canvas?.getContext("webgl2", { antialias: true });
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const prefersDark = matchMedia("(prefers-color-scheme: dark)");
const isDark = () => colorScheme() === "dark";

function syncFallback() {
    if (!stage || "ready" in figure.dataset) return;
    const dark = isDark();
    stage.querySelectorAll("source").forEach(source => source.media = source.dataset.scheme === "dark" === dark ? "all" : "not all");
}
document.addEventListener("themechange", syncFallback);

function setup() {
    const camera = SCENE.camera;
    const home = { yaw: camera.yaw, pitch: camera.pitch, lightYaw: 0, lightPitch: 0 };
    const view = { ...home };

    const depthProgram = program(`
layout(location=0) in vec3 aPos;
uniform mat4 uModel, uLightVP;
void main() { gl_Position = uLightVP * uModel * vec4(aPos, 1.0); }`, `
out vec4 o; void main() { o = vec4(1.0); }`);

    const shared = `
uniform highp sampler2DShadow uShadow;
uniform float uShadowSoft;
const vec2 DISK[16] = vec2[](vec2(-0.94,-0.40),vec2(0.95,-0.77),vec2(-0.09,-0.93),vec2(0.34,0.29),vec2(-0.92,0.46),vec2(-0.82,0.15),vec2(-0.38,0.28),vec2(-0.58,-0.36),vec2(0.12,-0.62),vec2(0.51,-0.38),vec2(0.58,0.71),vec2(-0.12,0.69),vec2(0.80,0.12),vec2(0.43,-0.11),vec2(-0.36,-0.12),vec2(0.17,0.95));
float dither() {
    vec2 p = gl_FragCoord.xy;
    float a = fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
    float b = fract(52.9829189 * fract(dot(p + 17.0, vec2(0.06711056, 0.00583715))));
    return (a + b - 1.0) / 255.0;
}
float visibility(vec4 ls, float bias) {
    vec3 p = ls.xyz / ls.w * 0.5 + 0.5;
    if (ls.w <= 0.0 || any(lessThan(p.xy, vec2(0.0))) || any(greaterThan(p.xyz, vec3(1.0)))) return 1.0;
    float v = 0.0;
    for (int i = 0; i < 16; i++) v += texture(uShadow, vec3(p.xy + DISK[i] * uShadowSoft, p.z - bias));
    return v / 16.0;
}`;

    const objectProgram = program(`
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
uniform mat4 uModel, uVP;
out vec3 vPos, vNormal, vObj;
void main() {
    vec4 w = uModel * vec4(aPos, 1.0);
    vPos = w.xyz;
    vObj = aPos;
    vNormal = mat3(uModel) * aNormal;
    gl_Position = uVP * w;
}`, shared + `
in vec3 vPos, vNormal, vObj;
uniform mat4 uModel, uLightVP;
uniform vec3 uEye, uLightPos, uAlbedo, uSky, uGround;
uniform float uWallHeight, uWallOcclusion;
uniform float uLightDistance, uMaxIntensity, uKey, uExposure, uRoughness, uGrain, uGrainScale, uGrainTilt, uGrainRoughness, uGrainTone, uBias, uGrazingFade;
uniform vec2 uNormalOffset;
out vec4 o;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
    vec3 N = normalize(vNormal), V = normalize(uEye - vPos), toLight = uLightPos - vPos, L = normalize(toLight);
    float atten = min(uLightDistance * uLightDistance / dot(toLight, toLight), uMaxIntensity);
    if (dot(N, V) < 0.0) N = -N;
    float ngl = max(dot(N, L), 0.0);
    vec4 shadowPos = uLightVP * vec4(vPos + N * (uNormalOffset.x + uNormalOffset.y * sqrt(1.0 - ngl * ngl)), 1.0);
    vec3 q = vObj * uGrainScale;
    vec3 bump = vec3(noise(q), noise(q + 31.7), noise(q + 67.1)) - 0.5;
    bump += 0.5 * (vec3(noise(q * 2.3 + 11.0), noise(q * 2.3 + 43.0), noise(q * 2.3 + 89.0)) - 0.5);
    bump = mat3(uModel) * bump;
    N = normalize(N + uGrain * uGrainTilt * (bump - dot(bump, N) * N));
    float grain = (noise(q * 1.7 + 5.0) - 0.5) * uGrain;
    float nl = max(dot(N, L), 0.0), nv = max(dot(N, V), 1e-3);
    float vis = visibility(shadowPos, uBias) * smoothstep(0.0, uGrazingFade, ngl);
    vec3 H = normalize(L + V);
    float rough = clamp(uRoughness + grain * uGrainRoughness, 0.05, 1.0);
    float a = rough * rough, a2 = a * a, nh = max(dot(N, H), 0.0);
    float d = a2 / (3.14159 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
    float k = a / 2.0, g = nl / (nl * (1.0 - k) + k) * nv / (nv * (1.0 - k) + k);
    float f = 0.04 + 0.96 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
    float spec = d * g * f / (4.0 * nl * nv + 1e-4);
    vec3 ambient = mix(uGround, uSky, N.y * 0.5 + 0.5);
    vec3 albedo = uAlbedo * (1.0 + grain * uGrainTone);
    float occlusion = 1.0 - uWallOcclusion * (1.0 - smoothstep(0.0, uWallHeight, vObj.y)) * (1.0 - abs(N.y));
    vec3 c = albedo * (ambient * occlusion + uKey * atten * nl * vis) + spec * nl * vis * uKey * atten;
    c = 1.0 - exp(-c * uExposure);
    o = vec4(clamp(pow(c, vec3(1.0 / 2.2)) + dither(), 0.0, 1.0), 1.0);
}`);

    const groundProgram = program(`
layout(location=0) in vec3 aPos;
uniform mat4 uVP, uLightVP;
out vec3 vPos; out vec4 vLight;
void main() { vPos = aPos; vLight = uLightVP * vec4(aPos, 1.0); gl_Position = uVP * vec4(aPos, 1.0); }`, shared + `
in vec3 vPos; in vec4 vLight;
uniform vec3 uShade, uCenter;
uniform float uStrength, uBias, uFieldExtent, uTightRadius, uWideRadius, uContactTight, uContactWide;
uniform sampler2D uEdge;
uniform mat4 uModelInverse;
uniform vec2 uFade;
out vec4 o;
void main() {
    float fade = 1.0 - smoothstep(uFade.x, uFade.y, length(vPos.xz - uCenter.xz));
    vec2 local = abs((uModelInverse * vec4(vPos, 1.0)).xz);
    float edge = texture(uEdge, local / uFieldExtent).r + max(max(local.x, local.y) - uFieldExtent, 0.0);
    float contact = 1.0 - (1.0 - uContactTight * exp(-edge / uTightRadius)) * (1.0 - uContactWide * exp(-edge / uWideRadius));
    float shadowed = (1.0 - visibility(vLight, uBias)) * uStrength * fade;
    float a = max(1.0 - (1.0 - shadowed) * (1.0 - contact) + dither(), 0.0);
    o = vec4(uShade * a, a);
}`);

    const { mapSize } = SCENE.shadow;
    const shadowMap = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, shadowMap);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, mapSize, mapSize);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) {
        gl.texParameteri(gl.TEXTURE_2D, key, value);
    }
    const shadowBuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("Shadow map is not supported");
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const G = 8;
    const ground = buffer(new Float32Array([-G, 0, -G, G, 0, -G, G, 0, G, -G, 0, -G, G, 0, G, -G, 0, G]), 3);
    const slabs = Object.fromEntries([["rounded", 0], ["squircle", SCENE.slab.smoothing]].map(([name, smoothing]) => {
        const points = outline(-SCENE.slab.size / 2, -SCENE.slab.size / 2, SCENE.slab.size, SCENE.slab.size, SCENE.slab.radius, smoothing);
        return [name, { ...buffer(slab(points), 6), points, edge: edgeTexture(points) }];
    }));

    function edgeTexture(points) {
        const { fieldSize: n, fieldExtent: extent } = SCENE.contact;
        const quadrant = points.filter(([x, z]) => x >= -1e-6 && z >= -1e-6);
        const field = new Float32Array(n * n);
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
            const x = (i + 0.5) / n * extent, z = (j + 0.5) / n * extent;
            let best = Infinity, nearest;
            for (const point of quadrant) {
                const d = (x - point[0]) ** 2 + (z - point[1]) ** 2;
                if (d < best) [best, nearest] = [d, point];
            }
            field[j * n + i] = (x - nearest[0]) * nearest[2] + (z - nearest[1]) * nearest[3] > 0 ? Math.sqrt(best) : 0;
        }
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, n, n, 0, gl.RED, gl.FLOAT, field);
        for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) {
            gl.texParameteri(gl.TEXTURE_2D, key, value);
        }
        return texture;
    }

    function program(vertex, fragment) {
        const p = gl.createProgram();
        for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, "#version 300 es\nprecision highp float;\n" + source);
            gl.compileShader(shader);
            gl.attachShader(p, shader);
        }
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
        const uniforms = {};
        for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
            const name = gl.getActiveUniform(p, i).name;
            uniforms[name] = gl.getUniformLocation(p, name);
        }
        return { p, u: uniforms };
    }

    function buffer(data, stride) {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride * 4, 0);
        if (stride > 3) {
            gl.enableVertexAttribArray(1);
            gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride * 4, 12);
        }
        return { vao, count: data.length / stride };
    }

    let hitPath = new Path2D(), hitKey = "", pointer = null;
    const hitContext = document.createElement("canvas").getContext("2d");
    const overShape = e => {
        const box = canvas.getBoundingClientRect();
        return !gl.isContextLost() && hitContext.isPointInPath(hitPath, (e.clientX - box.left) / box.width * 2 - 1, 1 - (e.clientY - box.top) / box.height * 2);
    };
    const updateCursor = () => {
        stage.style.cursor = drag ? "grabbing" : pointer && overShape(pointer) ? "grab" : "";
    };

    function frame() {
        const ratio = Math.min(devicePixelRatio || 1, SCENE.maxPixelRatio);
        const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
        if (!w || !h || gl.isContextLost()) return;
        if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];

        const { light, material, shadow } = SCENE;
        const colors = SCENE.palette[isDark() ? "dark" : "light"];
        const t = camera.target;
        const turn = angle => mul(translate(t[0], 0, t[2]), mul(rotateY(angle), translate(-t[0], 0, -t[2])));
        const model = turn(rad(view.yaw)), modelInverse = turn(-rad(view.yaw));
        const eye = direction(camera.azimuth, camera.elevation + view.pitch).map((v, i) => t[i] + v * camera.distance);
        const viewProjection = mul(perspective(rad(camera.fov), w / h, 0.1, 30), lookAt(eye, t));
        const lightPos = direction(light.azimuth + view.lightYaw, Math.max(light.elevationLimits[0], Math.min(light.elevationLimits[1], light.elevation + view.lightPitch))).map((v, i) => t[i] + v * light.distance);
        const lightViewProjection = mul(perspective(rad(shadow.fov), 1, shadow.near, shadow.far), lookAt(lightPos, t));
        const mesh = slabs[figure.hasAttribute("data-comparing") ? "squircle" : "rounded"];
        const key = `${view.yaw},${view.pitch},${w / h},${mesh.count}`;
        if (key !== hitKey) {
            hitKey = key;
            const matrix = mul(viewProjection, model);
            const projected = mesh.points.flatMap(([x, z]) => [0, SCENE.slab.height].map(y => {
                const v = [x, y, z, 1];
                const clip = [0, 1, 3].map(row => v.reduce((sum, value, column) => sum + matrix[column * 4 + row] * value, 0));
                return [clip[0] / clip[2], clip[1] / clip[2]];
            })).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
            const half = points => {
                const hull = [];
                for (const p of points) {
                    while (hull.length > 1) {
                        const a = hull[hull.length - 2], b = hull[hull.length - 1];
                        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
                        hull.pop();
                    }
                    hull.push(p);
                }
                return hull.slice(0, -1);
            };
            const hull = [...half(projected), ...half(projected.reverse())];
            hitPath = new Path2D();
            hull.forEach(([x, y], i) => i ? hitPath.lineTo(x, y) : hitPath.moveTo(x, y));
            hitPath.closePath();
        }
        updateCursor();

        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowBuffer);
        gl.viewport(0, 0, mapSize, mapSize);
        gl.enable(gl.DEPTH_TEST);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(...shadow.slopeOffset);
        gl.useProgram(depthProgram.p);
        gl.uniformMatrix4fv(depthProgram.u.uModel, false, model);
        gl.uniformMatrix4fv(depthProgram.u.uLightVP, false, lightViewProjection);
        gl.bindVertexArray(mesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
        gl.disable(gl.POLYGON_OFFSET_FILL);

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, w, h);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, shadowMap);

        const u = objectProgram.u;
        gl.useProgram(objectProgram.p);
        gl.uniformMatrix4fv(u.uModel, false, model);
        gl.uniformMatrix4fv(u.uVP, false, viewProjection);
        gl.uniformMatrix4fv(u.uLightVP, false, lightViewProjection);
        gl.uniform3fv(u.uEye, eye);
        gl.uniform3fv(u.uLightPos, lightPos);
        gl.uniform1f(u.uLightDistance, light.distance);
        gl.uniform1f(u.uMaxIntensity, light.maxIntensity);
        gl.uniform3fv(u.uAlbedo, colors.albedo);
        gl.uniform3fv(u.uSky, colors.sky);
        gl.uniform3fv(u.uGround, colors.ground);
        gl.uniform1f(u.uKey, colors.key);
        gl.uniform1f(u.uExposure, colors.exposure);
        gl.uniform1f(u.uWallHeight, SCENE.contact.wallHeight);
        gl.uniform1f(u.uWallOcclusion, colors.wallOcclusion);
        gl.uniform1f(u.uRoughness, material.roughness);
        gl.uniform1f(u.uGrain, material.grain);
        gl.uniform1f(u.uGrainScale, material.grainScale);
        gl.uniform1f(u.uGrainTilt, material.grainTilt);
        gl.uniform1f(u.uGrainRoughness, material.grainRoughness);
        gl.uniform1f(u.uGrainTone, material.grainTone);
        gl.uniform1f(u.uBias, shadow.bias);
        gl.uniform2fv(u.uNormalOffset, shadow.normalOffset);
        gl.uniform1f(u.uGrazingFade, shadow.grazingFade);
        gl.uniform1f(u.uShadowSoft, shadow.softness);
        gl.uniform1i(u.uShadow, 0);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);

        const g = groundProgram.u;
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(groundProgram.p);
        gl.uniformMatrix4fv(g.uVP, false, viewProjection);
        gl.uniformMatrix4fv(g.uLightVP, false, lightViewProjection);
        gl.uniform3fv(g.uShade, colors.shade);
        gl.uniformMatrix4fv(g.uModelInverse, false, modelInverse);
        gl.uniform1f(g.uFieldExtent, SCENE.contact.fieldExtent);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, mesh.edge);
        gl.uniform1i(g.uEdge, 1);
        gl.uniform1f(g.uTightRadius, SCENE.contact.tightRadius);
        gl.uniform1f(g.uWideRadius, SCENE.contact.wideRadius);
        gl.uniform1f(g.uContactTight, colors.contactTight);
        gl.uniform1f(g.uContactWide, colors.contactWide);
        gl.uniform1f(g.uStrength, colors.shadow);
        gl.uniform3fv(g.uCenter, t);
        gl.uniform2fv(g.uFade, shadow.groundFade);
        gl.uniform1f(g.uBias, shadow.groundBias);
        gl.uniform1f(g.uShadowSoft, shadow.groundSoftness);
        gl.uniform1i(g.uShadow, 0);
        gl.bindVertexArray(ground.vao);
        gl.drawArrays(gl.TRIANGLES, 0, ground.count);
        gl.disable(gl.BLEND);

        if (!("ready" in figure.dataset)) figure.dataset.ready = "";
    }

    let queued = 0;
    const render = () => queued ||= requestAnimationFrame(() => { queued = 0; frame(); });

    let drag = null, settle = 0, hoverTarget = null, hoverFrame = 0;
    const clamp = (v, limit) => Math.max(-limit, Math.min(limit, v));
    const stretch = (v, limit) => Math.abs(v) <= limit ? v : Math.sign(v) * (limit + (Math.abs(v) - limit) * SCENE.drag.overshoot);
    const unstretch = (v, limit) => Math.abs(v) <= limit ? v : Math.sign(v) * (limit + (Math.abs(v) - limit) / SCENE.drag.overshoot);

    stage.addEventListener("pointerdown", e => {
        if (e.button !== 0 || drag || !overShape(e)) return;
        cancelAnimationFrame(settle);
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: unstretch(view.yaw - home.yaw, SCENE.drag.yaw), pitch: unstretch(view.pitch - home.pitch, SCENE.drag.pitch) };
        stage.setPointerCapture(e.pointerId);
        updateCursor();
    });
    stage.addEventListener("pointermove", e => {
        if (e.pointerType === "mouse") pointer = e;
        updateCursor();
        if (!drag) {
            if (e.pointerType === "mouse") hoverTo(e);
            return;
        }
        if (e.pointerId !== drag.id) return;
        const scale = SCENE.drag.degreesPerWidth / stage.clientWidth;
        view.yaw = home.yaw + stretch(drag.yaw + (e.clientX - drag.x) * scale, SCENE.drag.yaw);
        view.pitch = home.pitch + stretch(drag.pitch + (e.clientY - drag.y) * scale * SCENE.drag.pitchFactor, SCENE.drag.pitch);
        render();
    });
    const release = e => {
        if (!drag || e.pointerId !== drag.id) return;
        drag = null;
        updateCursor();
        const from = [view.yaw, view.pitch];
        const to = [home.yaw + clamp(from[0] - home.yaw, SCENE.drag.yaw), home.pitch + clamp(from[1] - home.pitch, SCENE.drag.pitch)];
        const start = performance.now();
        const step = now => {
            const p = reducedMotion.matches ? 1 : Math.min(1, (now - start) / SCENE.drag.settleMs);
            const ease = 1 - (1 - p) ** 3;
            view.yaw = from[0] + (to[0] - from[0]) * ease;
            view.pitch = from[1] + (to[1] - from[1]) * ease;
            render();
            if (p < 1) settle = requestAnimationFrame(step);
        };
        settle = requestAnimationFrame(step);
    };
    stage.addEventListener("pointerup", release);
    stage.addEventListener("pointercancel", release);
    stage.addEventListener("lostpointercapture", release);
    stage.addEventListener("pointerleave", e => {
        pointer = null;
        updateCursor();
        if (!drag && e.pointerType === "mouse") hoverTo(null);
    });

    const lightPosition = document.querySelector("#light-position");
    const lightOutput = document.querySelector('output[for="light-position"]');
    document.querySelector(".light-control").hidden = false;
    let manualLight = false;
    lightPosition.addEventListener("input", () => {
        manualLight = true;
        cancelAnimationFrame(hoverFrame);
        view.lightYaw = Number(lightPosition.value);
        view.lightPitch = 0;
        lightOutput.value = `${lightPosition.value}°`;
        lightPosition.style.setProperty("--p", `${(Number(lightPosition.value) + 60) / 120 * 100}%`);
        render();
    });

    function hoverTo(e) {
        if (manualLight) return;
        if (e) {
            const box = stage.getBoundingClientRect();
            const x = clamp((e.clientX - box.left) / box.width * 2 - 1, 1);
            const y = clamp((e.clientY - box.top) / box.height * 2 - 1, 1);
            hoverTarget = { lightYaw: home.lightYaw + x * SCENE.hover.yaw, lightPitch: home.lightPitch - y * SCENE.hover.pitch };
        } else hoverTarget = { lightYaw: home.lightYaw, lightPitch: home.lightPitch };
        cancelAnimationFrame(hoverFrame);
        hoverFrame = requestAnimationFrame(follow);
    }
    function follow() {
        const k = reducedMotion.matches ? 1 : SCENE.hover.follow;
        let moving = false;
        for (const key in hoverTarget) {
            const d = hoverTarget[key] - view[key];
            view[key] = Math.abs(d) < 0.01 ? hoverTarget[key] : view[key] + d * k;
            moving ||= view[key] !== hoverTarget[key];
        }
        render();
        if (moving) hoverFrame = requestAnimationFrame(follow);
    }

    compare.hidden = false;
    setupCompareButton(figure, render);
    new ResizeObserver(render).observe(canvas);
    prefersDark.addEventListener("change", render);
    document.addEventListener("themechange", render);
    canvas.addEventListener("webglcontextlost", () => {
        delete figure.dataset.ready;
        document.querySelector(".light-control").hidden = true;
        compare.hidden = true;
        syncFallback();
    });
}

function slab(points) {
    const { height } = SCENE.slab;
    const v = [];
    const vertex = (...values) => v.push(...values);
    for (let i = 0; i < points.length; i++) {
        const [x0, z0, nx0, nz0] = points[i], [x1, z1, nx1, nz1] = points[(i + 1) % points.length];
        const a = [x0, 0, z0, nx0, 0, nz0], b = [x1, 0, z1, nx1, 0, nz1], c = [x1, height, z1, nx1, 0, nz1], d = [x0, height, z0, nx0, 0, nz0];
        vertex(...a, ...b, ...c, ...a, ...c, ...d);
        vertex(0, height, 0, 0, 1, 0, x0, height, z0, 0, 1, 0, x1, height, z1, 0, 1, 0);
    }
    return new Float32Array(v);
}

function outline(x, y, width, height, radius, smoothing) {
    const points = [];
    let current, start;
    const push = (px, py, tx, ty) => {
        const l = Math.hypot(tx, ty);
        if (l > 1e-9) points.push([px, py, ty / l, -tx / l]);
    };
    const line = (a, b) => {
        const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.01));
        for (let i = 0; i <= n; i++) push(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, b[0] - a[0], b[1] - a[1]);
    };
    squircle({
        moveTo(px, py) { current = start = [px, py]; },
        lineTo(px, py) { line(current, [px, py]); current = [px, py]; },
        bezierCurveTo(x1, y1, x2, y2, px, py) {
            const [x0, y0] = current;
            for (let i = 0; i <= 96; i++) {
                const t = i / 96, u = 1 - t;
                push(
                    u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * px,
                    u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * py,
                    3 * u * u * (x1 - x0) + 6 * u * t * (x2 - x1) + 3 * t * t * (px - x2),
                    3 * u * u * (y1 - y0) + 6 * u * t * (y2 - y1) + 3 * t * t * (py - y2),
                );
            }
            current = [px, py];
        },
        arc(cx, cy, r, a0, a1) {
            const n = Math.max(2, Math.ceil((a1 - a0) / 0.008));
            for (let i = 0; i <= n; i++) {
                const a = a0 + (a1 - a0) * i / n;
                push(cx + r * Math.cos(a), cy + r * Math.sin(a), -Math.sin(a), Math.cos(a));
            }
            current = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
        },
        closePath() { line(current, start); },
    }, x, y, width, height, radius, smoothing);
    return points;
}

function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = s;
    }
    return o;
}

function perspective(fov, aspect, near, far) {
    const t = 1 / Math.tan(fov / 2);
    return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
}

function lookAt(eye, target) {
    const z = normalize(sub(eye, target)), x = normalize(cross([0, 1, 0], z)), y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}

function translate(x, y, z) {
    return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}

function rotateY(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}

function direction(azimuth, elevation) {
    const a = rad(azimuth), e = rad(elevation);
    return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
}

const rad = degrees => degrees * Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = a => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

if (gl) {
    try {
        setup();
    } catch {
        delete figure.dataset.ready;
    }
}
