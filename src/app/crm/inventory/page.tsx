"use client";

import { LoadError, loadErrorMessage } from "@/components/ui/LoadError";
import React, { useState, useEffect, useCallback, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Shirt,
  Search,
  Plus,
  Grid,
  List,
  MapPin,
  X,
  Calendar,
  AlertCircle,
  Loader2,
  Edit2,
  Check,
  CheckCircle2,
  Tag,
  ChevronRight,
  Camera,
  Upload,
} from "lucide-react";
import { garmentsApi, photosApi } from "@/lib/api";
import { compressGarmentPhoto } from "@/lib/imageCompress";
import { formatINR, formatDate, plural, cn, errMsg } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { CostumeThumb } from "@/components/ui/CostumeThumb";
import type { GarmentDto, GarmentStatus } from "@/types/api";
import { useAuth } from "@/context/AuthContext";
import { notify } from "@/lib/notify";

function InventoryContent() {
  const searchParams = useSearchParams();
  const { isAdmin } = useAuth();

  const [garments, setGarments] = useState<GarmentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const categoryScrollRef = useRef<HTMLDivElement | null>(null);

  // Quick Inline Rack Edit Modal
  const [editingRackGarment, setEditingRackGarment] = useState<GarmentDto | null>(null);
  const [newRack, setNewRack] = useState("");
  const [newShelf, setNewShelf] = useState("");
  const [savingLocation, setSavingLocation] = useState(false);

  // Add Costume Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [costumeId, setCostumeId] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>(""); // nothing pre-selected, so a forgotten choice cannot silently become Bridal
  const [customCategory, setCustomCategory] = useState("");
  const [knownCategories, setKnownCategories] = useState<string[]>([]);
  const [size, setSize] = useState("");
  const [colour, setColour] = useState("");
  const [fabric, setFabric] = useState("");
  const [rentalPrice, setRentalPrice] = useState("");
  const [securityDeposit, setSecurityDeposit] = useState("");
  const [purchaseCost, setPurchaseCost] = useState("");
  const [rack, setRack] = useState("");
  const [shelf, setShelf] = useState("");
  const [description, setDescription] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>("");

  // Deep link from the header search / other pages: /crm/inventory?sku=LF-001
  useEffect(() => {
    const sku = searchParams.get("sku");
    if (sku) {
      setSearchTerm(sku);
      setSelectedCategory("ALL");
      setSelectedStatus("ALL");
    }
  }, [searchParams]);

  const loadGarments = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await garmentsApi.listAll({
        q: searchTerm.trim() || undefined,
        category: selectedCategory !== "ALL" ? selectedCategory : undefined,
        status: selectedStatus !== "ALL" && selectedStatus !== "HIDDEN" ? (selectedStatus as GarmentStatus) : undefined,
        hidden: selectedStatus === "HIDDEN" ? true : undefined,
      });
      setGarments(res.items || []);
      if (selectedCategory === "ALL" && !searchTerm.trim() && selectedStatus === "ALL") {
        setKnownCategories(Array.from(new Set((res.items || []).map((g) => g.category).filter(Boolean))));
      }
    } catch (err) {
      console.error("Failed to load garments:", err);
      setLoadError(loadErrorMessage(err, "Could not load outfits."));
    } finally {
      setLoading(false);
    }
  }, [searchTerm, selectedCategory, selectedStatus]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadGarments();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadGarments]);

  const baseCategories = [
    "Engagement Gown",
    "Pre-Wedding Gown",
    "Bridal Lehenga",
    "Sider Lehenga",
    "Maternity Gown",
    "Normal Blazer",
    "Double Breasted Blazer",
    "Bandhgala / Jodhpuri",
    "Tuxedo",
    "Indo-Western",
    "Couple Pair (Pre-Wedding)",
    "Haldi & Mehendi Outfit",
    "Jewellery",
  ];
  const categories = ["ALL", ...baseCategories, ...knownCategories.filter((c) => !baseCategories.includes(c))];

  const handleUpdateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRackGarment || !newRack.trim()) return;

    setSavingLocation(true);
    try {
      await garmentsApi.updateLocation(editingRackGarment.id, {
        rack: newRack.trim(),
        shelf: newShelf.trim() || undefined,
      });
      setEditingRackGarment(null);
      await loadGarments();
    } catch (err) {
      notify(errMsg(err, "Failed to update location"));
    } finally {
      setSavingLocation(false);
    }
  };

  const handleCreateGarment = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalCategory = (category === "__custom" ? customCategory : category).trim();
    if (!finalCategory) {
      setAddError("Please choose a category (or type a new one).");
      return;
    }
    if (!costumeId.trim() || !name.trim() || !size.trim() || !rentalPrice || !securityDeposit || !rack.trim()) {
      setAddError("Please fill in SKU ID, Name, Size, Rental Price, Deposit and Rack location.");
      return;
    }

    setCreating(true);
    setAddError(null);

    try {
      const createdId = costumeId.trim().toUpperCase();
      await garmentsApi.create({
        id: createdId,
        name: name.trim(),
        category: finalCategory,
        size,
        colour,
        fabric,
        rentalPrice: Number(rentalPrice),
        securityDeposit: Number(securityDeposit),
        purchaseCost: isAdmin && purchaseCost ? Number(purchaseCost) : undefined,
        rack: rack.trim(),
        shelf: shelf.trim() || undefined,
        description: description.trim() || undefined,
      });

      if (photoFile) {
        try {
          const compressed = await compressGarmentPhoto(photoFile);
          const presign = await photosApi.presign({
            garmentId: createdId,
            kind: "MAIN",
            contentType: compressed.type === "image/jpeg" ? "image/jpeg" : "image/webp",
            bytes: compressed.size,
          });
          await photosApi.uploadBinary(presign.uploadUrl, compressed);
          await photosApi.register({
            objectKey: presign.objectKey,
            kind: "MAIN",
            garmentId: createdId,
          });
        } catch (photoErr) {
          notify(`Outfit ${createdId} saved, but photo upload failed: ${errMsg(photoErr, "try again from outfit page")}`);
        }
      }

      setShowAddModal(false);
      // Reset form
      setCostumeId("");
      setName("");
      setCategory("");
      setCustomCategory("");
      setDescription("");
      setSize("");
      setColour("");
      setFabric("");
      setRentalPrice("");
      setSecurityDeposit("");
      setPurchaseCost("");
      setRack("");
      setShelf("");
      setPhotoFile(null);
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      setPhotoPreview("");
      await loadGarments();
      notify(`Outfit ${createdId} added to live stock!`);
    } catch (err) {
      const msg = errMsg(err, "Failed to create garment. SKU might already exist.");
      setAddError(msg);
      notify(msg);
    } finally {
      setCreating(false);
    }
  };

  const openRackEditor = (g: GarmentDto) => {
    setEditingRackGarment(g);
    setNewRack(g.rack);
    setNewShelf(g.shelf || "");
  };

  /** Rack tag: location pill with quick-edit affordance. */
  const rackTag = (g: GarmentDto, compact = false) => (
    <div
      className={cn(
        "flex items-center justify-between gap-1.5 bg-[#F9F7F8] border border-[#E4DDE2] hover:border-[#C8B8C3] rounded-lg transition-colors",
        compact ? "px-2 py-1 min-h-[32px]" : "px-2.5 py-1.5 min-h-[36px]"
      )}
    >
      <div className="flex items-center gap-1.5 text-[11px] text-ink-soft min-w-0">
        <MapPin className="w-3.5 h-3.5 text-plum shrink-0" />
        <span className="num font-semibold truncate">
          {g.rack}
          {g.shelf ? ` · ${g.shelf}` : ""}
        </span>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          openRackEditor(g);
        }}
        className="w-8 h-8 flex items-center justify-center text-mute hover:text-plum rounded-md transition-colors shrink-0"
        title="Edit rack location"
        aria-label={`Edit rack location for ${g.id}`}
      >
        <Edit2 className="w-3 h-3" />
      </button>
    </div>
  );

  const sizePill = (g: GarmentDto) => (
    <span className="num text-[10px] sm:text-[11px] font-bold bg-plum/10 border border-plum/30 text-plum px-2 py-0.5 rounded-full whitespace-nowrap">
      Size {g.size}
    </span>
  );

  return (
    <div className="space-y-4 sm:space-y-5 md:space-y-6 pb-28 md:pb-12 animate-in fade-in">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 md:gap-4">
        <div className="min-w-0 flex-1">
          <span className="eyebrow text-[#059669]">BRIDAL, GENTS &amp; MATERNITY COUTURE</span>
          <div className="flex items-center gap-2.5 sm:gap-3 mt-1 flex-wrap">
            <h1 className="text-2xl sm:text-[28px] md:text-[30px] font-semibold tracking-[-0.02em] text-ink">
              Studio Couture &amp; Rentals
            </h1>
            <span className="num text-[11px] font-semibold bg-[#D1FAE5] text-[#059669] border border-[#A7F3D0] px-3 py-0.5 rounded-full">
              {plural(garments.length, "outfit")}
            </span>
          </div>
          <p className="text-xs text-ink-soft mt-1">
            Bridal &amp; Sider Lehengas, Engagement, Pre-Wedding &amp; Maternity Gowns, Gents Blazers/Tuxedos/Jodhpuri, Couple Pairs, Haldi-Mehendi &amp; Jewellery.
          </p>
        </div>

        <div className="flex items-center justify-between md:justify-end gap-2.5 pt-1 md:pt-0 shrink-0">
          <button
            onClick={() => {
              const existing = new Set(garments.map((g) => g.id.toUpperCase()));
              let n = garments.length + 1;
              while (existing.has(`LF-${String(n).padStart(3, "0")}`)) n++;
              setCostumeId(`LF-${String(n).padStart(3, "0")}`);
              setAddError(null);
              setShowAddModal(true);
            }}
            className="btn-primary flex items-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-2 sm:py-2.5 min-h-10 sm:min-h-11 rounded-full text-xs sm:text-sm transition-all shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Outfit</span>
          </button>

          {/* View Mode Toggle: Grid vs List */}
          <div
            className="flex items-center bg-subtle p-1 rounded-full border border-line shrink-0 ml-auto md:ml-0"
            role="group"
            aria-label="View mode"
          >
            <button
              onClick={() => setViewMode("grid")}
              aria-pressed={viewMode === "grid"}
              className={cn(
                "w-10 h-10 flex items-center justify-center rounded-full transition-all cursor-pointer",
                viewMode === "grid"
                  ? "bg-surface text-accent shadow-sm border border-line"
                  : "text-ink-soft hover:text-ink"
              )}
              title="Grid view"
            >
              <Grid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("list")}
              aria-pressed={viewMode === "list"}
              className={cn(
                "w-10 h-10 flex items-center justify-center rounded-full transition-all cursor-pointer",
                viewMode === "list"
                  ? "bg-surface text-accent shadow-sm border border-line"
                  : "text-ink-soft hover:text-ink"
              )}
              title="List view"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Search & Category Filter Bar */}
      <div className="bg-surface rounded-2xl border border-line shadow-xs p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
          <div className="relative sm:col-span-2">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by SKU (e.g. LF-001), name, fabric or rack..."
              className="w-full pl-9 pr-9 min-h-10 sm:min-h-11 bg-subtle border border-line hover:border-line-strong focus:bg-surface focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none rounded-xl text-xs font-medium text-ink placeholder-mute transition-all"
            />
            <Search className="w-4 h-4 text-mute absolute left-3 top-3 sm:top-3.5 pointer-events-none" />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                aria-label="Clear search"
                className="absolute right-0 top-0 w-10 h-10 flex items-center justify-center text-mute hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full min-h-10 sm:min-h-11 px-3 bg-subtle border border-line hover:border-line-strong focus:bg-surface focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none rounded-xl text-xs font-medium text-ink transition-all cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="AVAILABLE">Available Now</option>
              <option value="OUT_ON_RENT">Out on Rent</option>
              <option value="RETURNED_CLEANING">Cleaning Pending</option>
              <option value="IN_CARE">In Care / Tailoring</option>
              <option value="DAMAGED_REPAIR">Damaged / Repair</option>
              <option value="UNAVAILABLE">Unavailable / Retired</option>
              {isAdmin && <option value="HIDDEN">Hidden (removed from stock)</option>}
            </select>
          </div>
        </div>

        {/* Scrollable Category Chips with Fade Mask & Scroll Affordance */}
        <div className="relative pt-3 border-t border-line-soft">
          <div
            ref={categoryScrollRef}
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pr-12 py-0.5"
          >
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                aria-pressed={selectedCategory === cat}
                className={cn(
                  "px-3.5 sm:px-4 min-h-10 rounded-full text-[11px] whitespace-nowrap transition-all shrink-0 border cursor-pointer",
                  selectedCategory === cat
                    ? "bg-accent text-accent-fg font-semibold border-accent shadow-xs"
                    : "bg-subtle border-line text-ink-soft font-medium hover:bg-subtle-hover hover:border-line-strong hover:-translate-y-0.5"
                )}
              >
                {cat === "ALL" ? "All Categories" : cat}
              </button>
            ))}
          </div>

          {/* Right-edge fade mask + subtle scroll button */}
          <div className="pointer-events-none absolute right-0 top-3 bottom-0 w-14 bg-gradient-to-l from-surface via-surface/90 to-transparent flex items-center justify-end">
            <button
              type="button"
              onClick={() => categoryScrollRef.current?.scrollBy({ left: 220, behavior: "smooth" })}
              aria-label="Scroll categories right"
              className="pointer-events-auto w-7 h-7 rounded-full bg-surface border border-line hover:border-accent text-ink-soft hover:text-accent shadow-xs flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Inventory Display */}
      {loadError && !loading ? (
        <LoadError message={loadError} onRetry={loadGarments} />
      ) : loading ? (
        <div className="surface p-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-plum mx-auto mb-2" />
          <div className="text-xs text-mute font-medium">Loading inventory...</div>
        </div>
      ) : garments.length === 0 ? (
        <div className="surface">
          <EmptyState
            icon={Shirt}
            title="No costumes match your filters"
            hint="Try clearing search keywords or switching the category."
            action={
              <button
                onClick={() => {
                  setSearchTerm("");
                  setSelectedCategory("ALL");
                  setSelectedStatus("ALL");
                }}
                className="px-4 min-h-10 bg-white hover:bg-ivory border border-line text-ink-soft text-xs font-semibold rounded-lg cursor-pointer"
              >
                Clear Filters
              </button>
            }
          />
        </div>
      ) : viewMode === "grid" ? (
        /* =========================================================================
           1. FLIPKART/MYNTRA-STYLE COMPACT CATALOGUE GRID VIEW
           - Mobile (<768px): grid-cols-2 (gap-2.5 sm:gap-3.5)
           - Tablet (768px-1024px): md:grid-cols-3
           - Desktop (>=1024px): lg:grid-cols-4 (gap-4)
           - Compact aspect-[4/3] media container to prevent 600px tall stretched cards
           ========================================================================= */
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {garments.map((g) => (
            <article
              key={g.id}
              className="bg-surface overflow-hidden flex flex-col group rounded-2xl border border-line shadow-xs transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:border-line-strong"
            >
              {/* Media Frame (aspect-[4/3] compact catalogue ratio) */}
              <div className="aspect-[4/3] relative overflow-hidden bg-subtle border-b border-line-soft">
                <CostumeThumb
                  src={g.mainPhotoUrl}
                  alt={g.name}
                  code={g.id}
                  className="absolute inset-0"
                  imgClassName="group-hover:scale-105 transition-transform duration-500"
                />

                {/* Top-Left: SKU Badge */}
                <div className="absolute top-2.5 left-2.5 z-10">
                  <span className="num font-bold text-[10px] sm:text-[11px] bg-zinc-900/85 text-white border border-white/15 px-2 py-0.5 rounded-md backdrop-blur-md shadow-xs tracking-tight">
                    {g.id}
                  </span>
                </div>

                {/* Top-Right: Status Badge */}
                <div className="absolute top-2.5 right-2.5 z-10">
                  <StatusBadge status={g.status} className="text-[10px] sm:text-[11px] py-0.5 px-2 shadow-xs backdrop-blur-md" />
                </div>

                {/* Bottom-Left: Size Tag */}
                <div className="absolute bottom-2.5 left-2.5 z-10">
                  <span className="num text-[10px] sm:text-[11px] font-bold bg-surface/95 text-accent border border-line px-2 py-0.5 rounded-full shadow-xs backdrop-blur-sm">
                    Size {g.size}
                  </span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-3 sm:p-4 flex-1 flex flex-col gap-2.5">
                <div>
                  <span className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-mute truncate block">
                    {g.category}
                  </span>
                  {/* Clamped to 2 lines so all card titles maintain aligned height */}
                  <h3
                    className="font-display font-semibold text-xs sm:text-[13px] md:text-sm text-ink line-clamp-2 min-h-[2rem] sm:min-h-[2.4rem] leading-snug mt-0.5"
                    title={g.name}
                  >
                    {g.name}
                  </h3>
                  {g.colour && (
                    <span className="text-[10px] sm:text-[11px] text-ink-soft truncate block mt-0.5">
                      {g.colour}
                      {g.fabric ? ` · ${g.fabric}` : ""}
                    </span>
                  )}
                </div>

                {/* Next Booking Banner (Only when booked) */}
                {g.nextBooking && (
                  <div className="num text-[9.5px] sm:text-[10.5px] text-amber-800 bg-amber-50 border border-amber-200 [html[data-theme='dark']_&]:bg-[#DB9561]/14 [html[data-theme='dark']_&]:text-[#E6C7A8] [html[data-theme='dark']_&]:border-[#DB9561]/28 rounded-md px-2 py-1 font-medium leading-tight truncate">
                    <span className="font-semibold">Reserved:</span> {formatDate(g.nextBooking.from)}
                  </div>
                )}

                <div className="mt-auto space-y-2.5 pt-2 border-t border-line-soft">
                  {/* Pricing Breakdown */}
                  <div className="flex items-end justify-between">
                    <div>
                      <span className="text-[9px] font-bold uppercase tracking-wider text-mute block">Rent</span>
                      <span className="num font-display font-bold text-sm sm:text-base md:text-lg text-accent leading-none">
                        {formatINR(g.rentalPrice)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-mute block">Deposit</span>
                      <span className="num text-[10px] sm:text-xs font-semibold text-ink-soft leading-none">
                        {formatINR(g.securityDeposit)}
                      </span>
                    </div>
                  </div>

                  {/* Godown Rack Info with Quick Edit */}
                  {rackTag(g, true)}

                  {/* Actions Grid (40-44px touch-friendly targets) */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <Link
                      href={`/crm/inventory/${g.id}`}
                      className="btn-secondary min-h-10 sm:min-h-11 flex items-center justify-center rounded-xl text-[11px] sm:text-xs transition-colors"
                    >
                      Details
                    </Link>
                    {g.status === "UNAVAILABLE" ? (
                      <span
                        aria-disabled="true"
                        className="min-h-10 sm:min-h-11 flex items-center justify-center bg-subtle text-mute border border-line font-semibold rounded-xl text-[11px] sm:text-xs cursor-not-allowed"
                      >
                        Retired
                      </span>
                    ) : (
                      <Link
                        href={`/crm/bookings/new?sku=${g.id}`}
                        className="btn-primary min-h-10 sm:min-h-11 flex items-center justify-center rounded-xl text-[11px] sm:text-xs transition-colors"
                      >
                        Book Now
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        /* =========================================================================
           2. LIST VIEW
           - Mobile & Tablet (<1024px): Stacked Cards (Zero Horizontal Scroll!)
           - Desktop (>=1024px): Dense 6-Column Management Table
           ========================================================================= */
        <div>
          {/* Mobile & Tablet Stacked Cards (<1024px) */}
          <div className="block lg:hidden space-y-3">
            {garments.map((g) => (
              <article
                key={g.id}
                className="bg-surface p-3.5 sm:p-4 rounded-2xl border border-line shadow-xs transition-all duration-200 hover:shadow-md hover:border-line-strong flex flex-col gap-3"
              >
                {/* 1. Header Row: SKU + Godown Location on Left, Status on Right */}
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-line-soft">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="num font-bold text-xs bg-accent-soft text-accent border border-accent-border px-2.5 py-0.5 rounded-md shrink-0">
                      {g.id}
                    </span>
                    <div className="flex items-center gap-1 text-[11px] font-semibold text-ink-soft bg-subtle border border-line rounded-md px-2 py-0.5 truncate">
                      <MapPin className="w-3 h-3 text-accent shrink-0" />
                      <span className="num truncate">{g.rack}{g.shelf ? ` · ${g.shelf}` : ""}</span>
                      <button
                        type="button"
                        onClick={() => openRackEditor(g)}
                        className="text-mute hover:text-accent p-1.5 -my-1 -mr-1 ml-0.5 rounded-md shrink-0 cursor-pointer inline-flex items-center justify-center"
                        title="Edit rack"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <StatusBadge status={g.status} />
                  </div>
                </div>

                {/* 2. Body Section: Thumbnail + Specs + Title */}
                <div className="flex items-start gap-3">
                  <div className="w-16 h-20 sm:w-20 sm:h-24 rounded-xl border border-line shrink-0 overflow-hidden relative bg-subtle">
                    <CostumeThumb
                      src={g.mainPhotoUrl}
                      alt={g.name}
                      code={g.id}
                      className="w-full h-full"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <span className="text-[9.5px] font-bold uppercase tracking-wider text-mute block">{g.category}</span>
                    <h3 className="font-display font-semibold text-sm sm:text-base text-ink line-clamp-2 leading-snug mt-0.5">
                      {g.name}
                    </h3>
                    <div className="flex items-center flex-wrap gap-1.5 mt-1.5">
                      {sizePill(g)}
                      {g.colour && (
                        <span className="text-[11px] text-ink-soft font-medium">
                          {g.colour}
                        </span>
                      )}
                      {g.fabric && (
                        <span className="text-[11px] text-mute">
                          · {g.fabric}
                        </span>
                      )}
                    </div>

                    {/* Next Booking Pill (if present) */}
                    {g.nextBooking && (
                      <div className="num text-[10.5px] text-amber-800 bg-amber-50 border border-amber-200 [html[data-theme='dark']_&]:bg-[#DB9561]/14 [html[data-theme='dark']_&]:text-[#E6C7A8] [html[data-theme='dark']_&]:border-[#DB9561]/28 rounded-lg px-2 py-1 font-medium mt-2 flex items-center gap-1.5 leading-tight">
                        <Calendar className="w-3 h-3 text-amber-700 [html[data-theme='dark']_&]:text-[#DB9561] shrink-0" />
                        <span className="truncate">
                          Reserved from <strong>{formatDate(g.nextBooking.from)}</strong> · {g.nextBooking.customerName}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Footer Row: Rental / Deposit on Left, Actions on Right */}
                <div className="pt-2.5 border-t border-line-soft flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2.5">
                    <div>
                      <span className="text-[9px] font-bold uppercase tracking-wider text-mute block">Rental</span>
                      <span className="num font-display font-bold text-base sm:text-lg text-accent leading-none">
                        {formatINR(g.rentalPrice)}
                      </span>
                    </div>
                    <div className="text-left pl-2 border-l border-line-soft">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-mute block">Deposit</span>
                      <span className="num text-xs font-semibold text-ink-soft leading-none">
                        {formatINR(g.securityDeposit)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Link
                      href={`/crm/inventory/${g.id}`}
                      className="btn-secondary px-3 min-h-9 inline-flex items-center justify-center rounded-lg text-xs transition-colors"
                    >
                      Details
                    </Link>
                    {g.status === "UNAVAILABLE" ? (
                      <span
                        aria-disabled="true"
                        className="px-3 min-h-9 inline-flex items-center justify-center bg-subtle text-mute border border-line font-semibold rounded-lg text-xs cursor-not-allowed"
                      >
                        Retired
                      </span>
                    ) : (
                      <Link
                        href={`/crm/bookings/new?sku=${g.id}`}
                        className="btn-primary px-3.5 min-h-9 inline-flex items-center justify-center rounded-lg text-xs transition-colors"
                      >
                        Book Now
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Desktop Table (>=1024px) */}
          <div className="hidden lg:block bg-surface rounded-2xl border border-line shadow-xs overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-subtle border-b border-line">
                  {["Garment SKU", "Category & Specs", "Current Status", "Godown Location", "Rental / Deposit", "Actions"].map((h, i) => (
                    <th
                      key={h}
                      className={cn(
                        "py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-ink-soft",
                        i >= 4 ? "text-right" : ""
                      )}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {garments.map((g) => (
                  <tr key={g.id} className="hover:bg-ivory transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <CostumeThumb
                          src={g.mainPhotoUrl}
                          alt={g.name}
                          code={g.id}
                          className="w-12 h-14 rounded-lg border border-line shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="num font-bold text-xs text-plum">{g.id}</span>
                          <div className="font-display font-semibold text-ink line-clamp-1">{g.name}</div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="text-ink-soft font-medium">{g.category}</div>
                      <div className="flex items-center gap-1.5 mt-1">
                        {sizePill(g)}
                        {g.colour && <span className="text-[11px] text-mute">{g.colour}</span>}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <StatusBadge status={g.status} />
                      {g.nextBooking && (
                        <div className="num text-[10px] text-amber-800 font-medium mt-1">
                          Next: {formatDate(g.nextBooking.from)} ({g.nextBooking.customerName})
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 min-w-44">{rackTag(g)}</td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="num font-display font-semibold text-ink text-sm">
                        {formatINR(g.rentalPrice)}
                      </div>
                      <div className="num text-[10px] text-mute">
                        Dep: {formatINR(g.securityDeposit)}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/crm/inventory/${g.id}`}
                          className="btn-secondary px-3 min-h-10 inline-flex items-center rounded-lg text-[11px] transition-colors"
                        >
                          Details
                        </Link>
                        {g.status === "UNAVAILABLE" ? (
                          <span
                            aria-disabled="true"
                            className="px-3 min-h-10 inline-flex items-center bg-subtle text-mute border border-line font-semibold rounded-lg text-[11px] cursor-not-allowed"
                          >
                            Retired
                          </span>
                        ) : (
                          <Link
                            href={`/crm/bookings/new?sku=${g.id}`}
                            className="btn-primary px-3 min-h-10 inline-flex items-center rounded-lg text-[11px] transition-colors"
                          >
                            Book
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Quick Edit Rack Modal */}
      {editingRackGarment && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] z-50 animate-in fade-in">
          <div className="bg-surface rounded-2xl max-w-sm w-full p-5 border border-line shadow-xl space-y-4 max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <div>
                <h3 className="font-bold text-stone-900 text-sm">Update Godown Rack</h3>
                <span className="text-[11px] num text-plum font-semibold">
                  {editingRackGarment.id} · {editingRackGarment.name}
                </span>
              </div>
              <button
                onClick={() => setEditingRackGarment(null)}
                aria-label="Close"
                className="w-10 h-10 -mr-2 rounded-lg flex items-center justify-center text-mute hover:text-ink hover:bg-ivory cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateLocation} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-stone-600 uppercase mb-1">
                  Rack Name / Number
                </label>
                <input
                  type="text"
                  value={newRack}
                  onChange={(e) => setNewRack(e.target.value)}
                  placeholder="e.g. Rack A-02, Godown Rack B"
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium focus:outline-none focus:border-plum"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-600 uppercase mb-1">
                  Shelf / Compartment (Optional)
                </label>
                <input
                  type="text"
                  value={newShelf}
                  onChange={(e) => setNewShelf(e.target.value)}
                  placeholder="e.g. Shelf 2, Box 3"
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium focus:outline-none focus:border-plum"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRackGarment(null)}
                  className="flex-1 min-h-11 rounded-xl border border-stone-200 text-stone-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingLocation}
                  className="flex-1 min-h-11 bg-plum text-white rounded-xl font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {savingLocation ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Save Location</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Costume Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] z-50 animate-in fade-in">
          <div className="bg-surface rounded-2xl max-w-lg w-full p-5 sm:p-6 border border-line shadow-2xl space-y-4 max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-line-soft">
              <div>
                <h3 className="font-display font-semibold text-ink text-base">Add New Rental Costume</h3>
                <p className="text-[11px] text-ink-soft">Fill in the details below and optionally snap or upload an outfit photo.</p>
              </div>
              <button
                onClick={() => {
                  setShowAddModal(false);
                  setAddError(null);
                }}
                aria-label="Close"
                className="w-10 h-10 -mr-2 rounded-lg flex items-center justify-center text-mute hover:text-ink hover:bg-subtle cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateGarment} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                    Costume SKU ID *
                  </label>
                  <input
                    type="text"
                    value={costumeId}
                    onChange={(e) => setCostumeId(e.target.value.toUpperCase().replace(/[\s_/]+/g, "-").replace(/[^A-Z0-9-]/g, ""))}
                    placeholder="e.g. LF-041"
                    className="w-full p-2.5 bg-ivory border border-line rounded-xl num font-bold text-ink"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                    Category *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    required
                    className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium text-stone-800 cursor-pointer"
                  >
                    <option value="" disabled>Select category…</option>
                    {categories.filter((c) => c !== "ALL").map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="__custom">+ New category…</option>
                  </select>
                  {category === "__custom" && (
                    <input
                      type="text"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      placeholder="Type new category"
                      maxLength={60}
                      required
                      className="mt-2 w-full p-2.5 bg-ivory border border-line rounded-xl font-medium text-stone-800"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                  Costume Title / Design Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Zardosi Maroon Velvet Bridal Lehenga"
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium text-stone-800"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-stone-600 uppercase mb-1">
                    Size *
                  </label>
                  <input
                    type="text"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    placeholder="e.g. M / 38"
                    className="w-full p-2 bg-ivory border border-line rounded-xl font-medium"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-stone-600 uppercase mb-1">
                    Colour
                  </label>
                  <input
                    type="text"
                    value={colour}
                    onChange={(e) => setColour(e.target.value)}
                    placeholder="e.g. Maroon"
                    className="w-full p-2 bg-ivory border border-line rounded-xl font-medium"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-stone-600 uppercase mb-1">
                    Fabric
                  </label>
                  <input
                    type="text"
                    value={fabric}
                    onChange={(e) => setFabric(e.target.value)}
                    placeholder="e.g. Velvet"
                    className="w-full p-2 bg-ivory border border-line rounded-xl font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-stone-700 uppercase mb-1">
                    Rent (₹, for the included days) *
                  </label>
                  <input
                    type="number"
                    value={rentalPrice}
                    onChange={(e) => setRentalPrice(e.target.value)}
                    placeholder="e.g. 4500"
                    className="w-full p-2 bg-ivory border border-line rounded-xl num font-bold text-plum"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-stone-700 uppercase mb-1">
                    Deposit (₹) *
                  </label>
                  <input
                    type="number"
                    value={securityDeposit}
                    onChange={(e) => setSecurityDeposit(e.target.value)}
                    placeholder="e.g. 3000"
                    className="w-full p-2 bg-ivory border border-line rounded-xl num font-bold"
                    required
                  />
                </div>
                {isAdmin && (
                  <div>
                    <label className="block text-[10px] font-bold text-stone-700 uppercase mb-1">
                      Purchase Cost (₹)
                    </label>
                    <input
                      type="number"
                      value={purchaseCost}
                      onChange={(e) => setPurchaseCost(e.target.value)}
                      placeholder="e.g. 22000"
                      className="w-full p-2 bg-ivory border border-line rounded-xl num text-stone-500"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                    Rack Location *
                  </label>
                  <input
                    type="text"
                    value={rack}
                    onChange={(e) => setRack(e.target.value)}
                    placeholder="e.g. Rack A-01"
                    className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                    Shelf
                  </label>
                  <input
                    type="text"
                    value={shelf}
                    onChange={(e) => setShelf(e.target.value)}
                    placeholder="e.g. Shelf 1"
                    className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                  Outfit Photo (Optional — Auto-Compressed)
                </label>
                <div className="flex items-center gap-3 p-2.5 bg-subtle border border-line rounded-xl">
                  {photoPreview ? (
                    <img
                      src={photoPreview}
                      alt="Selected outfit preview"
                      className="w-14 h-16 object-cover rounded-lg border border-line shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-16 rounded-lg border border-dashed border-line-strong flex items-center justify-center text-mute shrink-0">
                      <Camera className="w-5 h-5" />
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <label className="btn-secondary px-3 py-1.5 rounded-lg text-[11px] inline-flex items-center gap-1.5 cursor-pointer">
                      <Camera className="w-3.5 h-3.5" />
                      <span>Take Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          if (photoPreview) URL.revokeObjectURL(photoPreview);
                          setPhotoFile(f);
                          setPhotoPreview(URL.createObjectURL(f));
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <label className="btn-secondary px-3 py-1.5 rounded-lg text-[11px] inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Gallery</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          if (photoPreview) URL.revokeObjectURL(photoPreview);
                          setPhotoFile(f);
                          setPhotoPreview(URL.createObjectURL(f));
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {photoFile && (
                      <button
                        type="button"
                        onClick={() => {
                          if (photoPreview) URL.revokeObjectURL(photoPreview);
                          setPhotoFile(null);
                          setPhotoPreview("");
                        }}
                        className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                  Design &amp; Fitting Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Padded blouse, includes matching dupatta and can-can skirt layer."
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium"
                />
              </div>

              {addError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 [html[data-theme='dark']_&]:bg-rose-500/15 [html[data-theme='dark']_&]:border-rose-500/30 [html[data-theme='dark']_&]:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{addError}</span>
                </div>
              )}

              <div className="flex items-center gap-3 pt-3 border-t border-line-soft">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setAddError(null);
                  }}
                  className="btn-secondary flex-1 min-h-11 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="btn-primary flex-1 min-h-11 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {creating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-gold-light" />
                      <span>Saving Piece...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Add to Live Stock</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function InventoryPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-mute">Loading inventory...</div>}>
      <InventoryContent />
    </Suspense>
  );
}
