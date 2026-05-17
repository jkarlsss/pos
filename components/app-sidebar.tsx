"use client"

import * as React from "react"
import {
  BoxesIcon,
  Building2Icon,
  ChartNoAxesCombinedIcon,
  LayoutDashboardIcon,
  PackageIcon,
  ReceiptTextIcon,
  Settings2Icon,
  ShoppingCartIcon,
  StoreIcon,
  TruckIcon,
  UsersIcon,
  WarehouseIcon,
} from "lucide-react"

import { NavMain } from "@/components/nav-main"
import { NavProjects } from "@/components/nav-projects"
import { NavUser } from "@/components/nav-user"
import { TeamSwitcher } from "@/components/team-switcher"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@/components/ui/sidebar"

const data = {
  user: {
    name: "Jordan Lee",
    email: "owner@northstar.example",
    avatar: "/avatars/shadcn.jpg",
  },
  teams: [
    {
      name: "Northstar Retail",
      logo: <Building2Icon />,
      plan: "Growth Plan",
    },
    {
      name: "Harbor Goods",
      logo: <StoreIcon />,
      plan: "Starter Plan",
    },
    {
      name: "Summit Supply",
      logo: <WarehouseIcon />,
      plan: "Scale Plan",
    },
  ],
  navMain: [
    {
      title: "Dashboard",
      url: "/",
      icon: <LayoutDashboardIcon />,
      isActive: true,
      items: [
        {
          title: "Operations",
          url: "/",
        },
        {
          title: "Location Health",
          url: "#",
        },
        {
          title: "Register Status",
          url: "#",
        },
      ],
    },
    {
      title: "Register",
      url: "/register",
      icon: <ShoppingCartIcon />,
      items: [
        {
          title: "Open Register",
          url: "/register?mode=open",
        },
        {
          title: "New Sale",
          url: "/register",
        },
        {
          title: "Sessions",
          url: "#",
        },
      ],
    },
    {
      title: "Sales",
      url: "/sales",
      icon: <ReceiptTextIcon />,
      items: [
        {
          title: "Receipts",
          url: "/sales",
        },
        {
          title: "Returns",
          url: "#",
        },
        {
          title: "Voids & Refunds",
          url: "#",
        },
      ],
    },
    {
      title: "Inventory",
      url: "/inventory",
      icon: <BoxesIcon />,
      items: [
        {
          title: "Products",
          url: "/inventory",
        },
        {
          title: "Stock Levels",
          url: "/inventory",
        },
        {
          title: "Transfers",
          url: "/transfers",
        },
        {
          title: "Adjustments",
          url: "/inventory",
        },
        {
          title: "Counts",
          url: "/inventory",
        },
      ],
    },
    {
      title: "Purchasing",
      url: "/purchasing",
      icon: <TruckIcon />,
      items: [
        {
          title: "Suppliers",
          url: "/purchasing",
        },
        {
          title: "Purchase Orders",
          url: "/purchasing",
        },
        {
          title: "Receiving",
          url: "/purchasing",
        },
      ],
    },
    {
      title: "Customers",
      url: "/customers",
      icon: <UsersIcon />,
      items: [
        {
          title: "Profiles",
          url: "/customers",
        },
        {
          title: "Loyalty Points",
          url: "/customers",
        },
      ],
    },
    {
      title: "Reports",
      url: "/reports",
      icon: <ChartNoAxesCombinedIcon />,
      items: [
        {
          title: "Sales Summary",
          url: "/reports",
        },
        {
          title: "Profit Summary",
          url: "/reports",
        },
        {
          title: "Inventory Summary",
          url: "/reports",
        },
        {
          title: "Register Summary",
          url: "/reports",
        },
      ],
    },
    {
      title: "Settings",
      url: "/settings",
      icon: <Settings2Icon />,
      items: [
        {
          title: "Organization",
          url: "/settings",
        },
        {
          title: "Locations",
          url: "/settings",
        },
        {
          title: "Registers",
          url: "/settings",
        },
        {
          title: "Staff & Roles",
          url: "/settings",
        },
        {
          title: "Billing",
          url: "/settings",
        },
        {
          title: "Plan Limits",
          url: "/settings",
        },
      ],
    },
  ],
  projects: [
    {
      name: "Downtown Flagship",
      url: "/inventory",
      icon: <StoreIcon />,
    },
    {
      name: "Mall Branch",
      url: "/inventory",
      icon: <StoreIcon />,
    },
    {
      name: "Central Stockroom",
      url: "/inventory",
      icon: <PackageIcon />,
    },
  ],
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <TeamSwitcher teams={data.teams} />
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={data.navMain} />
        <NavProjects projects={data.projects} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={data.user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
