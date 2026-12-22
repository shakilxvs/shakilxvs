import { describe, expect, it } from "vitest";
import {
  acceptFor,
  addSelected,
  checkFile,
  createLimiter,
  fileName,
  formatBytes,
  gridMove,
  isAbort,
  matchesMagic,
  matchesQuery,
  MAX_UPLOAD_BYTES,
  MESSAGES,
  prependUnique,
  toggleSelected,
  uploadSummary,
  validateFile,
} from "@/components/admin/media/upload-core";

// The media library's pure pieces: what an upload accepts, the parallel queue, selection, grid keys.

const bytes = (...xs: number[]) => new Uint8Array(xs);
const ascii = (s: string) => new Uint8Array(Array.from(s, (c) => c.charCodeAt(0)));
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const JPG = bytes(0xff, 0xd8, 0xff, 0xe0);

describe("checkFile (type and size)", () => {
  it("takes the library's formats and refuses others with the existing messages", () => {
    expect(checkFile({ type: "image/png", size: 10 })).toBeNull();
    expect(checkFile({ type: "video/mp4", size: 10 })).toBeNull();
    expect(checkFile({ type: "audio/mpeg", size: 10 })).toBeNull();
    expect(checkFile({ type: "application/pdf", size: 10 })).toBe(MESSAGES.type);
    expect(checkFile({ type: "", size: 10 })).toBe(MESSAGES.type);
    expect(checkFile({ type: "text/html", size: 10 })).toBe(MESSAGES.type);
  });

  it("image fields take pictures only", () => {
    expect(checkFile({ type: "image/webp", size: 10 }, "image")).toBeNull();
    expect(checkFile({ type: "image/svg+xml", size: 10 }, "image")).toBeNull();
    expect(checkFile({ type: "video/mp4", size: 10 }, "image")).toBe(MESSAGES.imageType);
  });

  it("caps files at 15 MB", () => {
    expect(checkFile({ type: "image/jpeg", size: MAX_UPLOAD_BYTES })).toBeNull();
    expect(checkFile({ type: "image/jpeg", size: MAX_UPLOAD_BYTES + 1 })).toBe(MESSAGES.size);
  });

  it("offers the same formats in the file chooser", () => {
    expect(acceptFor("image")).not.toMatch(/video|audio/);
    expect(acceptFor("any")).toMatch(/video\/mp4/);
    expect(acceptFor("any")).toMatch(/audio\/mpeg/);
  });
});

describe("matchesMagic (contents match the type)", () => {
  it("recognises real file headers", () => {
    expect(matchesMagic("image/png", PNG)).toBe(true);
    expect(matchesMagic("image/jpeg", JPG)).toBe(true);
    expect(matchesMagic("image/gif", ascii("GIF89a"))).toBe(true);
    expect(matchesMagic("image/webp", ascii("RIFF\0\0\0\0WEBPVP8 "))).toBe(true);
    expect(matchesMagic("audio/wav", ascii("RIFF\0\0\0\0WAVEfmt "))).toBe(true);
    expect(matchesMagic("video/mp4", ascii("\0\0\0\x18ftypmp42"))).toBe(true);
    expect(matchesMagic("image/avif", ascii("\0\0\0\x1cftypavif"))).toBe(true);
    expect(matchesMagic("video/webm", bytes(0x1a, 0x45, 0xdf, 0xa3))).toBe(true);
    expect(matchesMagic("audio/mpeg", ascii("ID3\x04\0"))).toBe(true);
    expect(matchesMagic("audio/ogg", ascii("OggS\0"))).toBe(true);
  });

  it("refuses a file whose bytes are something else", () => {
    expect(matchesMagic("image/png", ascii("<html><body>"))).toBe(false);
    expect(matchesMagic("image/jpeg", ascii("MZ\x90\0"))).toBe(false);
    expect(matchesMagic("image/png", new Uint8Array())).toBe(false);
  });

  it("checks SVG by its text", () => {
    expect(matchesMagic("image/svg+xml", new Uint8Array(), '<?xml version="1.0"?><svg/>')).toBe(true);
    expect(matchesMagic("image/svg+xml", new Uint8Array(), "<svg xmlns='http://www.w3.org/2000/svg'/>")).toBe(true);
    expect(matchesMagic("image/svg+xml", new Uint8Array(), "<html><script>")).toBe(false);
  });
});

