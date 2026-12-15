import { describe, expect, it } from "vitest";
import { selectEventPhotoFrame } from "../event-photo";

describe("selectEventPhotoFrame", () => {
  it("selects portrait 4:5 with object-cover for normal portrait photos", () => {
    const spec = selectEventPhotoFrame(800, 1000);
    expect(spec.frame).toBe("portrait");
    expect(spec.aspectClass).toBe("aspect-[4/5]");
    expect(spec.isExtreme).toBe(false);
    expect(spec.fit).toBe("cover");
    expect(spec.hasStoredDimensions).toBe(true);
  });

  it("selects square 1:1 with object-cover for square photos", () => {
    const spec = selectEventPhotoFrame(1200, 1180);
    expect(spec.frame).toBe("square");
    expect(spec.aspectClass).toBe("aspect-square");
    expect(spec.isExtreme).toBe(false);
    expect(spec.fit).toBe("cover");
  });

  it("selects landscape 16:9 with object-cover for standard horizontal photos", () => {
    const spec = selectEventPhotoFrame(1920, 1080);
    expect(spec.frame).toBe("landscape");
    expect(spec.aspectClass).toBe("aspect-video");
    expect(spec.isExtreme).toBe(false);
    expect(spec.fit).toBe("cover");
  });

  it("clamps extreme tall and panoramic shapes between 3:4 and 16:9 with object-contain", () => {
    const tall = selectEventPhotoFrame(720, 1600);
    expect(tall.frame).toBe("portrait");
    expect(tall.aspectClass).toBe("aspect-[3/4]");
    expect(tall.aspectRatio).toBeCloseTo(3 / 4, 4);
    expect(tall.isExtreme).toBe(true);
    expect(tall.fit).toBe("contain");

    const wide = selectEventPhotoFrame(3000, 900);
    expect(wide.frame).toBe("landscape");
    expect(wide.aspectClass).toBe("aspect-video");
    expect(wide.aspectRatio).toBeCloseTo(16 / 9, 4);
    expect(wide.isExtreme).toBe(true);
    expect(wide.fit).toBe("contain");
  });

  it("falls back to 16:9 when dimensions are missing or invalid", () => {
    for (const [w, h] of [
      [null, null],
      [undefined, undefined],
      [0, 100],
      [-500, 800],
    ] as const) {
      const spec = selectEventPhotoFrame(w, h);
      expect(spec.frame).toBe("landscape");
      expect(spec.aspectClass).toBe("aspect-video");
      expect(spec.width).toBe(1600);
      expect(spec.height).toBe(900);
      expect(spec.fit).toBe("cover");
      expect(spec.hasStoredDimensions).toBe(false);
    }
  });
});
