import { useCallback, useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";

import { apiClient } from "../../lib/api-client";
import "./NotificationBadge.css";

const NOTIFICATION_UPDATED_EVENT = "fintech:notifications-updated";

interface NotificationBellProps {
  variant?: "topbar" | "radial";
  tabIndex?: number;
  onNavigate?: () => void;
  className?: string;
}

interface UnreadCountResponse {
  count?: number;
}

export function NotificationBell({
  variant = "topbar",
  tabIndex,
  onNavigate,
  className,
}: NotificationBellProps) {
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const response = await apiClient.get<UnreadCountResponse>(
        "notifications/unread-count",
      );

      const count = Number(response?.count);

      if (Number.isFinite(count)) {
        setUnreadCount(Math.max(0, Math.floor(count)));
      }
    } catch {
      // Pertahankan jumlah terakhir jika request gagal.
    }
  }, []);

  // Refresh saat berpindah halaman.
  useEffect(() => {
    void refreshUnreadCount();
  }, [location.pathname, refreshUnreadCount]);

  // Dengarkan perubahan notifikasi dari halaman lain.
  useEffect(() => {
    const handleNotificationsUpdated = () => {
      void refreshUnreadCount();
    };

    const handleWindowFocus = () => {
      void refreshUnreadCount();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshUnreadCount();
      }
    };

    window.addEventListener(
      NOTIFICATION_UPDATED_EVENT,
      handleNotificationsUpdated,
    );

    window.addEventListener("focus", handleWindowFocus);

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener(
        NOTIFICATION_UPDATED_EVENT,
        handleNotificationsUpdated,
      );

      window.removeEventListener("focus", handleWindowFocus);

      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshUnreadCount]);

  const badgeLabel = `${unreadCount} notifikasi belum dibaca`;

  const accessibleLabel =
    unreadCount > 0 ? `Buka notifikasi, ${badgeLabel}` : "Buka notifikasi";
  const isRadial = variant === "radial";

  return (
    <NavLink
      to="/notifications"
      className={({ isActive }) =>
        [
          "layout-notification-button topbar-notification-link inline-flex shrink-0 items-center justify-center border border-[#293440] bg-[#11161d] text-[#d3dee7] transition-colors",
          isRadial
            ? "relative size-11 rounded-full !bg-[#11161d] !text-[#baff29]"
            : "h-9 w-9 rounded-[9px] max-[600px]:hidden",
          isActive ? "is-active" : "",
          className ?? "",
        ].join(" ")
      }
      aria-label={accessibleLabel}
      title={accessibleLabel}
      tabIndex={tabIndex}
      onClick={onNavigate}
    >
      <Bell
        size={19}
        strokeWidth={1.8}
        className={isRadial ? "size-[18px]" : ""}
        aria-hidden="true"
      />

      {unreadCount > 0 && (
        <span className="topbar-notification-badge" aria-hidden="true">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </NavLink>
  );
}
