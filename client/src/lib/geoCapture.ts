export interface ClientGeoPayload {
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  status: "capturado" | "negado" | "indisponivel";
}

/** Requests browser geolocation (requires HTTPS) with safe fallback status. */
export async function captureBrowserLocation(timeoutMs = 6000): Promise<ClientGeoPayload> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    return { status: "indisponivel" };
  }

  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      resolve({ status: "indisponivel" });
    }, timeoutMs + 500);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        window.clearTimeout(timer);
        resolve({
          latitude: Number(pos.coords.latitude.toFixed(7)),
          longitude: Number(pos.coords.longitude.toFixed(7)),
          accuracyMeters: Number(pos.coords.accuracy.toFixed(2)),
          status: "capturado",
        });
      },
      (err) => {
        window.clearTimeout(timer);
        resolve({
          status: err.code === err.PERMISSION_DENIED ? "negado" : "indisponivel",
        });
      },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60_000 }
    );
  });
}
