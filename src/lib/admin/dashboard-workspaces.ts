import {visibleAdminNavigation} from "./phase07-navigation.ts";
import type {StaffRole} from "./permissions.ts";

const featured=[
 "/admin/workspace/machines",
 "/admin/workspace/sales",
 "/admin/workspace/rentals",
 "/admin/workspace/customers",
 "/admin/workspace/media-studio",
 "/admin/workspace/pages"
] as const;

export type DashboardWorkspace=typeof featured[number];
export function dashboardWorkspaces(roles:readonly StaffRole[]){
 const visible=new Set(visibleAdminNavigation(roles).flatMap(group=>group.items.map(item=>item.href)));
 return featured.filter(href=>visible.has(href));
}
