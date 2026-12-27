import { api, ApiError } from "./client";

// Lightweight client-side TTL cache + in-flight request deduplication for layout-wide reads
const CACHE_TTL_MS = 30_000;
const responseCache = new Map<string, { value: unknown; expiresAt: number }>();
const inflightRequests = new Map<string, Promise<unknown>>();

function cachedGet<T>(key: string, fetcher: () => Promise<T>, ttlMs = CACHE_TTL_MS): Promise<T> {
  if (typeof window === "undefined") return fetcher();
  const now = Date.now();
  const hit = responseCache.get(key);
  if (hit && hit.expiresAt > now) {
    return Promise.resolve(hit.value as T);
  }
  const existing = inflightRequests.get(key);
  if (existing) return existing as Promise<T>;

  const req = fetcher()
    .then((val) => {
      responseCache.set(key, { value: val, expiresAt: Date.now() + ttlMs });
      return val;
    })
    .finally(() => {
      inflightRequests.delete(key);
    });
  inflightRequests.set(key, req);
  return req;
}

export function invalidateClientCache(prefix?: string) {
  if (prefix) {
    for (const k of responseCache.keys()) {
      if (k === prefix || k.startsWith(`${prefix}:`)) {
        responseCache.delete(k);
      }
    }
  } else {
    responseCache.clear();
  }
}
import type {
  SessionUser,
  LoginRequest,
  ChangePasswordRequest,
  LoginResponse,
  MeResponse,
  UserDto,
  CreateUserRequest,
  UpdateUserRequest,
  ResetPasswordRequest,
  GarmentDto,
  GarmentDetailDto,
  GarmentListQuery,
  CreateGarmentRequest,
  UpdateGarmentRequest,
  UpdateLocationRequest,
  UpdateStatusRequest,
  AvailabilityRow,
  CustomerDto,
  CustomerInput,
  QuoteRequest,
  QuoteResponse,
  CreateBookingRequest,
  BookingDto,
  BookingListQuery,
  PickupRequest,
  AddPaymentRequest,
  ReturnRequest,
  ReturnResponse,
  CancelRequest,
  UpdateBookingRequest,
  CareJobDto,
  CreateCareRequest,
  ReceiveCareRequest,
  PresignRequest,
  PresignResponse,
  RegisterPhotoRequest,
  PhotoDto,
  AlertDto,
  ExpenseDto,
  BookingDraftDto,
  SaveBookingDraftRequest,
  CashClosingDto,
  CashTodayDto,
  CloseCashRequest,
  RescheduleRequest,
  ReportSummary,
  SyncStatus,
  SettingsDto,
} from "@/types/api";

export { ApiError };

function toQueryString(params: object): string {
  const q = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== "") {
      q.set(key, String(val));
    }
  }
  const str = q.toString();
  return str ? `?${str}` : "";
}

/**
 * The server wraps single-object responses ({ booking }, { garment }, { job }, ...).
 * Unwrap by key so callers get the bare DTO their types promise; a bare object passes through unchanged.
 */
async function unwrap<T>(p: Promise<unknown>, key: string): Promise<T> {
  const res = await p;
  return (res && typeof res === "object" && key in res ? (res as Record<string, unknown>)[key] : res) as T;
}

// ======================== AUTH ========================
export const authApi = {
  login: (data: LoginRequest) => api.post<LoginResponse>("/auth/login", data),
  logout: () => {
    invalidateClientCache();
    return api.post<{ ok: boolean }>("/auth/logout");
  },
  getMe: () => api.get<MeResponse>("/auth/me"),
  /** Admins must pass the 4-digit Master Delete Code; staff do not. */
  changePassword: (data: ChangePasswordRequest, masterCode?: string) =>
    api.post<{ ok: boolean }>("/auth/change-password", data, masterCode ? { headers: { "X-Master-Code": masterCode } } : undefined),
  /** Owner only: change my own login ID (needs current password + Master Delete Code). */
  changeUsername: (data: { currentPassword: string; newUsername: string }, masterCode: string) =>
    api.post<{ ok: boolean; username: string }>("/auth/change-username", data, { headers: { "X-Master-Code": masterCode } }),
};

// ======================== USERS (Admin) ========================
export const usersApi = {
  list: () => api.get<{ users: UserDto[] }>("/users"),
  create: (data: CreateUserRequest, masterCode?: string) =>
    api.post<{ user: UserDto }>("/users", data, masterCode ? { headers: { "X-Master-Code": masterCode } } : undefined),
  update: (id: string, data: UpdateUserRequest) => api.patch<{ user: UserDto }>(`/users/${id}`, data),
  resetPassword: (id: string, data: ResetPasswordRequest, masterCode: string) =>
    api.post<{ ok: boolean }>(`/users/${id}/reset-password`, data, { headers: { "X-Master-Code": masterCode } }),
  deleteSessions: (id: string) => api.del<{ ok: boolean }>(`/users/${id}/sessions`),
};

