import { periodBounds } from "@/components/admin/filter-bar";

/** Address of one page of report data. */
export const reportUrl = (filters: Record<string, string>, page = 1) =>
  `/api/admin/analytics?${new URLSearchParams({
    perPage: "20",
    page: String(page),
    ...filters,
  })}`;

/** What the Reports screen shows when it opens: this month, first page. */
export const firstReportUrl = () => reportUrl(periodBounds("this-month"));
