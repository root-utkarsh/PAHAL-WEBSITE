import { describe, expect, it } from "vitest";
import { getOptimizedCloudinaryImageUrl } from "../cloudinary";

describe("getOptimizedCloudinaryImageUrl", () => {
  it("injects f_auto,q_auto on Cloudinary image URLs", () => {
    expect(
      getOptimizedCloudinaryImageUrl(
        "https://res.cloudinary.com/demo/image/upload/v1734000000/pahal/events/photo.jpg"
      )
    ).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v1734000000/pahal/events/photo.jpg"
    );
  });

  it("is idempotent when f_auto,q_auto is already present", () => {
    const alreadyOptimized =
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v1734000000/pahal/team/member.webp";
    expect(getOptimizedCloudinaryImageUrl(alreadyOptimized)).toBe(alreadyOptimized);
  });

  it("leaves Cloudinary video URLs (such as Ankuran video) and external URLs untouched", () => {
    const ankuranVideo =
      "https://res.cloudinary.com/qlikxol5/video/upload/f_auto,q_auto/v1790718367/websitevideo.mp4";
    const externalImg = "https://images.unsplash.com/photo-12345?auto=format";

    expect(getOptimizedCloudinaryImageUrl(ankuranVideo)).toBe(ankuranVideo);
    expect(getOptimizedCloudinaryImageUrl(externalImg)).toBe(externalImg);
    expect(getOptimizedCloudinaryImageUrl(null)).toBeNull();
  });
});
