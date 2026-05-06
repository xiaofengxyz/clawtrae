"use client";

import { useEffect, useState } from "react";
import {
  type SlaStatus,
  type TicketStatus,
  formatTimeRemaining,
  getSlaStatusColor,
  getSlaStatusLabel,
  calculateSlaStatus,
} from "@/lib/tickets";

interface SlaCountdownProps {
  initialTimeRemaining: number;
  initialStatus: SlaStatus;
  deadline: Date;
  ticketStatus: TicketStatus;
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
    const updateCountdown = () => {
      const sla = calculateSlaStatus({
        deadline,
        status: ticketStatus,
      });
      setTimeRemaining(sla.timeRemaining);
      setStatus(sla.status);
    };

    updateCountdown();
    
    if (ticketStatus === "RESOLVED" || ticketStatus === "CLOSED" || ticketStatus === "PAUSED") {
      return;
    }

    const interval = setInterval(updateCountdown, 60000);

    return () => clearInterval(interval);
  }, [deadline, ticketStatus]);

  return (
    <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium ${getSlaStatusColor(status)}`}>
      <span>{getSlaStatusLabel(status)}</span>
      {status !== "RESOLVED" && (
        <span>· {formatTimeRemaining(timeRemaining)}</span>
      )}
    </div>
  );
}
