// 太陽系の地図（web/lab/solar-map/）の機体の絵を、自作の3D模型（web/js/far/models.js）から作る。
// 模型を直したら作り直す：node scripts/build-map-icons.mjs
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { extname, join, normalize } from "node:path";
const { chromium } = createRequire("/opt/node-tools/node_modules/")("playwright");

const OUT = "web/lab/solar-map/craft";
const SIZE = 176; // 画面では 44px ほど。くっきり見えるように4倍
const MIME = { ".js": "text/javascript", ".html": "text/html" };
const server = createServer((req, res) => {
  if (req.url === "/") { res.setHeader("content-type", "text/html"); return res.end("<!doctype html><body>"); }
  try {
    const path = join("web", normalize(new URL(req.url, "http://x").pathname));
    const body = readFileSync(path);
    res.setHeader("content-type", MIME[extname(path)] ?? "application/octet-stream");
    res.end(body);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(e));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const shots = await page.evaluate(async (size) => {
    const THREE = await import("/vendor/three-r128.min.js");
    const { makeKit, MODELS } = await import("/js/far/models.js");
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(size, size);
    renderer.outputEncoding = THREE.sRGBEncoding;
    const kit = makeKit(THREE), out = {};
    for (const id of Object.keys(MODELS)) {
      const scene = new THREE.Scene();
      const key = new THREE.DirectionalLight(0xfff4e0, 2.8); key.position.set(3, 4, 5);
      const rim = new THREE.DirectionalLight(0x8fc8ff, 1.2); rim.position.set(-4, -1, 2);
      scene.add(key, rim, new THREE.AmbientLight(0x9fb4d0, 0.9));
      const g = MODELS[id](THREE, kit);
      const turn = new THREE.Group(); turn.add(g); turn.rotation.set(0.45, -0.6, 0); scene.add(turn);
      const box = new THREE.Box3().setFromObject(turn), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
      const half = Math.max(s.x, s.y) / 2 * 1.04;
      const cam = new THREE.PerspectiveCamera(8, 1, 0.1, 200);
      cam.position.set(c.x, c.y, c.z + half / Math.tan(4 * Math.PI / 180) + s.z / 2); cam.lookAt(c);
      renderer.render(scene, cam);
      out[id] = renderer.domElement.toDataURL("image/webp", 0.86);
    }
    return out;
  }, SIZE);
  mkdirSync(OUT, { recursive: true });
  for (const [id, url] of Object.entries(shots)) {
    const buf = Buffer.from(url.split(",")[1], "base64");
    writeFileSync(join(OUT, `${id}.webp`), buf);
    console.log(`${id}.webp ${(buf.length / 1024).toFixed(1)}KB`);
  }
} finally { await browser.close(); server.close(); }
