"use client";

import { useEffect, useMemo, useState } from "react";
import { CloseIcon, SearchIcon } from "@/components/admin/icons";
import { ChoiceChips, localISO, useFmt } from "@/components/admin/simple-ui";
import { useI18n } from "@/lib/i18n/client";

export type Period = "all" | "this-month" | "last-month" | "this-year" | "custom";

export function periodBounds(period: Exclude<Period, "custom">): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  if (period === "this-month") return { from: localISO(new Date(y, m, 1)), to: localISO(new Date(y, m + 1, 0)) };
  if (period === "last-month") return { from: localISO(new Date(y, m - 1, 1)), to: localISO(new Date(y, m, 0)) };
  if (period === "this-year") return { from: `${y}-01-01`, to: `${y}-12-31` };
  return { from: "", to: "" };
}

/** Filter state shared by Donations, Expenses and Reports. */
export function useListFilters(defaultPeriod: Period) {
  const [period, setPeriod] = useState<Period>(defaultPeriod);
  const [customFrom, setCustomFrom] = useState(() => {
    const d = new Date();
    return localISO(new Date(d.getFullYear(), d.getMonth(), 1));
  });
  const [customTo, setCustomTo] = useState(() => localISO());
  const [mode, setMode] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  // Search after the person stops typing for a moment.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { from, to } = period === "custom" ? { from: customFrom, to: customTo } : periodBounds(period);

  /** Only non-default filters, so the plain list shares its cache with Home. */
  const params = useMemo(() => {
    const p: Record<string, string> = {};
    if (from) p.from = from;
    if (to) p.to = to;
    if (mode !== "all") p.mode = mode;
    if (search) p.q = search;
    return p;
  }, [from, to, mode, search]);

  const extraCount = (mode !== "all" ? 1 : 0);
  const active = period !== defaultPeriod || mode !== "all" || Boolean(search);

  function clear() {
    setPeriod(defaultPeriod);
    setMode("all");
    setSearchInput("");
    setSearch("");
  }

  return {
    period, setPeriod, customFrom, setCustomFrom, customTo, setCustomTo,
    mode, setMode, searchInput, setSearchInput, search,
    from, to, params, extraCount, active, clear,
  };
}

export type ListFilters = ReturnType<typeof useListFilters>;

/** Sleek filter bar: search + filter button, one swipeable row of periods, details on demand. */
export function FilterBar({
  filters: f,
  placeholder,
  periods = ["all", "this-month", "last-month", "this-year", "custom"],
}: {
  filters: ListFilters;
  placeholder: string;
  periods?: Period[];
}) {
  const { t } = useI18n();
  const fmt = useFmt();
  const [open, setOpen] = useState(false);
  const label: Record<Period, string> = {
    all: t("allTime"),
    "this-month": t("thisMonth"),
    "last-month": t("lastMonth"),
    "this-year": t("thisYear"),
    custom: t("chooseDates"),
  };

  return (
    <div className="s-filterbar">
      <div className="s-filter-top">
        <label className="s-search">
          <SearchIcon size={20} />
          <input
            aria-label={placeholder}
            enterKeyHint="search"
            onChange={(e) => f.setSearchInput(e.target.value)}
            placeholder={placeholder}
            type="search"
            value={f.searchInput}
          />
          {f.searchInput && (
            <button aria-label={t("clearFilters")} className="s-search-clear" onClick={() => f.setSearchInput("")} type="button">
              <CloseIcon size={16} />
            </button>
          )}
        </label>
        <button
          aria-expanded={open}
          aria-label={t("filters")}
          className={`s-filter-btn${open ? " open" : ""}${f.extraCount ? " on" : ""}`}
          onClick={() => setOpen((v) => !v)}
          title={t("filters")}
          type="button"
        >
          <svg aria-hidden="true" fill="none" height="20" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" viewBox="0 0 24 24" width="20">
            <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2.2" />
            <circle cx="10" cy="17" r="2.2" />
          </svg>
          {f.extraCount > 0 && <span className="s-filter-count">{f.extraCount}</span>}
        </button>
      </div>

      <div aria-label={t("chooseDates")} className="s-period-row" role="radiogroup">
        {periods.map((p) => (
          <button
            aria-checked={f.period === p}
            className={`s-period${f.period === p ? " active" : ""}`}
            key={p}
            onClick={() => f.setPeriod(p)}
            role="radio"
            type="button"
          >
            {label[p]}
          </button>
        ))}
      </div>

      {f.period === "custom" && (
        <div className="s-two-col s-filter-dates">
          <label className="s-field">
            <span className="s-label">{t("from")}</span>
            <input className="s-input" max={f.customTo || undefined} onChange={(e) => f.setCustomFrom(e.target.value)} type="date" value={f.customFrom} />
          </label>
          <label className="s-field">
            <span className="s-label">{t("to")}</span>
            <input className="s-input" min={f.customFrom || undefined} onChange={(e) => f.setCustomTo(e.target.value)} type="date" value={f.customTo} />
          </label>
        </div>
      )}

      {open && (
        <div className="s-filter-panel">
          <span className="s-label">{t("paidBy")}</span>
          <ChoiceChips
            name={t("paidBy")}
            onChange={f.setMode}
            options={[{ value: "all", label: t("allModes") }, ...fmt.modeOptions]}
            value={f.mode}
          />
        </div>
      )}

      {f.active && (
        <button className="s-link-btn s-filter-clear" onClick={f.clear} type="button">
          <CloseIcon size={16} /> {t("clearFilters")}
        </button>
      )}
    </div>
  );
}
