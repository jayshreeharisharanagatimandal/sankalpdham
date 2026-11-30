"use client";

import { useEffect, useState } from "react";

type DonationRow = {
  id: string;
  donor_name: string;
  amount: number;
  mode: string;
  receipt_no: string | null;
  notes: string | null;
  donated_at: string;
};

type ExpenseRow = {
  id: string;
  description: string;
  amount: number;
  mode: string;
  proof_path: string | null;
  proof_url: string | null;
  expense_at: string;
};

type AnalyticsResponse = {
  summary: {
    totalIncome: number;
    totalExpense: number;
    netBalance: number;
    incomeCount: number;
    expenseCount: number;
    incomeByMode: Record<string, number>;
    expenseByMode: Record<string, number>;
  };
  income: {
    items: DonationRow[];
    total: number;
    page: number;
    perPage: number;
    totalPages: number;
  };
  expenses: {
    items: ExpenseRow[];
    total: number;
    page: number;
    perPage: number;
    totalPages: number;
  };
  error?: string;
};

const MODE_LABELS: Record<string, string> = {
  offline: "Offline",
  online: "Online",
  upi: "UPI",
  cheque: "Cheque",
  bank_transfer: "Bank",
};

function formatCurrency(n: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n);
}

function formatShortDate(d: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
  }).format(new Date(d));
}

