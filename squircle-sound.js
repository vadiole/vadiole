export function setupCompareSound() {
    let context;
    let buffers;
    let gain;

    if (window.AudioContext) {
        context = new AudioContext({ latencyHint: "interactive" });
        gain = context.createGain();
        gain.gain.value = 0.2625;
        gain.connect(context.destination);
        Promise.all(["down", "up"].map(async name => {
            const response = await fetch(`asset/sound/compare-${name}.wav`);
            if (!response.ok) throw new Error(`Click sound request failed: ${response.status}`);
            return context.decodeAudioData(await response.arrayBuffer());
        })).then(decoded => {
            buffers = decoded;
        }).catch(error => console.warn("Compare sound unavailable", error));
    }

    return function play(active) {
        if (!context) return;
        if (context.state === "suspended") {
            context.resume().catch(error => console.warn("Compare sound could not resume", error));
        }
        if (!buffers || document.hidden) return;
        const source = context.createBufferSource();
        source.buffer = buffers[active ? 0 : 1];
        source.connect(gain);
        source.onended = () => source.disconnect();
        source.start();
    };
}
