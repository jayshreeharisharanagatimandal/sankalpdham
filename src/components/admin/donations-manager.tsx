"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type Donation = {
  id: string;
  donor_name: string;
  amount: number;
  mode: string;
  receipt_no: string | null;
  notes: string | null;
  donated_at: string;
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

export function DonationsManager({ canWrite }: { canWrite: boolean }) {
  const [donations, setDonations] = useState<Donation[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingItem, setViewingItem] = useState<Donation | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  /* form state */
  const [donorName, setDonorName] = useState("");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("offline");
  const [receiptNo, setReceiptNo] = useState("");
  const [notes, setNotes] = useState("");
  const [donatedAt, setDonatedAt] = useState(new Date().toISOString().slice(0, 10));

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/admin/donations");
      const json = (await res.json()) as { donations?: Donation[]; total?: number; error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to load donations.");
        return;
      }
      setDonations(json.donations ?? []);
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
        const res = await fetch("/api/admin/donations");
        const json = (await res.json()) as { donations?: Donation[]; total?: number; error?: string };
        if (!active) return;
        if (!res.ok) {
          setError(json.error ?? "Failed to load donations.");
          return;
        }
        setDonations(json.donations ?? []);
        setTotal(json.total ?? 0);
      } catch {
        if (active) setError("Network error.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => { active = false; };
  }, []);

  function resetForm() {
    setEditingId(null);
    setDonorName("");
    setAmount("");
    setMode("offline");
    setReceiptNo("");
    setNotes("");
    setDonatedAt(new Date().toISOString().slice(0, 10));
    setShowForm(false);
  }

  function openCreate() {
    resetForm();
    setViewingItem(null);
    setShowForm(true);
  }

  function openEdit(d: Donation) {
    setViewingItem(null);
    setEditingId(d.id);
    setDonorName(d.donor_name);
    setAmount(String(d.amount));
    setMode(d.mode || "offline");
    setReceiptNo(d.receipt_no ?? "");
    setNotes(d.notes ?? "");
    setDonatedAt(d.donated_at.slice(0, 10));
    setShowForm(true);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);
    try {
      const url = editingId ? `/api/admin/donations/${editingId}` : "/api/admin/donations";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          donor_name: donorName,
          amount: parseFloat(amount),
          mode,
          receipt_no: receiptNo || null,
          notes: notes || null,
          donated_at: donatedAt,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to save donation.");
        return;
      }
      const wasEditing = Boolean(editingId);
      resetForm();
      setMessage(wasEditing ? "Donation updated successfully." : "Donation recorded successfully.");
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
      const res = await fetch(`/api/admin/donations/${id}`, { method: "DELETE" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to delete.");
        return;
      }
      if (viewingItem?.id === id) setViewingItem(null);
      if (editingId === id) resetForm();
      setMessage("Donation deleted.");
      await load();
    } catch {
      setError("Network error.");
    } finally {
      setDeletingId(null);
    }
  }

  const grandTotal = donations.reduce((s, d) => s + d.amount, 0);

  return (
    <div className="admin-stack">
      {/* Stats */}
      <div className="admin-stats-grid">
        <div className="admin-stat-card">
          <span className="admin-stat-label">Total Donations</span>
          <span className="admin-stat-value">{loading ? "—" : total}</span>
          <span className="admin-stat-sub">Records on this page</span>
        </div>
        <div className="admin-stat-card">
          <span className="admin-stat-label">Total Amount</span>
          <span className="admin-stat-value" style={{ fontSize: 20 }}>{loading ? "—" : formatCurrency(grandTotal)}</span>
          <span className="admin-stat-sub">Sum of listed donations</span>
        </div>
      </div>

      {error && <p className="admin-banner admin-banner-error">{error}</p>}
      {message && <p className="admin-banner admin-banner-ok">{message}</p>}

      {/* View details drawer */}
      {viewingItem && (
        <div className="admin-drawer">
          <div className="admin-drawer-header">
            <div>
              <h2 className="admin-drawer-title">Donation details</h2>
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
                <dt className="admin-dl-dt">Donor name</dt>
                <dd className="admin-dl-dd" style={{ fontWeight: 600 }}>{viewingItem.donor_name}</dd>
              </div>
              <div className="admin-dl-row">
                <dt className="admin-dl-dt">Amount</dt>
                <dd className="admin-dl-dd" style={{ fontWeight: 700 }}>{formatCurrency(viewingItem.amount)}</dd>
              </div>
              <div className="admin-dl-row">
                <dt className="admin-dl-dt">Mode</dt>
                <dd className="admin-dl-dd">
                  <span className="badge badge-neutral">{MODE_LABELS[viewingItem.mode] ?? viewingItem.mode}</span>
                </dd>
              </div>
              <div className="admin-dl-row">
                <dt className="admin-dl-dt">Date</dt>
                <dd className="admin-dl-dd">{formatDate(viewingItem.donated_at)}</dd>
              </div>
              <div className="admin-dl-row">
                <dt className="admin-dl-dt">Receipt number</dt>
                <dd className="admin-dl-dd">{viewingItem.receipt_no ?? "—"}</dd>
              </div>
              <div className="admin-dl-row">
                <dt className="admin-dl-dt">Notes</dt>
                <dd className="admin-dl-dd">{viewingItem.notes ?? "—"}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* Add / Edit donation button / form */}
      {canWrite && (
        <>
          {!showForm ? (
            <div>
              <button className="admin-btn-primary" onClick={openCreate} type="button">
                Record donation
              </button>
            </div>
          ) : (
            <div className="admin-drawer">
              <div className="admin-drawer-header">
                <div>
                  <h2 className="admin-drawer-title">{editingId ? "Edit donation" : "Record a donation"}</h2>
                  <p className="admin-drawer-desc">Fill in the donor details. Receipt number is optional.</p>
                </div>
                <button className="admin-btn-secondary" onClick={resetForm} type="button">
                  Cancel
                </button>
              </div>
              <div className="admin-drawer-body">
                <form onSubmit={handleSubmit} className="admin-stack">
                  <div className="admin-form-grid">
                    <div className="admin-form-field">
                      <label>Donor name <span style={{ color: "var(--danger)" }}>*</span></label>
                      <input
                        onChange={(e) => setDonorName(e.target.value)}
                        placeholder="e.g. Ramesh Sharma"
                        required type="text" value={donorName}
                      />
                    </div>
                    <div className="admin-form-field">
                      <label>Amount (₹) <span style={{ color: "var(--danger)" }}>*</span></label>
                      <input
                        min="0.01" onChange={(e) => setAmount(e.target.value)}
                        placeholder="e.g. 1100" required step="0.01" type="number" value={amount}
                      />
                    </div>
                    <div className="admin-form-field">
                      <label>Donation mode</label>
                      <select onChange={(e) => setMode(e.target.value)} value={mode}>
                        {Object.entries(MODE_LABELS).map(([val, label]) => (
                          <option key={val} value={val}>{label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="admin-form-field">
                      <label>Date</label>
                      <input onChange={(e) => setDonatedAt(e.target.value)} type="date" value={donatedAt} />
                    </div>
                    <div className="admin-form-field">
                      <label>Receipt number <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>(optional)</span></label>
                      <input
                        onChange={(e) => setReceiptNo(e.target.value)}
                        placeholder="e.g. RCP-2024-001"
                        type="text" value={receiptNo}
                      />
                    </div>
                    <div className="admin-form-field">
                      <label>Notes <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>(optional)</span></label>
                      <input
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Any additional note"
                        type="text" value={notes}
                      />
                    </div>
                  </div>
                  <div>
                    <button className="admin-btn-primary" disabled={submitting} type="submit">
                      {submitting ? "Saving…" : editingId ? "Update donation" : "Save donation"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      {/* Donations list */}
      <div className="admin-card" style={{ padding: 0 }}>
        <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 className="admin-card-title">Donation records</h2>
          <span className="admin-muted">{total} total</span>
        </div>
        {loading ? (
          <p className="admin-muted" style={{ padding: 20 }}>Loading donations…</p>
        ) : donations.length === 0 ? (
          <p className="admin-muted" style={{ padding: 20 }}>No donations recorded yet.</p>
        ) : (
          <div className="admin-table-wrap" style={{ border: "none", borderRadius: 0 }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Donor</th>
                  <th>Amount</th>
                  <th>Mode</th>
                  <th>Date</th>
                  <th>Receipt No.</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {donations.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <div>
                        <div style={{ fontWeight: 600 }}>{d.donor_name}</div>
                        {d.notes && <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{d.notes}</div>}
                      </div>
                    </td>
                    <td style={{ fontWeight: 700 }}>{formatCurrency(d.amount)}</td>
                    <td><span className="badge badge-neutral">{MODE_LABELS[d.mode] ?? d.mode}</span></td>
                    <td style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>{formatDate(d.donated_at)}</td>
                    <td style={{ color: "var(--text-muted)" }}>{d.receipt_no ?? "—"}</td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button
                          className="admin-btn-secondary"
                          onClick={() => setViewingItem(d)}
                          style={{ height: 30, fontSize: 12 }}
                          type="button"
                        >
                          View
                        </button>
                        {canWrite && (
                          <>
                            <button
                              className="admin-btn-secondary"
                              onClick={() => openEdit(d)}
                              style={{ height: 30, fontSize: 12 }}
                              type="button"
                            >
                              Edit
                            </button>
                            <button
                              className="admin-btn-danger"
                              disabled={deletingId === d.id}
                              onClick={() => void handleDelete(d.id)}
                              style={{ height: 30, fontSize: 12 }}
                              type="button"
                            >
                              {deletingId === d.id ? "…" : "Delete"}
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
