import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useBatchInterested } from "@/hooks/use-batches";
import { formatDate, formatDateTime, formatPhone } from "@/lib/leads-format";

const FOLLOWUP_BADGE: Record<string, "secondary" | "outline" | "warning"> = {
  pending: "warning",
  completed: "secondary",
  cancelled: "outline",
};

/** Leads waiting for this batch ("Interested in next batch"), soonest call first. A row opens the lead. */
export function BatchInterestedPanel({ batchId }: { batchId: number }) {
  const navigate = useNavigate();
  const q = useBatchInterested(batchId);

  if (q.isLoading) return <Skeleton className="h-40 w-full rounded-lg" />;
  if (q.isError) return <p className="text-destructive text-sm">Could not load the interested leads.</p>;
  const rows = q.data?.results ?? [];
  if (!rows.length) {
    return (
      <div className="text-muted-foreground rounded-xl border border-dashed py-12 text-center text-sm">
        No leads are waiting for this batch.
      </div>
    );
  }

  const th = "px-3 py-2 text-left font-medium";
  const td = "px-3 py-2.5";
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-sm">
        {rows.length} {rows.length === 1 ? "lead is" : "leads are"} waiting for this batch. Each gets a call a week
        before it starts.
      </p>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              <th className={th}>Lead</th>
              <th className={th}>Phone</th>
              <th className={th}>Counselor</th>
              <th className={th}>Status</th>
              <th className={th}>Starts</th>
              <th className={th}>Follow-up</th>
              <th className={th}>Added</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr
                key={r.id}
                role="link"
                tabIndex={0}
                className="hover:bg-muted/40 focus-visible:bg-muted/40 cursor-pointer outline-none"
                onClick={() => navigate(`/leads/${r.lead}`)}
                onKeyDown={(e) => e.key === "Enter" && navigate(`/leads/${r.lead}`)}
              >
                <td className={`${td} font-medium`}>{r.lead_name}</td>
                <td className={`${td} tabular-nums`}>{r.phone ? formatPhone(r.phone) : "—"}</td>
                <td className={td}>{r.counselor_name ?? "—"}</td>
                <td className={td}>{r.status_name ?? "—"}</td>
                <td className={`${td} tabular-nums`}>{formatDate(r.start_date)}</td>
                <td className={td}>
                  {r.followup_at ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="tabular-nums">{formatDateTime(r.followup_at)}</span>
                      {r.followup_status && (
                        <Badge variant={FOLLOWUP_BADGE[r.followup_status] ?? "outline"} className="capitalize">
                          {r.followup_status}
                        </Badge>
                      )}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className={`${td} text-muted-foreground`}>
                  {[r.added_by_name, formatDate(r.added_at)].filter(Boolean).join(" · ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
