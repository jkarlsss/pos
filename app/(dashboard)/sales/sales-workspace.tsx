"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BanknoteIcon,
  BarChart3Icon,
  CalendarDaysIcon,
  CheckCircle2Icon,
  CreditCardIcon,
  PackageIcon,
  PrinterIcon,
  ReceiptTextIcon,
  RotateCcwIcon,
  SearchIcon,
  StoreIcon,
  Undo2Icon,
  UsersIcon,
  WalletCardsIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type {
  SalesReceipt,
  SalesWorkspaceCashDrawerSession,
  SalesWorkspaceMetric,
  SalesWorkspacePaymentMix,
} from "@/lib/sales/sales-service";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

type StatusFilter = "ALL" | SalesReceipt["status"];

type SalesWorkspaceProps = {
  initialReceiptId?: string;
  initialLocationId?: string;
};

const metricIcons: Record<SalesWorkspaceMetric["icon"], React.ComponentType> = {
  sales: ReceiptTextIcon,
  receipts: PackageIcon,
  average: BarChart3Icon,
  profit: CheckCircle2Icon,
};

const paymentIcons: Record<SalesWorkspacePaymentMix["method"], React.ComponentType> = {
  CASH: BanknoteIcon,
  GCASH: WalletCardsIcon,
  MAYA: WalletCardsIcon,
  CARD: CreditCardIcon,
  BANK_TRANSFER: CreditCardIcon,
};

const chartFills = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
] as const;

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  maximumFractionDigits: 0,
});

function formatPhp(value: number) {
  return `PHP ${pesoFormatter.format(value)}`;
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Sales history could not load.";
}

function getStatusBadgeVariant(status: SalesReceipt["status"]) {
  if (status === "VOIDED") {
    return "destructive" as const;
  }

  if (status === "REFUNDED" || status === "PARTIALLY_REFUNDED") {
    return "outline" as const;
  }

  return "secondary" as const;
}

function getDrawerBadgeVariant(session: SalesWorkspaceCashDrawerSession) {
  if (session.status === "OPEN") {
    return "default" as const;
  }

  if (
    session.cashDifferenceValue !== null &&
    Math.abs(session.cashDifferenceValue) > 0.01
  ) {
    return "destructive" as const;
  }

  return "secondary" as const;
}

