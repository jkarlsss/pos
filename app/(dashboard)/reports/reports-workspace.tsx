"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BadgeDollarSignIcon,
  BanknoteIcon,
  BarChart3Icon,
  CalendarDaysIcon,
  ChartNoAxesCombinedIcon,
  CircleDollarSignIcon,
  CreditCardIcon,
  LandmarkIcon,
  PackageIcon,
  ReceiptTextIcon,
  StoreIcon,
  Undo2Icon,
  UsersIcon,
  WalletCardsIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type {
  ReportsMetric,
  ReportsPaymentMix,
  ReportsPeriod,
  ReportsWorkspaceData,
} from "@/lib/reports/reports-service";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

const metricIcons: Record<ReportsMetric["icon"], React.ComponentType> = {
  sales: BadgeDollarSignIcon,
  profit: ChartNoAxesCombinedIcon,
  receipts: ReceiptTextIcon,
  refunds: Undo2Icon,
};

const paymentIcons: Record<ReportsPaymentMix["method"], React.ComponentType> = {
  CASH: BanknoteIcon,
  GCASH: WalletCardsIcon,
  MAYA: WalletCardsIcon,
  CARD: CreditCardIcon,
  BANK_TRANSFER: LandmarkIcon,
};

const chartFills = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
] as const;

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Reports could not load.";
}

function EmptyState({
  title,
  detail,
}: {
  title: string;
  detail: string;
}) {
  return (
    <div className="rounded-lg border p-4">
      <div className="font-medium">{title}</div>
      <div className="text-sm text-muted-foreground">{detail}</div>
    </div>
  );
}

function ProgressBar({
  share,
  className,
}: {
  share: number;
  className: string;
}) {
  return (
    <div className="h-2 overflow-hidden rounded-lg bg-muted">
      <div
        className={cn("h-full rounded-lg", className)}
        style={{ width: `${share}%` }}
      />
    </div>
  );
}