// ======================== GARMENTS ========================
export const garmentsApi = {
  list: (query: GarmentListQuery = {}) => {
    const qs = toQueryString(query);
    return cachedGet(`garments:${qs}`, async () => {
      const res = await api.get<{ garments?: GarmentDto[]; items?: GarmentDto[]; nextCursor?: string }>(
        `/garments${qs}`
      );
      return {
        items: res.items ?? res.garments ?? [],
        nextCursor: res.nextCursor,
      };
    }, 15_000);
  },

  /** Every matching garment: follows the server's cursor so a stock larger than one page is never silently cut off. */
  listAll: async (query: Omit<GarmentListQuery, "cursor" | "limit"> = {}) => {
    const items: GarmentDto[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 20; page++) {
      const res = await garmentsApi.list({ ...query, limit: 200, cursor });
      items.push(...res.items);
      cursor = res.nextCursor;
      if (!cursor) break;
    }
    return { items };
  },

  getById: (id: string) => unwrap<GarmentDetailDto>(api.get(`/garments/${id}`), "garment"),

  create: async (data: CreateGarmentRequest) => {
    const res = await unwrap<GarmentDto>(api.post("/garments", data), "garment");
    invalidateClientCache("garments");
    return res;
  },

  /** Owner only. Refused by the server when the costume has booking/laundry history (hide it instead). */
  remove: async (id: string, masterCode: string) => {
    const res = await api.del<{ ok: boolean }>(`/garments/${id}`, { headers: { "X-Master-Code": masterCode } });
    invalidateClientCache("garments");
    return res;
  },

  update: async (id: string, data: UpdateGarmentRequest) => {
    const res = await unwrap<GarmentDto>(api.patch(`/garments/${id}`, data), "garment");
    invalidateClientCache("garments");
    return res;
  },

  updateLocation: async (id: string, data: UpdateLocationRequest) => {
    const res = await unwrap<GarmentDto>(api.patch(`/garments/${id}/location`, data), "garment");
    invalidateClientCache("garments");
    return res;
  },

  updateStatus: async (id: string, data: UpdateStatusRequest) => {
    const res = await unwrap<GarmentDto>(api.patch(`/garments/${id}/status`, data), "garment");
    invalidateClientCache("garments");
    return res;
  },

  getAvailability: async (from: string, to: string, category?: string) => {
    const res = await api.get<{ rows?: AvailabilityRow[]; items?: AvailabilityRow[] }>(
      `/garments/availability${toQueryString({ from, to, category })}`
    );
    return { items: res.items ?? res.rows ?? [] };
  },
};

// ======================== CUSTOMERS ========================
export const customersApi = {
  list: (q?: string, limit?: number) => {
    const qs = toQueryString({ q, limit });
    return cachedGet(`customers:${qs}`, async () => {
      const res = await api.get<{ customers?: CustomerDto[]; items?: CustomerDto[] }>(
        `/customers${qs}`
      );
      return {
        items: res.items ?? res.customers ?? [],
      };
    }, 15_000);
  },

  getById: (id: string) => unwrap<CustomerDto>(api.get(`/customers/${id}`), "customer"),

  createOrUpdate: async (data: CustomerInput) => {
    const res = await unwrap<CustomerDto>(api.post("/customers", data), "customer");
    invalidateClientCache("customers");
    return res;
  },

  remove: async (id: string, masterCode: string) => {
    const res = await api.del<{ ok: boolean }>(`/customers/${id}`, { headers: { "X-Master-Code": masterCode } });
    invalidateClientCache("customers");
    return res;
  },

  update: async (id: string, data: Partial<CustomerInput>) => {
    const res = await unwrap<CustomerDto>(api.patch(`/customers/${id}`, data), "customer");
    invalidateClientCache("customers");
    return res;
  },
};

