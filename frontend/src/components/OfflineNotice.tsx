import { WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

export function OfflineNotice() {
  const [offline, setOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <div role="status">
      {offline && (
        <p className="mb-4 flex items-center gap-2 rounded-[var(--radius-s)] border border-[var(--warn)]/50 bg-[var(--warn-bg)] px-4 py-2.5 text-sm font-medium text-[var(--warn)]">
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          Sin conexión. Ves lo último que cargaste y no puedes guardar cambios.
        </p>
      )}
    </div>
  );
}
