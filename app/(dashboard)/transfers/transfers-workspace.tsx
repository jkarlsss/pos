"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  BoxesIcon,
  CheckCircle2Icon,
  ClipboardListIcon,
  PackageCheckIcon,
  PackageOpenIcon,
  SearchIcon,
  SendIcon,
  StoreIcon,
  TruckIcon,
  WarehouseIcon,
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
  TransferRecord,
  TransfersWorkspaceData,
  TransferWorkspaceMetric,
} from "@/lib/transfers/transfers-service";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

type StatusFilter = "ALL" | TransferRecord["status"];

const metricIcons: Record<
  TransferWorkspaceMetric["icon"],
  React.ComponentType
> = {
  stock: BoxesIcon,
  skus: PackageOpenIcon,
  outgoing: ArrowUpRightIcon,
  incoming: ArrowDownLeftIcon,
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
  return error instanceof Error
    ? error.message
    : "Stock transfer action could not be completed.";
}

function getStatusBadgeVariant(status: TransferRecord["status"]) {
  if (status === "CANCELLED") {
    return "destructive" as const;
  }

  if (status === "DISPATCHED" || status === "DRAFT") {
    return "outline" as const;
  }

  return "secondary" as const;
}

function getStockBadgeVariant(status: string) {
  if (status === "Out") {
    return "destructive" as const;
  }

  if (status === "Low") {
    return "outline" as const;
  }

  return "secondary" as const;
}

function canOperate(data: TransfersWorkspaceData | undefined) {
  return (
    data?.role === "OWNER" ||
    data?.role === "MANAGER" ||
    data?.role === "STOCK_CLERK"
  );
}

