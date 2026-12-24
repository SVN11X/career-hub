import { useQuery } from "@tanstack/react-query";
import { api } from "./client";

export const SESSION_KEY = ["session"];

export function useSession() {
  return useQuery({ queryKey: SESSION_KEY, queryFn: api.getSession, retry: 1, staleTime: 60_000 });
}

/** Leave the account and remove the data this device saved for reading without signal. */
export async function signOut(): Promise<void> {
  await api.logout();
  await Promise.all((await caches.keys()).map((name) => caches.delete(name)));
  window.location.replace("/");
}
