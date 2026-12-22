import { getToken, onMessage } from "firebase/messaging";
import { getMessaging, isSupported } from "firebase/messaging";
import app from "../lib/firebase";

let messagingPromise: ReturnType<typeof getMessaging> | null = null;

async function getMessagingInstance() {
  if (typeof window === "undefined") return null;

  try {
    if (!(await isSupported())) return null;
    if (!messagingPromise) {
      messagingPromise = getMessaging(app);
    }
    return messagingPromise;
  } catch {
    return null;
  }
}

export function getNotificationPermission():
  NotificationPermission | "unsupported" {
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission;
}

export async function registerFcmDeviceToken(userId: string) {
  if (typeof Notification === "undefined") {
    return { ok: false, message: "Notifications are not supported." };
  }

  try {
    const permission = await Notification.requestPermission();

    if (permission !== "granted") {
      return { ok: false, message: "Notification permission denied." };
    }

    const messaging = await getMessagingInstance();

    if (!messaging) {
      return { ok: true, mode: "browser", message: "Browser notifications enabled." };
    }

    return {
      ok: true,
      mode: "browser",
      message: "Browser notifications enabled.",
    };
  } catch {
    return { ok: false, message: "Could not enable notifications." };
  }
}

export async function unregisterFcmDeviceToken(_userId: string) {
  return;
}

export async function showLocalNotification({
  title,
  body,
  tag,
}: {
  title: string;
  body: string;
  tag?: string;
}) {
  if (
    typeof Notification === "undefined" ||
    Notification.permission !== "granted"
  ) return false;

  try {
    new Notification(title, { body, tag });
    return true;
  } catch {
    return false;
  }
}

export async function subscribeForegroundFcm(
  callback: (payload: any) => void
) {
  const messaging = await getMessagingInstance();

  if (!messaging) return () => {};

  return onMessage(messaging, callback);
}
