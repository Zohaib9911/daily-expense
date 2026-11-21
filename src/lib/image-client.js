// Browser-only. Makes a phone photo small BEFORE it is uploaded (a phone photo is 3 to 12 MB; the shop only needs a clear
// picture of a bill or a piece of furniture). A photo is shrunk to at most 1280 px on its long side and saved as a JPEG of
// about 150 to 350 KB, so it uploads quickly even on a weak mobile connection and loads quickly when it is shown. The server
// then makes its own 1200 px copy and a small thumbnail.

const MAX_SIDE = 1280; // long side in pixels
const TARGET_BYTES = 350 * 1024; // aim for at most this size
const MAX_UPLOAD_BYTES = 9 * 1024 * 1024; // never send more than this (the server accepts 10 MB)

const toBlob = (canvas, quality) => new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

function draw(bitmap, side) {
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // transparent PNGs become white, not black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Returns a smaller JPEG Blob (or the original file when it is already small enough). Steps: resize to 1280 px, then lower the
 * JPEG quality (0.8 down to 0.5) until it is under about 350 KB, then, if it is still big, resize further.
 * If the browser can't read the picture at all, a small original is sent as it is and a big one is refused with a clear message.
 */
export async function shrinkImage(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }); // also fixes sideways phone photos
  } catch {
    if (file.size <= TARGET_BYTES * 4) return file; // small enough to let the server try
    throw new Error("This photo could not be prepared on your phone. Please take the photo again, or choose a JPEG or PNG picture.");
  }

  try {
    let best = null;
    for (const side of [MAX_SIDE, 1000, 800]) {
      const canvas = draw(bitmap, side);
      for (const quality of [0.8, 0.7, 0.6, 0.5]) {
        const blob = await toBlob(canvas, quality);
        if (!blob) continue;
        if (!best || blob.size < best.size) best = blob;
        if (blob.size <= TARGET_BYTES) return blob.size < file.size ? blob : file;
      }
    }
    // Could not reach the target, use the smallest we made (still far smaller than the original photo).
    if (best && best.size < file.size) return best;
    return file;
  } finally {
    bitmap.close?.();
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Messages for the problems people can actually fix. The server's own message is used when it sent one.
function httpMessage(status, serverMessage) {
  if (status === 401) return "Your session has ended. Please sign in again.";
  if (status === 403) return "You do not have permission to upload photos.";
  if (status === 413) return "The photo is too large. Please choose a smaller one.";
  if (status === 415 || status === 400) return serverMessage || "That file could not be used as a photo.";
  return serverMessage || "The server could not save the photo. Please try again.";
}

const RETRY_STATUS = new Set([408, 429, 500, 502, 503, 504]);
const ATTEMPTS = 3;
const ATTEMPT_TIMEOUT_MS = 60_000;

/**
 * Shrink a photo and upload it to /api/upload. Returns { url, thumbUrl }; throws an Error with a readable message.
 * A failed connection, a timeout or a busy server is retried twice before giving up.
 * `onStatus(text)` (optional) reports what is happening ("Shrinking the photo...", "Uploading...", "Trying again...").
 */
export async function uploadReceipt(file, { onStatus } = {}) {
  onStatus?.("Preparing the photo...");
  const blob = await shrinkImage(file);
  if (blob.size > MAX_UPLOAD_BYTES) throw new Error("The photo is too large. Please choose a smaller one.");

  let lastError = new Error("Could not upload the photo. Please try again.");
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    onStatus?.(attempt === 1 ? "Uploading..." : `Connection problem, trying again (${attempt} of ${ATTEMPTS})...`);
    const body = new FormData();
    body.append("file", blob, "photo.jpg");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
    try {
      const res = await fetch("/api/upload", { method: "POST", body, signal: controller.signal });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return data;
      lastError = new Error(httpMessage(res.status, data.error));
      if (!RETRY_STATUS.has(res.status)) throw lastError; // a real answer such as "not a valid image": retrying won't help
    } catch (err) {
      if (err === lastError) throw err;
      lastError =
        err?.name === "AbortError"
          ? new Error("The upload took too long. Check your signal and try again.")
          : new Error("No answer from the server. Check your internet and try again.");
    } finally {
      clearTimeout(timer);
    }
    if (attempt < ATTEMPTS) await sleep(attempt * 1500);
  }
  throw lastError;
}