function currentMonthValue() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function monthToBounds(ym: string) {
  const [yStr, mStr] = ym.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return { from: "", to: "" };
  const lastDay = new Date(y, m, 0).getDate();
  return {
    from: `${yStr}-${mStr}-01`,
    to: `${yStr}-${mStr}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function AnalyticsBoard() {
  const initialMonth = currentMonthValue();
  const initialBounds = monthToBounds(initialMonth);

  const [filterType, setFilterType] = useState<"month" | "custom" | "all">("month");
  const [selectedMonth, setSelectedMonth] = useState(initialMonth);
  const [from, setFrom] = useState(initialBounds.from);
  const [to, setTo] = useState(initialBounds.to);
  const [mode, setMode] = useState("all");
  const [search, setSearch] = useState("");
  const [perPage, setPerPage] = useState(15);
  const [page, setPage] = useState(1);

  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (mode !== "all") params.set("mode", mode);
    if (search.trim()) params.set("q", search.trim());
    params.set("incomePage", String(page));
    params.set("expensePage", String(page));
    params.set("perPage", String(perPage));

    async function fetchAnalytics() {
      try {
        const res = await fetch(`/api/admin/analytics?${params.toString()}`);
        const json = (await res.json()) as AnalyticsResponse;
        if (!active) return;
        if (!res.ok) {
          setError(json.error ?? "Failed to load analytics.");
          return;
        }
        setError("");
        setData(json);
      } catch {
        if (active) setError("Network error.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void fetchAnalytics();
    return () => {
      active = false;
    };
  }, [from, to, mode, search, page, perPage]);

  function handleMonthChange(ym: string) {
    setFilterType("month");
    setSelectedMonth(ym);
    const bounds = monthToBounds(ym);
    setFrom(bounds.from);
    setTo(bounds.to);
    setPage(1);
  }

  function switchToAllTime() {
    setFilterType("all");
    setFrom("");
    setTo("");
    setPage(1);
  }

  function resetFilters() {
    const m = currentMonthValue();
    handleMonthChange(m);
    setMode("all");
    setSearch("");
    setPerPage(15);
  }

  const summary = data?.summary;
  const incomeItems = data?.income.items ?? [];
  const expenseItems = data?.expenses.items ?? [];
  const rowCount = Math.max(incomeItems.length, expenseItems.length);
  const totalPages = Math.max(
    1,
    data?.income.totalPages ?? 1,
    data?.expenses.totalPages ?? 1,
  );

  const pageIncomeSubtotal = incomeItems.reduce((s, r) => s + Number(r.amount || 0), 0);
  const pageExpenseSubtotal = expenseItems.reduce((s, r) => s + Number(r.amount || 0), 0);

  return (
    <div className="admin-stack">
      {/* Compact filter bar — defaults to Monthly */}
      <div className="admin-card" style={{ padding: "16px 18px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 12,
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <button
              className={filterType === "month" ? "admin-btn-primary" : "admin-btn-secondary"}
              onClick={() => handleMonthChange(selectedMonth || currentMonthValue())}
              style={{ height: 32, fontSize: 12, padding: "0 12px" }}
              type="button"
            >
              Monthly
            </button>
            <button
              className={filterType === "custom" ? "admin-btn-primary" : "admin-btn-secondary"}
              onClick={() => setFilterType("custom")}
              style={{ height: 32, fontSize: 12, padding: "0 12px" }}
              type="button"
            >
              Custom Range
            </button>
            <button
              className={filterType === "all" ? "admin-btn-primary" : "admin-btn-secondary"}
              onClick={switchToAllTime}
              style={{ height: 32, fontSize: 12, padding: "0 12px" }}
              type="button"
            >
              All Time
            </button>
          </div>
          <button
            className="admin-btn-secondary"
            onClick={resetFilters}
            style={{ height: 32, fontSize: 12 }}
            type="button"
          >
            Reset
          </button>
        </div>

        <div className="admin-form-grid">
          {filterType === "month" && (
            <div className="admin-form-field">
              <label>Month</label>
              <input
                onChange={(e) => handleMonthChange(e.target.value)}
                type="month"
                value={selectedMonth}
              />
            </div>
          )}

          {filterType === "custom" && (
            <>
              <div className="admin-form-field">
                <label>From date</label>
                <input
                  onChange={(e) => {
                    setFrom(e.target.value);
                    setPage(1);
                  }}
                  type="date"
                  value={from}
                />
              </div>
              <div className="admin-form-field">
                <label>To date</label>
                <input
                  onChange={(e) => {
                    setTo(e.target.value);
                    setPage(1);
                  }}
                  type="date"
                  value={to}
                />
              </div>
            </>
          )}

          <div className="admin-form-field">
            <label>Payment mode</label>
            <select
              onChange={(e) => {
                setMode(e.target.value);
                setPage(1);
              }}
              value={mode}
            >
              <option value="all">All Modes</option>
              <option value="offline">Offline / Cash</option>
              <option value="online">Online</option>
              <option value="upi">UPI</option>
              <option value="cheque">Cheque</option>
              <option value="bank_transfer">Bank Transfer</option>
            </select>
          </div>

          <div className="admin-form-field">
            <label>Search</label>
            <input
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Donor, receipt, or expense…"
              type="text"
              value={search}
            />
          </div>

          <div className="admin-form-field">
            <label>Rows per page</label>
            <select
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setPage(1);
              }}
              value={perPage}
            >
              <option value={10}>10 rows</option>
              <option value={15}>15 rows</option>
              <option value={25}>25 rows</option>
              <option value={50}>50 rows</option>
            </select>
          </div>
        </div>
      </div>

      {error && <p className="admin-banner admin-banner-error">{error}</p>}

      {/* Accounting Book / Ledger Table (Left = Income, Right = Expense) */}
      <div className="admin-card" style={{ padding: 0 }}>
        <div
          style={{
            padding: "14px 18px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <div>
            <h2 className="admin-card-title">Income & Expense Ledger</h2>
            <span className="admin-muted">
              {from && to ? `${from} to ${to}` : from ? `From ${from}` : to ? `Up to ${to}` : "All dates"} ·{" "}
              {summary?.incomeCount ?? 0} income, {summary?.expenseCount ?? 0} expense entries
            </span>
          </div>
          {summary && (
            <span
              className={`badge ${summary.netBalance >= 0 ? "badge-green" : "badge-red"}`}
              style={{ fontSize: 13, padding: "4px 10px" }}
            >
              Net Balance: {formatCurrency(summary.netBalance)}
            </span>
          )}
        </div>

        <div className="admin-table-wrap" style={{ border: "none", borderRadius: 0 }}>
          <table className="ledger-table">
            <thead>
              <tr>
                <th className="ledger-side-head-income ledger-divider" colSpan={3}>
                  Income (Donations)
                </th>
                <th className="ledger-side-head-expense" colSpan={3}>
                  Expense (Payments)
                </th>
              </tr>
              <tr>
                <th style={{ width: 78 }}>Date</th>
                <th>Particulars</th>
                <th className="ledger-divider" style={{ textAlign: "right", width: 110 }}>
                  Amount
                </th>
                <th style={{ width: 78 }}>Date</th>
                <th>Particulars</th>
                <th style={{ textAlign: "right", width: 110 }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td className="admin-muted" colSpan={6} style={{ textAlign: "center", padding: 24 }}>
                    Loading ledger…
                  </td>
                </tr>
              ) : rowCount === 0 ? (
                <tr>
                  <td className="admin-muted" colSpan={6} style={{ textAlign: "center", padding: 24 }}>
                    No income or expense records found for this period.
                  </td>
                </tr>
              ) : (
                Array.from({ length: rowCount }).map((_, idx) => {
                  const inc = incomeItems[idx];
                  const exp = expenseItems[idx];
                  return (
                    <tr key={idx}>
                      {/* LEFT: INCOME */}
                      <td style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                        {inc ? formatShortDate(inc.donated_at) : ""}
                      </td>
                      <td>
                        {inc ? (
                          <div>
                            <div style={{ fontWeight: 600 }}>{inc.donor_name}</div>
                            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                              {MODE_LABELS[inc.mode] ?? inc.mode}
                              {inc.receipt_no ? ` · #${inc.receipt_no}` : ""}
                            </div>
                          </div>
                        ) : null}
                      </td>
                      <td
                        className="ledger-amt ledger-divider"
                        style={{ color: inc ? "var(--success)" : undefined }}
                      >
                        {inc ? formatCurrency(inc.amount) : ""}
                      </td>

                      {/* RIGHT: EXPENSE */}
                      <td style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                        {exp ? formatShortDate(exp.expense_at) : ""}
                      </td>
                      <td>
                        {exp ? (
                          <div>
                            <div style={{ fontWeight: 600 }}>{exp.description}</div>
                            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                              {MODE_LABELS[exp.mode] ?? exp.mode}
                              {exp.proof_url ? (
                                <>
                                  {" · "}
                                  <a
                                    href={exp.proof_url}
                                    rel="noreferrer"
                                    style={{ color: "var(--accent)", textDecoration: "underline" }}
                                    target="_blank"
                                  >
                                    Proof
                                  </a>
                                </>
                              ) : null}
                            </div>
                          </div>
                        ) : null}
                      </td>
                      <td
                        className="ledger-amt"
                        style={{ color: exp ? "var(--danger)" : undefined }}
                      >
                        {exp ? formatCurrency(exp.amount) : ""}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              {totalPages > 1 && (
                <tr>
                  <td colSpan={2} style={{ color: "var(--text-muted)", fontSize: 12 }}>
                    Page Subtotal
                  </td>
                  <td className="ledger-amt ledger-divider" style={{ color: "var(--success)", fontSize: 12 }}>
                    {formatCurrency(pageIncomeSubtotal)}
                  </td>
                  <td colSpan={2} style={{ color: "var(--text-muted)", fontSize: 12 }}>
                    Page Subtotal
                  </td>
                  <td className="ledger-amt" style={{ color: "var(--danger)", fontSize: 12 }}>
                    {formatCurrency(pageExpenseSubtotal)}
                  </td>
                </tr>
              )}
              <tr className="ledger-total-row">
                <td colSpan={2}>Total Income ({summary?.incomeCount ?? 0})</td>
                <td className="ledger-amt ledger-divider" style={{ color: "var(--success)" }}>
                  {formatCurrency(summary?.totalIncome ?? 0)}
                </td>
                <td colSpan={2}>Total Expense ({summary?.expenseCount ?? 0})</td>
                <td className="ledger-amt" style={{ color: "var(--danger)" }}>
                  {formatCurrency(summary?.totalExpense ?? 0)}
                </td>
              </tr>
              <tr className="ledger-balance-row">
                <td colSpan={4}>Closing / Net Balance (Income − Expense)</td>
                <td
                  className="ledger-amt"
                  colSpan={2}
                  style={{
                    fontSize: 14,
                    color: (summary?.netBalance ?? 0) >= 0 ? "var(--success)" : "var(--danger)",
                  }}
                >
                  {formatCurrency(summary?.netBalance ?? 0)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Pagination */}
        <div className="admin-pagination">
          <span>
            Page {page} of {totalPages}
          </span>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              className="admin-btn-secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              style={{ height: 30, fontSize: 12 }}
              type="button"
            >
              Previous
            </button>
            <button
              className="admin-btn-secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              style={{ height: 30, fontSize: 12 }}
              type="button"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
