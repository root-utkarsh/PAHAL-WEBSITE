"use client";

import { useRef, useState } from "react";
import { Loader2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getOptimizedCloudinaryImageUrl,
  validateUploadImageInput,
} from "@/lib/cloudinary";

export function CloudinaryImageUpload({
  value,
  onChange,
  folder,
  id = "image",
  label = "Photo (JPG, PNG, or WebP, max 5 MB — or paste URL)",
}: {
  value: string;
  onChange: (nextUrl: string) => void;
  folder: "events" | "team";
  id?: string;
  label?: string;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadError("");

    const check = validateUploadImageInput({
      fileType: file.type,
      fileName: file.name,
      fileSize: file.size,
    });
    if (!check.ok) {
      setUploadError(check.error);
      return;
    }

    setUploading(true);
    try {
      const signRes = await fetch("/api/admin/upload-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          folder,
          fileType: file.type,
          fileName: file.name,
          fileSize: file.size,
          previousUrl: value.trim() || null,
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
        setUploadError(signData.error || "Unable to initialize Cloudinary upload.");
        return;
      }

      const payload = new FormData();
      payload.append("file", file);
      payload.append("api_key", signData.apiKey);
      payload.append("timestamp", String(signData.timestamp));
      payload.append("signature", signData.signature);
      payload.append("folder", signData.folder);
      payload.append("allowed_formats", signData.allowedFormats);

      const uploadRes = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(signData.cloudName)}/image/upload`,
        {
          method: "POST",
          body: payload,
        }
      );
      const uploadData = (await uploadRes.json().catch(() => ({}))) as {
        secure_url?: string;
        error?: { message?: string };
      };

      if (!uploadRes.ok || !uploadData.secure_url) {
        setUploadError(
          uploadData.error?.message || "Cloudinary upload failed. Please try again."
        );
        return;
      }

      onChange(uploadData.secure_url);
    } catch {
      setUploadError("Network error while uploading image.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={handleFileSelected}
          className="hidden"
        />
        <Button
          type="button"
          variant="outline"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="border-[#880E4F]/30 text-[#880E4F] hover:bg-[#FFF0F5] shrink-0"
        >
          {uploading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" aria-hidden="true" />
              Uploading...
            </>
          ) : (
            <>
              <Upload className="w-4 h-4 mr-2" aria-hidden="true" />
              Upload Photo
            </>
          )}
        </Button>

        <div className="relative flex-1">
          <Input
            id={id}
            placeholder="https://res.cloudinary.com/... (auto-filled on upload)"
            value={value}
            onChange={(e) => {
              setUploadError("");
              onChange(e.target.value);
            }}
            className={value ? "pr-9" : undefined}
          />
          {value && (
            <button
              type="button"
              onClick={() => onChange("")}
              aria-label="Clear image URL"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {uploadError && (
        <p role="alert" className="text-xs text-red-600">
          {uploadError}
        </p>
      )}

      {value && (
        <div className="pt-1">
          <img
            src={getOptimizedCloudinaryImageUrl(value)}
            alt="Uploaded preview"
            className="h-32 w-auto max-w-full rounded-xl border border-[#FF8DA1]/30 object-cover bg-stone-50"
          />
        </div>
      )}
    </div>
  );
}
