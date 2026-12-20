"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box } from "@mui/material";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, Menu } from "lucide-react";
import { normalisePortalPath } from "@/utils/portalPermissions";
import { useSidebarContext, type MenuItem } from "@/components/dashboard/sidebarContext";
import { resolveMenuIcon } from "@/components/dashboard/menuIcon";
import CompanyMark from "@/components/ui/CompanyMark";
import { brand, APP_TITLE } from "@/styles/brand";

/** Navigation rail surface colours, drawn from the InfoSky brand palette. */
const rail = {
  bg: brand.navy800,
  bgHeader: brand.navy900,
  divider: brand.navy700,
  itemActive: brand.navy700,
  itemHover: "rgba(255,255,255,0.06)",
  rowHover: "#cfe6ff",
  rowHoverText: brand.navy900,
  accent: brand.green,
  text: brand.onNavy,
  textStrong: "#ffffff",
  textMuted: brand.onNavyMuted,
} as const;

const WIDTH = 232;
const STRIP_W = 18;
const CHEVRON_W = 16;
const ICON_W = 20;
const COLLAPSE_KEY = "sidebar_collapsed";

/**
 * A Material Symbols glyph. `menu_mst.menu_icon` stores ligature names for this
 * set, so the name is rendered as the element's text and the font substitutes
 * the glyph. Unknown names render nothing rather than leaking the raw word,
 * because the font is loaded with display=block.
 */
function MenuGlyph({ name, color }: { name: string; color: string }) {
  return (
    <Box
      component="span"
      aria-hidden
      className="material-symbols-outlined"
      sx={{
        width: ICON_W, flex: `0 0 ${ICON_W}px`,
        fontSize: 15, lineHeight: 1, color,
        userSelect: "none",
      }}
    >
      {name}
    </Box>
  );
}

/** Window name that marks the tab showing a menu, so a second click finds it. */
const tabNameFor = (menuPath: string) => `portal:${normalisePortalPath(menuPath)}`;

/**
 * Open a menu in its own browser tab, unless a tab for it is already open, in
 * which case that tab is brought forward as it stands (no reload, so unsaved
 * entries survive).
 *
 * `window.open("", name)` returns the existing tab with that name without
 * navigating it, or a fresh about:blank tab when there is none. Tabs are opened
 * without `noopener` on purpose: they must stay in one browsing-context group,
 * or they can't find each other by name.
 */
function openMenuTab(
  menuPath: string,
  activePath: string,
  navigateHere: (url: string) => void,
) {
  const url = `/dashboardportal/${menuPath.replace(/^\/+/, "")}`;
  const name = tabNameFor(menuPath);
  if (window.name === name) {
    // This is the menu's own tab. If it has moved on to a page inside the
    // menu (e.g. a create/edit form), go back to the menu page in place;
    // client-side, so the list keeps its filters.
    if (normalisePortalPath(menuPath) !== activePath) navigateHere(url);
    return;
  }
  const win = window.open("", name);
  if (!win) {
    window.open(url, "_blank"); // fallback if the named open was refused
    return;
  }
  let fresh = true;
  try {
    fresh = win.location.href === "about:blank";
  } catch { /* not readable: treat as fresh */ }
  if (fresh) win.location.href = url;
  win.focus();
}

interface TreeNodeProps {
  menu: MenuItem;
  depth: number;
  childrenOf: (parentId: number) => MenuItem[];
  expanded: number[];
  onToggle: (menuId: number) => void;
  activePath: string;
  showTip: (row: HTMLElement, text: string) => void;
  hideTip: () => void;
}

