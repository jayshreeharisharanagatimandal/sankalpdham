"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { compressImageToMaxBytes } from "@/lib/image-compress";

type Expense = {
  id: string;
  description: string;
  amount: number;
  mode: string;
  proof_path: string | null;
  proof_url: string | null;
  expense_at: string;
  created_at: string;
};

const MODE_LABELS: Record<string, string> = {
  offline: "Offline / Cash",
  online: "Online",
  upi: "UPI",
  cheque: "Cheque",
  bank_transfer: "Bank Transfer",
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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingItem, setViewingItem] = useState<Expense | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  /* form state */
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("offline");
  const [expenseAt, setExpenseAt] = useState(new Date().toISOString().slice(0, 10));
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [existingProofPath, setExistingProofPath] = useState<string | null>(null);
  const [existingProofUrl, setExistingProofUrl] = useState<string | null>(null);
  const [proofName, setProofName] = useState<string | null>(null);
  const [proofSizeKb, setProofSizeKb] = useState<string | null>(null);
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

  function clearProof() {
    if (proofPreviewUrl && proofPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(proofPreviewUrl);
    }
    setProofFile(null);
    setProofPreviewUrl(null);
    setExistingProofPath(null);
    setExistingProofUrl(null);
    setProofName(null);
    setProofSizeKb(null);
    setProofIsPdf(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function resetForm() {
    setEditingId(null);
    setDescription("");
    setAmount("");
    setMode("offline");
    setExpenseAt(new Date().toISOString().slice(0, 10));
    clearProof();
    setShowForm(false);
  }

  function openCreate() {
    resetForm();
    setViewingItem(null);
    setShowForm(true);
  }

  function openEdit(item: Expense) {
    setViewingItem(null);
    clearProof();
    setEditingId(item.id);
    setDescription(item.description);
    setAmount(String(item.amount));
    setMode(item.mode || "offline");
    setExpenseAt(item.expense_at.slice(0, 10));
    setExistingProofPath(item.proof_path);
    setExistingProofUrl(item.proof_url);
    if (item.proof_url) {
      setProofPreviewUrl(item.proof_url);
      setProofName("Current proof");
      setProofIsPdf(isPdfPath(item.proof_path));
    }
    setShowForm(true);
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError("");
    setCompressing(true);
    try {
      const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      const preparedFile = isPdf ? file : await compressImageToMaxBytes(file, 50 * 1024);

      if (proofPreviewUrl && proofPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(proofPreviewUrl);
      }

      setProofFile(preparedFile);
      setProofPreviewUrl(URL.createObjectURL(preparedFile));
      setExistingProofPath(null);
      setExistingProofUrl(null);
      setProofName(preparedFile.name);
      setProofSizeKb(`${(preparedFile.size / 1024).toFixed(1)} KB`);
      setProofIsPdf(isPdf);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process selected file.");
    } finally {
      setCompressing(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);
    try {
      let uploadedPath: string | null = existingProofPath;
      let uploadedUrl: string | null = existingProofUrl;

      if (proofFile) {
        const formData = new FormData();
        formData.append("file", proofFile);

        const uploadRes = await fetch("/api/admin/expenses/upload", {
          method: "POST",
          body: formData,
        });
        const uploadJson = (await uploadRes.json()) as { path?: string; url?: string; error?: string };
        if (!uploadRes.ok || !uploadJson.path || !uploadJson.url) {
          setError(uploadJson.error ?? "Failed to upload proof.");
          return;
        }
        uploadedPath = uploadJson.path;
        uploadedUrl = uploadJson.url;
      }

      const url = editingId ? `/api/admin/expenses/${editingId}` : "/api/admin/expenses";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description,
          amount: parseFloat(amount),
          mode,
          expense_at: expenseAt,
          proof_path: uploadedPath,
          proof_url: uploadedUrl,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to save expense.");
        return;
      }
      const wasEditing = Boolean(editingId);
      resetForm();
      setMessage(wasEditing ? "Expense updated successfully." : "Expense recorded successfully.");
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
      if (viewingItem?.id === id) setViewingItem(null);
      if (editingId === id) resetForm();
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

      {/* View details drawer */}
      {viewingItem && (
        <div className="admin-drawer">
          <div className="admin-drawer-header">
            <div>
              <h2 className="admin-drawer-title">Expense details</h2>
              <p className="admin-drawer-desc">Recorded on {formatDate(viewingItem.created_at)}</p>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              {canWrite && (
                <button className="admin-btn-secondary" onClick={() => openEdit(viewingItem)} type="button">
                  Edit
                </button>
              )}
              <button className="admin-btn-secondary" onClick={() => setViewingItem(null)} type="button">
                Close
              </button>
            </div>
          </div>
          <div className="admin-drawer-body">
            <dl className="admin-dl">
              <div className="admin-dl-row">
                <dt className="admin-dl-dt">Expense</dt>
                <dd className="admin-dl-dd" style={{ fontWeight: 600 }}>{viewingItem.description}</dd>
              </div>
              <div className="admin-dl-row">
                <dt className="admin-dl-dt">Amount</dt>
                <dd className="admin-dl-dd" style={{ fontWeight: 700 }}>{formatCurrency(viewingItem.amount)}</dd>
              </div>
              <div className="admin-dl-row">
                <dt className="admin-dl-dt">Payment mode</dt>
                <dd className="admin-dl-dd">
                  <span className="badge badge-neutral">{MODE_LABELS[viewingItem.mode] ?? viewingItem.mode}</span>
                </dd>
              </div>
              <div className="admin-dl-row">
                <dt className="admin-dl-dt">Date</dt>
                <dd className="admin-dl-dd">{formatDate(viewingItem.expense_at)}</dd>
              </div>
              <div className="admin-dl-row">
                <dt className="admin-dl-dt">Proof</dt>
                <dd className="admin-dl-dd">
                  {viewingItem.proof_url ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {!isPdfPath(viewingItem.proof_path) && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          alt="Expense proof"
                          src={viewingItem.proof_url}
                          style={{
                            maxWidth: 240,
                            maxHeight: 240,
                            objectFit: "contain",
                            borderRadius: "var(--radius-sm)",
                            border: "1px solid var(--border)",
                          }}
                        />
                      )}
                      <a
                        href={viewingItem.proof_url}
                        rel="noreferrer"
                        style={{ color: "var(--accent)", textDecoration: "underline", fontSize: 13 }}
                        target="_blank"
                      >
                        {isPdfPath(viewingItem.proof_path) ? "Open PDF proof" : "Open full image"}
                      </a>
                    </div>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* Add / Edit expense button / form */}
      {canWrite && (
        <>
          {!showForm ? (
            <div>
              <button className="admin-btn-primary" onClick={openCreate} type="button">
                Record expense
              </button>
            </div>
          ) : (
            <div className="admin-drawer">
              <div className="admin-drawer-header">
                <div>
                  <h2 className="admin-drawer-title">{editingId ? "Edit expense" : "Record an expense"}</h2>
                  <p className="admin-drawer-desc">Enter what the expense was for, the amount, payment mode, and attach proof if available.</p>
                </div>
                <button className="admin-btn-secondary" onClick={resetForm} type="button">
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
                      <label>Payment mode</label>
                      <select onChange={(e) => setMode(e.target.value)} value={mode}>
                        {Object.entries(MODE_LABELS).map(([val, label]) => (
                          <option key={val} value={val}>{label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="admin-form-field">
                      <label>Date</label>
                      <input onChange={(e) => setExpenseAt(e.target.value)} type="date" value={expenseAt} />
                    </div>
                    <div className="admin-form-field">
                      <label>
                        Proof image / bill{" "}
                        <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>(optional, images compressed to ≤50 KB)</span>
                      </label>
                      <input
                        ref={fileInputRef}
                        accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                        disabled={compressing || submitting}
                        onChange={handleFileChange}
                        type="file"
                      />
                    </div>
                  </div>

                  {compressing && <p className="admin-muted">Compressing image…</p>}

                  {proofPreviewUrl && (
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
                          src={proofPreviewUrl}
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
                          {proofName ?? "Selected proof"}
                          {proofSizeKb && (
                            <span style={{ fontWeight: 400, color: "var(--text-muted)", marginLeft: 6 }}>
                              ({proofSizeKb})
                            </span>
                          )}
                        </div>
                        <a
                          href={proofPreviewUrl}
                          rel="noreferrer"
                          style={{ fontSize: 12, color: "var(--accent)", textDecoration: "underline" }}
                          target="_blank"
                        >
                          Preview file
                        </a>
                      </div>
                      <button
                        className="admin-btn-secondary"
                        disabled={submitting}
                        onClick={clearProof}
                        style={{ height: 30, fontSize: 12 }}
                        type="button"
                      >
                        Remove
                      </button>
                    </div>
                  )}

                  <div>
                    <button className="admin-btn-primary" disabled={submitting || compressing} type="submit">
                      {submitting ? "Saving…" : compressing ? "Compressing…" : editingId ? "Update expense" : "Save expense"}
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
                  <th>Mode</th>
                  <th>Date</th>
                  <th>Proof</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((item) => (
                  <tr key={item.id}>
                    <td style={{ fontWeight: 600 }}>{item.description}</td>
                    <td style={{ fontWeight: 700 }}>{formatCurrency(item.amount)}</td>
                    <td><span className="badge badge-neutral">{MODE_LABELS[item.mode] ?? item.mode}</span></td>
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
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button
                          className="admin-btn-secondary"
                          onClick={() => setViewingItem(item)}
                          style={{ height: 30, fontSize: 12 }}
                          type="button"
                        >
                          View
                        </button>
                        {canWrite && (
                          <>
                            <button
                              className="admin-btn-secondary"
                              onClick={() => openEdit(item)}
                              style={{ height: 30, fontSize: 12 }}
                              type="button"
                            >
                              Edit
                            </button>
                            <button
                              className="admin-btn-danger"
                              disabled={deletingId === item.id}
                              onClick={() => void handleDelete(item.id)}
                              style={{ height: 30, fontSize: 12 }}
                              type="button"
                            >
                              {deletingId === item.id ? "…" : "Delete"}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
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
