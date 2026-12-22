"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Shirt,
  MapPin,
  Calendar,
  Sparkles,
  Clock,
  History,
  TrendingUp,
  ShieldCheck,
  Check,
  AlertCircle,
  Loader2,
  Camera,
  Upload,
  Trash2,
  Edit2,
  CalendarDays,
} from "lucide-react";
import { garmentsApi, photosApi, settingsApi } from "@/lib/api";
import { formatINR, formatDate } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CostumeThumb } from "@/components/ui/CostumeThumb";
import type { GarmentDetailDto, GarmentStatus } from "@/types/api";
import { useAuth } from "@/context/AuthContext";
import { EmptyState } from "@/components/ui/EmptyState";
import { notify, askConfirm, askMasterCode } from "@/lib/notify";
import { EditGarmentModal } from "@/components/inventory/EditGarmentModal";
import { compressGarmentPhoto } from "@/lib/imageCompress";

function GarmentDetailContent() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const { isAdmin } = useAuth();

  const [garment, setGarment] = useState<GarmentDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [incl, setIncl] = useState<{ days: number; pct: number } | null>(null);
  useEffect(() => {
    settingsApi.get().then((s) => setIncl({ days: s.includedDays, pct: s.extraDayPercent })).catch(() => setIncl(null));
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "history" | "photos">("overview");

  // Status Change
  const [newStatus, setNewStatus] = useState<GarmentStatus>("AVAILABLE");
  const [statusNote, setStatusNote] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Rack & Shelf Edit
  const [isEditingRack, setIsEditingRack] = useState(false);
  const [rack, setRack] = useState("");
  const [shelf, setShelf] = useState("");
  const [savingRack, setSavingRack] = useState(false);

  const [editingDetails, setEditingDetails] = useState(false);

  // Photo Upload
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const loadGarment = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await garmentsApi.getById(id);
      setGarment(data);
      setNewStatus(data.status);
      setRack(data.rack);
      setShelf(data.shelf || "");
    } catch (err: any) {
      setError(err?.message || "Failed to load garment");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadGarment();
  }, [loadGarment]);

  const handleUpdateStatus = async () => {
    if (!garment) return;
    setUpdatingStatus(true);
    try {
      await garmentsApi.updateStatus(garment.id, {
        status: newStatus,
        note: statusNote.trim() || undefined,
      });
      await loadGarment();
      notify(`Status updated to ${newStatus}`);
    } catch (err: any) {
      notify(err?.message || "Failed to update status");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const [adminBusy, setAdminBusy] = useState(false);
  const handleToggleHidden = async () => {
    if (!garment) return;
    const hide = garment.active;
    if (!(await askConfirm(hide ? `Hide ${garment.id} from stock? It will disappear from lists, calendar and new bookings. Old bookings stay. You can restore it later.` : `Restore ${garment.id} to live stock?`, hide ? "Yes, hide" : "Yes, restore"))) return;
    setAdminBusy(true);
    try {
      await garmentsApi.update(garment.id, { active: !hide });
      notify(hide ? "Costume hidden from stock" : "Costume restored");
      await loadGarment();
    } catch (err: any) {
      notify(err?.message || "Could not change visibility");
    } finally {
      setAdminBusy(false);
    }
  };
  const handleDeleteGarment = async () => {
    if (!garment) return;
    const code = await askMasterCode(`Permanently delete ${garment.id} (${garment.name}) and its photos? This cannot be undone. Only possible if it was never booked.`);
    if (!code) return;
    setAdminBusy(true);
    try {
      await garmentsApi.remove(garment.id, code);
      notify("Costume deleted");
      router.replace("/crm/inventory");
    } catch (err: any) {
      notify(err?.message || "Could not delete");
      setAdminBusy(false);
    }
  };

  const handleSaveRack = async () => {
    if (!garment || !rack.trim()) return;
    setSavingRack(true);
    try {
      await garmentsApi.updateLocation(garment.id, {
        rack: rack.trim(),
        shelf: shelf.trim() || undefined,
      });
      setIsEditingRack(false);
      await loadGarment();
    } catch (err: any) {
      notify(err?.message || "Failed to update rack");
    } finally {
      setSavingRack(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile || !garment) return;

    setUploadingPhoto(true);
    setPhotoError(null);

    try {
      const file = await compressGarmentPhoto(rawFile);

      // 1. Presign
      const presign = await photosApi.presign({
        garmentId: garment.id,
        kind: garment.photos?.length === 0 ? "MAIN" : "DETAIL",
        contentType: file.type === "image/jpeg" ? "image/jpeg" : "image/webp",
        bytes: file.size,
      });

      // 2. Upload binary
      await photosApi.uploadBinary(presign.uploadUrl, file);

      // 3. Register in database
      await photosApi.register({
        objectKey: presign.objectKey,
        kind: garment.photos?.length === 0 ? "MAIN" : "DETAIL",
        garmentId: garment.id,
      });

      await loadGarment();
    } catch (err: any) {
      setPhotoError(err?.message || "Upload failed");
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };

  const [settingMain, setSettingMain] = useState<string | null>(null);
  const handleSetMain = async (photoId: string) => {
    setSettingMain(photoId);
    try {
      await photosApi.setMain(photoId);
      await loadGarment();
    } catch (err: any) {
      notify(err?.message || "Could not change the main photo");
    } finally {
      setSettingMain(null);
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    if (!(await askConfirm("Are you sure you want to delete this photo?"))) return;
    try {
      await photosApi.delete(photoId);
      await loadGarment();
    } catch (err: any) {
      notify(err?.message || "Failed to delete photo");
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-line p-16 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-plum mx-auto mb-2" />
        <div className="text-xs text-stone-500">Loading garment details...</div>
      </div>
    );
  }

  if (error || !garment) {
    return (
      <div className="bg-white rounded-2xl border border-line p-16 text-center space-y-3">
        <div className="text-rose-600 font-bold text-sm">Garment SKU not found</div>
        <p className="text-xs text-stone-500">{error || "Please verify the costume SKU ID."}</p>
        <Link
          href="/crm/inventory"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold rounded-lg min-h-10"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Inventory</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Navigation & SKU Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-line shadow-2xs">
        <div className="flex items-center gap-3">
          <Link
            href="/crm/inventory"
            className="w-10 h-10 flex items-center justify-center rounded-xl border border-line hover:bg-ivory-deep text-ink-soft transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="num font-bold text-xs bg-plum/10 text-plum px-2.5 py-0.5 rounded-full">
                {garment.id}
              </span>
              <StatusBadge status={garment.status} />
            </div>
            <h1 className="page-title text-xl md:text-2xl mt-1">
              {garment.name}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {(
            <button
              type="button"
              onClick={() => setEditingDetails(true)}
              className="px-4 min-h-11 border border-line hover:bg-ivory-deep text-ink rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit Details</span>
            </button>
          )}
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={handleToggleHidden}
                disabled={adminBusy}
                className="px-4 min-h-11 border border-line hover:bg-ivory-deep text-ink-soft rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {garment.active ? "Hide from stock" : "Restore"}
              </button>
              <button
                type="button"
                onClick={handleDeleteGarment}
                disabled={adminBusy}
                className="px-4 min-h-11 border border-rose-200 text-rose-700 hover:bg-rose-50 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Delete
              </button>
            </>
          )}
          <Link
            href={`/crm/bookings/new?sku=${garment.id}`}
            className="px-5 min-h-11 bg-plum hover:bg-plum-dark text-white rounded-xl text-sm font-semibold shadow-[0_1px_2px_rgba(75,24,53,0.3)] flex items-center justify-center gap-2 transition-colors"
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Create Booking</span>
          </Link>
        </div>
      </div>

      {/* Main Grid: Details & Photos */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Image & Media Gallery */}
        <div className="surface p-5 space-y-4">
          <div className="aspect-[4/5] sm:aspect-[4/3] lg:aspect-[4/5] rounded-xl overflow-hidden relative border border-line">
            <CostumeThumb
              src={garment.mainPhotoUrl || garment.photos?.[0]?.url}
              alt={garment.name}
              code={garment.id}
              className="absolute inset-0"
            />
            <div className="absolute top-2.5 right-2.5">
              <StatusBadge status={garment.status} />
            </div>
          </div>

          {/* Photo Gallery Thumbnails */}
          <div>
            <div className="flex items-center justify-between eyebrow mb-2">
              <span>Costume Photos ({garment.photos?.length || 0}/8)</span>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1 text-[11px] text-accent hover:underline cursor-pointer min-h-8">
                  <Camera className="w-3.5 h-3.5" />
                  <span>Camera</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={handlePhotoUpload}
                    disabled={uploadingPhoto}
                  />
                </label>
                <label className="flex items-center gap-1 text-[11px] text-plum hover:underline cursor-pointer min-h-8">
                  <Upload className="w-3 h-3" />
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handlePhotoUpload}
                    disabled={uploadingPhoto}
                  />
                </label>
              </div>
            </div>

            {photoError && (
              <div className="p-2 bg-red-50 border border-red-200 rounded-lg text-red-700 text-[11px] mb-2 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{photoError}</span>
              </div>
            )}

            {uploadingPhoto && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs flex items-center gap-2 mb-2">
                <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
                <span>Uploading garment photo...</span>
              </div>
            )}

            {garment.photos && garment.photos.length > 0 && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {garment.photos.map((p, idx) => (
                    <div key={p.id} className="space-y-1">
                      <div className="h-24 rounded-lg overflow-hidden border border-line relative bg-subtle">
                        <img src={p.url} alt={p.kind} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => handleDeletePhoto(p.id)}
                          className="absolute top-0 right-0 w-11 h-11 flex items-center justify-center cursor-pointer"
                          title="Remove photo"
                          aria-label="Remove photo"
                        >
                          <span className="w-7 h-7 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-sm">
                            <Trash2 className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      </div>
                      {idx === 0 ? (
                        <div className="min-h-11 flex items-center justify-center rounded-lg bg-plum/10 text-plum text-[11px] font-bold">
                          Main photo
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSetMain(p.id)}
                          disabled={settingMain === p.id}
                          className="w-full min-h-11 rounded-lg border border-line bg-white hover:bg-subtle text-[11px] font-semibold text-ink-soft cursor-pointer disabled:opacity-60"
                        >
                          {settingMain === p.id ? "Saving..." : "Make main photo"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeletePhoto(garment.photos![0].id)}
                  className="w-full py-2.5 min-h-11 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 [html[data-theme='dark']_&]:bg-rose-500/15 [html[data-theme='dark']_&]:border-rose-500/30 [html[data-theme='dark']_&]:text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Main Photo</span>
                </button>
              </div>
            )}
          </div>

          {/* Location & Godown Rack info */}
          <div className="p-3.5 bg-ivory rounded-xl border border-line space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="eyebrow">
                Godown Warehouse Location
              </span>
              <button
                onClick={() => setIsEditingRack(!isEditingRack)}
                className="text-[11px] text-plum font-semibold flex items-center gap-1 hover:underline"
              >
                <Edit2 className="w-3 h-3" />
                <span>{isEditingRack ? "Cancel" : "Change"}</span>
              </button>
            </div>

            {isEditingRack ? (
              <div className="space-y-2 pt-1">
                <input
                  type="text"
                  value={rack}
                  onChange={(e) => setRack(e.target.value)}
                  placeholder="Rack name (e.g. Rack A-01)"
                  className="w-full p-2 bg-white border border-line rounded-lg text-xs min-h-10"
                />
                <input
                  type="text"
                  value={shelf}
                  onChange={(e) => setShelf(e.target.value)}
                  placeholder="Shelf (e.g. Shelf 2)"
                  className="w-full p-2 bg-white border border-line rounded-lg text-xs min-h-10"
                />
                <button
                  onClick={handleSaveRack}
                  disabled={savingRack}
                  className="w-full bg-plum hover:bg-plum-dark text-white rounded-lg font-semibold text-xs flex items-center justify-center gap-1 min-h-10"
                >
                  {savingRack ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Save Location</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-stone-800 font-semibold">
                <MapPin className="w-4 h-4 text-plum shrink-0" />
                <span>
                  {garment.rack} {garment.shelf ? `· ${garment.shelf}` : ""}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right Columns (2 cols): Details, Financials, History */}
        <div className="lg:col-span-2 space-y-6">
          {/* Tariffs & Key Numbers */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="surface p-4">
              <span className="eyebrow-mute">Rental Tariff</span>
              <div className="num font-display font-semibold text-2xl text-plum mt-1">
                {formatINR(garment.rentalPrice)}
              </div>
              <span className="text-[10px] text-stone-400">
                {incl ? `covers ${incl.days} day${incl.days === 1 ? "" : "s"}; extra days +${incl.pct}% each` : "listed rent"}
              </span>
            </div>

            <div className="surface p-4">
              <span className="eyebrow-mute">Refundable Deposit</span>
              <div className="num font-display font-semibold text-2xl text-ink mt-1">
                {formatINR(garment.securityDeposit)}
              </div>
              <span className="text-[10px] text-stone-400">returned on inspection</span>
            </div>

            {isAdmin && garment.purchaseCost !== undefined && (
              <div className="surface p-4">
                <span className="eyebrow-mute">Purchase Cost</span>
                <div className="font-mono font-bold text-lg text-stone-600 mt-0.5">
                  {formatINR(garment.purchaseCost)}
                </div>
                <span className="text-[10px] text-emerald-600 font-medium">Asset Value</span>
              </div>
            )}
          </div>

          {/* Specifications Card */}
          <div className="surface p-5 space-y-4">
            <h3 className="font-bold text-stone-900 text-sm border-b border-stone-100 pb-2">
              Garment Specifications &amp; Sizing
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-stone-400 text-[10px] uppercase font-bold">Category</span>
                <div className="font-semibold text-stone-800 mt-0.5">{garment.category}</div>
              </div>
              <div>
                <span className="text-stone-400 text-[10px] uppercase font-bold">Size</span>
                <div className="font-semibold text-stone-800 mt-0.5">{garment.size}</div>
              </div>
              <div>
                <span className="text-stone-400 text-[10px] uppercase font-bold">Colour</span>
                <div className="font-semibold text-stone-800 mt-0.5">{garment.colour || "—"}</div>
              </div>
              <div>
                <span className="text-stone-400 text-[10px] uppercase font-bold">Fabric</span>
                <div className="font-semibold text-stone-800 mt-0.5">{garment.fabric || "—"}</div>
              </div>
            </div>

            {garment.description && (
              <div className="pt-2 border-t border-stone-100 text-xs">
                <span className="text-stone-400 text-[10px] uppercase font-bold block mb-1">
                  Design &amp; Fitting Description
                </span>
                <p className="text-stone-700 leading-relaxed bg-ivory p-3 rounded-xl border border-stone-200/60">
                  {garment.description}
                </p>
              </div>
            )}
          </div>

          {/* Status Update Card */}
          <div className="surface p-5 space-y-3">
            <h3 className="font-bold text-stone-900 text-sm">Update Asset Status</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-stone-600 uppercase mb-1">
                  New Status
                </label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as GarmentStatus)}
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-semibold text-stone-800"
                >
                  <option value="AVAILABLE">Available</option>
                  <option value="OUT_ON_RENT">Out on Rent</option>
                  <option value="RETURNED_CLEANING">Cleaning Pending</option>
                  <option value="IN_CARE">In Care / Alteration</option>
                  <option value="DAMAGED_REPAIR">Damaged / Repair</option>
                  <option value="UNAVAILABLE">Unavailable / Retired</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-600 uppercase mb-1">
                  Status Note (Optional)
                </label>
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="e.g. Sent for minor zari repair"
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="pt-1 flex justify-end">
              <button
                onClick={handleUpdateStatus}
                disabled={updatingStatus}
                className="px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5"
              >
                {updatingStatus && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Status Change</span>
              </button>
            </div>
          </div>

          {/* Booking History & Lifetime Utilization */}
          <div className="surface p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-stone-100 pb-2">
              <h3 className="font-bold text-stone-900 text-sm flex items-center gap-2">
                <History className="w-4 h-4 text-stone-500" />
                <span>Booking History ({garment.history?.length || 0})</span>
              </h3>

              {isAdmin && garment.stats && (
                <div className="text-xs text-stone-600 font-mono">
                  Earned: <span className="font-bold text-emerald-700">{formatINR(garment.stats.revenue)}</span>
                </div>
              )}
            </div>

            {garment.history && garment.history.length > 0 ? (
              <div className="divide-y divide-stone-100 text-xs">
                {garment.history.map((h, i) => (
                  <div key={i} className="py-2.5 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-stone-800">
                        {h.customerName}
                      </div>
                      <div className="text-[11px] text-stone-500 font-mono">
                        {h.from} → {h.to}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-stone-400">{h.bookingId}</span>
                      <StatusBadge status={h.status} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No past bookings recorded for this garment yet." className="py-8" />
            )}
          </div>
        </div>
      </div>
      {editingDetails && garment && (
        <EditGarmentModal
          garment={garment}
          isAdmin={isAdmin}
          onClose={() => setEditingDetails(false)}
          onSaved={(newId) => {
            setEditingDetails(false);
            notify("Costume details saved");
            if (newId !== garment.id) router.replace(`/crm/inventory/${newId}`);
            else loadGarment();
          }}
        />
      )}
    </div>
  );
}

export default function GarmentDetailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-gray-400">Loading garment unit...</div>}>
      <GarmentDetailContent />
    </Suspense>
  );
}
