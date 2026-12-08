import { FilesetResolver, GestureRecognizer } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";

const $ = (id) => document.getElementById(id);
const video = $("video"), canvas = $("out"), ctx = canvas.getContext("2d");
const statusEl = $("status");
let facing = "user", recognizer = null, stream = null;

// ---------- Kamera ----------
async function startCamera() {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  });
  video.srcObject = stream;
  await video.play();
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
}

async function loadModel() {
  const fileset = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
  );
  recognizer = await GestureRecognizer.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
      delegate: "GPU",
    },
    runningMode: "VIDEO",
    numHands: 6, // mendukung beberapa orang sekaligus
  });
}

// ---------- Deteksi gestur ----------
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function isHeart(hands) {
  // dua tangan: ujung jempol saling dekat & ujung telunjuk saling dekat (bentuk hati)
  let best = null;
  for (let i = 0; i < hands.length; i++)
    for (let j = i + 1; j < hands.length; j++) {
      const A = hands[i], B = hands[j];
      const size = Math.max(d(A[0], A[9]), d(B[0], B[9]));
      const thumbs = d(A[4], B[4]), idx = d(A[8], B[8]);
      if (thumbs < size * 0.9 && idx < size * 0.9) {
        const cx = (A[4].x + B[4].x + A[8].x + B[8].x) / 4;
        const cy = (A[4].y + B[4].y + A[8].y + B[8].y) / 4;
        best = { x: cx, y: cy, s: size };
      }
    }
  return best;
}

let rainLevel = 0;      // 0..1, naik-turun halus
let heartHold = 0;
const hearts = [];

function detect(now) {
  const r = recognizer.recognizeForVideo(video, now);
  const lm = r.landmarks || [];
  const thumbDown = (r.gestures || []).some((g) => g[0] && g[0].categoryName === "Thumb_Down" && g[0].score > 0.5);
  rainLevel += ((thumbDown ? 1 : 0) - rainLevel) * (thumbDown ? 0.15 : 0.08);

  const h = lm.length >= 2 ? isHeart(lm) : null;
  if (h) {
    heartHold = Math.min(heartHold + 1, 30);
    if (heartHold > 4 && Math.random() < 0.7) spawnHearts(h);
  } else heartHold = Math.max(0, heartHold - 1);

  statusEl.textContent = thumbDown ? "👎 hujan glitch" : h ? "🫶 hati!" : "Tunjukkan gesturmu";
}

// ---------- Efek: hati ----------
function spawnHearts(h) {
  const n = 2 + (Math.random() * 2) | 0;
  for (let i = 0; i < n; i++)
    hearts.push({
      x: (facing === "user" ? 1 - h.x : h.x) * canvas.width + (Math.random() - 0.5) * 60,
      y: h.y * canvas.height,
      vx: (Math.random() - 0.5) * 3,
      vy: -2 - Math.random() * 4,
      s: 22 + Math.random() * 50,
      rot: (Math.random() - 0.5) * 0.8,
      life: 1,
    });
}

function drawHeart(x, y, s, rot, alpha) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = alpha;
  ctx.shadowColor = "rgba(255,40,70,.9)"; ctx.shadowBlur = s * 0.6;
  const g = ctx.createRadialGradient(-s * 0.2, -s * 0.3, s * 0.1, 0, 0, s);
  g.addColorStop(0, "#ff8a8a"); g.addColorStop(0.5, "#ff2d3d"); g.addColorStop(1, "#c4001a");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.35);
  ctx.bezierCurveTo(-s * 0.9, -s * 0.2, -s * 0.5, -s * 0.8, 0, -s * 0.35);
  ctx.bezierCurveTo(s * 0.5, -s * 0.8, s * 0.9, -s * 0.2, 0, s * 0.35);
  ctx.fill();
  ctx.restore();
}