describe("validateFile (the full check before an upload)", () => {
  it("passes a real PNG and stops a renamed file", async () => {
    expect(await validateFile(new Blob([PNG], { type: "image/png" }))).toBeNull();
    expect(await validateFile(new Blob([ascii("not an image")], { type: "image/png" }))).toBe(MESSAGES.contents);
  });

  it("reports type and size before reading the contents", async () => {
    expect(await validateFile(new Blob([PNG], { type: "application/zip" }))).toBe(MESSAGES.type);
    expect(await validateFile(new Blob([PNG], { type: "video/mp4" }), "image")).toBe(MESSAGES.imageType);
  });
});

/** A task the test finishes by hand. */
function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("createLimiter (parallel uploads)", () => {
  it("runs at most three at once, first in first out", async () => {
    const limiter = createLimiter(3);
    const started: number[] = [];
    const gates = Array.from({ length: 5 }, () => deferred());
    const runs = gates.map((g, i) =>
      limiter.run(async () => {
        started.push(i);
        await g.promise;
        return i;
      }),
    );
    await tick();
    expect(started).toEqual([0, 1, 2]);
    expect(limiter.active).toBe(3);
    expect(limiter.waiting).toBe(2);

    gates[1].resolve();
    await tick();
    expect(started).toEqual([0, 1, 2, 3]);
    expect(limiter.active).toBe(3);

    for (const g of gates) g.resolve();
    expect(await Promise.all(runs)).toEqual([0, 1, 2, 3, 4]);
    expect(limiter.active).toBe(0);
    expect(limiter.waiting).toBe(0);
  });

  it("a failed task frees its slot for the next", async () => {
    const limiter = createLimiter(1);
    const first = limiter.run(() => Promise.reject(new Error("Cloudinary refused the upload.")));
    const second = limiter.run(async () => "ok");
    await expect(first).rejects.toThrow("Cloudinary refused the upload.");
    await expect(second).resolves.toBe("ok");
  });

  it("never runs more than the limit, even with many tasks", async () => {
    const limiter = createLimiter(3);
    let now = 0;
    let peak = 0;
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        limiter.run(async () => {
          now++;
          peak = Math.max(peak, now);
          await new Promise((r) => setTimeout(r, (i % 4) + 1));
          now--;
        }),
      ),
    );
    expect(peak).toBe(3);
  });

  it("a file removed while waiting never starts", async () => {
    const limiter = createLimiter(1);
    const gate = deferred();
    const ran: string[] = [];
    const busy = limiter.run(async () => {
      ran.push("a");
      await gate.promise;
    });
    const ctl = new AbortController();
    const waiting = limiter.run(async () => {
      ran.push("b");
    }, ctl.signal);
    const after = limiter.run(async () => {
      ran.push("c");
    });
    ctl.abort();
    const err = await waiting.catch((e: unknown) => e);
    expect(isAbort(err)).toBe(true);
    expect(limiter.waiting).toBe(1);
    gate.resolve();
    await Promise.all([busy, after]);
    expect(ran).toEqual(["a", "c"]);
  });

  it("an already cancelled task is refused at once", async () => {
    const limiter = createLimiter(2);
    const ctl = new AbortController();
    ctl.abort();
    let ran = false;
    const err = await limiter
      .run(async () => {
        ran = true;
      }, ctl.signal)
      .catch((e: unknown) => e);
    expect(isAbort(err)).toBe(true);
    expect(ran).toBe(false);
  });
});

