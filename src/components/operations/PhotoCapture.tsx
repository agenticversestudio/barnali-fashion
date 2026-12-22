"use client";

import { errMsg } from "@/lib/utils";
import React, { useState, useRef, useEffect } from "react";
import { Camera, Upload, X, Loader2, Image as ImageIcon, AlertCircle } from "lucide-react";
import { photosApi } from "@/lib/api";
import { compressImage } from "@/lib/imageCompression";
import type { PresignRequest } from "@/types/api";

interface CapturedPhotoItem {
  id: string;
  previewUrl: string;
  sizeKb: number;
}

interface PhotoCaptureProps {
  kind: PresignRequest["kind"];
  bookingId?: string;
  garmentId?: string;
  photoIds: string[];
  onChangePhotoIds: (ids: string[]) => void;
  label?: string;
  sublabel?: string;
  maxPhotos?: number;
  disabled?: boolean;
}

export function PhotoCapture({
  kind,
  bookingId,
  garmentId,
  photoIds,
  onChangePhotoIds,
  label = "Inspection Photos",
  sublabel = "Take photo or upload; automatically compressed to <400 KB",
  maxPhotos = 6,
  disabled = false,
}: PhotoCaptureProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [photos, setPhotos] = useState<CapturedPhotoItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState("");
  const [error, setError] = useState<string | null>(null);

  // The parent clears photoIds when another order is picked or after submit: drop thumbnails that are no longer in the list.
  useEffect(() => {
    setPhotos((prev) => (prev.every((p) => photoIds.includes(p.id)) ? prev : prev.filter((p) => photoIds.includes(p.id))));
  }, [photoIds]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (photoIds.length >= maxPhotos) {
      setError(`Maximum ${maxPhotos} photos allowed.`);
      return;
    }

    setUploading(true);
    setError(null);
    setUploadProgressText("Compressing image...");

    try {
      // 1. Compress image in browser to fit < 400 KB limit
      const compressed = await compressImage(file, 1600, 380 * 1024);
      setUploadProgressText(`Uploading (${Math.round(compressed.bytes / 1024)} KB)...`);

      // 2. Presign URL from server
      const presign = await photosApi.presign({
        kind,
        contentType: compressed.contentType,
        bytes: compressed.bytes,
        garmentId,
      });

      // 3. Binary PUT directly to storage / local endpoint
      await photosApi.uploadBinary(presign.uploadUrl, compressed.blob);

      // 4. Register photo in database
      setUploadProgressText("Registering photo...");
      const registered = await photosApi.register({
        objectKey: presign.objectKey,
        kind,
        bookingId,
        garmentId,
        note: kind === "DAMAGE" ? "Damage / defect evidence" : "Handover verification photo",
      });

      const photoId = registered.photo.id;
      const previewUrl = registered.photo.url || URL.createObjectURL(compressed.blob);

      const newItem: CapturedPhotoItem = {
        id: photoId,
        previewUrl,
        sizeKb: Math.round(compressed.bytes / 1024),
      };

      const updatedList = [...photos, newItem];
      setPhotos(updatedList);
      onChangePhotoIds([...photoIds, photoId]);
    } catch (err) {
      console.error("Photo capture failed:", err);
      setError(errMsg(err, "Failed to capture and upload photo"));
    } finally {
      setUploading(false);
      setUploadProgressText("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (cameraInputRef.current) cameraInputRef.current.value = "";
    }
  };

  // The photo is already saved on the server (against this booking) when it appears here, so removing must delete it there too.
  const handleRemovePhoto = async (idToRemove: string) => {
    if (removingId) return;
    setRemovingId(idToRemove);
    setError(null);
    try {
      await photosApi.delete(idToRemove);
      setPhotos((prev) => prev.filter((p) => p.id !== idToRemove));
      onChangePhotoIds(photoIds.filter((id) => id !== idToRemove));
    } catch (err) {
      setError(errMsg(err, "Could not remove the photo. Check your connection and try again."));
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <label className="block text-[11px] font-bold text-ink uppercase tracking-wide">
            {label}
          </label>
          <p className="text-[10px] text-ink-soft">{sublabel}</p>
        </div>
        <span className="text-[10px] font-mono font-bold text-mute">
          {photoIds.length} / {maxPhotos}
        </span>
      </div>

      {error && (
        <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-[11px] flex items-center gap-1.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Thumbnails list */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        {photos.map((item) => (
          <div
            key={item.id}
            className="relative group w-20 h-20 rounded-xl overflow-hidden border border-line bg-subtle shadow-xs"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.previewUrl}
              alt="Evidence photo"
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => handleRemovePhoto(item.id)}
              disabled={disabled || removingId !== null}
              className="absolute top-1 right-1 w-7 h-7 flex items-center justify-center bg-rose-600 hover:bg-rose-700 text-white rounded-full shadow transition-colors cursor-pointer disabled:opacity-60"
              title="Remove photo"
              aria-label="Remove photo"
            >
              {removingId === item.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
            </button>
            <span className="absolute bottom-0.5 right-1 text-[8px] bg-black/60 text-white px-1 rounded font-mono">
              {item.sizeKb}K
            </span>
          </div>
        ))}

        {/* Camera + gallery */}
        {photoIds.length < maxPhotos && (
          uploading ? (
            <div className="min-h-20 px-3 rounded-xl border-2 border-dashed border-accent-border bg-accent-soft/60 flex items-center gap-2 text-[11px] font-semibold text-ink-soft">
              <Loader2 className="w-5 h-5 animate-spin text-gold-dark shrink-0" />
              <span>{uploadProgressText || "Uploading..."}</span>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                disabled={disabled}
                className="w-20 h-20 rounded-xl border-2 border-dashed border-gold/50 hover:border-gold bg-gold-soft/60 hover:bg-gold-soft transition-colors flex flex-col items-center justify-center text-center p-1.5 cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-5 h-5 text-gold-dark mb-1" />
                <span className="text-[9px] font-bold text-gold-dark leading-tight">Take Photo</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={disabled}
                className="w-20 h-20 rounded-xl border-2 border-dashed border-line hover:border-gold bg-white transition-colors flex flex-col items-center justify-center text-center p-1.5 cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-5 h-5 text-gold-dark mb-1" />
                <span className="text-[9px] font-bold text-gold-dark leading-tight">From Gallery</span>
              </button>
            </>
          )
        )}

        <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleFileChange} className="hidden" disabled={disabled || uploading} />
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" disabled={disabled || uploading} />
      </div>
    </div>
  );
}
