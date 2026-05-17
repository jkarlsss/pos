import {
  AlertTriangleIcon,
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  BanknoteIcon,
  BarChart3Icon,
  Building2Icon,
  CalendarDaysIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  Clock3Icon,
  CreditCardIcon,
  MapPinIcon,
  PackageIcon,
  PlusIcon,
  ReceiptTextIcon,
  ShoppingCartIcon,
  StoreIcon,
  WalletCardsIcon,
} from "lucide-react"
import Link from "next/link"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import { getCurrentMembership } from "@/lib/auth/current-membership"
import {
  getOperationsDashboardData,
  type OperationsMetric,
  type OperationsPaymentMix,
} from "@/lib/dashboard/operations-dashboard"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

const metricIcons: Record<OperationsMetric["icon"], React.ComponentType> = {
  sales: ReceiptTextIcon,
  profit: ArrowUpRightIcon,
  stock: AlertTriangleIcon,
  register: StoreIcon,
}

const paymentIcons: Record<
  OperationsPaymentMix["method"],
  React.ComponentType
> = {
  CASH: BanknoteIcon,
  GCASH: WalletCardsIcon,
  MAYA: WalletCardsIcon,
  CARD: CreditCardIcon,
  BANK_TRANSFER: ArrowDownRightIcon,
}

const chartFills = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
] as const

