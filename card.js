const https = require("https");
const http = require("http");

function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https") ? https : http;
    client
      .get(url, { headers: { "User-Agent": "Mozilla/5.0" } }, (res) => {
        // follow redirects
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return fetchUrl(res.headers.location).then(resolve).catch(reject);
        }
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => resolve(data));
      })
      .on("error", reject);
  });
}

function extractMeta(html) {
  const get = (prop) => {
    const match =
      html.match(new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']+)["']`, "i")) ||
      html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${prop}["']`, "i"));
    return match ? match[1] : null;
  };
  const getTitle = () => {
    const m = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    return m ? m[1].replace(" | Medium", "").replace(" - Medium", "").trim() : null;
  };

  return {
    title: get("og:title") || getTitle() || "Untitled",
    subtitle: get("og:description") || "",
    image: get("og:image") || null,
  };
}

// Wrap long text into lines
function wrapText(text, maxChars) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    if ((line + " " + word).trim().length > maxChars) {
      if (line) lines.push(line.trim());
      line = word;
    } else {
      line = (line + " " + word).trim();
    }
  }
  if (line) lines.push(line.trim());
  return lines;
}

function buildSvg({ title, subtitle, imageDataUri }) {
  const W = 600;
  const COVER_H = 200;
  const CARD_H = 310;

  // Wrap title (max ~38 chars per line, max 2 lines)
  const titleLines = wrapText(title, 42).slice(0, 2);
  const titleY = [242, 262];

  // Wrap subtitle (max ~72 chars per line, max 2 lines)
  const subLines = wrapText(subtitle, 74).slice(0, 2);
  const subStartY = titleLines.length === 2 ? 282 : 268;

  const titleElements = titleLines
    .map(
      (line, i) =>
        `<text x="22" y="${titleY[i]}" font-family="Georgia, 'Times New Roman', serif" font-size="15.5" font-weight="700" fill="#c0caf5" letter-spacing="0.1">${escXml(line)}</text>`
    )
    .join("\n");

  const subElements = subLines
    .map(
      (line, i) =>
        `<text x="22" y="${subStartY + i * 17}" font-family="Georgia, 'Times New Roman', serif" font-size="11.5" fill="#565f89">${escXml(line)}</text>`
    )
    .join("\n");

  const coverContent = imageDataUri
    ? `<image href="${imageDataUri}" x="0" y="0" width="${W}" height="${COVER_H}" preserveAspectRatio="xMidYMid slice"/>`
    : `<rect width="${W}" height="${COVER_H}" fill="#0a3d2e"/>`;

  return `<svg width="${W}" height="${CARD_H}" viewBox="0 0 ${W} ${CARD_H}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
  <defs>
    <linearGradient id="cardBg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1a1b2e"/>
      <stop offset="100%" stop-color="#16213e"/>
    </linearGradient>
    <linearGradient id="fadeOut" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1a1b2e" stop-opacity="0"/>
      <stop offset="100%" stop-color="#1a1b2e" stop-opacity="1"/>
    </linearGradient>
    <clipPath id="cardClip"><rect width="${W}" height="${CARD_H}" rx="14"/></clipPath>
    <clipPath id="coverClip"><rect width="${W}" height="${COVER_H}"/></clipPath>
  </defs>

  <!-- Card bg -->
  <rect width="${W}" height="${CARD_H}" rx="14" fill="url(#cardBg)" clip-path="url(#cardClip)"/>

  <!-- Cover image -->
  <g clip-path="url(#coverClip)">
    ${coverContent}
    <!-- fade to card bg at bottom -->
    <rect width="${W}" height="80" y="${COVER_H - 80}" fill="url(#fadeOut)"/>
  </g>

  <!-- Divider -->
  <line x1="0" y1="${COVER_H}" x2="${W}" y2="${COVER_H}" stroke="#2a2d3e" stroke-width="1"/>

  <!-- Medium logo -->
  <text x="22" y="${COVER_H + 24}" font-family="Georgia, serif" font-size="14" font-weight="700" fill="#c0caf5" opacity="0.4">M</text>
  <text x="36" y="${COVER_H + 24}" font-family="'SF Mono', monospace" font-size="9" fill="#565f89" opacity="0.7">medium.com</text>

  <!-- Title -->
  ${titleElements}

  <!-- Subtitle -->
  ${subElements}

  <!-- Bottom tag + CTA -->
  <rect x="22" y="${CARD_H - 30}" width="58" height="17" rx="8" fill="#9ece6a" fill-opacity="0.1"/>
  <text x="31" y="${CARD_H - 18}" font-family="'SF Mono', monospace" font-size="9" fill="#9ece6a" opacity="0.85">climate</text>

  <rect x="86" y="${CARD_H - 30}" width="22" height="17" rx="8" fill="#7aa2f7" fill-opacity="0.1"/>
  <text x="93" y="${CARD_H - 18}" font-family="'SF Mono', monospace" font-size="9" fill="#7aa2f7" opacity="0.85">AI</text>

  <text x="${W - 22}" y="${CARD_H - 18}" font-family="'SF Mono', monospace" font-size="9.5" fill="#7aa2f7" opacity="0.7" text-anchor="end">read on medium →</text>

  <!-- Card border -->
  <rect width="${W}" height="${CARD_H}" rx="14" fill="none" stroke="#2a2d3e" stroke-width="1.5"/>
  <rect width="${W}" height="${CARD_H}" rx="14" fill="none" stroke="#7aa2f7" stroke-width="0.5" opacity="0.15"/>
</svg>`;
}

function escXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function fetchImageAsDataUri(imageUrl) {
  try {
    return await new Promise((resolve, reject) => {
      const client = imageUrl.startsWith("https") ? https : http;
      client.get(imageUrl, { headers: { "User-Agent": "Mozilla/5.0" } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return fetchImageAsDataUri(res.headers.location).then(resolve).catch(reject);
        }
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const buf = Buffer.concat(chunks);
          const mime = res.headers["content-type"] || "image/jpeg";
          resolve(`data:${mime};base64,${buf.toString("base64")}`);
        });
      }).on("error", reject);
    });
  } catch {
    return null;
  }
}

module.exports = async (req, res) => {
  const { url } = req.query;

  if (!url) {
    return res.status(400).send("Missing ?url= parameter");
  }

  try {
    // 1. Fetch the Medium post HTML
    const html = await fetchUrl(decodeURIComponent(url));

    // 2. Extract OG meta tags
    const { title, subtitle, image } = extractMeta(html);

    // 3. Fetch cover image and encode as base64 data URI
    //    (needed because SVG <image> can't load cross-origin URLs in GitHub)
    const imageDataUri = image ? await fetchImageAsDataUri(image) : null;

    // 4. Build SVG
    const svg = buildSvg({ title, subtitle, imageDataUri });

    // Cache for 1 hour
    res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate");
    res.setHeader("Content-Type", "image/svg+xml");
    res.send(svg);
  } catch (err) {
    res.status(500).send("Error: " + err.message);
  }
};