// ======================== BOOKINGS ========================
export const bookingsApi = {
  quote: (data: QuoteRequest) => api.post<QuoteResponse>("/bookings/quote", data),

  create: async (data: CreateBookingRequest) => {
    const res = await unwrap<BookingDto>(api.post("/bookings", data), "booking");
    invalidateClientCache("bookings");
    invalidateClientCache("customers");
    invalidateClientCache("garments");
    invalidateClientCache("alerts");
    return res;
  },

  list: (query: BookingListQuery = {}) => {
    const qs = toQueryString(query);
    return cachedGet(`bookings:${qs}`, async () => {
      const res = await api.get<{ bookings?: BookingDto[]; items?: BookingDto[]; nextCursor?: string }>(
        `/bookings${qs}`
      );
      return {
        items: res.items ?? res.bookings ?? [],
        nextCursor: res.nextCursor,
      };
    }, 15_000);
  },

  /** Every booking matching the filter (follows the cursor), so old open bookings are never cut off by a page limit. */
  listAll: async (query: Omit<BookingListQuery, "cursor" | "limit"> = {}) => {
    const items: BookingDto[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 20; page++) {
      const res = await bookingsApi.list({ ...query, limit: 200, cursor });
      items.push(...res.items);
      cursor = res.nextCursor;
      if (!cursor) break;
    }
    return { items };
  },

  getById: (id: string) => unwrap<BookingDto>(api.get(`/bookings/${id}`), "booking"),

  update: async (id: string, data: UpdateBookingRequest) => {
    const res = await unwrap<BookingDto>(api.patch(`/bookings/${id}`, data), "booking");
    invalidateClientCache("bookings");
    return res;
  },

  pickup: async (id: string, data: PickupRequest) => {
    const res = await unwrap<BookingDto>(api.post(`/bookings/${id}/pickup`, data), "booking");
    invalidateClientCache("bookings");
    invalidateClientCache("garments");
    invalidateClientCache("alerts");
    return res;
  },

  return: async (id: string, data: ReturnRequest) => {
    const res = await api.post<ReturnResponse>(`/bookings/${id}/return`, data);
    invalidateClientCache("bookings");
    invalidateClientCache("garments");
    invalidateClientCache("alerts");
    return res;
  },

  addPayment: async (id: string, data: AddPaymentRequest) => {
    const res = await unwrap<BookingDto>(api.post(`/bookings/${id}/payments`, data), "booking");
    invalidateClientCache("bookings");
    return res;
  },

  /** Owner only, needs the Master Delete Code. Permanently removes the booking and its payments. */
  remove: async (id: string, masterCode: string) => {
    const res = await api.del<{ ok: boolean; paymentsRemoved: number; sheetSynced: boolean }>(`/bookings/${id}`, { headers: { "X-Master-Code": masterCode } });
    for (const k of ["bookings", "garments", "customers", "alerts", "cash", "reports"]) invalidateClientCache(k);
    return res;
  },

  cancel: async (id: string, data: CancelRequest) => {
    const res = await unwrap<BookingDto>(api.post(`/bookings/${id}/cancel`, data), "booking");
    invalidateClientCache("bookings");
    invalidateClientCache("garments");
    invalidateClientCache("alerts");
    return res;
  },

  /** Admin: reverse a handover done by mistake (Out on Rent -> Confirmed). */
  undoPickup: async (id: string, data: { reason: string }) => {
    const res = await unwrap<BookingDto>(api.post(`/bookings/${id}/undo-pickup`, data), "booking");
    invalidateClientCache("bookings");
    invalidateClientCache("garments");
    invalidateClientCache("alerts");
    return res;
  },

  reschedule: async (id: string, data: RescheduleRequest) => {
    const res = await unwrap<BookingDto>(api.post(`/bookings/${id}/reschedule`, data), "booking");
    invalidateClientCache("bookings");
    invalidateClientCache("alerts");
    return res;
  },
};

// ======================== CARE ========================
export const careApi = {
  list: async (status?: "OUT" | "RECEIVED", garmentId?: string) => {
    const res = await api.get<{ jobs?: CareJobDto[]; items?: CareJobDto[] }>(
      `/care${toQueryString({ status, garmentId })}`
    );
    return {
      items: res.items ?? res.jobs ?? [],
    };
  },

  create: (data: CreateCareRequest) => unwrap<CareJobDto>(api.post("/care", data), "job"),

  receive: (id: string, data: ReceiveCareRequest) => unwrap<CareJobDto>(api.post(`/care/${id}/receive`, data), "job"),
};

// ======================== ALERTS ========================
export const alertsApi = {
  list: () => cachedGet("alerts", () => api.get<{ alerts: AlertDto[] }>("/alerts"), 20_000),
};

