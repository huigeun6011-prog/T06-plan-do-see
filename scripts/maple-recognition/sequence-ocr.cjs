const { chromium } = require("playwright-core");
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");

const imagePath = process.argv[2];
const corePath = "/ocr-core";

async function main() {
  if (!imagePath || process.argv.length !== 3) {
    throw new Error("Usage: node scripts/maple-recognition/sequence-ocr.cjs <sequence.png>");
  }

  const imageBytes = await fs.readFile(imagePath);
  const files = new Map([
    ["/tesseract.js", require.resolve("tesseract.js/dist/tesseract.min.js")],
    ["/worker.js", require.resolve("tesseract.js/dist/worker.min.js")],
    ["/kor.traineddata.gz", require.resolve("@tesseract.js-data/kor/4.0.0_best_int/kor.traineddata.gz")],
    ["/eng.traineddata.gz", require.resolve("@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz")],
  ]);
  const coreFolder = path.dirname(require.resolve("tesseract.js-core/package.json"));
  for (const name of await fs.readdir(coreFolder)) {
    if (/^tesseract-core(?:-[a-z0-9]+)*\.wasm(?:\.js)?$/.test(name)) {
      files.set(`${corePath}/${name}`, path.join(coreFolder, name));
    }
  }
  const types = {
    ".js": "application/javascript",
    ".wasm": "application/wasm",
    ".gz": "application/octet-stream",
  };
  const server = http.createServer(async (request, response) => {
    try {
      if (request.url === "/") {
        response.setHeader("Content-Type", "text/html");
        return response.end('<script src="/tesseract.js"></script>');
      }
      if (request.url === "/sequence.png") {
        response.setHeader("Content-Type", "image/png");
        return response.end(imageBytes);
      }
      const file = files.get(request.url);
      if (file) {
        response.setHeader("Content-Type", types[path.extname(file)]);
        return response.end(await fs.readFile(file));
      }
      response.writeHead(404).end();
    } catch {
      response.writeHead(500).end();
    }
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  let browser;
  try {
    browser = await chromium.launch({ channel: process.env.MAPLE_OCR_CHANNEL || "msedge" });
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    const output = await page.evaluate(async ({ corePath }) => {
      const image = new Image();
      image.src = "/sequence.png";
      await image.decode();
      if (image.naturalWidth !== 1920 || image.naturalHeight !== 1080) {
        throw new Error("The prototype expects a 1920 x 1080 screenshot");
      }
      const worker = await Tesseract.createWorker(["kor", "eng"], 1, {
        workerPath: "/worker.js",
        corePath,
        langPath: location.origin,
      });
      async function read(x, y, width, height, threshold) {
        const canvas = document.createElement("canvas");
        const scale = 4;
        const pad = 20;
        const w = width * scale;
        const h = height * scale;
        canvas.width = w + pad * 2;
        canvas.height = h + pad * 2;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, x, y, width, height, pad, pad, w, h);
        if (threshold !== null) {
          const data = ctx.getImageData(pad, pad, w, h);
          for (let i = 0; i < data.data.length; i += 4) {
            const value = data.data[i + 1] > threshold && data.data[i + 2] > threshold ? 0 : 255;
            data.data[i] = data.data[i + 1] = data.data[i + 2] = value;
          }
          ctx.putImageData(data, pad, pad);
        }
        const { data } = await worker.recognize(canvas);
        return { text: data.text.trim().replace(/\s*\n\s*/g, " "), confidence: data.confidence };
      }
      try {
        await worker.setParameters({ tessedit_pageseg_mode: "7" });
        const names = [];
        for (const [index, y] of [205, 330, 455, 580, 706].entries()) {
          const attempts = [];
          for (const threshold of [null, 125, 155, 180, 205]) {
            const lines = index === 2
              ? [await read(560, y - 18, 33, 18, threshold), await read(560, y, 33, 18, threshold)]
              : [await read(560, y - 11, 33, 23, threshold)];
            attempts.push({ threshold, lines });
          }
          names.push({ row: index + 1, attempts });
        }
        return { names };
      } finally {
        await worker.terminate();
      }
    }, { corePath });
    console.log(JSON.stringify(output, null, 2));
  } finally {
    try {
      await browser?.close();
    } finally {
      server.close();
    }
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
