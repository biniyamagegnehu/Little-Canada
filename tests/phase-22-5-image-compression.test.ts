import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculateTargetDimensions,
  compressProductImageForUpload,
  DEFAULT_MAX_IMAGE_HEIGHT,
  DEFAULT_MAX_IMAGE_WIDTH,
  toWebpFilename,
  type DecodedBrowserImage,
} from "@/features/menu/image-compression";

const VALID_WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

function makeDecoded(
  width: number,
  height: number,
  onRelease?: () => void,
): DecodedBrowserImage {
  return {
    source: {} as CanvasImageSource,
    width,
    height,
    release: () => {
      onRelease?.();
    },
  };
}

describe("Phase 22.5 — Browser-Side WebP Compression", () => {
  it("preserves aspect ratio, enforces max 1600px, and never upscales", () => {
    assert.deepEqual(
      calculateTargetDimensions(3200, 1600, DEFAULT_MAX_IMAGE_WIDTH, DEFAULT_MAX_IMAGE_HEIGHT),
      { width: 1600, height: 800 },
    );
    assert.deepEqual(
      calculateTargetDimensions(1200, 2400, DEFAULT_MAX_IMAGE_WIDTH, DEFAULT_MAX_IMAGE_HEIGHT),
      { width: 800, height: 1600 },
    );
    // Smaller image must never be upscaled
    assert.deepEqual(calculateTargetDimensions(600, 400), {
      width: 600,
      height: 400,
    });
    assert.throws(() => calculateTargetDimensions(0, 400), /Invalid image dimensions/);
  });

  it("produces clean .webp filenames", () => {
    assert.equal(toWebpFilename("burger.jpg"), "burger.webp");
    assert.equal(toWebpFilename("my.pizza.photo.PNG"), "my.pizza.photo.webp");
    assert.equal(toWebpFilename("noext"), "noext.webp");
    assert.equal(toWebpFilename("  "), "product-image.webp");
  });

  it("converts JPEG and PNG to smaller WebP files and releases decoded resources", async () => {
    let released = 0;
    let encodedArgs: { w: number; h: number; q: number } | null = null;

    const largeJpeg = new File([new Uint8Array(200_000)], "classic-burger.JPG", {
      type: "image/jpeg",
    });

    const outcome = await compressProductImageForUpload(largeJpeg, {
      decodeImage: async () => makeDecoded(3200, 2400, () => { released += 1; }),
      encodeToWebp: async (_d, w, h, q) => {
        encodedArgs = { w, h, q };
        return new Blob([new Uint8Array(40_000)], { type: "image/webp" });
      },
    });

    assert.equal(outcome.compressed, true);
    assert.equal(outcome.reason, "converted_to_webp");
    assert.equal(outcome.file.name, "classic-burger.webp");
    assert.equal(outcome.file.type, "image/webp");
    assert.equal(outcome.outputBytes, 40_000);
    assert.deepEqual(encodedArgs, { w: 1600, h: 1200, q: 0.8 });
    assert.equal(released, 1);

    // PNG conversion keeps .webp output
    const pngFile = new File([new Uint8Array(180_000)], "logo.png", {
      type: "image/png",
    });
    const pngOutcome = await compressProductImageForUpload(pngFile, {
      decodeImage: async () => makeDecoded(800, 600),
      encodeToWebp: async () =>
        new Blob([new Uint8Array(30_000)], { type: "image/webp" }),
    });
    assert.equal(pngOutcome.compressed, true);
    assert.equal(pngOutcome.file.name, "logo.webp");
    assert.equal(pngOutcome.file.type, "image/webp");
  });

  it("preserves animated GIFs, skips small WebPs, and keeps original when output is larger", async () => {
    const gifFile = new File([new Uint8Array(100_000)], "promo.gif", {
      type: "image/gif",
    });
    const gifOutcome = await compressProductImageForUpload(gifFile);
    assert.equal(gifOutcome.compressed, false);
    assert.equal(gifOutcome.reason, "preserved_gif");
    assert.equal(gifOutcome.file, gifFile);

    const smallWebp = new File([VALID_WEBP_BYTES], "tiny.webp", {
      type: "image/webp",
    });
    const webpOutcome = await compressProductImageForUpload(smallWebp);
    assert.equal(webpOutcome.compressed, false);
    assert.equal(webpOutcome.reason, "already_small_webp");
    assert.equal(webpOutcome.file, smallWebp);

    const origJpeg = new File([new Uint8Array(20_000)], "small.jpg", {
      type: "image/jpeg",
    });
    const largerOutcome = await compressProductImageForUpload(origJpeg, {
      decodeImage: async () => makeDecoded(400, 300),
      encodeToWebp: async () =>
        new Blob([new Uint8Array(35_000)], { type: "image/webp" }),
    });
    assert.equal(largerOutcome.compressed, false);
    assert.equal(largerOutcome.reason, "kept_original_smaller");
    assert.equal(largerOutcome.file, origJpeg);
  });

  it("rejects empty files, unsupported types, decode errors, and failed/mislabeled WebP output", async () => {
    await assert.rejects(
      compressProductImageForUpload(
        new File([], "empty.jpg", { type: "image/jpeg" }),
      ),
      /empty/,
    );
    await assert.rejects(
      compressProductImageForUpload(
        new File([new Uint8Array(10)], "bad.svg", { type: "image/svg+xml" }),
      ),
      /Unsupported image file type/,
    );

    const jpeg = new File([new Uint8Array(10_000)], "photo.jpg", {
      type: "image/jpeg",
    });

    await assert.rejects(
      compressProductImageForUpload(jpeg, {
        decodeImage: async () => {
          throw new Error("Decode failed");
        },
      }),
      /Decode failed/,
    );

    let releasedOnFail = 0;
    await assert.rejects(
      compressProductImageForUpload(jpeg, {
        decodeImage: async () => makeDecoded(800, 600, () => { releasedOnFail += 1; }),
        encodeToWebp: async () => null,
      }),
      /WebP conversion failed/,
    );
    assert.equal(releasedOnFail, 1);

    // Mislabeled MIME output must be rejected
    await assert.rejects(
      compressProductImageForUpload(jpeg, {
        decodeImage: async () => makeDecoded(800, 600),
        encodeToWebp: async () =>
          new Blob([new Uint8Array(1000)], { type: "image/png" }),
      }),
      /WebP conversion failed/,
    );
  });
});
