"use client";

import { useEffect, useState } from "react";
import {
  type SlaStatus,
  formatTimeRemaining,
  getSlaStatusColor,
} from "@/lib/tickets";

interface SlaCountdownProps {
  initialTimeRemaining: number;
  initialStatus: SlaStatus;
  deadline: Date;
  ticketStatus: string;
}

export function SlaCountdown({
  initialTimeRemaining,
  initialStatus,
  deadline,
  ticketStatus,
}: SlaCountdownProps) {
  const [timeRemaining, setTimeRemaining] = useState(initialTimeRemaining);
  const [status, setStatus] = useState(initialStatus);

  useEffect(() => {
    if (ticketStatus === "RESOLVED" || ticketStatus === "CLOSED" || ticketStatus === "PAUSED") {
      return;
    }

    const updateCountdown = () => {
      const now = new Date();
      const remaining = deadline.getTime() - now.getTime();
      setTimeRemaining(remaining);

      const totalDuration = 24 * 60 * 60 * 1000;
      if (remaining < 0) {
        setStatus("BREACHED");
      } else if (remaining < totalDuration * 0.25) {
        setStatus("WARNING");
      } else {
        setStatus("ON_TRACK");
      }
    };

    const interval = setInterval(updateCountdown, 60000);
    updateCountdown();

    return () => clearInterval(interval);
  }, [deadline, ticketStatus]);

  const getStatusLabel = (slaStatus: SlaStatus) => {
    switch (slaStatus) {
      case "BREACHED":
        return "已超时";
      case "WARNING":
        return "即将超时";
      case "ON_TRACK":
        return "正常";
      case "RESOLVED":
        return "已解决";
    }
  };

  return (
    <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium ${getSlaStatusColor(status)}`}>
      <span>{getStatusLabel(status)}</span>
      {status !== "RESOLVED" && (
        <span>· {formatTimeRemaining(timeRemaining)}</span>
      )}
    </div>
  );
}