describe("uploadSummary", () => {
  it("says how the batch is going", () => {
    expect(uploadSummary([])).toBe("");
    expect(uploadSummary(["queued"])).toBe("Uploading 1 file");
    expect(uploadSummary(["uploading", "queued", "queued"])).toBe("Uploading 3 files");
    expect(uploadSummary(["done", "uploading", "queued"])).toBe("1 of 3 uploaded");
    expect(uploadSummary(["done", "error", "saving"])).toBe("1 of 3 uploaded, 1 failed");
    expect(uploadSummary(["done"])).toBe("1 file uploaded");
    expect(uploadSummary(["done", "done"])).toBe("2 files uploaded");
    expect(uploadSummary(["error"])).toBe("1 upload failed");
    expect(uploadSummary(["done", "error"])).toBe("1 uploaded, 1 failed");
  });
});

describe("selection", () => {
  const a = { id: "a" };
  const b = { id: "b" };
  const c = { id: "c" };

  it("single mode keeps exactly the clicked file", () => {
    expect(toggleSelected([], a, false)).toEqual([a]);
    expect(toggleSelected([a], b, false)).toEqual([b]);
    expect(toggleSelected([a], a, false)).toEqual([a]);
  });

  it("multi mode toggles, keeps the order chosen, and stops at the cap", () => {
    expect(toggleSelected([a], b, true)).toEqual([a, b]);
    expect(toggleSelected([a, b], a, true)).toEqual([b]);
    expect(toggleSelected([a, b], c, true, 2)).toEqual([a, b]);
  });

  it("a new upload is selected for you", () => {
    expect(addSelected([a], b, false)).toEqual([b]);
    expect(addSelected([a], b, true)).toEqual([a, b]);
    expect(addSelected([a, b], b, true)).toEqual([a, b]);
    expect(addSelected([a, b], c, true, 2)).toEqual([a, b]);
  });

  it("new files lead the grid without showing twice", () => {
    expect(prependUnique([c, a], [a, b])).toEqual([c, a, b]);
  });

  it("files added this session follow the same search as the server", () => {
    const it = { alt: "Founder at work", path: "v1/site/founder.png" };
    expect(matchesQuery(it, "")).toBe(true);
    expect(matchesQuery(it, "FOUNDER")).toBe(true);
    expect(matchesQuery(it, "site/")).toBe(true);
    expect(matchesQuery(it, "team")).toBe(false);
  });
});

describe("gridMove (arrow keys in the library)", () => {
  // 10 tiles, 4 per row:  0 1 2 3 / 4 5 6 7 / 8 9
  it("moves by one sideways and by a row up and down", () => {
    expect(gridMove(1, "ArrowRight", 10, 4)).toBe(2);
    expect(gridMove(9, "ArrowRight", 10, 4)).toBe(9);
    expect(gridMove(0, "ArrowLeft", 10, 4)).toBe(0);
    expect(gridMove(1, "ArrowDown", 10, 4)).toBe(5);
    expect(gridMove(6, "ArrowDown", 10, 4)).toBe(6);
    expect(gridMove(5, "ArrowUp", 10, 4)).toBe(1);
    expect(gridMove(2, "ArrowUp", 10, 4)).toBe(2);
  });

  it("Home and End jump to the ends; other keys are not grid moves", () => {
    expect(gridMove(5, "Home", 10, 4)).toBe(0);
    expect(gridMove(5, "End", 10, 4)).toBe(9);
    expect(gridMove(5, "Enter", 10, 4)).toBeNull();
    expect(gridMove(0, "ArrowRight", 0, 4)).toBeNull();
  });
});

describe("labels", () => {
  it("formats sizes and file names", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(1.5 * 1024 * 1024)).toBe("1.5 MB");
    expect(formatBytes(12 * 1024 * 1024)).toBe("12 MB");
    expect(fileName("v123/site/team%20photo.jpg")).toBe("team photo.jpg");
    expect(fileName("v123/site/100%.jpg")).toBe("100%.jpg");
  });
});