// ======================== BOOKING DRAFTS ========================
export const draftsApi = {
  list: async () => (await api.get<{ drafts: BookingDraftDto[] }>("/booking-drafts")).drafts,
  get: (id: string) => unwrap<BookingDraftDto>(api.get(`/booking-drafts/${id}`), "draft"),
  create: (data: SaveBookingDraftRequest) => unwrap<BookingDraftDto>(api.post("/booking-drafts", data), "draft"),
  update: (id: string, data: SaveBookingDraftRequest) => unwrap<BookingDraftDto>(api.patch(`/booking-drafts/${id}`, data), "draft"),
  delete: (id: string) => api.del<{ ok: boolean }>(`/booking-drafts/${id}`),
};

// ======================== EXPENSES ========================
export const expensesApi = {
  list: async (from?: string, to?: string, category?: string) => {
    const res = await api.get<{ expenses?: ExpenseDto[]; items?: ExpenseDto[] }>(
      `/expenses${toQueryString({ from, to, category })}`
    );
    return {
      items: res.items ?? res.expenses ?? [],
    };
  },

  create: (data: Omit<ExpenseDto, "id">) => unwrap<ExpenseDto>(api.post("/expenses", data), "expense"),

  update: (id: string, data: Partial<Omit<ExpenseDto, "id">>) => unwrap<ExpenseDto>(api.patch(`/expenses/${id}`, data), "expense"),

  delete: (id: string, masterCode: string) => api.del<{ ok: boolean }>(`/expenses/${id}`, { headers: { "X-Master-Code": masterCode } }),
};

// ======================== CASH CLOSING ========================
export const cashApi = {
  getToday: (date?: string) => api.get<CashTodayDto>(`/cash/today${toQueryString({ date })}`),

  close: (data: CloseCashRequest) => unwrap<CashClosingDto>(api.post("/cash/closing", data), "closing"),

  reopen: (reason: string) => api.post<{ ok: true }>("/cash/reopen", { reason }),

  getClosings: (limit?: number) => api.get<{ closings: CashClosingDto[] }>(`/cash/closings${toQueryString({ limit })}`),
};

// ======================== REPORTS ========================
export const reportsApi = {
  getSummary: (from?: string, to?: string) =>
    api.get<ReportSummary>(`/reports/summary${toQueryString({ from, to })}`),

  getExportUrl: (type: "bookings" | "payments" | "cashclosings" | "expenses" | "garments" | "customers") =>
    `/api/v1/reports/export.csv?type=${type}`,
};

// ======================== PHOTOS ========================
export const photosApi = {
  presign: (data: PresignRequest) => api.post<PresignResponse>("/photos/presign", data),

  uploadBinary: async (uploadUrl: string, fileBlob: Blob | File) => {
    const res = await fetch(uploadUrl, {
      method: "PUT",
      body: fileBlob,
    });
    if (!res.ok) {
      throw new Error(`Upload failed with status ${res.status}`);
    }
  },

  register: async (data: RegisterPhotoRequest) => {
    const res = await api.post<{ photo: PhotoDto }>("/photos", data);
    invalidateClientCache("garments");
    return res;
  },

  setMain: async (id: string) => {
    const res = await api.patch<{ ok: boolean }>(`/photos/${id}`, { main: true });
    invalidateClientCache("garments");
    return res;
  },

  delete: async (id: string) => {
    const res = await api.del<{ ok: boolean }>(`/photos/${id}`);
    invalidateClientCache("garments");
    return res;
  },
};

// ======================== SYNC ========================
export const syncApi = {
  getStatus: () => cachedGet("syncStatus", () => api.get<SyncStatus>("/sync/status"), 20_000),

  syncNow: async () => {
    const res = await api.post<{ ok: boolean; tabs: number; rows: number; startedAt: string; finishedAt: string }>("/sync/sheets");
    invalidateClientCache("syncStatus");
    return res;
  },
};

// ======================== SETTINGS ========================
export const settingsApi = {
  /** `withLogo` adds the (large) shop logo data URI; only BrandMark and the Settings screen need it. */
  get: (withLogo = false) =>
    cachedGet(withLogo ? "settings:logo" : "settings", () => unwrap<SettingsDto>(api.get(`/settings${withLogo ? "?logo=1" : ""}`), "settings")),

  update: async (data: Partial<SettingsDto>) => {
    const res = await unwrap<SettingsDto>(api.patch("/settings", data), "settings");
    invalidateClientCache("settings");
    return res;
  },

  /** Owner only: set or change the 4-digit Master Delete Code (needs the owner's login password). */
  setMasterCode: async (password: string, newCode: string) => {
    const res = await api.post<{ ok: boolean }>("/settings/master-code", { password, newCode });
    invalidateClientCache("settings");
    return res;
  },
};
