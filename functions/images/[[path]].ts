/*
 * SPDX-FileCopyrightText: 2026 Pagefault Games
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

interface R2HttpMetadata {
  contentType?: string;
  contentLanguage?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
}

interface R2ObjectBody {
  body: ReadableStream<Uint8Array>;
  httpEtag: string;
  httpMetadata?: R2HttpMetadata;
  uploaded: Date;
  size: number;
  writeHttpMetadata(headers: Headers): void;
}

interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
}

interface ImagesEnvironment {
  POKEROUGE_IMAGES: R2Bucket;
}

interface ImagesFunctionContext {
  request: Request;
  env: ImagesEnvironment;
  params: { path?: string | string[] };
}

const IMAGE_CONTENT_TYPES: Record<string, string> = {
  avif: "image/avif",
  bmp: "image/bmp",
  gif: "image/gif",
  ico: "image/x-icon",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
  svg: "image/svg+xml",
  webp: "image/webp",
  json: "application/json",
  mp4: "video/mp4",
  ogg: "audio/ogg",
  ttf: "font/ttf",
  wav: "audio/wav",
  webm: "video/webm",
  woff: "font/woff",
  woff2: "font/woff2",
};

function getImagePath(params: ImagesFunctionContext["params"]): string | null {
  const path = Array.isArray(params.path) ? params.path.join("/") : (params.path ?? "");

  // Decode each segment so encoded traversal (including encoded slashes) is rejected.
  let decodedPath: string;
  try {
    decodedPath = path
      .split("/")
      .map(segment => decodeURIComponent(segment))
      .join("/");
  } catch {
    return null;
  }

  const segments = decodedPath.split("/");
  if (
    !decodedPath
    || decodedPath.startsWith("/")
    || decodedPath.includes("\\")
    || decodedPath.includes("\0")
    || segments.some(segment => segment === "" || segment === "." || segment === "..")
  ) {
    return null;
  }

  const key = `images/${decodedPath}`;
  return key.startsWith("images/") ? key : null;
}

function getFallbackContentType(key: string): string {
  const extension = key.slice(key.lastIndexOf(".") + 1).toLowerCase();
  return IMAGE_CONTENT_TYPES[extension] ?? "application/octet-stream";
}

function setMetadataHeaders(headers: Headers, object: R2ObjectBody, key: string): void {
  object.writeHttpMetadata(headers);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", getFallbackContentType(key));
  }
  if (!headers.has("Cache-Control")) {
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
  }
  if (object.httpEtag) {
    headers.set("ETag", object.httpEtag);
  }
  if (object.uploaded) {
    headers.set("Last-Modified", object.uploaded.toUTCString());
  }
  if (object.size !== undefined) {
    headers.set("Content-Length", object.size.toString());
  }
}

export const onRequest = async (context: ImagesFunctionContext): Promise<Response> => {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { Allow: "GET, HEAD" },
    });
  }

  const key = getImagePath(context.params);
  if (!key) {
    return new Response("Not Found", { status: 404 });
  }

  const object = await context.env.POKEROUGE_IMAGES.get(key);
  if (!object) {
    return new Response("Not Found", { status: 404 });
  }

  const headers = new Headers();
  setMetadataHeaders(headers, object, key);

  return new Response(context.request.method === "HEAD" ? null : object.body, { headers });
};