export default async function Page() {
  const currentMembership = await getCurrentMembership()

  if (currentMembership.status !== "active") {
    return <MembershipRequired status={currentMembership.status} />
  }

  const dashboard = await getOperationsDashboardData(currentMembership.membership)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <CalendarDaysIcon />
            <span>{dashboard.businessDate}</span>
            <span>{dashboard.organization.plan}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-normal">
            Operations Dashboard
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">
            {dashboard.summaryLine}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" />}>
              <MapPinIcon data-icon="inline-start" />
              {dashboard.selectedLocation.name}
              <ChevronDownIcon data-icon="inline-end" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Locations</DropdownMenuLabel>
                {dashboard.locations.map((location) => {
                  const LocationIcon =
                    location.type === "STOCK_ONLY" ? PackageIcon : StoreIcon

                  return (
                    <DropdownMenuItem key={location.id}>
                      <LocationIcon />
                      {location.name}
                    </DropdownMenuItem>
                  )
                })}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            nativeButton={false}
            variant="outline"
            render={<Link href="/register?mode=open" />}
          >
            <PlusIcon data-icon="inline-start" />
            Open Register
          </Button>
          <Button nativeButton={false} render={<Link href="/register" />}>
            <ShoppingCartIcon data-icon="inline-start" />
            New Sale
          </Button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {dashboard.metrics.map((metric) => {
          const MetricIcon = metricIcons[metric.icon]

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
              <CardContent className="flex items-end justify-between gap-3">
                <div className="text-2xl font-semibold tabular-nums">
                  {metric.value}
                </div>
                <Badge variant="secondary">{metric.trend}</Badge>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.15fr_1fr]">
        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle>Sales Flow</CardTitle>
            <CardDescription>
              Receipt value across the current active sales window.
            </CardDescription>
            <CardAction>
              <div className="rounded-lg bg-muted p-2">
                <BarChart3Icon />
              </div>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {dashboard.salesFlow.length > 0 ? (
              dashboard.salesFlow.map((point, index) => (
                <div
                  key={`${point.label}-${index}`}
                  className="grid gap-2 sm:grid-cols-[5rem_1fr_auto] sm:items-center"
                >
                  <div className="text-xs tabular-nums text-muted-foreground">
                    {point.label}
                  </div>
                  <div className="h-3 overflow-hidden rounded-lg bg-muted">
                    <div
                      className={cn(
                        "h-full rounded-lg",
                        chartFills[index % chartFills.length]
                      )}
                      style={{ width: `${point.share}%` }}
                    />
                  </div>
                  <div className="text-sm font-medium tabular-nums sm:text-right">
                    {point.amount}
                  </div>
                </div>
              ))
            ) : (
              <EmptyPanel title="No sales flow yet" detail="Completed receipts from today will create this timeline." />
            )}
          </CardContent>
        </Card>

        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle>Location Breakdown</CardTitle>
            <CardDescription>
              Sales, stock pressure, and open registers for every location.
            </CardDescription>
            <CardAction>
              <div className="rounded-lg bg-muted p-2">
                <Building2Icon />
              </div>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {dashboard.locationBreakdown.map((location, index) => {
              const LocationIcon =
                location.type === "STOCK_ONLY" ? PackageIcon : StoreIcon

              return (
                <div key={location.id} className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="rounded-lg bg-muted p-2">
                        <LocationIcon />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-medium">
                          {location.name}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {location.receiptCount} receipts
                        </div>
                      </div>
                    </div>
                    <div className="text-right text-sm font-medium tabular-nums">
                      {location.sales}
                    </div>
                  </div>
                  <div className="h-2 overflow-hidden rounded-lg bg-muted">
                    <div
                      className={cn(
                        "h-full rounded-lg",
                        chartFills[index % chartFills.length]
                      )}
                      style={{ width: `${location.share}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="secondary">
                      {location.openRegisters} open
                    </Badge>
                    <Badge variant="outline">
                      {location.lowStockCount} low stock
                    </Badge>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.45fr_0.9fr]">
        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle>Register Sessions</CardTitle>
            <CardDescription>
              Cash accountability for {dashboard.selectedLocation.name}.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {dashboard.registers.length > 0 ? (
              dashboard.registers.map((register) => (
                <div
                  key={register.id}
                  className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_auto_auto]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="rounded-lg bg-muted p-2">
                      <StoreIcon />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate font-medium">
                        {register.name}
                      </div>
                      <div className="truncate text-sm text-muted-foreground">
                        {register.staff}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 sm:justify-end">
                    <Badge
                      variant={
                        register.status === "Open" ? "default" : "outline"
                      }
                    >
                      {register.status}
                    </Badge>
                  </div>
                  <div className="text-sm sm:text-right">
                    <div className="font-medium tabular-nums">
                      {register.expected}
                    </div>
                    <div className="text-muted-foreground">Expected cash</div>
                  </div>
                </div>
              ))
            ) : (
              <EmptyPanel title="No registers" detail="Create a register for this location before opening sales." />
            )}
          </CardContent>
        </Card>

        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle>Payment Mix</CardTitle>
            <CardDescription>Manual payment recording today.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {dashboard.paymentMix.length > 0 ? (
              dashboard.paymentMix.map((payment, index) => {
                const PaymentIcon = paymentIcons[payment.method]

                return (
                  <div
                    key={payment.method}
                    className="flex flex-col gap-2"
                  >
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
                    <div className="grid grid-cols-[1fr_auto] items-center gap-2">
                      <div className="h-2 overflow-hidden rounded-lg bg-muted">
                        <div
                          className={cn(
                            "h-full rounded-lg",
                            chartFills[index % chartFills.length]
                          )}
                          style={{
                            width: `${payment.share > 0 ? Math.max(6, payment.share) : 0}%`,
                          }}
                        />
                      </div>
                      <div className="w-10 text-right text-xs tabular-nums text-muted-foreground">
                        {payment.share}%
                      </div>
                    </div>
                  </div>
                )
              })
            ) : (
              <EmptyPanel title="No payments today" detail="Completed sales will appear here by payment method." />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1.1fr]">
        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle>Low Stock Alerts</CardTitle>
            <CardDescription>
              Products below reorder level at {dashboard.selectedLocation.name}.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {dashboard.lowStock.length > 0 ? (
              dashboard.lowStock.map((item) => (
                <div key={item.sku} className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{item.name}</div>
                      <div className="font-mono text-xs text-muted-foreground">
                        {item.sku}
                      </div>
                    </div>
                    <Badge variant="outline">{item.stock} left</Badge>
                  </div>
                  <div className="h-2 overflow-hidden rounded-lg bg-muted">
                    <div
                      className="h-full rounded-lg bg-chart-4"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            10,
                            item.reorder > 0
                              ? Math.round((item.stock / item.reorder) * 100)
                              : 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <EmptyPanel title="Stock is healthy" detail="No products are below reorder level at this location." />
            )}
          </CardContent>
        </Card>

        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle>Recent Transactions</CardTitle>
            <CardDescription>Latest completed receipts.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col">
            {dashboard.recentTransactions.length > 0 ? (
              dashboard.recentTransactions.map((transaction, index) => (
                <div key={transaction.receipt}>
                  <div className="grid gap-3 py-3 sm:grid-cols-[1fr_auto]">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="rounded-lg bg-muted p-2">
                        <ReceiptTextIcon />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-medium">
                            {transaction.receipt}
                          </span>
                          <Badge variant="secondary">
                            {transaction.method}
                          </Badge>
                        </div>
                        <div className="truncate text-sm text-muted-foreground">
                          {transaction.customer}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 sm:justify-end sm:text-right">
                      <div>
                        <div className="font-medium tabular-nums">
                          {transaction.total}
                        </div>
                        <div className="flex items-center gap-1 text-sm text-muted-foreground">
                          <Clock3Icon />
                          {transaction.time}
                        </div>
                      </div>
                      <CheckCircle2Icon className="text-chart-1" />
                    </div>
                  </div>
                  {index < dashboard.recentTransactions.length - 1 ? (
                    <Separator />
                  ) : null}
                </div>
              ))
            ) : (
              <EmptyPanel title="No sales today" detail="Completed receipts will appear here." />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function MembershipRequired({
  status,
}: {
  status: "unauthenticated" | "no_app_user" | "no_active_membership"
}) {
  const detail =
    status === "no_app_user"
      ? "Your sign-in is valid, but this Clerk user is not linked to a POS staff member."
      : status === "no_active_membership"
        ? "Your staff profile does not have an active organization membership."
        : "Sign in to access the POS dashboard."

  return (
    <Card className="rounded-lg">
      <CardHeader>
        <CardTitle>Membership Required</CardTitle>
        <CardDescription>{detail}</CardDescription>
      </CardHeader>
      <CardContent>
        <Badge variant="outline">{status}</Badge>
      </CardContent>
    </Card>
  )
}

function EmptyPanel({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="rounded-lg border p-4">
      <div className="font-medium">{title}</div>
      <div className="text-sm text-muted-foreground">{detail}</div>
    </div>
  )
}
