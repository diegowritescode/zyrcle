/**
 * Notifications (docs/adr/0008-push-notifications.md).
 *
 * - Push, sent by the API through Expo: payments and deposit reviews, which happen while the app
 *   may be closed. Needs a development or store build: Expo Go on Android has no remote push.
 * - Local, scheduled on this phone: the reminder 10 minutes before a booked turn. The wallet lives
 *   only on this phone, so every booking was made here and the phone can keep the reminders in step
 *   with the API on its own, even offline. Works in Expo Go too.
 */
import type { Booking } from "@zyrcle/client";
import { hourLabel } from "@zyrcle/client";
import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance, IosAuthorizationStatus } from "expo-notifications";
import { Platform } from "react-native";

export type PushSupport = "ok" | "web" | "emulator" | "expo-go" | "unconfigured";
export type Permission = "granted" | "denied" | "undetermined";

/** Minutes before a booked turn to remind the resident. */
export const REMINDER_MINUTES = 10;
const REMINDER_PREFIX = "turn-";

const native = Platform.OS !== "web";
const projectId: string | undefined =
  Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;

if (native) {
  // Show notifications that arrive while the app is open too: a payment is good news either way.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Where a registration for push stands. The OS permission alone says nothing about it: the app
 * can show "Activadas" while the server has no token for this phone, and then no push arrives. */
export type RegistrationStep = "device" | "expo" | "server";
export type Registration =
  | { state: "registering" }
  | { state: "registered" }
  | { state: "failed"; step: RegistrationStep; message: string };

/** How long one step of the registration may take. A step that never answers becomes a failure
 * the person can see, instead of a registration that silently never happens. */
export const REGISTRATION_STEP_TIMEOUT_MS = 20_000;

function within<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`sin respuesta en ${REGISTRATION_STEP_TIMEOUT_MS / 1000} s`)),
      REGISTRATION_STEP_TIMEOUT_MS,
    );
    promise.then(
      (value) => (clearTimeout(timer), resolve(value)),
      (error) => (clearTimeout(timer), reject(error)),
    );
  });
}

/** Whether this build can receive push notifications, and if not, why. */
export function pushSupport(): PushSupport {
  if (!native) return "web";
  if (!Device.isDevice) return "emulator";
  if (Platform.OS === "android" && isRunningInExpoGo()) return "expo-go";
  if (!projectId) return "unconfigured";
  return "ok";
}

/** Android channels, one per kind, so the resident can mute reminders and keep payments. The API
 * names them (notifications.py).
 *
 * Never throws: Expo Go on Android rejects every channel call (its build lacks the native channel
 * provider, a NullPointerException). Notifications still show there, in expo-notifications'
 * fallback channel, so a failure here must not stop the permission request. */
export async function setUpChannels(): Promise<void> {
  if (Platform.OS !== "android") return;
  const { HIGH, DEFAULT } = AndroidImportance;
  const results = await Promise.allSettled([
    Notifications.setNotificationChannelAsync("payments", { name: "Pagos", importance: HIGH, lightColor: "#10B981" }),
    Notifications.setNotificationChannelAsync("deposits", { name: "Depósitos en revisión", importance: DEFAULT }),
    Notifications.setNotificationChannelAsync("turns", { name: "Recordatorios de turno", importance: HIGH }),
    Notifications.setNotificationChannelAsync("account", { name: "Seguridad de tu cuenta", importance: HIGH }),
    // Collectors: a container passed the fill alert (docs/adr/0042).
    Notifications.setNotificationChannelAsync("collection", { name: "Contenedores llenos", importance: HIGH }),
  ]);
  const failed = results.find((r) => r.status === "rejected");
  if (failed && !isRunningInExpoGo()) {
    console.log("could not create notification channels", failed.reason);
  }
}

function toPermission(p: Notifications.NotificationPermissionsStatus): Permission {
  if (p.granted || p.ios?.status === IosAuthorizationStatus.PROVISIONAL) return "granted";
  return p.canAskAgain ? "undetermined" : "denied";
}

export async function getPermission(): Promise<Permission> {
  if (!native) return "denied";
  return toPermission(await Notifications.getPermissionsAsync());
}

export async function requestPermission(): Promise<Permission> {
  if (!native) return "denied";
  await setUpChannels();
  return toPermission(await Notifications.requestPermissionsAsync());
}

