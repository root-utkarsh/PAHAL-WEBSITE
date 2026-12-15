"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  GripVertical,
  ImagePlus,
  Loader2,
  Star,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getOptimizedCloudinaryImageUrl,
  MAX_EVENT_GALLERY_PHOTOS,
  validateUploadImageInput,
} from "@/lib/cloudinary";
import type { EventImage } from "@/lib/types/database";

interface UploadProgressItem {
  id: string;
  fileName: string;
  progress: number;
  status: "uploading" | "saving" | "done" | "error";
  error?: string;
}

interface CloudinaryUploadResult {
  secure_url: string;
  public_id: string;
  width?: number;
  height?: number;
}

function uploadWithProgress(
  endpoint: string,
  formData: FormData,
  onProgress: (pct: number) => void
): Promise<CloudinaryUploadResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", endpoint);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || "{}") as CloudinaryUploadResult & {
          error?: { message?: string };
        };
        if (xhr.status >= 200 && xhr.status < 300 && parsed.secure_url && parsed.public_id) {
          resolve(parsed);
          return;
        }
        reject(new Error(parsed.error?.message || "Cloudinary upload failed."));
      } catch {
        reject(new Error("Invalid response from Cloudinary."));
      }
    };

    xhr.onerror = () => reject(new Error("Network error while uploading to Cloudinary."));
    xhr.send(formData);
  });
}

