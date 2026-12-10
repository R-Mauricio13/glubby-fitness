import { Redirect } from 'expo-router';

/** Where Google's page returns to. The sign-in itself finishes in src/lib/auth.ts; this only avoids a "not found" screen. */
export default function Auth() { return <Redirect href="/account" />; }