/**
 * Keeps the API told where to push this installation: once now, and again only when the OS hands
 * the app a different device token. Returns the unsubscribe function.
 *
 * Every successful native token fetch also fires the push token listeners, with the same token
 * (expo-notifications 58, PushTokenModule.kt: `promise.resolve(token); onNewToken(token)`), and
 * getExpoPushTokenAsync fetches it unless given one. Fetching again from the listener therefore
 * loops forever: the first APK sent ten registrations a second, enough to queue the app's other
 * requests behind them. So only the first call fetches, the listener passes the token it got, and
 * a token already registered is skipped.
 */
export function keepPushTokenRegistered(
  send: (expoToken: string) => Promise<unknown>,
  onStatus: (status: Registration) => void = () => {},
): () => void {
  let registered: string | null = null;
  let stopped = false;
  const register = async (device?: Notifications.DevicePushToken) => {
    let step: RegistrationStep = "device";
    try {
      const token = device ?? (await within(Notifications.getDevicePushTokenAsync()));
      const key = typeof token.data === "string" ? token.data : JSON.stringify(token.data);
      if (stopped || key === registered) return;
      registered = key;
      step = "expo";
      const expo = await within(Notifications.getExpoPushTokenAsync({ projectId, devicePushToken: token }));
      step = "server";
      if (stopped) return;
      await send(expo.data);
      if (!stopped) onStatus({ state: "registered" });
    } catch (e) {
      registered = null;
      console.warn("push registration failed", e);
      const message = (e instanceof Error ? e.message : String(e)).slice(0, 300);
      if (!stopped) onStatus({ state: "failed", step, message });
    }
  };
  const sub = Notifications.addPushTokenListener((token) => void register(token));
  onStatus({ state: "registering" });
  void register();
  return () => {
    stopped = true;
    sub.remove();
  };
}

/**
 * Make the scheduled reminders match the upcoming bookings: schedule the missing ones, cancel
 * those whose booking is gone. Idempotent, so it runs whenever the bookings change.
 */
export async function syncTurnReminders(bookings: Booking[]): Promise<void> {
  if (!native) return;
  const wanted = new Map(
    bookings.filter((b) => b.state === "upcoming").map((b) => [`${REMINDER_PREFIX}${b.id}`, b]),
  );
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const have = new Set<string>();
  for (const n of scheduled) {
    if (!n.identifier.startsWith(REMINDER_PREFIX)) continue;
    if (wanted.has(n.identifier)) have.add(n.identifier);
    else await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
  for (const [identifier, b] of wanted) {
    const at = new Date(b.starts_at).getTime() - REMINDER_MINUTES * 60_000;
    if (have.has(identifier) || at <= Date.now() + 5_000) continue;
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: `Tu turno empieza a las ${hourLabel(b.hour)}`,
        body: `${b.container_name} · ${b.site_name}. Lleva tu material separado.`,
        data: { url: "/turns", kind: "turn_reminder" },
        sound: "default",
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: "turns" },
    });
  }
}

/** A local notification a few seconds from now, so the resident can see what ours look like and
 * check that the phone shows them (sound, banner, lock screen). Works in Expo Go too. */
export async function sendTestNotification(seconds = 5): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Así te avisamos",
      body: "Cuando te paguen, si un depósito queda en revisión o antes de tu turno, te llega un aviso como este.",
      data: { url: "/account", kind: "test" },
      sound: "default",
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, channelId: "payments" },
  });
}

/**
 * Screens a notification may open (its `data.url`). Every `url` the API puts in a push must be here
 * (apps/api: notifications.py, participant.py, recovery.py, recovery_worker.py, welcome.py, fill.py,
 * payments.py), or the tap opens nothing: the collectors' fill alert (`/collect`) and the merchants'
 * payment notices (`/shop`) were missing until 2026-11-30.
 */
export const NOTIFICATION_ROUTES = new Set(["/", "/history", "/turns", "/account", "/collect", "/shop"]);

/** The screen a tapped notification opens, or null when its `data.url` is not one of ours. */
export function notificationRoute(data: Record<string, unknown> | undefined): string | null {
  const url = data?.url;
  return typeof url === "string" && NOTIFICATION_ROUTES.has(url) ? url : null;
}
