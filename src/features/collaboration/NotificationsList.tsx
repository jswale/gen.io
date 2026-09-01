"use client";

import { useEffect, useState } from "react";
import { messages } from "@/i18n/messages";
import { Card } from "@/features/ui/Card";
import { Button } from "@/features/ui/Button";

type Notification = {
  id: string;
  type: string;
  title: string;
  read: boolean;
  createdAt: string;
};

export function NotificationsList() {
  const [notifications, setNotifications] = useState<Notification[] | null>(null);

  useEffect(() => {
    fetch("/api/v1/notifications")
      .then((r) => r.json())
      .then((body: { notifications: Notification[] }) =>
        setNotifications(body.notifications),
      )
      .catch(() => setNotifications([]));
  }, []);

  async function handleRead(id: string) {
    await fetch("/api/v1/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setNotifications((prev) =>
      prev?.map((n) => (n.id === id ? { ...n, read: true } : n)) ?? [],
    );
  }

  if (notifications === null) return null;

  return (
    <Card data-testid="notifications-list">
      <h3 className="card-title">{messages.collaboration.notificationsTitle}</h3>
      {notifications.length === 0 ? (
        <p className="empty-state">{messages.collaboration.notificationsEmpty}</p>
      ) : (
        <ul className="list-clean">
          {notifications.map((n) => (
            <li key={n.id}>
              <Card padded={false} className={`list-item ${n.read ? "is-read" : ""}`}>
                <span className="list-item-name">{n.title}</span>
                {!n.read && (
                  <Button variant="ghost" onClick={() => handleRead(n.id)}>
                    {messages.collaboration.markRead}
                  </Button>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}