function escapeReceiptText(value: string | number | null | undefined) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildReceiptPrintHtml(receipt: SalesReceipt, locationName: string) {
  const items = receipt.items
    .map(
      (item) => `
        <tr>
          <td>
            <strong>${escapeReceiptText(item.name)}</strong>
            <span>${escapeReceiptText(item.sku ?? "No SKU")}</span>
          </td>
          <td>${escapeReceiptText(item.quantity)} x ${escapeReceiptText(item.unitPrice)}</td>
          <td>${escapeReceiptText(item.total)}</td>
        </tr>`
    )
    .join("");
  const payments = receipt.payments
    .map(
      (payment) => `
        <div class="line">
          <span>${escapeReceiptText(payment.label)}</span>
          <span>${escapeReceiptText(payment.amount)}</span>
        </div>
        <div class="muted">${escapeReceiptText(payment.referenceNo)}</div>`
    )
    .join("");
  const returns =
    receipt.returns.length > 0
      ? `
        <section>
          <h2>Returns</h2>
          ${receipt.returns
            .map(
              (saleReturn) => `
                <div class="line">
                  <span>${escapeReceiptText(saleReturn.returnNumber)}</span>
                  <span>${escapeReceiptText(saleReturn.refundAmount)}</span>
                </div>
                <div class="muted">${escapeReceiptText(saleReturn.reason)}</div>`
            )
            .join("")}
        </section>`
      : "";

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeReceiptText(receipt.receiptNumber)}</title>
    <style>
      @page { margin: 12mm; size: 80mm auto; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        color: #111;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 12px;
      }
      main { width: 100%; }
      header { text-align: center; margin-bottom: 12px; }
      h1 { font-size: 16px; margin: 0 0 4px; }
      h2 { font-size: 12px; margin: 14px 0 8px; text-transform: uppercase; }
      table { width: 100%; border-collapse: collapse; }
      td { border-top: 1px dashed #999; padding: 7px 0; vertical-align: top; }
      td:nth-child(2), td:nth-child(3) { text-align: right; white-space: nowrap; }
      strong, span { display: block; }
      .muted { color: #555; font-size: 11px; }
      .line { display: flex; justify-content: space-between; gap: 12px; margin: 5px 0; }
      .total { border-top: 1px solid #111; margin-top: 10px; padding-top: 8px; font-weight: 700; }
      footer { border-top: 1px dashed #999; margin-top: 14px; padding-top: 10px; text-align: center; }
      @media print { button { display: none; } }
    </style>
  </head>
  <body>
    <main>
      <header>
        <h1>${escapeReceiptText(locationName)}</h1>
        <div>${escapeReceiptText(receipt.receiptNumber)}</div>
        <div class="muted">${escapeReceiptText(receipt.createdAt)}</div>
      </header>
      <section>
        <div class="line"><span>Customer</span><span>${escapeReceiptText(receipt.customer)}</span></div>
        <div class="line"><span>Cashier</span><span>${escapeReceiptText(receipt.cashier)}</span></div>
        <div class="line"><span>Register</span><span>${escapeReceiptText(receipt.register)}</span></div>
        <div class="line"><span>Status</span><span>${escapeReceiptText(receipt.statusLabel)}</span></div>
      </section>
      <section>
        <h2>Items</h2>
        <table><tbody>${items}</tbody></table>
      </section>
      <section>
        <h2>Payment</h2>
        ${payments}
        <div class="line total"><span>Total</span><span>${escapeReceiptText(receipt.grandTotal)}</span></div>
        <div class="line"><span>Amount paid</span><span>${escapeReceiptText(receipt.amountPaid)}</span></div>
        <div class="line"><span>Change</span><span>${escapeReceiptText(receipt.change)}</span></div>
      </section>
      ${returns}
      <footer>Thank you for your purchase.</footer>
    </main>
  </body>
</html>`;
}

function printReceipt(receipt: SalesReceipt, locationName: string) {
  const printWindow = window.open("", "_blank", "width=420,height=720");

  if (!printWindow) {
    toast.error("Receipt window was blocked", {
      description: "Allow popups for this site, then print the receipt again.",
    });
    return;
  }

  printWindow.document.open();
  printWindow.document.write(buildReceiptPrintHtml(receipt, locationName));
  printWindow.document.close();
  printWindow.focus();
  printWindow.setTimeout(() => printWindow.print(), 250);
}

export function SalesWorkspace({
  initialReceiptId = "",
  initialLocationId = "",
}: SalesWorkspaceProps = {}) {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selectedLocationId, setSelectedLocationId] = useState(initialLocationId);
  const [selectedReceiptId, setSelectedReceiptId] = useState(initialReceiptId);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [confirmingVoidId, setConfirmingVoidId] = useState("");
  const [voidReason, setVoidReason] = useState("Cashier correction");
  const [confirmingReturnId, setConfirmingReturnId] = useState("");
  const [returnReason, setReturnReason] = useState("Customer return");
  const [returnQuantities, setReturnQuantities] = useState<Record<string, string>>(
    {}
  );

  const salesQuery = useQuery(
    trpc.sales.workspace.queryOptions({
      locationId: selectedLocationId || undefined,
    })
  );
  const data = salesQuery.data;

  const statusOptions = useMemo(() => {
    if (!data) {
      return [{ value: "ALL" as const, label: "All" }];
    }

    const statuses = [...new Map(
      data.receipts.map((receipt) => [receipt.status, receipt.statusLabel])
    ).entries()];

    return [
      { value: "ALL" as const, label: "All" },
      ...statuses.map(([value, label]) => ({ value, label })),
    ];
  }, [data]);

  const filteredReceipts = useMemo(() => {
    if (!data) {
      return [];
    }

    const term = search.trim().toLowerCase();

    return data.receipts.filter((receipt) => {
      const matchesStatus =
        statusFilter === "ALL" || receipt.status === statusFilter;
      const matchesSearch =
        !term ||
        [
          receipt.receiptNumber,
          receipt.customer,
          receipt.cashier,
          receipt.register,
          receipt.paymentSummary,
          receipt.statusLabel,
          receipt.lifecycleNote,
        ].some((value) => value.toLowerCase().includes(term));

      return matchesStatus && matchesSearch;
    });
  }, [data, search, statusFilter]);

  const selectedReceipt =
    filteredReceipts.find(
      (receipt) =>
        receipt.id === selectedReceiptId ||
        receipt.receiptNumber === selectedReceiptId
    ) ??
    filteredReceipts[0] ??
    null;
  const returnLines =
    selectedReceipt?.items
      .map((item) => ({
        item,
        quantity: Number(returnQuantities[item.id] || 0),
      }))
      .filter(({ item, quantity }) => {
        return (
          Number.isInteger(quantity) &&
          quantity > 0 &&
          quantity <= item.returnableQuantity
        );
      }) ?? [];
  const returnRefundTotal = returnLines.reduce(
    (sum, line) => sum + line.item.unitPriceValue * line.quantity,
    0
  );

  const voidSaleMutation = useMutation(
    trpc.sales.voidSale.mutationOptions({
      onSuccess: async (result) => {
        setConfirmingVoidId("");
        setVoidReason("Cashier correction");
        toast.success("Receipt voided", {
          description: `${result.receiptNumber} reversed. ${result.restoredLines} stock lines restored.`,
        });
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        toast.error("Receipt was not voided", {
          description: getErrorMessage(error),
        });
      },
    })
  );
  const processReturnMutation = useMutation(
    trpc.sales.processReturn.mutationOptions({
      onSuccess: async (result) => {
        setConfirmingReturnId("");
        setReturnReason("Customer return");
        setReturnQuantities({});
        toast.success("Return completed", {
          description: `${result.returnNumber} refunds ${result.refundAmount}.`,
        });
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        toast.error("Return was not completed", {
          description: getErrorMessage(error),
        });
      },
    })
  );
  const isConfirmingVoid =
    Boolean(selectedReceipt) && confirmingVoidId === selectedReceipt?.id;
  const isConfirmingReturn =
    Boolean(selectedReceipt) && confirmingReturnId === selectedReceipt?.id;
  const canStartVoid =
    Boolean(selectedReceipt?.canVoid) &&
    voidReason.trim().length >= 3 &&
    !voidSaleMutation.isPending;
  const canStartReturn =
    Boolean(selectedReceipt?.canReturn) &&
    returnLines.length > 0 &&
    returnReason.trim().length >= 3 &&
    !processReturnMutation.isPending;

  async function handleVoidSale(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedReceipt?.canVoid || voidReason.trim().length < 3) {
      return;
    }

    await voidSaleMutation.mutateAsync({
      locationId: data?.location.id,
      saleId: selectedReceipt.id,
      reason: voidReason,
    });
  }

  async function handleProcessReturn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedReceipt?.canReturn || !canStartReturn) {
      return;
    }

    await processReturnMutation.mutateAsync({
      locationId: data?.location.id,
      saleId: selectedReceipt.id,
      reason: returnReason,
      items: returnLines.map((line) => ({
        saleItemId: line.item.id,
        quantity: line.quantity,
      })),
    });
  }

  if (salesQuery.isPending) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Sales</CardTitle>
          <CardDescription>Loading receipt history.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-40 rounded-lg bg-muted" />
        </CardContent>
      </Card>
    );
  }

  if (salesQuery.isError || !data) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Sales Unavailable</CardTitle>
          <CardDescription>{getErrorMessage(salesQuery.error)}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Receipt History</CardTitle>
          <CardDescription>{data.summaryLine}</CardDescription>
          <CardAction>
            <Badge variant="secondary">{data.role}</Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <CalendarDaysIcon />
            <span>{data.businessDate}</span>
          </div>
          <ToggleGroup
            value={[data.location.id]}
            onValueChange={(value) => {
              if (value[0]) {
                setSelectedLocationId(value[0]);
                setSelectedReceiptId("");
                setConfirmingVoidId("");
                setConfirmingReturnId("");
                setReturnQuantities({});
                setSearch("");
                setStatusFilter("ALL");
              }
            }}
            variant="outline"
            spacing={2}
            className="grid w-full gap-2 md:grid-cols-2"
          >
            {data.locations.map((location) => (
              <ToggleGroupItem
                key={location.id}
                value={location.id}
                className="w-full justify-start"
              >
                <StoreIcon data-icon="inline-start" />
                <span className="truncate">{location.name}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </CardContent>
      </Card>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {data.metrics.map((metric) => {
          const MetricIcon = metricIcons[metric.icon];

          return (
            <Card key={metric.label} className="rounded-lg" size="sm">
              <CardHeader>
                <CardTitle>{metric.label}</CardTitle>
                <CardAction>
                  <div className={cn("rounded-lg p-2", metric.tone)}>
                    <MetricIcon />
                  </div>
                </CardAction>
                <CardDescription>{metric.detail}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold tabular-nums">
                  {metric.value}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_28rem]">
        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle>Receipts</CardTitle>
            <CardDescription>
              {filteredReceipts.length} matching receipts from the latest history.
            </CardDescription>
            <CardAction>
              <div className="rounded-lg bg-muted p-2">
                <ReceiptTextIcon />
              </div>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="grid gap-2 lg:grid-cols-[1fr_auto]">
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-2 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Search receipt, customer, cashier"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <ToggleGroup
                value={[statusFilter]}
                onValueChange={(value) => {
                  if (value[0]) {
                    setStatusFilter(value[0] as StatusFilter);
                    setSelectedReceiptId("");
                    setConfirmingVoidId("");
                    setConfirmingReturnId("");
                    setReturnQuantities({});
                  }
                }}
                variant="outline"
                spacing={2}
                className="flex flex-wrap justify-start"
              >
                {statusOptions.map((status) => (
                  <ToggleGroupItem key={status.value} value={status.value}>
                    {status.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>

            <div className="grid gap-2">
              {filteredReceipts.length > 0 ? (
                filteredReceipts.map((receipt) => (
                  <button
                    key={receipt.id}
                    type="button"
                    className={cn(
                      "grid gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted lg:grid-cols-[1fr_9rem_8rem]",
                      selectedReceipt?.id === receipt.id && "border-primary bg-muted"
                    )}
                    onClick={() => {
                      setSelectedReceiptId(receipt.id);
                      setConfirmingVoidId("");
                      setConfirmingReturnId("");
                      setReturnQuantities({});
                    }}
                  >
                    <div className="flex min-w-0 flex-col gap-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-mono text-sm font-medium">
                            {receipt.receiptNumber}
                          </div>
                          <div className="truncate text-sm text-muted-foreground">
                            {receipt.customer}
                          </div>
                        </div>
                        <Badge variant={getStatusBadgeVariant(receipt.status)}>
                          {receipt.statusLabel}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                        <span>{receipt.cashier}</span>
                        <span>{receipt.register}</span>
                        <span>{receipt.paymentSummary}</span>
                        <span>{receipt.lifecycleNote}</span>
                      </div>
                    </div>
                    <div className="text-sm lg:text-right">
                      <div className="font-medium tabular-nums">
                        {receipt.grandTotal}
                      </div>
                      <div className="text-muted-foreground">
                        {receipt.itemCount} items
                      </div>
                    </div>
                    <div className="text-sm lg:text-right">
                      <div className="font-medium">{receipt.createdTime}</div>
                      <div className="text-muted-foreground">
                        {receipt.registerSessionStatus}
                      </div>
                    </div>
                  </button>
                ))
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">No receipts found</div>
                  <div className="text-sm text-muted-foreground">
                    Try a different search term, status, or selling location.
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Receipt Detail</CardTitle>
              <CardDescription>
                Payment and item-level sale history.
              </CardDescription>
              {selectedReceipt ? (
                <CardAction>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => printReceipt(selectedReceipt, data.location.name)}
                    >
                      <PrinterIcon data-icon="inline-start" />
                      Print
                    </Button>
                    <Badge variant={getStatusBadgeVariant(selectedReceipt.status)}>
                      {selectedReceipt.statusLabel}
                    </Badge>
                  </div>
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {selectedReceipt ? (
                <>
                  <div className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-medium">
                          {selectedReceipt.receiptNumber}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {selectedReceipt.createdAt}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold tabular-nums">
                          {selectedReceipt.grandTotal}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          Gross profit {selectedReceipt.grossProfit}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-1">
                      <div>
                        <div className="text-muted-foreground">Customer</div>
                        <div className="font-medium">{selectedReceipt.customer}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Cashier</div>
                        <div className="font-medium">{selectedReceipt.cashier}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Register</div>
                        <div className="font-medium">{selectedReceipt.register}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Amount paid</div>
                        <div className="font-medium tabular-nums">
                          {selectedReceipt.amountPaid}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium">Lifecycle</div>
                        <div className="text-sm text-muted-foreground">
                          {selectedReceipt.lifecycleNote}
                        </div>
                      </div>
                      <Badge
                        variant={
                          selectedReceipt.canVoid || selectedReceipt.canReturn
                            ? "outline"
                            : "secondary"
                        }
                      >
                        {selectedReceipt.canVoid
                          ? "Voidable"
                          : selectedReceipt.canReturn
                            ? "Returnable"
                            : "Locked"}
                      </Badge>
                    </div>
                    {selectedReceipt.canVoid ? (
                      <form
                        className="mt-3 flex flex-col gap-3"
                        onSubmit={handleVoidSale}
                      >
                        <div className="flex flex-col gap-2">
                          <label className="text-sm font-medium" htmlFor="void-reason">
                            Void reason
                          </label>
                          <Input
                            id="void-reason"
                            value={voidReason}
                            onChange={(event) => setVoidReason(event.target.value)}
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {isConfirmingVoid ? (
                            <>
                              <Button
                                type="submit"
                                variant="destructive"
                                disabled={
                                  voidReason.trim().length < 3 ||
                                  voidSaleMutation.isPending
                                }
                              >
                                <Undo2Icon data-icon="inline-start" />
                                {voidSaleMutation.isPending
                                  ? "Voiding"
                                  : "Confirm Void"}
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => setConfirmingVoidId("")}
                              >
                                Cancel
                              </Button>
                            </>
                          ) : (
                            <Button
                              type="button"
                              variant="destructive"
                              disabled={!canStartVoid}
                              onClick={() => setConfirmingVoidId(selectedReceipt.id)}
                            >
                              <Undo2Icon data-icon="inline-start" />
                              Void Receipt
                            </Button>
                          )}
                        </div>
                      </form>
                    ) : null}
                    {selectedReceipt.canReturn ? (
                      <form
                        className="mt-3 flex flex-col gap-3"
                        onSubmit={handleProcessReturn}
                      >
                        <div className="flex flex-col gap-2">
                          <label
                            className="text-sm font-medium"
                            htmlFor="return-reason"
                          >
                            Return reason
                          </label>
                          <Input
                            id="return-reason"
                            value={returnReason}
                            onChange={(event) => setReturnReason(event.target.value)}
                          />
                        </div>
                        <div className="grid gap-2">
                          {selectedReceipt.items
                            .filter((item) => item.returnableQuantity > 0)
                            .map((item) => (
                              <div
                                key={item.id}
                                className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_6rem]"
                              >
                                <div className="min-w-0">
                                  <div className="truncate font-medium">
                                    {item.name}
                                  </div>
                                  <div className="text-sm text-muted-foreground">
                                    {item.returnableQuantity} returnable at{" "}
                                    {item.unitPrice}
                                  </div>
                                </div>
                                <Input
                                  type="number"
                                  min="0"
                                  max={item.returnableQuantity}
                                  step="1"
                                  inputMode="numeric"
                                  value={returnQuantities[item.id] ?? ""}
                                  placeholder="0"
                                  onChange={(event) =>
                                    setReturnQuantities((current) => ({
                                      ...current,
                                      [item.id]: event.target.value,
                                    }))
                                  }
                                />
                              </div>
                            ))}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {returnLines.length > 0 ? (
                            <Badge variant="secondary">
                              Refund {formatPhp(returnRefundTotal)}
                            </Badge>
                          ) : null}
                          {isConfirmingReturn ? (
                            <>
                              <Button
                                type="submit"
                                disabled={
                                  !canStartReturn || processReturnMutation.isPending
                                }
                              >
                                <RotateCcwIcon data-icon="inline-start" />
                                {processReturnMutation.isPending
                                  ? "Processing"
                                  : "Confirm Return"}
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => setConfirmingReturnId("")}
                              >
                                Cancel
                              </Button>
                            </>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              disabled={!canStartReturn}
                              onClick={() => setConfirmingReturnId(selectedReceipt.id)}
                            >
                              <RotateCcwIcon data-icon="inline-start" />
                              Process Return
                            </Button>
                          )}
                        </div>
                      </form>
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="text-sm font-medium">Payments</div>
                    {selectedReceipt.payments.map((payment) => {
                      const PaymentIcon = paymentIcons[payment.method];

                      return (
                        <div key={payment.id} className="rounded-lg border p-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="rounded-lg bg-muted p-2">
                                <PaymentIcon />
                              </div>
                              <div className="min-w-0">
                                <div className="font-medium">{payment.label}</div>
                                <div className="truncate text-sm text-muted-foreground">
                                  {payment.referenceNo}
                                </div>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-medium tabular-nums">
                                {payment.amount}
                              </div>
                              <div className="text-sm text-muted-foreground">
                                {payment.status}
                              </div>
                            </div>
                          </div>
                          <div className="mt-2 text-sm text-muted-foreground">
                            Change {payment.change}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {selectedReceipt.returns.length > 0 ? (
                    <div className="flex flex-col gap-2">
                      <div className="text-sm font-medium">Returns</div>
                      {selectedReceipt.returns.map((saleReturn) => (
                        <div key={saleReturn.id} className="rounded-lg border p-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="font-mono text-sm font-medium">
                                {saleReturn.returnNumber}
                              </div>
                              <div className="truncate text-sm text-muted-foreground">
                                {saleReturn.reason}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-medium tabular-nums">
                                {saleReturn.refundAmount}
                              </div>
                              <div className="text-sm text-muted-foreground">
                                {saleReturn.itemCount} units
                              </div>
                            </div>
                          </div>
                          <div className="mt-2 text-sm text-muted-foreground">
                            {saleReturn.processedBy} - {saleReturn.createdAt}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="flex flex-col">
                    <div className="mb-2 text-sm font-medium">Items</div>
                    {selectedReceipt.items.map((item, index) => (
                      <div key={item.id}>
                        <div className="grid gap-2 py-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="truncate font-medium">
                                {item.name}
                              </div>
                              <div className="font-mono text-xs text-muted-foreground">
                                {item.sku}
                              </div>
                            </div>
                            <div className="text-right font-medium tabular-nums">
                              {item.total}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                            <span>{item.quantity} x {item.unitPrice}</span>
                            <span>
                              Stock {item.stockBeforeSale} to {item.stockAfterSale}
                            </span>
                            {item.returnedQuantity > 0 ? (
                              <span>{item.returnedQuantity} returned</span>
                            ) : null}
                          </div>
                        </div>
                        {index < selectedReceipt.items.length - 1 ? (
                          <Separator />
                        ) : null}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">No receipt selected</div>
                  <div className="text-sm text-muted-foreground">
                    Select a receipt from the list to inspect its payments and
                    line items.
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Payment Mix</CardTitle>
              <CardDescription>Today&apos;s paid sale methods.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {data.paymentMix.length > 0 ? (
                data.paymentMix.map((payment, index) => {
                  const PaymentIcon = paymentIcons[payment.method];

                  return (
                    <div key={payment.method} className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="rounded-lg bg-muted p-2">
                            <PaymentIcon />
                          </div>
                          <span className="truncate text-sm font-medium">
                            {payment.label}
                          </span>
                        </div>
                        <span className="text-sm font-medium tabular-nums">
                          {payment.amount}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-lg bg-muted">
                        <div
                          className={cn(
                            "h-full rounded-lg",
                            chartFills[index % chartFills.length]
                          )}
                          style={{ width: `${payment.share}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">No payments today</div>
                  <div className="text-sm text-muted-foreground">
                    Completed receipts will appear here by payment method.
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Cashier Activity</CardTitle>
              <CardDescription>Today&apos;s receipt ownership.</CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <UsersIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {data.cashierActivity.length > 0 ? (
                data.cashierActivity.map((cashier, index) => (
                  <div key={cashier.cashier} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">
                          {cashier.cashier}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {cashier.receipts} receipts
                        </div>
                      </div>
                      <div className="text-sm font-medium tabular-nums">
                        {cashier.sales}
                      </div>
                    </div>
                    <div className="h-2 overflow-hidden rounded-lg bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-lg",
                          chartFills[index % chartFills.length]
                        )}
                        style={{ width: `${cashier.share}%` }}
                      />
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">No cashier activity today</div>
                  <div className="text-sm text-muted-foreground">
                    Completed receipts will group here by cashier.
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Cash Drawer Audit</CardTitle>
              <CardDescription>Recent register sessions at this location.</CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <BanknoteIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col">
              {data.cashDrawerSessions.length > 0 ? (
                data.cashDrawerSessions.map((session, index) => (
                  <div key={session.id}>
                    <div className="grid gap-3 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">
                            {session.register}
                          </div>
                          <div className="truncate text-xs text-muted-foreground">
                            Opened by {session.openedBy} /{" "}
                            {session.closedBy === "Not closed"
                              ? "Not closed"
                              : `Closed by ${session.closedBy}`}
                          </div>
                        </div>
                        <Badge variant={getDrawerBadgeVariant(session)}>
                          {session.statusLabel}
                        </Badge>
                      </div>
                      <div className="grid gap-2 text-xs sm:grid-cols-2 xl:grid-cols-1">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <div className="text-muted-foreground">Opened</div>
                            <div className="font-medium">{session.openedAt}</div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">Closed</div>
                            <div className="font-medium">{session.closedAt}</div>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <div className="text-muted-foreground">Expected</div>
                            <div className="font-medium tabular-nums">
                              {session.expectedCash}
                            </div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">Counted</div>
                            <div className="font-medium tabular-nums">
                              {session.countedCash}
                            </div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">Difference</div>
                            <div className="font-medium tabular-nums">
                              {session.cashDifference}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Badge variant="outline">
                            Opening {session.openingCash}
                          </Badge>
                          <Badge variant="outline">
                            Cash net {session.cashNet}
                          </Badge>
                          <Badge variant="outline">
                            {session.receiptCount} receipts
                          </Badge>
                        </div>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {session.lifecycleNote}
                      </div>
                    </div>
                    {index < data.cashDrawerSessions.length - 1 ? (
                      <Separator />
                    ) : null}
                  </div>
                ))
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">No drawer sessions</div>
                  <div className="text-sm text-muted-foreground">
                    Opened and reconciled registers will appear here.
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
