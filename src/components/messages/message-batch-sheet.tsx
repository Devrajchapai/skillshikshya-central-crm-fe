import { Check, CheckCheck, CircleAlert, CircleStop, Info } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useCancelMessageBatch, useMessageBatch, useMessageChannels, useMessages } from "@/hooks/use-messages";
import { apiErrorMessage } from "@/lib/api";
import { formatDateTime, formatDue } from "@/lib/leads-format";
import { formatClock, formatDuration } from "@/lib/messages";
import { cn } from "@/lib/utils";
import type { Message, MessageBatch, MessageStatus } from "@/types/messages";

const STATUS_VARIANT: Record<MessageStatus, "outline" | "brand" | "secondary" | "destructive" | "warning"> = {
  queued: "outline",
  sending: "warning",
  sent: "brand",
  failed: "destructive",
  cancelled: "secondary",
};

/** Seconds until `iso`, ticking every second. */
function useCountdown(iso: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!iso) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [iso]);
  return iso ? Math.max(0, (new Date(iso).getTime() - now) / 1000) : null;
}

/** Ticks for a sent message's delivery report: one grey sent, two grey delivered, two blue read, red not delivered. */
function DeliveryTick({ message }: { message: Message }) {
  if (message.status !== "sent") return null;
  const when = message.read_at ?? message.delivered_at;
  const title = `${message.delivery_display || "No report"}${when ? ` · ${formatDateTime(when)}` : ""}`;
  const cls = "size-4 shrink-0";
  const icon =
    message.delivery === "read" ? (
      <CheckCheck className={cn(cls, "text-sky-500")} />
    ) : message.delivery === "delivered" ? (
      <CheckCheck className={cn(cls, "text-muted-foreground")} />
    ) : message.delivery === "failed" ? (
      <CircleAlert className={cn(cls, "text-destructive")} />
    ) : (
      <Check className={cn(cls, "text-muted-foreground")} />
    );
  return (
    <span title={title} aria-label={title} className="mt-0.5 inline-flex">
      {icon}
    </span>
  );
}

/** Who started a send: a person, or the morning payment reminder. */
function startedBy(batch: MessageBatch) {
  return batch.created_by == null ? "Payment reminder (automatic)" : (batch.created_by_name ?? "someone");
}

/** The provider's raw answer, for checking. */
function Details({ message }: { message: Message }) {
  if (message.response == null) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="size-6" aria-label="Details" title="Details">
          <Info className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="max-h-72 w-80 overflow-auto p-3">
        <pre className="text-[11px] break-all whitespace-pre-wrap">{JSON.stringify(message.response, null, 2)}</pre>
      </PopoverContent>
    </Popover>
  );
}

function Progress({ batch, reports }: { batch: MessageBatch; reports: boolean }) {
  const c = batch.counts;
  const done = c.sent + c.failed + c.cancelled;
  const pct = c.total ? Math.round((done / c.total) * 100) : 0;
  const next = useCountdown(batch.status === "running" ? batch.next_send_at : null);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium tabular-nums">
          {done} of {c.total} done
        </span>
        <Badge variant={batch.status === "running" ? "warning" : batch.status === "done" ? "brand" : "outline"}>
          {batch.status_display}
        </Badge>
      </div>
      <div
        className="bg-muted h-2 overflow-hidden rounded-full"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={c.total}
        aria-valuenow={done}
        aria-label="Sent so far"
      >
        <div className="bg-brand h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center text-xs sm:grid-cols-5">
        {(
          [
            ["Sent", c.sent, "text-emerald-600"],
            ["Not sent", c.failed, c.failed ? "text-destructive" : ""],
            ["Waiting", c.queued, ""],
            ["Sending", c.sending, ""],
            ["Cancelled", c.cancelled, ""],
            ...(reports
              ? ([
                  ["Delivered", c.delivered, ""],
                  ["Read", c.read, "text-sky-600"],
                ] as const)
              : []),
          ] as const
        ).map(([label, n, tone]) => (
          <div key={label} className="bg-muted/40 rounded-lg border px-2 py-1.5">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className={cn("text-base font-semibold tabular-nums", tone)}>{n}</dd>
          </div>
        ))}
      </dl>
      {batch.status === "running" && (
        <p className="text-muted-foreground text-xs">
          {next != null && `Next in ${formatClock(next)}. `}
          {batch.seconds_left > 0 && `${formatDuration(batch.seconds_left)} left. `}A random pause of {batch.gap_min}–
          {batch.gap_max} s between two messages keeps the number from being flagged as spam.
        </p>
      )}
    </div>
  );
}

