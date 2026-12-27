// ===========================================================================
// src/components/Layout.jsx
// The menu, and the space for it, around every page of a signed-in user. It is
// one menu: src/index.css puts it at the bottom on phones and at the top on
// laptops, and hides it on phones while the add/edit form is open.
// ===========================================================================

import { NavLink, useLocation } from "react-router-dom";
import { Bell, CalendarDays, Settings } from "lucide-react";
import Button from "./Button";
import { COLORS } from "../theme/colors";

const LINKS = [
  { to: "/calendar", text: "Calendar", Icon: CalendarDays },
  { to: "/reminders/list", text: "Reminders", Icon: Bell },
  { to: "/settings", text: "Settings", Icon: Settings },
];

export default function Layout({ children }) {
  const { pathname } = useLocation();
  const onForm = pathname === "/reminders/add";
  return (
    <div className={onForm ? "layout layout-form" : "layout"}>
      <header
        className="menu"
        style={{ background: COLORS.white, borderColor: COLORS.border }}
      >
        <div className="menu-inner">
          <span
            className="menu-name"
            style={{ fontWeight: 600, color: COLORS.navy }}
          >
            <img
              src="/icons/icon-192.png"
              alt=""
              width="32"
              height="32"
              style={{ borderRadius: "8px" }}
            />
            Ninaivootal
          </span>
          {/* NavLink adds aria-current="page" to the page that is open. */}
          <nav className="menu-links" aria-label="Menu">
            {LINKS.map(({ to, text, Icon }) => (
              <NavLink
                key={to}
                to={to}
                className="menu-link"
                style={({ isActive }) => ({
                  color: isActive ? COLORS.primary : COLORS.textMuted,
                  background: isActive ? COLORS.primaryBg : "transparent",
                  fontWeight: isActive ? 600 : 500,
                })}
              >
                <Icon size={22} aria-hidden="true" />
                {text}
              </NavLink>
            ))}
          </nav>
          <div className="menu-add">
            <Button kind="main" to="/reminders/add">
              + Add
            </Button>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