export function TransfersWorkspace() {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selectedSourceLocationId, setSelectedSourceLocationId] = useState("");
  const [selectedDestinationLocationId, setSelectedDestinationLocationId] =
    useState("");
  const [selectedTransferId, setSelectedTransferId] = useState("");
  const [stockSearch, setStockSearch] = useState("");
  const [transferSearch, setTransferSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [dispatchQuantities, setDispatchQuantities] = useState<
    Record<string, string>
  >({});
  const [dispatchNotes, setDispatchNotes] = useState("Branch replenishment");
  const [receiveNotes, setReceiveNotes] = useState("Received by destination");
  const [confirmingDispatch, setConfirmingDispatch] = useState(false);
  const [confirmingReceiptId, setConfirmingReceiptId] = useState("");

  const transfersQuery = useQuery(
    trpc.transfers.workspace.queryOptions({
      sourceLocationId: selectedSourceLocationId || undefined,
    })
  );
  const data = transfersQuery.data;

  const destinationLocations = useMemo(() => {
    if (!data) {
      return [];
    }

    return data.locations.filter((location) => location.id !== data.location.id);
  }, [data]);
  const destinationLocationId =
    destinationLocations.some(
      (location) => location.id === selectedDestinationLocationId
    )
      ? selectedDestinationLocationId
      : destinationLocations[0]?.id ?? "";

  const statusOptions = useMemo(() => {
    if (!data) {
      return [{ value: "ALL" as const, label: "All" }];
    }

    const statuses = [
      ...new Map(
        data.transfers.map((transfer) => [
          transfer.status,
          transfer.statusLabel,
        ])
      ).entries(),
    ];

    return [
      { value: "ALL" as const, label: "All" },
      ...statuses.map(([value, label]) => ({ value, label })),
    ];
  }, [data]);

  const filteredStock = useMemo(() => {
    if (!data) {
      return [];
    }

    const term = stockSearch.trim().toLowerCase();

    return data.stockItems.filter((item) => {
      return (
        !term ||
        [
          item.name,
          item.sku,
          item.barcode,
          item.category,
          item.supplier,
          item.status,
        ]
          .filter(Boolean)
          .some((value) => value?.toLowerCase().includes(term))
      );
    });
  }, [data, stockSearch]);

  const filteredTransfers = useMemo(() => {
    if (!data) {
      return [];
    }

    const term = transferSearch.trim().toLowerCase();

    return data.transfers.filter((transfer) => {
      const matchesStatus =
        statusFilter === "ALL" || transfer.status === statusFilter;
      const matchesSearch =
        !term ||
        [
          transfer.transferNumber,
          transfer.statusLabel,
          transfer.directionLabel,
          transfer.sourceLocation,
          transfer.destinationLocation,
          transfer.counterparty,
          transfer.createdBy,
          transfer.dispatchedBy,
          transfer.receivedBy,
          transfer.lifecycleNote,
          ...transfer.lines.flatMap((line) => [line.name, line.sku]),
        ].some((value) => value.toLowerCase().includes(term));

      return matchesStatus && matchesSearch;
    });
  }, [data, statusFilter, transferSearch]);

  const selectedTransfer =
    filteredTransfers.find((transfer) => transfer.id === selectedTransferId) ??
    filteredTransfers[0] ??
    null;
  const dispatchLines =
    data?.stockItems
      .map((item) => ({
        item,
        quantity: Number(dispatchQuantities[item.inventoryItemId] || 0),
      }))
      .filter(({ item, quantity }) => {
        return (
          Number.isInteger(quantity) &&
          quantity > 0 &&
          quantity <= item.stock
        );
      }) ?? [];
  const dispatchUnitCount = dispatchLines.reduce(
    (sum, line) => sum + line.quantity,
    0
  );
  const dispatchValue = dispatchLines.reduce(
    (sum, line) => sum + line.item.costValue * line.quantity,
    0
  );

  const dispatchMutation = useMutation(
    trpc.transfers.dispatch.mutationOptions({
      onSuccess: async (result) => {
        setConfirmingDispatch(false);
        setDispatchQuantities({});
        setDispatchNotes("Branch replenishment");
        toast.success("Transfer dispatched", {
          description: `${result.transferNumber} sent ${result.unitsDispatched} units to ${result.destinationLocation}.`,
        });
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        toast.error("Transfer was not dispatched", {
          description: getErrorMessage(error),
        });
      },
    })
  );
  const receiveMutation = useMutation(
    trpc.transfers.receive.mutationOptions({
      onSuccess: async (result) => {
        setConfirmingReceiptId("");
        setReceiveNotes("Received by destination");
        toast.success("Transfer received", {
          description: `${result.transferNumber} added ${result.unitsReceived} units to ${result.destinationLocation}.`,
        });
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        toast.error("Transfer was not received", {
          description: getErrorMessage(error),
        });
      },
    })
  );

  const canDispatch =
    canOperate(data) &&
    Boolean(destinationLocationId) &&
    dispatchLines.length > 0 &&
    dispatchNotes.trim().length >= 3 &&
    !dispatchMutation.isPending;
  const canReceive =
    Boolean(selectedTransfer?.canReceive) &&
    receiveNotes.trim().length >= 3 &&
    !receiveMutation.isPending;
  const isConfirmingReceipt =
    Boolean(selectedTransfer) && confirmingReceiptId === selectedTransfer?.id;

  async function handleDispatch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!data || !canDispatch) {
      return;
    }

    await dispatchMutation.mutateAsync({
      sourceLocationId: data.location.id,
      destinationLocationId,
      notes: dispatchNotes,
      items: dispatchLines.map((line) => ({
        inventoryItemId: line.item.inventoryItemId,
        quantity: line.quantity,
      })),
    });
  }

  async function handleReceive(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedTransfer?.canReceive || !canReceive) {
      return;
    }

    await receiveMutation.mutateAsync({
      transferId: selectedTransfer.id,
      notes: receiveNotes,
    });
  }

  if (transfersQuery.isPending) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Stock Transfers</CardTitle>
          <CardDescription>Loading location stock movement.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-40 rounded-lg bg-muted" />
        </CardContent>
      </Card>
    );
  }

  if (transfersQuery.isError || !data) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Transfers Unavailable</CardTitle>
          <CardDescription>{getErrorMessage(transfersQuery.error)}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Transfer Source</CardTitle>
          <CardDescription>{data.summaryLine}</CardDescription>
          <CardAction>
            <Badge variant="secondary">{data.role}</Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <ToggleGroup
            value={[data.location.id]}
            onValueChange={(value) => {
              if (value[0]) {
                setSelectedSourceLocationId(value[0]);
                setSelectedDestinationLocationId("");
                setSelectedTransferId("");
                setDispatchQuantities({});
                setConfirmingDispatch(false);
                setConfirmingReceiptId("");
                setStockSearch("");
                setTransferSearch("");
                setStatusFilter("ALL");
              }
            }}
            variant="outline"
            spacing={2}
            className="grid w-full gap-2 md:grid-cols-3"
          >
            {data.locations.map((location) => {
              const LocationIcon =
                location.type === "STOCK_ONLY" ? WarehouseIcon : StoreIcon;

              return (
                <ToggleGroupItem
                  key={location.id}
                  value={location.id}
                  className="w-full justify-start"
                >
                  <LocationIcon data-icon="inline-start" />
                  <span className="truncate">{location.name}</span>
                </ToggleGroupItem>
              );
            })}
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
        <div className="flex flex-col gap-4">
          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Available Stock</CardTitle>
              <CardDescription>
                Select dispatch quantities from {data.location.name}.
              </CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <BoxesIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-2 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Search stock, SKU, supplier"
                  value={stockSearch}
                  onChange={(event) => setStockSearch(event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                {filteredStock.length > 0 ? (
                  filteredStock.map((item) => (
                    <div key={item.inventoryItemId} className="rounded-lg border p-3">
                      <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
                        <div className="min-w-0">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="truncate font-medium">
                                {item.name}
                              </div>
                              <div className="font-mono text-xs text-muted-foreground">
                                {item.sku}
                              </div>
                            </div>
                            <Badge variant={getStockBadgeVariant(item.status)}>
                              {item.status}
                            </Badge>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                            <span>{item.stock} units</span>
                            <span>{item.category}</span>
                            <span>{item.supplier}</span>
                            <span>{item.stockValue}</span>
                          </div>
                        </div>
                        <Input
                          type="number"
                          min="0"
                          max={item.stock}
                          step="1"
                          inputMode="numeric"
                          disabled={item.stock <= 0}
                          value={dispatchQuantities[item.inventoryItemId] ?? ""}
                          placeholder="0"
                          onChange={(event) => {
                            setConfirmingDispatch(false);
                            setDispatchQuantities((current) => ({
                              ...current,
                              [item.inventoryItemId]: event.target.value,
                            }));
                          }}
                        />
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-lg border p-4">
                    <div className="font-medium">No stock found</div>
                    <div className="text-sm text-muted-foreground">
                      Switch location or adjust the search term.
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Transfer Queue</CardTitle>
              <CardDescription>
                Dispatches and receipts involving {data.location.name}.
              </CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <TruckIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="grid gap-2 lg:grid-cols-[1fr_auto]">
                <div className="relative">
                  <SearchIcon className="pointer-events-none absolute left-2.5 top-2 text-muted-foreground" />
                  <Input
                    className="pl-8"
                    placeholder="Search transfer, location, product"
                    value={transferSearch}
                    onChange={(event) => setTransferSearch(event.target.value)}
                  />
                </div>
                <ToggleGroup
                  value={[statusFilter]}
                  onValueChange={(value) => {
                    if (value[0]) {
                      setStatusFilter(value[0] as StatusFilter);
                      setSelectedTransferId("");
                      setConfirmingReceiptId("");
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
                {filteredTransfers.length > 0 ? (
                  filteredTransfers.map((transfer) => (
                    <button
                      key={transfer.id}
                      type="button"
                      className={cn(
                        "grid gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted lg:grid-cols-[1fr_8rem_8rem]",
                        selectedTransfer?.id === transfer.id &&
                          "border-primary bg-muted"
                      )}
                      onClick={() => {
                        setSelectedTransferId(transfer.id);
                        setConfirmingReceiptId("");
                      }}
                    >
                      <div className="flex min-w-0 flex-col gap-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-mono text-sm font-medium">
                              {transfer.transferNumber}
                            </div>
                            <div className="truncate text-sm text-muted-foreground">
                              {transfer.sourceLocation} to{" "}
                              {transfer.destinationLocation}
                            </div>
                          </div>
                          <Badge variant={getStatusBadgeVariant(transfer.status)}>
                            {transfer.statusLabel}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                          <span>{transfer.directionLabel}</span>
                          <span>{transfer.lifecycleNote}</span>
                        </div>
                      </div>
                      <div className="text-sm lg:text-right">
                        <div className="font-medium tabular-nums">
                          {transfer.unitsDispatched} units
                        </div>
                        <div className="text-muted-foreground">
                          {transfer.itemCount} lines
                        </div>
                      </div>
                      <div className="text-sm lg:text-right">
                        <div className="font-medium tabular-nums">
                          {transfer.unitsInTransit} transit
                        </div>
                        <div className="text-muted-foreground">
                          {transfer.counterparty}
                        </div>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="rounded-lg border p-4">
                    <div className="font-medium">No transfers found</div>
                    <div className="text-sm text-muted-foreground">
                      Dispatch stock or adjust the queue filters.
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Dispatch Transfer</CardTitle>
              <CardDescription>
                Move selected stock out of {data.location.name}.
              </CardDescription>
              <CardAction>
                <Badge variant={canOperate(data) ? "secondary" : "outline"}>
                  {data.role}
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <form className="flex flex-col gap-3" onSubmit={handleDispatch}>
                <div className="flex flex-col gap-2">
                  <div className="text-sm font-medium">Destination</div>
                  {destinationLocations.length > 0 ? (
                    <ToggleGroup
                      value={[destinationLocationId]}
                      onValueChange={(value) => {
                        if (value[0]) {
                          setSelectedDestinationLocationId(value[0]);
                          setConfirmingDispatch(false);
                        }
                      }}
                      variant="outline"
                      spacing={2}
                      className="grid w-full gap-2"
                    >
                      {destinationLocations.map((location) => {
                        const LocationIcon =
                          location.type === "STOCK_ONLY"
                            ? WarehouseIcon
                            : StoreIcon;

                        return (
                          <ToggleGroupItem
                            key={location.id}
                            value={location.id}
                            className="w-full justify-start"
                          >
                            <LocationIcon data-icon="inline-start" />
                            <span className="truncate">{location.name}</span>
                          </ToggleGroupItem>
                        );
                      })}
                    </ToggleGroup>
                  ) : (
                    <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                      Add another accessible location before transferring stock.
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-sm font-medium" htmlFor="dispatch-notes">
                    Dispatch notes
                  </label>
                  <Input
                    id="dispatch-notes"
                    value={dispatchNotes}
                    onChange={(event) => {
                      setConfirmingDispatch(false);
                      setDispatchNotes(event.target.value);
                    }}
                  />
                </div>

                <div className="rounded-lg border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium">Selected Stock</div>
                      <div className="text-sm text-muted-foreground">
                        {dispatchLines.length} lines ready to dispatch.
                      </div>
                    </div>
                    <SendIcon />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Badge variant="secondary">{dispatchUnitCount} units</Badge>
                    <Badge variant="outline">{formatPhp(dispatchValue)}</Badge>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {confirmingDispatch ? (
                    <>
                      <Button type="submit" disabled={!canDispatch}>
                        <SendIcon data-icon="inline-start" />
                        {dispatchMutation.isPending ? "Dispatching" : "Confirm"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setConfirmingDispatch(false)}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      disabled={!canDispatch}
                      onClick={() => setConfirmingDispatch(true)}
                    >
                      <SendIcon data-icon="inline-start" />
                      Dispatch Transfer
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Transfer Detail</CardTitle>
              <CardDescription>
                Inspect status, lines, and receive inbound stock.
              </CardDescription>
              {selectedTransfer ? (
                <CardAction>
                  <Badge variant={getStatusBadgeVariant(selectedTransfer.status)}>
                    {selectedTransfer.statusLabel}
                  </Badge>
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {selectedTransfer ? (
                <>
                  <div className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-medium">
                          {selectedTransfer.transferNumber}
                        </div>
                        <div className="truncate text-sm text-muted-foreground">
                          {selectedTransfer.sourceLocation} to{" "}
                          {selectedTransfer.destinationLocation}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold tabular-nums">
                          {selectedTransfer.unitsDispatched} units
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {selectedTransfer.unitsReceived} received
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-1">
                      <div>
                        <div className="text-muted-foreground">Dispatched by</div>
                        <div className="font-medium">
                          {selectedTransfer.dispatchedBy}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Dispatched at</div>
                        <div className="font-medium">
                          {selectedTransfer.dispatchedAt}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Received by</div>
                        <div className="font-medium">
                          {selectedTransfer.receivedBy}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col">
                    <div className="mb-2 text-sm font-medium">Lines</div>
                    {selectedTransfer.lines.map((line, index) => (
                      <div key={line.id}>
                        <div className="grid gap-2 py-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="truncate font-medium">
                                {line.name}
                              </div>
                              <div className="font-mono text-xs text-muted-foreground">
                                {line.sku}
                              </div>
                            </div>
                            <Badge variant="secondary">
                              {line.quantityInTransit} transit
                            </Badge>
                          </div>
                          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                            <span>{line.quantityDispatched} dispatched</span>
                            <span>{line.quantityReceived} received</span>
                          </div>
                        </div>
                        {index < selectedTransfer.lines.length - 1 ? (
                          <Separator />
                        ) : null}
                      </div>
                    ))}
                  </div>

                  {selectedTransfer.canReceive ? (
                    <form className="flex flex-col gap-3" onSubmit={handleReceive}>
                      <div className="flex flex-col gap-2">
                        <label
                          className="text-sm font-medium"
                          htmlFor="receive-notes"
                        >
                          Receipt notes
                        </label>
                        <Input
                          id="receive-notes"
                          value={receiveNotes}
                          onChange={(event) => setReceiveNotes(event.target.value)}
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {isConfirmingReceipt ? (
                          <>
                            <Button type="submit" disabled={!canReceive}>
                              <PackageCheckIcon data-icon="inline-start" />
                              {receiveMutation.isPending
                                ? "Receiving"
                                : "Confirm Receipt"}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => setConfirmingReceiptId("")}
                            >
                              Cancel
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={!canReceive}
                            onClick={() => setConfirmingReceiptId(selectedTransfer.id)}
                          >
                            <PackageCheckIcon data-icon="inline-start" />
                            Receive Transfer
                          </Button>
                        )}
                      </div>
                    </form>
                  ) : (
                    <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                      {selectedTransfer.lifecycleNote}
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">No transfer selected</div>
                  <div className="text-sm text-muted-foreground">
                    Select a transfer from the queue to inspect its line items.
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Lane Pressure</CardTitle>
              <CardDescription>In-transit stock by counterparty.</CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <ClipboardListIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {data.lanePressure.length > 0 ? (
                data.lanePressure.map((lane, index) => (
                  <div key={lane.location} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">
                          {lane.location}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {lane.outgoingUnits} out, {lane.incomingUnits} in
                        </div>
                      </div>
                      <CheckCircle2Icon />
                    </div>
                    <div className="h-2 overflow-hidden rounded-lg bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-lg",
                          chartFills[index % chartFills.length]
                        )}
                        style={{ width: `${lane.share}%` }}
                      />
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">No in-transit stock</div>
                  <div className="text-sm text-muted-foreground">
                    Dispatched transfers will appear here until received.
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