export function EventGalleryManager({
  eventId,
  coverUrl,
  onCoverChange,
}: {
  eventId: string;
  coverUrl: string;
  onCoverChange: (nextCoverUrl: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const onCoverChangeRef = useRef(onCoverChange);
  const [images, setImages] = useState<EventImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [captionDrafts, setCaptionDrafts] = useState<Record<string, string>>({});
  const [uploads, setUploads] = useState<UploadProgressItem[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    onCoverChangeRef.current = onCoverChange;
  }, [onCoverChange]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(
          `/api/admin/events/${encodeURIComponent(eventId)}/images`
        );
        const data = (await res.json().catch(() => ({}))) as {
          images?: EventImage[];
          coverUrl?: string | null;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error || "Unable to load event gallery.");
          return;
        }
        const nextImages = data.images ?? [];
        setImages(nextImages);
        setCaptionDrafts(
          Object.fromEntries(nextImages.map((img) => [img.id, img.caption ?? ""]))
        );
        if (data.coverUrl) {
          onCoverChangeRef.current(data.coverUrl);
        }
      } catch {
        if (!cancelled) {
          setError("Network error while loading event gallery.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (fileList.length === 0) return;

    setError("");
    const remainingSlots = MAX_EVENT_GALLERY_PHOTOS - images.length;
    if (remainingSlots <= 0) {
      setError(`Maximum of ${MAX_EVENT_GALLERY_PHOTOS} photos reached for this event.`);
      return;
    }

    const filesToProcess = fileList.slice(0, remainingSlots);
    if (fileList.length > remainingSlots) {
      setError(
        `Only ${remainingSlots} more photo${remainingSlots === 1 ? "" : "s"} can be added (max ${MAX_EVENT_GALLERY_PHOTOS}).`
      );
    }

    const initialTasks: UploadProgressItem[] = filesToProcess.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${file.name}`,
      fileName: file.name,
      progress: 0,
      status: "uploading",
    }));
    setUploads(initialTasks);

    const updateTask = (taskId: string, patch: Partial<UploadProgressItem>) => {
      setUploads((prev) =>
        prev.map((item) => (item.id === taskId ? { ...item, ...patch } : item))
      );
    };

    for (let i = 0; i < filesToProcess.length; i++) {
      const file = filesToProcess[i];
      const taskId = initialTasks[i].id;

      const check = validateUploadImageInput({
        fileType: file.type,
        fileName: file.name,
        fileSize: file.size,
      });
      if (!check.ok) {
        updateTask(taskId, { status: "error", error: check.error });
        continue;
      }

      try {
        const signRes = await fetch("/api/admin/upload-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            folder: "events",
            fileType: file.type,
            fileName: file.name,
            fileSize: file.size,
          }),
        });
        const signData = (await signRes.json().catch(() => ({}))) as {
          error?: string;
          cloudName?: string;
          apiKey?: string;
          timestamp?: number;
          signature?: string;
          folder?: string;
          allowedFormats?: string;
        };

        if (
          !signRes.ok ||
          !signData.cloudName ||
          !signData.apiKey ||
          !signData.timestamp ||
          !signData.signature ||
          !signData.folder ||
          !signData.allowedFormats
        ) {
          updateTask(taskId, {
            status: "error",
            error: signData.error || "Failed to sign upload.",
          });
          continue;
        }

        const payload = new FormData();
        payload.append("file", file);
        payload.append("api_key", signData.apiKey);
        payload.append("timestamp", String(signData.timestamp));
        payload.append("signature", signData.signature);
        payload.append("folder", signData.folder);
        payload.append("allowed_formats", signData.allowedFormats);

        const uploaded = await uploadWithProgress(
          `https://api.cloudinary.com/v1_1/${encodeURIComponent(signData.cloudName)}/image/upload`,
          payload,
          (pct) => updateTask(taskId, { progress: pct })
        );

        updateTask(taskId, { status: "saving", progress: 100 });

        const saveRes = await fetch(
          `/api/admin/events/${encodeURIComponent(eventId)}/images`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              url: uploaded.secure_url,
              public_id: uploaded.public_id,
              width: uploaded.width ?? null,
              height: uploaded.height ?? null,
            }),
          }
        );
        const saveData = (await saveRes.json().catch(() => ({}))) as {
          image?: EventImage;
          coverUrl?: string | null;
          error?: string;
        };

        if (!saveRes.ok || !saveData.image) {
          updateTask(taskId, {
            status: "error",
            error: saveData.error || "Failed to save uploaded photo.",
          });
          continue;
        }

        const savedImg = saveData.image;
        setImages((prev) => [...prev, savedImg]);
        setCaptionDrafts((prev) => ({
          ...prev,
          [savedImg.id]: savedImg.caption ?? "",
        }));
        if (saveData.coverUrl) {
          onCoverChange(saveData.coverUrl);
        }
        updateTask(taskId, { status: "done", progress: 100 });
      } catch (err) {
        updateTask(taskId, {
          status: "error",
          error: err instanceof Error ? err.message : "Upload failed.",
        });
      }
    }
  };

  const commitReorder = async (nextOrder: EventImage[]) => {
    const previous = images;
    setImages(nextOrder);
    setError("");
    const res = await fetch(
      `/api/admin/events/${encodeURIComponent(eventId)}/images`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reorder",
          orderedIds: nextOrder.map((img) => img.id),
        }),
      }
    );
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setImages(previous);
      setError(data.error || "Failed to reorder photos.");
    }
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    const copy = [...images];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    void commitReorder(copy);
  };

  const handleSetCover = async (imageId: string) => {
    setBusyId(imageId);
    setError("");
    try {
      const res = await fetch(
        `/api/admin/events/${encodeURIComponent(eventId)}/images`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "cover", imageId }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        coverUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.coverUrl) {
        setError(data.error || "Failed to set cover photo.");
        return;
      }
      onCoverChange(data.coverUrl);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveCaption = async (imageId: string) => {
    setBusyId(imageId);
    setError("");
    try {
      const res = await fetch(
        `/api/admin/events/${encodeURIComponent(eventId)}/images`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "caption",
            imageId,
            caption: captionDrafts[imageId] ?? "",
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        image?: EventImage;
        error?: string;
      };
      if (!res.ok || !data.image) {
        setError(data.error || "Failed to save caption.");
        return;
      }
      setImages((prev) =>
        prev.map((img) => (img.id === imageId ? data.image! : img))
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (imageId: string) => {
    setBusyId(imageId);
    setError("");
    try {
      const res = await fetch(
        `/api/admin/events/${encodeURIComponent(eventId)}/images?imageId=${encodeURIComponent(imageId)}`,
        { method: "DELETE" }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Unable to remove photo.");
        return;
      }
      setImages((prev) => prev.filter((img) => img.id !== imageId));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-[#FF8DA1]/30 bg-[#FFF0F5]/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Label className="text-sm font-semibold text-[#880E4F]">
            Event Gallery ({images.length}/{MAX_EVENT_GALLERY_PHOTOS})
          </Label>
          <p className="text-xs text-muted-foreground">
            Upload up to {MAX_EVENT_GALLERY_PHOTOS} JPG/PNG/WebP photos (max 5 MB each). Drag or use arrows to reorder.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={handleFilesSelected}
          className="hidden"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={images.length >= MAX_EVENT_GALLERY_PHOTOS}
          onClick={() => fileInputRef.current?.click()}
          className="border-[#880E4F]/30 text-[#880E4F] hover:bg-white"
        >
          <ImagePlus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Upload Photos
        </Button>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          {error}
        </p>
      )}

      {uploads.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-[#FF8DA1]/25 bg-white p-2.5">
          {uploads.map((item) => (
            <div key={item.id} className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-stone-700">
                  {item.fileName}
                </span>
                <span className="shrink-0 text-stone-500">
                  {item.status === "error"
                    ? "Failed"
                    : item.status === "done"
                    ? "Saved"
                    : item.status === "saving"
                    ? "Saving..."
                    : `${item.progress}%`}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                <div
                  className={`h-full transition-all ${
                    item.status === "error"
                      ? "bg-red-500"
                      : item.status === "done"
                      ? "bg-emerald-500"
                      : "bg-[#880E4F]"
                  }`}
                  style={{ width: `${item.status === "error" ? 100 : item.progress}%` }}
                />
              </div>
              {item.error && <p className="text-red-600">{item.error}</p>}
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading gallery photos...
        </div>
      ) : images.length === 0 ? (
        <p className="py-2 text-xs text-muted-foreground">
          No gallery photos yet. First uploaded photo becomes the event cover if none is set.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {images.map((img, idx) => {
            const isCover = Boolean(coverUrl && coverUrl.trim() === img.url.trim());
            const isBusy = busyId === img.id;
            const draftCaption = captionDrafts[img.id] ?? "";
            const captionChanged = draftCaption !== (img.caption ?? "");

            return (
              <div
                key={img.id}
                draggable
                onDragStart={() => setDraggedId(img.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (!draggedId || draggedId === img.id) return;
                  const fromIdx = images.findIndex((i) => i.id === draggedId);
                  const toIdx = images.findIndex((i) => i.id === img.id);
                  if (fromIdx === -1 || toIdx === -1) return;
                  const next = [...images];
                  const [moved] = next.splice(fromIdx, 1);
                  next.splice(toIdx, 0, moved);
                  setDraggedId(null);
                  void commitReorder(next);
                }}
                onDragEnd={() => setDraggedId(null)}
                className="flex flex-col gap-2 rounded-lg border border-[#FF8DA1]/30 bg-white p-2.5 shadow-xs"
              >
                <div className="relative h-32 w-full overflow-hidden rounded-md bg-stone-100">
                  <Image
                    src={getOptimizedCloudinaryImageUrl(img.url)}
                    alt={img.caption || `Gallery photo ${idx + 1}`}
                    width={400}
                    height={256}
                    unoptimized
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                    <span
                      title="Drag to reorder"
                      className="inline-flex cursor-grab items-center rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white"
                    >
                      <GripVertical className="mr-0.5 h-3 w-3" aria-hidden="true" />
                      #{idx + 1}
                    </span>
                    {isCover && (
                      <Badge className="bg-[#880E4F] text-[10px] text-white border-none">
                        Cover
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Input
                    value={draftCaption}
                    onChange={(e) =>
                      setCaptionDrafts((prev) => ({
                        ...prev,
                        [img.id]: e.target.value,
                      }))
                    }
                    placeholder="Optional photo caption"
                    aria-label={`Caption for photo ${idx + 1}`}
                    className="h-8 text-xs"
                  />
                  {captionChanged && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => handleSaveCaption(img.id)}
                      aria-label={`Save caption for photo ${idx + 1}`}
                      className="h-8 px-2"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1 pt-0.5">
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={idx === 0 || isBusy}
                      onClick={() => moveImage(idx, -1)}
                      aria-label={`Move photo ${idx + 1} earlier`}
                      className="h-7 px-2"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={idx === images.length - 1 || isBusy}
                      onClick={() => moveImage(idx, 1)}
                      aria-label={`Move photo ${idx + 1} later`}
                      className="h-7 px-2"
                    >
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-1">
                    {!isCover && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleSetCover(img.id)}
                        className="h-7 px-2 text-xs border-[#880E4F]/30 text-[#880E4F]"
                      >
                        <Star className="mr-1 h-3 w-3" aria-hidden="true" />
                        Set cover
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() => handleRemove(img.id)}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="h-7 px-2 text-red-600 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
