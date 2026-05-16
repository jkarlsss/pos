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
      url: "#",
      icon: <ReceiptTextIcon />,
      items: [
        {
          title: "Receipts",
          url: "#",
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
      url: "#",
      icon: <BoxesIcon />,
      items: [
        {
          title: "Products",
          url: "#",
        },
        {
          title: "Stock Levels",
          url: "#",
        },
        {
          title: "Transfers",
          url: "#",
        },
        {
          title: "Adjustments",
          url: "#",
        },
        {
          title: "Counts",
          url: "#",
        },
      ],
    },
    {
      title: "Purchasing",
      url: "#",
      icon: <TruckIcon />,
      items: [
        {
          title: "Suppliers",
          url: "#",
        },
        {
          title: "Purchase Orders",
          url: "#",
        },
        {
          title: "Receiving",
          url: "#",
        },
      ],
    },
    {
      title: "Customers",
      url: "#",
      icon: <UsersIcon />,
      items: [
        {
          title: "Profiles",
          url: "#",
        },
        {
          title: "Loyalty Points",
          url: "#",
        },
      ],
    },
    {
      title: "Reports",
      url: "#",
      icon: <ChartNoAxesCombinedIcon />,
      items: [
        {
          title: "Sales Summary",
          url: "#",
        },
        {
          title: "Profit Summary",
          url: "#",
        },
        {
          title: "Inventory Summary",
          url: "#",
        },
        {
          title: "Register Summary",
          url: "#",
        },
      ],
    },
    {
      title: "Settings",
      url: "#",
      icon: <Settings2Icon />,
      items: [
        {
          title: "Organization",
          url: "#",
        },
        {
          title: "Locations",
          url: "#",
        },
        {
          title: "Registers",
          url: "#",
        },
        {
          title: "Staff & Roles",
          url: "#",
        },
        {
          title: "Billing",
          url: "#",
        },
        {
          title: "Plan Limits",
          url: "#",
        },
      ],
    },
  ],
  projects: [
    {
      name: "Downtown Flagship",
      url: "#",
      icon: <StoreIcon />,
    },
    {
      name: "Mall Branch",
      url: "#",
      icon: <StoreIcon />,
    },
    {
      name: "Central Stockroom",
      url: "#",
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