function TreeNode({ menu, depth, childrenOf, expanded, onToggle, activePath, showTip, hideTip }: TreeNodeProps) {
  const router = useRouter();
  const kids = childrenOf(menu.menu_id);
  const isOpen = expanded.includes(menu.menu_id);
  const isActive = Boolean(menu.menu_path) && normalisePortalPath(menu.menu_path) === activePath;
  const isSection = depth === 0;

  return (
    <>
      <Box
        onMouseEnter={(e) => showTip(e.currentTarget, menu.menu_name)}
        onMouseLeave={hideTip}
        sx={{
          display: "flex",
          alignItems: "center",
          minHeight: 26,
          pr: "8px",
          pl: `${6 + depth * 12}px`,
          position: "relative",
          background: isActive ? rail.itemActive : "transparent",
          // Light-blue highlight on hover; text, chevron and icon turn dark to stay readable.
          "&:hover": {
            background: rail.rowHover,
            "& button, & button:hover, & .material-symbols-outlined": { color: rail.rowHoverText },
          },
          // Accent bar marks the current page
          ...(isActive && {
            "&::before": {
              content: '""',
              position: "absolute",
              left: 0, top: 0, bottom: 0,
              width: "3px",
              background: rail.accent,
            },
          }),
        }}
      >
        {kids.length > 0 ? (
          <Box
            component="button"
            type="button"
            aria-label={isOpen ? `Collapse ${menu.menu_name}` : `Expand ${menu.menu_name}`}
            aria-expanded={isOpen}
            onClick={() => onToggle(menu.menu_id)}
            sx={{
              display: "flex", alignItems: "center", justifyContent: "center",
              width: CHEVRON_W, flex: `0 0 ${CHEVRON_W}px`,
              p: 0, border: "none", background: "transparent",
              color: rail.textMuted, cursor: "pointer",
              "&:hover": { color: rail.textStrong },
            }}
          >
            {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </Box>
        ) : (
          <Box sx={{ width: CHEVRON_W, flex: `0 0 ${CHEVRON_W}px` }} aria-hidden />
        )}

        <MenuGlyph
          name={resolveMenuIcon(menu)}
          color={isActive ? rail.accent : rail.textMuted}
        />

        {/* Branch nodes are both navigable and expandable: the label navigates,
            the chevron only opens. Nodes with no path just toggle. */}
        <Box
          component="button"
          type="button"
          onClick={() =>
            menu.menu_path
              ? // every menu / sub-menu opens in its own browser tab, or
                // brings that tab forward if it is already open (user, 2026-12-20)
                openMenuTab(menu.menu_path, activePath, (url) => router.push(url))
              : kids.length > 0 && onToggle(menu.menu_id)
          }
          sx={{
            flex: 1, textAlign: "left",
            px: "4px", py: "3px",
            fontSize: isSection ? 10.5 : 12,
            lineHeight: 1.35,
            letterSpacing: isSection ? "0.06em" : 0,
            textTransform: isSection ? "uppercase" : "none",
            fontWeight: isSection ? 700 : isActive ? 600 : 400,
            color: isActive ? rail.textStrong : isSection ? rail.textMuted : rail.text,
            background: "transparent", border: "none", cursor: "pointer",
            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            "&:hover": { color: rail.textStrong },
          }}
        >
          {menu.menu_name}
        </Box>
      </Box>

      {isOpen
        ? kids.map((child) => (
            <TreeNode
              key={child.menu_id}
              menu={child}
              depth={depth + 1}
              childrenOf={childrenOf}
              expanded={expanded}
              onToggle={onToggle}
              activePath={activePath}
              showTip={showTip}
              hideTip={hideTip}
            />
          ))
        : null}
    </>
  );
}

/**
 * Portal navigation tree — dark rail, chevron-expand, unlimited depth
 * (menu → sub-menu → sub-sub-menu → …), rebuilt from the flat menu list's
 * `menu_parent_id` links.
 *
 * Render-only for menu data: `ClassicTopBar` owns the menu/permission fetch and
 * expand state lives in `SidebarContext` (already persisted to localStorage).
 * The company logo (with its InfoSky fallback) comes from `CompanyMark`.
 */
export default function ClassicSidebar() {
  const pathname = usePathname();
  const {
    availableMenus, parentMenus, expandedMenus, setExpandedMenus,
    selectedCompany, selectedBranches,
  } = useSidebarContext();

  // Menus reach the context from localStorage via its lazy initialiser, so they
  // don't exist during SSR — hold the rail's body back until mount or the first
  // client render won't match the server's.
  const [mounted, setMounted] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    setMounted(true);
    try { setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1"); } catch { /* ignore */ }
  }, []);

  // Published for full-screen entry dialogs, which sit beside the rail instead
  // of covering it (see fullScreenBesideSidebar in components/ui/entryGrid).
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--portal-sidebar-w",
      `${mounted && collapsed ? STRIP_W : WIDTH}px`,
    );
  }, [mounted, collapsed]);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0"); } catch { /* ignore */ }
      return next;
    });
  }, []);

  // Children grouped once per menu list, so each render is a map lookup per node.
  const childrenByParent = useMemo(() => {
    const map = new Map<number, MenuItem[]>();
    for (const m of availableMenus ?? []) {
      if (m.menu_parent_id == null) continue;
      const list = map.get(m.menu_parent_id);
      if (list) list.push(m); else map.set(m.menu_parent_id, [m]);
    }
    return map;
  }, [availableMenus]);
  const childrenOf = useCallback(
    (parentId: number) => childrenByParent.get(parentId) ?? [],
    [childrenByParent],
  );

  // One shared name pop-up for the whole tree, moved by direct DOM writes on
  // hover. Hovering never re-renders the menu, and clicks stay as fast as before.
  const tipRef = useRef<HTMLDivElement>(null);
  const showTip = useCallback((row: HTMLElement, text: string) => {
    const tip = tipRef.current;
    if (!tip) return;
    const r = row.getBoundingClientRect();
    tip.textContent = text;
    tip.style.left = `${r.right + 6}px`;
    tip.style.top = `${r.top + r.height / 2}px`;
    tip.style.display = "block";
  }, []);
  const hideTip = useCallback(() => {
    if (tipRef.current) tipRef.current.style.display = "none";
  }, []);

  /** The menu's chain of ids from the top-level section down to the menu itself. */
  const chainTo = useCallback(
    (menuId: number | null | undefined): number[] => {
      const byId = new Map((availableMenus ?? []).map((m) => [m.menu_id, m]));
      const chain: number[] = [];
      let cur = menuId == null ? undefined : byId.get(menuId);
      while (cur && !chain.includes(cur.menu_id)) {
        chain.unshift(cur.menu_id);
        cur = cur.menu_parent_id == null ? undefined : byId.get(cur.menu_parent_id);
      }
      return chain;
    },
    [availableMenus],
  );

  // Accordion at every level: opening a menu or submenu collapses every other
  // branch, so only the path down to the selected menu stays open. Closing a
  // menu also closes everything beneath it.
  const onToggle = useCallback(
    (menuId: number) => {
      hideTip();
      setExpandedMenus((prev) => {
        if (prev.includes(menuId)) {
          const parentId = (availableMenus ?? []).find((m) => m.menu_id === menuId)?.menu_parent_id;
          return chainTo(parentId);
        }
        return chainTo(menuId);
      });
    },
    [setExpandedMenus, availableMenus, chainTo, hideTip],
  );

  const activePath = useMemo(() => normalisePortalPath(pathname), [pathname]);

  // Name this tab after the menu it shows, so clicking that menu anywhere in
  // the portal returns here instead of opening a duplicate tab, and title it
  // "<app title> - <menu name>". Pages reached inside a tab (create/edit
  // screens) keep the name and title of the menu they came from.
  const tabTitle = useRef<string | null>(null);
  useEffect(() => {
    const menu = (availableMenus ?? []).find(
      (m) => Boolean(m.menu_path) && normalisePortalPath(m.menu_path) === activePath,
    );
    if (menu) {
      window.name = tabNameFor(activePath);
      tabTitle.current = `${APP_TITLE} - ${menu.menu_name}`;
    }
    if (tabTitle.current) document.title = tabTitle.current;
  }, [activePath, availableMenus]);

  // Next.js can write the layout's plain title back after navigating, so put
  // the menu title back whenever the <title> element changes.
  useEffect(() => {
    const observer = new MutationObserver(() => {
      const title = tabTitle.current;
      if (title && document.title !== title) document.title = title;
    });
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, []);

  // On navigation, collapse everything except the branch holding the current page.
  useEffect(() => {
    hideTip();
    const active = (availableMenus ?? []).find(
      (m) => Boolean(m.menu_path) && normalisePortalPath(m.menu_path) === activePath,
    );
    if (!active) return;
    const kids = (availableMenus ?? []).some((m) => m.menu_parent_id === active.menu_id);
    const chain = chainTo(active.menu_id);
    setExpandedMenus(kids ? chain : chain.slice(0, -1));
  }, [activePath, availableMenus, chainTo, setExpandedMenus, hideTip]);

  const branchLabel = useMemo(() => {
    const picked = (selectedCompany?.branches ?? []).filter((b) => selectedBranches.includes(b.branch_id));
    if (picked.length === 0) return "";
    return picked.length === 1 ? picked[0].branch_name : `${picked.length} branches`;
  }, [selectedCompany, selectedBranches]);

  // Company/branch come from localStorage via the context's lazy initialiser, so
  // they are absent on the server and present on the client's very first render.
  // Gate them ONCE here — gating each JSX expression separately is how the title
  // attribute previously slipped through and broke hydration.
  const coName = mounted ? selectedCompany?.co_name ?? "" : "";
  const branchText = mounted ? branchLabel : "";

  if (mounted && collapsed) {
    return (
      <Box
        component="nav"
        aria-label="Portal menu"
        sx={{
          width: STRIP_W, flex: `0 0 ${STRIP_W}px`,
          background: rail.bg,
          borderRight: `1px solid ${rail.divider}`,
          display: "flex", justifyContent: "center", pt: "6px",
        }}
      >
        <Box
          component="button"
          type="button"
          onClick={toggleCollapsed}
          aria-label="Show menu"
          aria-expanded={false}
          title="Show menu"
          sx={{
            width: "100%", height: 44,
            display: "flex", alignItems: "center", justifyContent: "center",
            p: 0, border: "none", background: "transparent",
            color: rail.textMuted, cursor: "pointer",
            "&:hover": { color: rail.textStrong, background: rail.itemHover },
          }}
        >
          <Menu size={14} />
        </Box>
      </Box>
    );
  }

  return (
    <Box
      component="nav"
      aria-label="Portal menu"
      sx={{
        width: WIDTH, flex: `0 0 ${WIDTH}px`,
        display: "flex", flexDirection: "column",
        background: rail.bg,
        borderRight: `1px solid ${rail.divider}`,
        fontFamily: "'Segoe UI', Tahoma, sans-serif",
        color: rail.text,
      }}
    >
      {/* ── Company header ───────────────────────────────────────── */}
      <Box
        sx={{
          display: "flex", alignItems: "center", gap: "8px",
          px: "10px", py: "8px",
          background: rail.bgHeader,
          borderBottom: `1px solid ${rail.divider}`,
        }}
      >
        <CompanyMark size={30} navy={rail.textStrong} green={brand.greenLight} />

        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Box
            sx={{
              fontSize: 12, fontWeight: 600, color: rail.textStrong,
              overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            }}
            title={coName}
          >
            {coName || " "}
          </Box>
          <Box
            sx={{
              fontSize: 10, color: rail.textMuted,
              overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            }}
          >
            {branchText || " "}
          </Box>
        </Box>

        <Box
          component="button"
          type="button"
          onClick={toggleCollapsed}
          aria-label="Hide menu"
          aria-expanded
          title="Hide menu"
          sx={{
            display: "flex", alignItems: "center", justifyContent: "center",
            flex: "0 0 auto", p: "3px",
            border: "none", background: "transparent",
            color: rail.textMuted, cursor: "pointer",
            "&:hover": { color: rail.textStrong, background: rail.itemHover },
          }}
        >
          <Menu size={14} />
        </Box>
      </Box>

      {/* ── Menu tree ────────────────────────────────────────────── */}
      <Box
        ref={tipRef}
        role="tooltip"
        sx={{
          display: "none", position: "fixed", zIndex: 1500,
          transform: "translateY(-50%)", pointerEvents: "none",
          px: "8px", py: "4px", borderRadius: "4px",
          background: rail.rowHover, color: rail.rowHoverText,
          fontSize: 12, fontWeight: 500, whiteSpace: "nowrap",
          boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
        }}
      />

      {/* Rows move under a still cursor while scrolling, so drop the pop-up;
          the next row the cursor touches shows its own. */}
      <Box onScroll={hideTip} sx={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", py: "4px" }}>
        {!mounted ? null : parentMenus.length === 0 ? (
          <Box sx={{ px: "10px", py: "6px", fontSize: 12, color: rail.textMuted }}>(no menus)</Box>
        ) : (
          parentMenus.map((menu) => (
            <TreeNode
              key={menu.menu_id}
              menu={menu}
              depth={0}
              childrenOf={childrenOf}
              expanded={expandedMenus ?? []}
              onToggle={onToggle}
              activePath={activePath}
              showTip={showTip}
              hideTip={hideTip}
            />
          ))
        )}
      </Box>
    </Box>
  );
}
