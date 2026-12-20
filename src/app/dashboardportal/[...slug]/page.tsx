"use client";
import React, { useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Box, Breadcrumbs, Link, Typography } from "@mui/material";
import { useSidebarContext, type MenuItem } from "@/components/dashboard/sidebarContext";
import { normalisePortalPath } from "@/utils/portalPermissions";

/**
 * Fallback for a portal menu / submenu whose page is not built yet: Next.js serves this catch-all for any
 * /dashboardportal/... path no real page matches (real pages are more specific and always win), so the user
 * sees the menu's name instead of a 404. The name and its parents come from the menus the top bar loaded.
 */
export default function MenuPlaceholderPage() {
  const pathname = usePathname();
  const router = useRouter();
  const { availableMenus, menuItems } = useSidebarContext();

  const { trail, children } = useMemo(() => {
    const menus: MenuItem[] = availableMenus.length ? availableMenus : menuItems;
    const path = normalisePortalPath(pathname);
    const menu = menus.find((m) => normalisePortalPath(m.menu_path) === path);
    if (!menu) return { trail: [] as MenuItem[], children: [] as MenuItem[] };
    const byId = new Map(menus.map((m) => [m.menu_id, m]));
    const chain: MenuItem[] = [menu];
    for (let p = byId.get(menu.menu_parent_id as number); p && chain.length < 10; p = byId.get(p.menu_parent_id as number)) {
      chain.unshift(p);
    }
    return { trail: chain, children: menus.filter((m) => m.menu_parent_id === menu.menu_id) };
  }, [availableMenus, menuItems, pathname]);

  // Unknown path (not a menu): title it from its last segment, e.g. ".../layoffEntry" -> "Layoff Entry".
  const last = decodeURIComponent(pathname.split("/").filter(Boolean).pop() ?? "");
  const title = trail.length
    ? trail[trail.length - 1].menu_name
    : last.replace(/[-_]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());

  return (
    <Box sx={{ p: 3 }}>
      {trail.length > 1 && (
        <Breadcrumbs sx={{ fontSize: 13 }}>
          {trail.slice(0, -1).map((m) => (
            <Typography key={m.menu_id} sx={{ fontSize: 13 }} color="text.secondary">
              {m.menu_name}
            </Typography>
          ))}
        </Breadcrumbs>
      )}
      <Typography variant="h5" sx={{ color: "secondary.main", fontWeight: "bold", mt: trail.length > 1 ? 0.5 : 0 }}>
        {title}
      </Typography>
      {children.length > 0 && (
        <Box sx={{ mt: 2, display: "flex", flexDirection: "column", gap: 0.75 }}>
          {children.map((c) =>
            c.menu_path ? (
              <Link
                key={c.menu_id}
                component="button"
                underline="hover"
                sx={{ alignSelf: "flex-start", fontSize: 14 }}
                onClick={() => router.push(`/dashboardportal/${c.menu_path}`)}
              >
                {c.menu_name}
              </Link>
            ) : (
              <Typography key={c.menu_id} sx={{ fontSize: 14 }}>
                {c.menu_name}
              </Typography>
            ),
          )}
        </Box>
      )}
    </Box>
  );
}
