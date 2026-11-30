"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";

type Expense = {
  id: string;
  description: string;
  amount: number;
  proof_path: string | null;
  proof_url: string | null;
  expense_at: string;
  created_at: string;
};

function formatCurrency(n: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n);
}

function formatDate(d: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(d));
}

function isPdfPath(path: string | null): boolean {
  return Boolean(path && path.toLowerCase().endsWith(".pdf"));
}

export function ExpensesManager({ canWrite }: { canWrite: boolean }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  /* form state */
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseAt, setExpenseAt] = useState(new Date().toISOString().slice(0, 10));
  const [proofPath, setProofPath] = useState<string | null>(null);
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofName, setProofName] = useState<string | null>(null);
  const [proofIsPdf, setProofIsPdf] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/admin/expenses");
      const json = (await res.json()) as { expenses?: Expense[]; total?: number; error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to load expenses.");
        return;
      }
      setExpenses(json.expenses ?? []);
      setTotal(json.total ?? 0);
    } catch {
      setError("Network error.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await fetch("/api/admin/expenses");
        const json = (await res.json()) as { expenses?: Expense[]; total?: number; error?: string };
        if (!active) return;
        if (!res.ok) {
          setError(json.error ?? "Failed to load expenses.");
          return;
        }
        setExpenses(json.expenses ?? []);
        setTotal(json.total ?? 0);
      } catch {
        if (active) setError("Network error.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError("");
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/admin/expenses/upload", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as { path?: string; url?: string; error?: string };
      if (!res.ok || !json.path || !json.url) {
        setError(json.error ?? "Failed to upload proof.");
        return;
      }
      setProofPath(json.path);
      setProofUrl(json.url);
      setProofName(file.name);
      setProofIsPdf(file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));
    } catch {
      setError("Network error while uploading proof.");
    } finally {
      setUploading(false);
    }
  }

  function clearProof() {
    setProofPath(null);
    setProofUrl(null);
    setProofName(null);
    setProofIsPdf(false);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description,
          amount: parseFloat(amount),
          expense_at: expenseAt,
          proof_path: proofPath,
          proof_url: proofUrl,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to record expense.");
        return;
      }
      setDescription("");
      setAmount("");
      setExpenseAt(new Date().toISOString().slice(0, 10));
      clearProof();
      setShowForm(false);
      setMessage("Expense recorded successfully.");
      await load();
    } catch {
      setError("Network error.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    setError("");
    setMessage("");
    setDeletingId(id);
    try {
      const res = await fetch(`/api/admin/expenses/${id}`, { method: "DELETE" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to delete.");
        return;
      }
      setMessage("Expense deleted.");
      await load();
    } catch {
      setError("Network error.");
    } finally {
      setDeletingId(null);
    }
  }

  const grandTotal = expenses.reduce((s, item) => s + item.amount, 0);

  return (
    <div className="admin-stack">
      {/* Stats */}
      <div className="admin-stats-grid">
        <div className="admin-stat-card">
          <span className="admin-stat-label">Total Expenses</span>
          <span className="admin-stat-value">{loading ? "—" : total}</span>
          <span className="admin-stat-sub">Records on this page</span>
        </div>
        <div className="admin-stat-card">
          <span className="admin-stat-label">Total Amount</span>
          <span className="admin-stat-value" style={{ fontSize: 20 }}>
            {loading ? "—" : formatCurrency(grandTotal)}
          </span>
          <span className="admin-stat-sub">Sum of listed expenses</span>
        </div>
      </div>

      {error && <p className="admin-banner admin-banner-error">{error}</p>}
      {message && <p className="admin-banner admin-banner-ok">{message}</p>}

      {/* Add expense button / form */}
      {canWrite && (
        <>
          {!showForm ? (
            <div>
              <button className="admin-btn-primary" onClick={() => setShowForm(true)} type="button">
                Record expense
              </button>
            </div>
          ) : (
            <div className="admin-drawer">
              <div className="admin-drawer-header">
                <div>
                  <h2 className="admin-drawer-title">Record an expense</h2>
                  <p className="admin-drawer-desc">Enter what the expense was for, the amount, and attach proof if available.</p>
                </div>
                <button className="admin-btn-secondary" onClick={() => setShowForm(false)} type="button">
                  Cancel
                </button>
              </div>
              <div className="admin-drawer-body">
                <form onSubmit={handleSubmit} className="admin-stack">
                  <div className="admin-form-grid">
                    <div className="admin-form-field">
                      <label>
                        Expense done / description <span style={{ color: "var(--danger)" }}>*</span>
                      </label>
                      <input
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="e.g. Prasad groceries & flowers"
                        required
                        type="text"
                        value={description}
                      />
                    </div>
                    <div className="admin-form-field">
                      <label>
                        Amount (₹) <span style={{ color: "var(--danger)" }}>*</span>
                      </label>
                      <input
                        min="0.01"
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="e.g. 850"
                        required
                        step="0.01"
                        type="number"
                        value={amount}
                      />
                    </div>
                    <div className="admin-form-field">
                      <label>Date</label>
                      <input onChange={(e) => setExpenseAt(e.target.value)} type="date" value={expenseAt} />
                    </div>
                    <div className="admin-form-field">
                      <label>
                        Proof image / bill{" "}
                        <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>(optional, max 10 MB)</span>
                      </label>
                      <input
                        accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                        disabled={uploading}
                        onChange={handleFileChange}
                        type="file"
                      />
                    </div>
                  </div>

                  {uploading && <p className="admin-muted">Uploading proof…</p>}

                  {proofUrl && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: 12,
                        border: "1px solid var(--border)",
                        borderRadius: "var(--radius)",
                        background: "var(--bg-subtle)",
                      }}
                    >
                      {!proofIsPdf ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          alt={proofName ?? "Expense proof"}
                          src={proofUrl}
                          style={{
                            width: 48,
                            height: 48,
                            objectFit: "cover",
                            borderRadius: "var(--radius-sm)",
                            border: "1px solid var(--border)",
                          }}
                        />
                      ) : (
                        <span className="badge badge-neutral">PDF</span>
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {proofName ?? "Uploaded proof"}
                        </div>
                        <a
                          href={proofUrl}
                          rel="noreferrer"
                          style={{ fontSize: 12, color: "var(--accent)", textDecoration: "underline" }}
                          target="_blank"
                        >
                          Preview file
                        </a>
                      </div>
                      <button
                        className="admin-btn-secondary"
                        onClick={clearProof}
                        style={{ height: 30, fontSize: 12 }}
                        type="button"
                      >
                        Remove
                      </button>
                    </div>
                  )}

                  <div>
                    <button className="admin-btn-primary" disabled={submitting || uploading} type="submit">
                      {submitting ? "Saving…" : uploading ? "Waiting for upload…" : "Save expense"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      {/* Expenses list */}
      <div className="admin-card" style={{ padding: 0 }}>
        <div
          style={{
            padding: "14px 20px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <h2 className="admin-card-title">Expense records</h2>
          <span className="admin-muted">{total} total</span>
        </div>
        {loading ? (
          <p className="admin-muted" style={{ padding: 20 }}>Loading expenses…</p>
        ) : expenses.length === 0 ? (
          <p className="admin-muted" style={{ padding: 20 }}>No expenses recorded yet.</p>
        ) : (
          <div className="admin-table-wrap" style={{ border: "none", borderRadius: 0 }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Expense</th>
                  <th>Amount</th>
                  <th>Date</th>
                  <th>Proof</th>
                  {canWrite && <th></th>}
                </tr>
              </thead>
              <tbody>
                {expenses.map((item) => (
                  <tr key={item.id}>
                    <td style={{ fontWeight: 600 }}>{item.description}</td>
                    <td style={{ fontWeight: 700 }}>{formatCurrency(item.amount)}</td>
                    <td style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>{formatDate(item.expense_at)}</td>
                    <td>
                      {item.proof_url ? (
                        <a
                          href={item.proof_url}
                          rel="noreferrer"
                          style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "var(--accent)", fontSize: 13, fontWeight: 500 }}
                          target="_blank"
                        >
                          {!isPdfPath(item.proof_path) && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              alt="Proof"
                              src={item.proof_url}
                              style={{
                                width: 32,
                                height: 32,
                                objectFit: "cover",
                                borderRadius: "var(--radius-sm)",
                                border: "1px solid var(--border)",
                              }}
                            />
                          )}
                          <span>{isPdfPath(item.proof_path) ? "View PDF" : "View proof"}</span>
                        </a>
                      ) : (
                        <span style={{ color: "var(--text-muted)" }}>—</span>
                      )}
                    </td>
                    {canWrite && (
                      <td>
                        <button
                          className="admin-btn-danger"
                          disabled={deletingId === item.id}
                          onClick={() => void handleDelete(item.id)}
                          style={{ height: 30, fontSize: 12 }}
                          type="button"
                        >
                          {deletingId === item.id ? "…" : "Delete"}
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
    </div>
  );
}
