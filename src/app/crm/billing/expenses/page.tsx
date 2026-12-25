"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Lock,
  Coins,
  Plus,
  Search,
  Filter,
  Calendar,
  Wallet,
  X,
  Tag,
  Loader2,
  Trash2,
  Receipt,
  Edit2,
} from "lucide-react";
import { expensesApi } from "@/lib/api";
import { formatINR, formatDate, errMsg } from "@/lib/utils";
import { todayIST } from "@/lib/dates";
import type { ExpenseDto } from "@/types/api";
import { useAuth } from "@/context/AuthContext";
import { EmptyState } from "@/components/ui/EmptyState";
import { notify, askConfirm, askMasterCode } from "@/lib/notify";

const CATEGORIES = [
  "Dry Cleaning & Laundry",
  "Tailoring & Alterations",
  "Packaging & Dust Bags",
  "Shop Rent & Electricity",
  "Staff Salary / Commission",
  "Marketing & Local Ads",
  "Travel & Transport",
  "Maintenance & Repair",
  "Miscellaneous",
];

export default function ExpensesPage() {
  const { user, isAdmin } = useAuth();
  const [expenses, setExpenses] = useState<ExpenseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Form State
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<"CASH" | "UPI" | "BANK_TRANSFER">("UPI");
  const [receiptNo, setReceiptNo] = useState("");
  const [expenseDate, setExpenseDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setExpenseDate(todayIST());
  }, []);

  const loadExpenses = useCallback(async () => {
    if (!isAdmin) { setLoading(false); return; } // owner-only data: staff never call it (no pointless 403)
    setLoading(true);
    try {
      const res = await expensesApi.list();
      setExpenses(res.items || []);
    } catch (err) {
      console.error("Failed to load expenses:", err);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || !amount) {
      notify("Please provide a description and amount.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        date: expenseDate,
        category,
        description: description.trim(),
        amount: Math.round(Number(amount)),
        mode,
        receiptNo: receiptNo.trim() || undefined,
      };
      if (editingId) await expensesApi.update(editingId, payload);
      else await expensesApi.create(payload);

      setShowAddModal(false);
      setEditingId(null);
      setDescription("");
      setAmount("");
      setReceiptNo("");
      await loadExpenses();
    } catch (err) {
      notify(errMsg(err, "Failed to record expense"));
    } finally {
      setSubmitting(false);
    }
  };

  const openEditExpense = (exp: ExpenseDto) => {
    setEditingId(exp.id);
    setExpenseDate(exp.date);
    setCategory(exp.category as typeof category);
    setDescription(exp.description);
    setAmount(String(exp.amount));
    setMode(exp.mode as typeof mode);
    setReceiptNo(exp.receiptNo ?? "");
    setShowAddModal(true);
  };

  const handleDeleteExpense = async (id: string) => {
    const code = await askMasterCode("Permanently delete this expense record? It cannot be undone.");
    if (!code) return;
    try {
      await expensesApi.delete(id, code);
      await loadExpenses();
    } catch (err) {
      notify(errMsg(err, "Failed to delete expense"));
    }
  };

  const filteredExpenses = expenses.filter((exp) => {
    const matchesCategory = filterCategory === "ALL" || exp.category === filterCategory;
    const matchesSearch =
      !searchQuery ||
      exp.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      exp.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (exp.receiptNo && exp.receiptNo.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  const totalExpense = filteredExpenses.reduce((acc, exp) => acc + exp.amount, 0);
  const cashExpense = filteredExpenses
    .filter((e) => e.mode === "CASH")
    .reduce((acc, exp) => acc + exp.amount, 0);
  const upiExpense = filteredExpenses
    .filter((e) => e.mode !== "CASH")
    .reduce((acc, exp) => acc + exp.amount, 0);

  // The expenses API is owner-only; staff who open this URL directly get a clear message instead of a broken empty page.
  if (!isAdmin && !loading) {
    return (
      <div className="bg-white rounded-2xl border border-line p-12 text-center">
        <Lock className="w-6 h-6 text-stone-400 mx-auto mb-2" />
        <div className="text-sm font-semibold text-stone-800">Owner access only</div>
        <div className="text-xs text-stone-500 mt-1">Shop expenses can only be viewed by an admin account.</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-gold-dark font-semibold uppercase tracking-wider mb-1">
            <Coins className="w-4 h-4 text-plum" />
            <span>Operational Outflow &amp; Maintenance Costs</span>
          </div>
          <h1 className="text-2xl page-title">Expense Tracker</h1>
          <p className="text-xs text-ink-soft mt-0.5">
            Record day-to-day store expenditures including laundry dry cleaning, tailoring, packaging bags, and utilities.
          </p>
        </div>

        <button
          onClick={() => { setEditingId(null); setDescription(""); setAmount(""); setReceiptNo(""); setShowAddModal(true); }}
          className="btn-primary text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 transition-all self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Record New Expense</span>
        </button>
      </div>

      {/* Top Banner KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div className="bg-surface p-5 rounded-2xl border border-line-soft shadow-xs">
          <div className="text-mute font-semibold uppercase text-[10px]">
            Total Expenses ({filteredExpenses.length})
          </div>
          <div className="text-2xl kpi-num text-ink mt-1">{formatINR(totalExpense)}</div>
          <div className="text-ink-soft text-[11px] mt-1">Based on current filter view</div>
        </div>

        <div className="bg-surface p-5 rounded-2xl border border-line-soft shadow-xs">
          <div className="text-mute font-semibold uppercase text-[10px]">
            Cash Drawer Outflow
          </div>
          <div className="text-2xl kpi-num text-amber-700 [html[data-theme='dark']_&]:text-[#DB9561] mt-1">{formatINR(cashExpense)}</div>
          <div className="text-ink-soft text-[11px] mt-1">Directly deducted from cash drawer</div>
        </div>

        <div className="bg-surface p-5 rounded-2xl border border-line-soft shadow-xs">
          <div className="text-mute font-semibold uppercase text-[10px]">
            UPI / Bank Outflow
          </div>
          <div className="text-2xl kpi-num text-blue-700 [html[data-theme='dark']_&]:text-[#9CB9CF] mt-1">{formatINR(upiExpense)}</div>
          <div className="text-ink-soft text-[11px] mt-1">Direct digital vendor payments</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-surface rounded-2xl border border-line-soft p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-mute absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search expense description, category, or receipt #..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-ivory border border-line rounded-xl text-xs"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-mute" />
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="min-h-10 px-3 py-2 bg-subtle border border-line hover:border-line-strong focus:bg-surface focus:border-accent focus:outline-none rounded-xl text-xs font-semibold text-ink transition-all cursor-pointer"
          >
            <option value="ALL">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Expense List Table */}
      <div className="bg-white rounded-2xl border border-line-soft shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-ink-soft">
            <Loader2 className="w-6 h-6 animate-spin text-plum mx-auto mb-2" />
            Loading store expense records...
          </div>
        ) : filteredExpenses.length === 0 ? (
          <EmptyState title="No expenses found matching the current criteria." className="py-12" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gold-soft border-b border-line-soft text-gold-dark uppercase text-[10px] tracking-wider font-bold">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Expense Category</th>
                  <th className="py-3 px-3">Description &amp; Purpose</th>
                  <th className="py-3 px-3">Payment Mode</th>
                  <th className="py-3 px-3">Receipt / Ref</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  {isAdmin && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {filteredExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-ivory transition-colors">
                    <td className="py-3 px-4 font-mono text-ink-soft">{formatDate(exp.date)}</td>
                    <td className="py-3 px-3 font-semibold text-ink">
                      <span className="bg-gold-soft text-gold-dark px-2 py-0.5 rounded text-[11px] border border-line">
                        {exp.category}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-ink-soft font-medium">{exp.description}</td>
                    <td className="py-3 px-3 font-mono font-semibold text-ink-soft">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          exp.mode === "CASH"
                            ? "bg-amber-100 text-amber-800"
                            : exp.mode === "UPI"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-purple-100 text-purple-800"
                        }`}
                      >
                        {exp.mode}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-ink-soft text-[11px]">
                      {exp.receiptNo || "—"}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-rose-700">
                      {formatINR(exp.amount)}
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={() => openEditExpense(exp)}
                          className="text-mute hover:text-plum p-2 rounded-md transition-colors cursor-pointer"
                          title="Edit expense"
                          aria-label="Edit expense"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteExpense(exp.id)}
                          className="text-mute hover:text-rose-600 p-1 rounded-md transition-colors cursor-pointer"
                          title="Delete expense"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Expense Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] z-50">
          <div className="bg-surface rounded-2xl shadow-2xl border border-line max-w-md w-full p-5 text-xs animate-in fade-in zoom-in-95 max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-line-soft">
              <div className="flex items-center gap-2 font-bold text-sm text-plum">
                <Plus className="w-4 h-4 text-gold" />
                <span>{editingId ? "Edit Expense" : "Record Store Expense"}</span>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-mute hover:text-ink-soft cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddExpense} className="mt-4 space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                  Expense Date *
                </label>
                <input
                  type="date"
                  required
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                  Expense Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-bold"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                  Description / Purpose *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 50 bridal dust cover bags &amp; hangers"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="e.g. 1500"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full p-2.5 bg-ivory border border-line rounded-xl font-bold font-mono text-rose-700"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                    Payment Mode *
                  </label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as Parameters<typeof setMode>[0])}
                    className="w-full p-2.5 bg-ivory border border-line rounded-xl font-semibold"
                  >
                    <option value="UPI">UPI (PhonePe / GPay)</option>
                    <option value="CASH">Cash in Drawer</option>
                    <option value="BANK_TRANSFER">Bank NEFT/RTGS</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                  Voucher / Receipt # (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. BILL-9821"
                  value={receiptNo}
                  onChange={(e) => setReceiptNo(e.target.value)}
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono"
                />
              </div>

              <div className="pt-3 border-t border-line-soft flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-line rounded-xl font-semibold text-ink-soft cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-plum hover:bg-plum-dark disabled:opacity-50 text-white font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Expense</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
