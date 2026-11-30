import { ListSkeleton, Skeleton } from "@/components/admin/simple-ui";

// Shown inside the (already visible) menu while the next page loads,
// so taps feel immediate and the menu never reloads.
export default function AdminLoading() {
  return (
    <div aria-busy="true" className="s-stack">
      <div className="s-stack-sm">
        <Skeleton height={30} width={180} />
        <Skeleton height={16} width={260} />
      </div>
      <Skeleton height={104} />
      <Skeleton height={54} />
      <ListSkeleton groups={2} rows={3} />
    </div>
  );
}