function BatchBody({ id }: { id: number }) {
  const batchQ = useMessageBatch(id);
  const batch = batchQ.data;
  const [show, setShow] = useState<"failed" | "all">("failed");
  const running = batch?.status === "running";
  const messagesQ = useMessages(
    { batch: id, page_size: 100, ...(show === "failed" ? { status: "failed" as const } : {}) },
    batch != null,
  );
  // Each poll of the batch refreshes who got it.
  const { refetch } = messagesQ;
  const updatedAt = batchQ.dataUpdatedAt;
  useEffect(() => {
    if (updatedAt) void refetch();
  }, [updatedAt, refetch]);

  const cancel = useCancelMessageBatch();
  const [askStop, setAskStop] = useState(false);
  const reports = !!useMessageChannels().data?.delivery_reports;

  if (batchQ.isLoading || !batch) {
    return batchQ.isError ? (
      <p className="text-destructive text-sm">{apiErrorMessage(batchQ.error, "Could not load this send")}</p>
    ) : (
      <Skeleton className="h-40 w-full" />
    );
  }
  const left = batch.counts.queued;
  const rows = messagesQ.data?.results ?? [];

  return (
    <div className="space-y-5">
      <p className="text-muted-foreground text-xs">
        By {startedBy(batch)} · {formatDue(batch.created_at)}
      </p>
      <Progress batch={batch} reports={reports} />

      <div className="bg-muted/40 rounded-lg border p-3 text-sm whitespace-pre-wrap">{batch.text}</div>

      {batch.can_cancel && running && (
        <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setAskStop(true)}>
          <CircleStop /> Stop sending
        </Button>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{show === "failed" ? "Not sent" : "Everyone"}</h3>
          <Button size="sm" variant="ghost" onClick={() => setShow((s) => (s === "failed" ? "all" : "failed"))}>
            {show === "failed" ? "Show everyone" : "Only not sent"}
          </Button>
        </div>
        {messagesQ.isLoading ? (
          <Skeleton className="h-16 w-full" />
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">{show === "failed" ? "None so far." : "Nobody yet."}</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {rows.map((m) => (
              <li key={m.id} className="flex items-start gap-2 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate">
                    {m.lead ? (
                      <Link to={`/leads/${m.lead}`} className="font-medium hover:underline">
                        {m.lead_name ?? `Lead ${m.lead}`}
                      </Link>
                    ) : (
                      <span className="font-medium">{m.lead_name ?? "—"}</span>
                    )}{" "}
                    <span className="text-muted-foreground text-xs">{m.to_phone}</span>
                  </p>
                  {m.error && <p className="text-destructive text-xs">{m.error}</p>}
                  {(m.parts != null || m.cost != null) && (
                    <p className="text-muted-foreground text-xs">
                      {[
                        m.parts != null ? `${m.parts} SMS` : "",
                        m.cost != null ? `NPR ${m.cost}` : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </div>
                {reports && <DeliveryTick message={m} />}
                <Badge variant={STATUS_VARIANT[m.status]}>{m.status_display}</Badge>
                <Details message={m} />
              </li>
            ))}
          </ul>
        )}
        {(messagesQ.data?.count ?? 0) > rows.length && (
          <p className="text-muted-foreground text-xs">Showing the first {rows.length}.</p>
        )}
      </div>

      <AlertDialog open={askStop} onOpenChange={(o) => !cancel.isPending && setAskStop(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stop sending?</AlertDialogTitle>
            <AlertDialogDescription>
              {left === 1 ? "1 person won't get it." : `${left} people won't get it.`} Those already sent stay sent.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancel.isPending}>Keep sending</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              disabled={cancel.isPending}
              onClick={(e) => {
                e.preventDefault();
                cancel.mutate(id, {
                  onSuccess: () => setAskStop(false),
                  onError: (err) => toast.error(apiErrorMessage(err, "Could not stop it")),
                });
              }}
            >
              Stop sending
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** A bulk SMS / WhatsApp send: progress (polled while it runs), who didn't get it, and Stop. */
export function MessageBatchSheet({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { data } = useMessageBatch(id);
  return (
    <Sheet open={id != null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{data ? `${data.channel_display} to ${data.counts.total}` : "Bulk message"}</SheetTitle>
          <SheetDescription>Sent one by one from the server; closing this doesn't stop it.</SheetDescription>
        </SheetHeader>
        <SheetBody>{id != null && <BatchBody id={id} />}</SheetBody>
      </SheetContent>
    </Sheet>
  );
}
