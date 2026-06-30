const http = require("node:http");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { URL } = require("node:url");

const port = process.env.PORT || 3000;
const root = __dirname;

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

function send(res, statusCode, body, headers = {}) {
  res.writeHead(statusCode, {
    "Access-Control-Allow-Origin": "*",
    ...headers,
  });
  res.end(body);
}

async function serveStatic(req, res, pathname) {
  const safePath = (pathname === "/" ? "index.html" : pathname).replace(/^\/+/, "");
  const filePath = path.join(root, safePath);

  if (!filePath.startsWith(root)) {
    send(res, 403, "Forbidden");
    return;
  }

  try {
    const content = await readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    send(res, 200, content, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600",
    });
  } catch {
    try {
      const content = await readFile(path.join(root, "index.html"));
      send(res, 200, content, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-cache",
      });
    } catch (error) {
      send(res, 500, `Không thể tải ứng dụng: ${error.message}`);
    }
  }
}

async function proxyHistoricalQuote(req, res, ticker, searchParams) {
  const page = searchParams.get("page") || "0";
  const size = searchParams.get("size") || "100";
  const upstream = new URL(
    `https://api2.simplize.vn/api/historical/quote/prices/${encodeURIComponent(
      ticker.toUpperCase()
    )}`
  );
  upstream.searchParams.set("page", page);
  upstream.searchParams.set("size", size);

  try {
    const response = await fetch(upstream);
    const body = await response.text();
    send(res, response.status, body, {
      "Content-Type": response.headers.get("content-type") || "application/json; charset=utf-8",
      "Cache-Control": "no-cache",
    });
  } catch (error) {
    send(res, 502, JSON.stringify({ status: 502, message: error.message, data: [] }), {
      "Content-Type": "application/json; charset=utf-8",
    });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const { pathname } = url;

  if (pathname === "/api/foreign" || pathname.startsWith("/api/foreign/")) {
    const tickerFromPath = pathname.startsWith("/api/foreign/") ? pathname.split("/").pop() : "";
    const ticker = tickerFromPath || url.searchParams.get("ticker") || "";
    if (!ticker) {
      send(res, 400, JSON.stringify({ status: 400, message: "Cần có mã cổ phiếu", data: [] }), {
        "Content-Type": "application/json; charset=utf-8",
      });
      return;
    }

    await proxyHistoricalQuote(req, res, ticker, url.searchParams);
    return;
  }

  await serveStatic(req, res, pathname);
});

server.listen(port, () => {
  console.log(`Bảng dòng tiền khối ngoại đang chạy tại http://localhost:${port}`);
});
