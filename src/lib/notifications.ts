let audioCtx: AudioContext | null = null;

export function formatNewMessageCount(count: number): string {
  return count === 1 ? "1 new message" : `${count} new messages`;
}

function hasBrowserNotifications() {
  return typeof window !== "undefined" && "Notification" in window;
}

export function playNotificationSound() {
  if (typeof window === "undefined") return;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.setValueAtTime(860, now + 0.08);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.23);
  } catch {}
}

export function getNotificationPermission():
  | NotificationPermission
  | "unsupported" {
  return hasBrowserNotifications() ? Notification.permission : "unsupported";
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | "unsupported"
> {
  if (!hasBrowserNotifications()) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function showBrowserNotification(
  title: string,
  body: string,
  conversationId: string,
  onClick?: () => void
) {
  if (!hasBrowserNotifications() || Notification.permission !== "granted") {
    return;
  }

  try {
    const notif = new Notification(title, {
      body,
      tag: `chat-${conversationId}`,
    });
    notif.onclick = () => {
      window.focus();
      onClick?.();
      notif.close();
    };
    setTimeout(() => notif.close(), 5000);
  } catch {}
}