function drawHearts() {
  for (let i = hearts.length - 1; i >= 0; i--) {
    const p = hearts[i];
    p.x += p.vx; p.y += p.vy; p.vy += 0.02; p.life -= 0.006; p.rot += p.vx * 0.004;
    if (p.life <= 0 || p.y < -80) { hearts.splice(i, 1); continue; }
    drawHeart(p.x, p.y, p.s, p.rot, Math.min(1, p.life * 2));
  }
}

// ---------- Efek: hujan / glitch vertikal ----------
const COLS = 140;
let drops = [];
function resetDrops() {
  drops = Array.from({ length: COLS }, () => ({ len: 0, speed: 0.5 + Math.random() * 2.5, w: 1 + Math.random() * 3, y0: Math.random() }));
}
resetDrops();

function drawRain(level) {
  if (level < 0.02) return;
  const W = canvas.width, H = canvas.height, cw = W / COLS;
  // kabur & pudar seperti di video
  ctx.save();
  ctx.globalAlpha = level * 0.35;
  ctx.filter = `blur(${(level * 5).toFixed(1)}px)`;
  ctx.drawImage(canvas, 0, 0);
  ctx.restore();
  // streak: ambil warna satu baris piksel lalu tarik ke bawah
  for (let i = 0; i < COLS; i++) {
    const c = drops[i];
    c.len += c.speed * 0.012 * level;
    if (c.len > 1.3) { c.len = 0; c.speed = 0.5 + Math.random() * 2.5; c.y0 = Math.random() * 0.4; }
    const x = (i + 0.5) * cw, y = c.y0 * H, h = Math.min(H - y, c.len * H);
    if (h < 4) continue;
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.15, `rgba(255,255,255,${0.55 * level})`);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    const sw = Math.max(1.5, c.w * cw * 0.5);
    ctx.fillRect(x - sw / 2, y, sw, h);
  }
  // sedikit gelap + desaturasi
  ctx.fillStyle = `rgba(20,24,28,${level * 0.25})`;
  ctx.fillRect(0, 0, W, H);
}

// ---------- Loop ----------
let last = -1;
function frame() {
  requestAnimationFrame(frame);
  if (!video.videoWidth) return;
  if (canvas.width !== video.videoWidth) { canvas.width = video.videoWidth; canvas.height = video.videoHeight; }
  const W = canvas.width, H = canvas.height;

  // gambar video (mirror untuk kamera depan)
  ctx.save();
  if (facing === "user") { ctx.translate(W, 0); ctx.scale(-1, 1); }
  ctx.drawImage(video, 0, 0, W, H);
  ctx.restore();

  if (recognizer && video.currentTime !== last) {
    last = video.currentTime;
    detect(performance.now());
  }
  drawRain(rainLevel);
  drawHearts();
}

// ---------- UI ----------
$("go").onclick = async () => {
  try {
    await startCamera();
    $("start").classList.add("hidden");
    await loadModel();
    statusEl.textContent = "Tunjukkan gesturmu";
    frame();
  } catch (e) {
    statusEl.textContent = "Gagal: " + e.message;
    $("start").classList.remove("hidden");
  }
};
$("flip").onclick = async () => { facing = facing === "user" ? "environment" : "user"; await startCamera(); };
$("snap").onclick = () => {
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png"); a.download = "gesture-filter.png"; a.click();
};
let rec = null, chunks = [];
$("rec").onclick = () => {
  if (rec && rec.state === "recording") { rec.stop(); return; }
  const s = canvas.captureStream(30);
  rec = new MediaRecorder(s, { mimeType: MediaRecorder.isTypeSupported("video/webm") ? "video/webm" : "" });
  chunks = [];
  rec.ondataavailable = (e) => chunks.push(e.data);
  rec.onstop = () => {
    $("rec").classList.remove("on");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(chunks, { type: "video/webm" }));
    a.download = "gesture-filter.webm"; a.click();
  };
  rec.start(); $("rec").classList.add("on");
};
