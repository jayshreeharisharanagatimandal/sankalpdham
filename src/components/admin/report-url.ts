import { periodBounds } from "@/components/admin/filter-bar";

/** Address of one page of report data. */
export const reportUrl = (filters: Record<string, string>, incomePage = 1, expensePage = 1) =>
  `/api/admin/analytics?${new URLSearchParams({
    perPage: "20",
    incomePage: String(incomePage),
    expensePage: String(expensePage),
    ...filters,
  })}`;

/** What the Reports screen shows when it opens: this month, first page. */
export const firstReportUrl = () => reportUrl(periodBounds("this-month"));
