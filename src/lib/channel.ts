import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

let warned = false;

/**
 * Create an Android notification channel and return its id, or undefined if there isn't one to use. Schedule with
 * what this returns: without an id the notification goes to Expo's own channel (default sound and vibration).
 * Every channel call fails in Expo Go for Android on SDK 58 (github.com/expo/expo/issues/53907); the APK isn't affected.
 */
export async function ensureChannel(id: string, channel: Notifications.NotificationChannelInput) {
  if (Platform.OS !== 'android') return undefined;
  try {
    await Notifications.setNotificationChannelAsync(id, channel);
    return id;
  } catch (e) {
    if (!warned) console.log(`Notification channel "${id}" not created, using Expo's default:`, e);
    warned = true;
    return undefined;
  }
}
