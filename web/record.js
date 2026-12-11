function mimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  const types = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm",
    "video/mp4",
  ];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

function recorderOptions(type) {
  const options = {
    videoBitsPerSecond: 6_000_000,
    audioBitsPerSecond: 192000,
  };
  if (type) options.mimeType = type;
  return options;
}

export function downloadTake(blob) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const ext = (blob.type || "").includes("mp4") ? "mp4" : "webm";
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = `throwing_hands_${stamp}.${ext}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function createRecorder(audio, output) {
  const picture = document.createElement("canvas");
  const pictureCtx = picture.getContext("2d");
  let recorder = null;
  let dest = null;
  let chordSend = null;
  let micStream = null;
  let canvasStream = null;
  let active = false;
  let starting = false;
  let chunks = [];

  function fit(source) {
    const scale = Math.min(1280 / source.width, 720 / source.height, 1);
    picture.width = Math.max(2, Math.floor((source.width * scale) / 2) * 2);
    picture.height = Math.max(2, Math.floor((source.height * scale) / 2) * 2);
  }

  function paint(source) {
    pictureCtx.imageSmoothingEnabled = true;
    pictureCtx.imageSmoothingQuality = "high";
    pictureCtx.drawImage(source, 0, 0, picture.width, picture.height);
  }

  function teardown() {
    active = false;
    if (chordSend) {
      try { output.disconnect(chordSend); } catch { /* already disconnected */ }
    }
    chordSend = null;
    dest = null;
    if (micStream) {
      for (const track of micStream.getTracks()) track.stop();
      micStream = null;
    }
    if (canvasStream) {
      for (const track of canvasStream.getTracks()) track.stop();
      canvasStream = null;
    }
    recorder = null;
    chunks = [];
  }

  return {
    get active() { return active; },
    draw(source) {
      if (!active || !picture.width) return;
      paint(source);
    },
    async start(source) {
      if (active || starting) return { mic: Boolean(micStream) };
      if (!source.width || typeof MediaRecorder === "undefined") {
        throw new Error("recording unavailable");
      }
      starting = true;
      try {
        fit(source);
        paint(source);
        const mix = audio.createGain();
        mix.gain.value = 0.9;
        const limiter = audio.createDynamicsCompressor();
        limiter.threshold.value = -1.5;
        limiter.knee.value = 0;
        limiter.ratio.value = 20;
        limiter.attack.value = 0.002;
        limiter.release.value = 0.08;
        dest = audio.createMediaStreamDestination();
        mix.connect(limiter);
        limiter.connect(dest);
        chordSend = audio.createGain();
        chordSend.gain.value = 0.32;
        output.connect(chordSend);
        chordSend.connect(mix);
        let mic = false;
        try {
          micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
              channelCount: 1,
            },
            video: false,
          });
          const node = audio.createMediaStreamSource(micStream);
          const voice = audio.createBiquadFilter();
          voice.type = "highpass";
          voice.frequency.value = 80;
          voice.Q.value = 0.7;
          const micGain = audio.createGain();
          micGain.gain.value = 1.85;
          node.connect(voice);
          voice.connect(micGain);
          micGain.connect(mix);
          mic = true;
        } catch {
          micStream = null;
        }
        canvasStream = picture.captureStream(30);
        const type = mimeType();
        const tracks = [...canvasStream.getVideoTracks(), ...dest.stream.getAudioTracks()];
        try {
          recorder = new MediaRecorder(new MediaStream(tracks), recorderOptions(type));
        } catch {
          recorder = new MediaRecorder(new MediaStream(tracks), type ? { mimeType: type } : undefined);
        }
        chunks = [];
        recorder.addEventListener("dataavailable", (event) => {
          if (event.data && event.data.size) chunks.push(event.data);
        });
        recorder.start(250);
        active = true;
        return { mic };
      } catch (err) {
        teardown();
        throw err;
      } finally {
        starting = false;
      }
    },
    stop() {
      const current = recorder;
      if (!current || current.state === "inactive") {
        teardown();
        return Promise.resolve(null);
      }
      return new Promise((resolve) => {
        current.addEventListener("stop", () => {
          const type = current.mimeType || "video/webm";
          const blob = new Blob(chunks, { type });
          teardown();
          resolve(blob.size ? blob : null);
        }, { once: true });
        current.stop();
      });
    },
  };
}
