import type { ComponentProps, JSX } from "react";

export const SidebarMenuItem = (props: ComponentProps<"li">): JSX.Element => (
  <li data-sidebar="menu-item" data-slot="sidebar-menu-item" {...props} />
);
