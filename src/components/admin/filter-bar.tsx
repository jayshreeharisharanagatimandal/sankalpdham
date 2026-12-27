"use client";

import { useEffect, useMemo, useState } from "react";
import { GujaratiInput } from "@/components/admin/gujarati-input";
import { CloseIcon, FilterIcon, SearchIcon } from "@/components/admin/icons";
import { ChoiceChips, localISO, useFmt } from "@/components/admin/simple-ui";
import { FolderFilter } from "@/components/admin/folder-select";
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
  /** A folder id, NO_FOLDER, or "" for all. */
  const [folder, setFolder] = useState("");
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
    if (folder) p.folder = folder;
    if (search) p.q = search;
    return p;
  }, [from, to, mode, folder, search]);

  const active = period !== defaultPeriod || mode !== "all" || Boolean(folder || search);

  function clear() {
    setPeriod(defaultPeriod);
    setMode("all");
    setFolder("");
    setSearchInput("");
    setSearch("");
  }

  return {
    period, setPeriod, customFrom, setCustomFrom, customTo, setCustomTo,
    mode, setMode, folder, setFolder, searchInput, setSearchInput,
    from, to, params, active, clear,
  };
}

type ListFilters = ReturnType<typeof useListFilters>;

const PERIODS: Period[] = ["all", "this-month", "last-month", "this-year", "custom"];

/** Sleek filter bar: search + filter button, one swipeable row of periods, details on demand. */
export function FilterBar({
  filters: f,
  placeholder,
}: {
  filters: ListFilters;
  placeholder: string;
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
          <GujaratiInput
            aria-label={placeholder}
            enterKeyHint="search"
            onChange={f.setSearchInput}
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
          className={`s-filter-btn${open ? " open" : ""}${f.mode !== "all" ? " on" : ""}`}
          onClick={() => setOpen((v) => !v)}
          title={t("filters")}
          type="button"
        >
          <FilterIcon size={20} />
          {f.mode !== "all" && <span className="s-filter-count">1</span>}
        </button>
      </div>

      <div aria-label={t("chooseDates")} className="s-period-row" role="radiogroup">
        {PERIODS.map((p) => (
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

      <FolderFilter onChange={f.setFolder} value={f.folder} />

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