function ReportsFilters({
  data,
  period,
  selectedLocationId,
  onPeriodChange,
  onLocationChange,
}: {
  data: ReportsWorkspaceData;
  period: ReportsPeriod;
  selectedLocationId: string;
  onPeriodChange: (period: ReportsPeriod) => void;
  onLocationChange: (locationId: string) => void;
}) {
  return (
    <Card className="rounded-lg">
      <CardHeader>
        <CardTitle>Report Scope</CardTitle>
        <CardDescription>{data.summaryLine}</CardDescription>
        <CardAction>
          <Badge variant="secondary">{data.role}</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-3 xl:grid-cols-[auto_1fr] xl:items-center xl:justify-between">
        <ToggleGroup
          value={[period]}
          onValueChange={(value) => {
            if (value[0]) {
              onPeriodChange(value[0] as ReportsPeriod);
            }
          }}
          variant="outline"
          spacing={2}
          className="flex flex-wrap justify-start"
        >
          <ToggleGroupItem value="TODAY">Today</ToggleGroupItem>
          <ToggleGroupItem value="7D">7 Days</ToggleGroupItem>
          <ToggleGroupItem value="30D">30 Days</ToggleGroupItem>
        </ToggleGroup>

        <ToggleGroup
          value={[selectedLocationId]}
          onValueChange={(value) => {
            if (value[0]) {
              onLocationChange(value[0]);
            }
          }}
          variant="outline"
          spacing={2}
          className="flex flex-wrap justify-start xl:justify-end"
        >
          <ToggleGroupItem value="ALL">All Locations</ToggleGroupItem>
          {data.locations.map((location) => (
            <ToggleGroupItem key={location.id} value={location.id}>
              {location.name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </CardContent>
    </Card>
  );
}

function ReportsMetrics({ metrics }: { metrics: ReportsMetric[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {metrics.map((metric) => {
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
  );
}

function SalesTrend({ data }: { data: ReportsWorkspaceData }) {
  return (
    <Card className="rounded-lg">
      <CardHeader>
        <CardTitle>Sales Trend</CardTitle>
        <CardDescription>
          Daily receipts and gross profit for {data.periodLabel.toLowerCase()}.
        </CardDescription>
        <CardAction>
          <div className="rounded-lg bg-muted p-2">
            <BarChart3Icon />
          </div>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {data.dailySales.map((day, index) => (
          <div key={`${day.label}-${index}`} className="grid gap-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{day.label}</div>
                <div className="text-xs text-muted-foreground">
                  {day.receipts} receipts, {day.grossProfit} gross profit
                </div>
              </div>
              <div className="text-right text-sm font-medium tabular-nums">
                {day.sales}
              </div>
            </div>
            <ProgressBar
              share={day.share}
              className={chartFills[index % chartFills.length]}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function LocationPerformance({ data }: { data: ReportsWorkspaceData }) {
  return (
    <Card className="rounded-lg">
      <CardHeader>
        <CardTitle>Location Performance</CardTitle>
        <CardDescription>
          Sales, receipts, and margin by selling location.
        </CardDescription>
        <CardAction>
          <div className="rounded-lg bg-muted p-2">
            <StoreIcon />
          </div>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {data.locationPerformance.map((location, index) => (
          <div key={location.id} className="grid gap-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">
                  {location.name}
                </div>
                <div className="text-xs text-muted-foreground">
                  {location.receipts} receipts, {location.grossProfit} gross
                  profit
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-medium tabular-nums">
                  {location.sales}
                </div>
                <Badge variant="outline">{location.margin}</Badge>
              </div>
            </div>
            <ProgressBar
              share={location.share}
              className={chartFills[index % chartFills.length]}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function ProductPerformance({ data }: { data: ReportsWorkspaceData }) {
  return (
    <Card className="rounded-lg">
      <CardHeader>
        <CardTitle>Product Performance</CardTitle>
        <CardDescription>Top sold products by quantity.</CardDescription>
        <CardAction>
          <div className="rounded-lg bg-muted p-2">
            <PackageIcon />
          </div>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {data.productPerformance.length > 0 ? (
          data.productPerformance.map((product, index) => (
            <div
              key={`${product.productName}-${product.sku ?? index}`}
              className="grid gap-2"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">
                    {product.productName}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {product.sku ?? "No SKU"} - {product.quantity} sold -{" "}
                    {product.grossProfit} gross profit
                  </div>
                </div>
                <div className="text-right text-sm font-medium tabular-nums">
                  {product.sales}
                </div>
              </div>
              <ProgressBar
                share={product.share}
                className={chartFills[index % chartFills.length]}
              />
            </div>
          ))
        ) : (
          <EmptyState
            title="No product sales yet"
            detail="Completed sale items will appear here."
          />
        )}
      </CardContent>
    </Card>
  );
}

function PaymentMix({ data }: { data: ReportsWorkspaceData }) {
  return (
    <Card className="rounded-lg">
      <CardHeader>
        <CardTitle>Payment Mix</CardTitle>
        <CardDescription>Collected amount by payment method.</CardDescription>
        <CardAction>
          <div className="rounded-lg bg-muted p-2">
            <CircleDollarSignIcon />
          </div>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {data.paymentMix.length > 0 ? (
          data.paymentMix.map((payment, index) => {
            const PaymentIcon = paymentIcons[payment.method];

            return (
              <div key={payment.method} className="grid gap-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="rounded-lg bg-muted p-2">
                      <PaymentIcon />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">
                        {payment.label}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {payment.share}% share
                      </div>
                    </div>
                  </div>
                  <div className="text-sm font-medium tabular-nums">
                    {payment.amount}
                  </div>
                </div>
                <ProgressBar
                  share={payment.share}
                  className={chartFills[index % chartFills.length]}
                />
              </div>
            );
          })
        ) : (
          <EmptyState
            title="No payments yet"
            detail="Paid receipts will appear by method."
          />
        )}
      </CardContent>
    </Card>
  );
}

function CashierPerformance({ data }: { data: ReportsWorkspaceData }) {
  return (
    <Card className="rounded-lg">
      <CardHeader>
        <CardTitle>Cashier Performance</CardTitle>
        <CardDescription>Sales and receipt counts by cashier.</CardDescription>
        <CardAction>
          <div className="rounded-lg bg-muted p-2">
            <UsersIcon />
          </div>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {data.cashierPerformance.length > 0 ? (
          data.cashierPerformance.map((cashier, index) => (
            <div key={cashier.cashier} className="grid gap-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">
                    {cashier.cashier}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {cashier.receipts} receipts, {cashier.averageTicket} average
                  </div>
                </div>
                <div className="text-sm font-medium tabular-nums">
                  {cashier.sales}
                </div>
              </div>
              <ProgressBar
                share={cashier.share}
                className={chartFills[index % chartFills.length]}
              />
            </div>
          ))
        ) : (
          <EmptyState
            title="No cashier activity"
            detail="Completed receipts will appear by cashier."
          />
        )}
      </CardContent>
    </Card>
  );
}

function RegisterSummary({ data }: { data: ReportsWorkspaceData }) {
  return (
    <Card className="rounded-lg">
      <CardHeader>
        <CardTitle>Register Summary</CardTitle>
        <CardDescription>Recent sessions and cash reconciliation.</CardDescription>
        <CardAction>
          <div className="rounded-lg bg-muted p-2">
            <CalendarDaysIcon />
          </div>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col">
        {data.registerSummary.length > 0 ? (
          data.registerSummary.slice(0, 6).map((session, index) => (
            <div key={session.id}>
              <div className="grid gap-2 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">
                      {session.register}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {session.location} - {session.openedBy}
                    </div>
                  </div>
                  <Badge variant="outline">{session.status}</Badge>
                </div>
                <div className="grid gap-2 text-xs sm:grid-cols-3 xl:grid-cols-1">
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
              </div>
              {index < data.registerSummary.slice(0, 6).length - 1 ? (
                <Separator />
              ) : null}
            </div>
          ))
        ) : (
          <EmptyState
            title="No register sessions"
            detail="Opened registers will appear in this period."
          />
        )}
      </CardContent>
    </Card>
  );
}

function RecentReceipts({ data }: { data: ReportsWorkspaceData }) {
  return (
    <Card className="rounded-lg">
      <CardHeader>
        <CardTitle>Recent Receipts</CardTitle>
        <CardDescription>Latest completed sales in this scope.</CardDescription>
        <CardAction>
          <div className="rounded-lg bg-muted p-2">
            <ReceiptTextIcon />
          </div>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col">
        {data.recentReceipts.length > 0 ? (
          data.recentReceipts.map((receipt, index) => (
            <div key={receipt.id}>
              <div className="grid gap-2 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono text-sm font-medium">
                      {receipt.receiptNumber}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {receipt.location} - {receipt.cashier}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-medium tabular-nums">
                      {receipt.total}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {receipt.status}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                  <span>{receipt.customer}</span>
                  <span>{receipt.createdAt}</span>
                  <span>{receipt.grossProfit} gross profit</span>
                </div>
              </div>
              {index < data.recentReceipts.length - 1 ? <Separator /> : null}
            </div>
          ))
        ) : (
          <EmptyState
            title="No receipts yet"
            detail="Completed sales will appear here."
          />
        )}
      </CardContent>
    </Card>
  );
}

export function ReportsWorkspace() {
  const trpc = useTRPC();
  const [period, setPeriod] = useState<ReportsPeriod>("7D");
  const [selectedLocationId, setSelectedLocationId] = useState("ALL");
  const reportsQuery = useQuery(
    trpc.reports.workspace.queryOptions({
      locationId: selectedLocationId,
      period,
    })
  );
  const data = reportsQuery.data;

  if (reportsQuery.isPending) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Reports</CardTitle>
          <CardDescription>Loading report data.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-48 rounded-lg bg-muted" />
        </CardContent>
      </Card>
    );
  }

  if (reportsQuery.isError || !data) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Reports Unavailable</CardTitle>
          <CardDescription>{getErrorMessage(reportsQuery.error)}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ReportsFilters
        data={data}
        period={period}
        selectedLocationId={selectedLocationId}
        onPeriodChange={setPeriod}
        onLocationChange={setSelectedLocationId}
      />
      <ReportsMetrics metrics={data.metrics} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_28rem]">
        <div className="flex flex-col gap-4">
          <SalesTrend data={data} />
          <LocationPerformance data={data} />
          <ProductPerformance data={data} />
          <RecentReceipts data={data} />
        </div>
        <div className="flex flex-col gap-4">
          <PaymentMix data={data} />
          <CashierPerformance data={data} />
          <RegisterSummary data={data} />
        </div>
      </div>
    </div>
  );
}
