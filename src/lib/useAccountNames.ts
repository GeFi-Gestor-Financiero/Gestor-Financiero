import { useEffect, useRef, useState } from "react";
import type { Account } from "../types";
import { writeMessage } from "./writeErrors";

type Rename = { id: string; original: string; name: string };
type Writer = (account: Account, name: string, delta: number) => Promise<void>;

// Keep pending labels separate from the ledger and its Firestore cache.
export function useAccountNames(owner: string, raw: Account[], write: Writer) {
  const prefix = "gefi:rename:" + owner + ":";
  const [revision, refresh] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const running = useRef(new Set<string>());
  const writer = useRef(write);
  writer.current = write;
  const reload = () => refresh((n) => n + 1);
  useEffect(() => {
    const storage = (e: StorageEvent) => {
      if (e.key?.startsWith(prefix)) reload();
    };
    const resume = () => { if (!document.hidden) reload(); };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("storage", storage);
    window.addEventListener("online", reload);
    const timer = setInterval(reload, 3600000);
    return () => {
      window.removeEventListener("storage", storage);
      window.removeEventListener("online", reload);
      document.removeEventListener("visibilitychange", resume);
      clearInterval(timer);
    };
  }, [prefix]);
  const pending = new Map<string, Rename>();
  for (const a of raw) {
    try {
      const r = JSON.parse(localStorage.getItem(prefix + a.id) || "null");
      if (
        r?.id === a.id &&
        typeof r.name === "string" &&
        typeof r.original === "string"
      )
        pending.set(a.id, r);
    } catch {}
  }
  const accounts = raw.map((a) => {
    const r = pending.get(a.id);
    return r && a.nombre === r.original ? { ...a, nombre: r.name } : a;
  });
  const signature = JSON.stringify(raw.map((a) => [a.id, a.nombre]));
  useEffect(() => {
    for (const a of raw) {
      const r = pending.get(a.id);
      if (!r) continue;
      const key = prefix + a.id;
      if (r.name === a.nombre) {
        localStorage.removeItem(key);
        reload();
        continue;
      }
      if (
        running.current.has(key) ||
        !navigator.onLine ||
        a.nombre !== r.original ||
        raw.some(
          (b) =>
            b.id !== a.id &&
            b.nombre.trim().toLowerCase() === r.name.toLowerCase(),
        )
      )
        continue;
      running.current.add(key);
      setErrors((prev) => ({ ...prev, [key]: "" }));
      // Only a matching snapshot confirms the change, never an optimistic label.
      writer
        .current(a, r.name, 0)
        .catch((error) => {
          setErrors((prev) => ({
            ...prev,
            [key]: writeMessage(error, "No se pudo sincronizar el nombre."),
          }));
        })
        .finally(() => running.current.delete(key));
    }
  }, [prefix, signature, revision]);
  function rename(a: Account, name: string) {
    const key = prefix + a.id;
    if (running.current.has(key))
      throw Error("Esperá a que termine el cambio de nombre.");
    const original = pending.get(a.id)?.original ?? a.nombre;
    if (raw.find((b) => b.id === a.id)?.nombre !== original)
      throw Error("La cuenta cambió. Volvé a abrir la edición.");
    try {
      if (original === name) localStorage.removeItem(key);
      else
        localStorage.setItem(key, JSON.stringify({ id: a.id, original, name }));
    } catch {
      throw Error("No se pudo guardar el nombre en este dispositivo.");
    }
    reload();
  }
  function discard(id: string) {
    if (!running.current.has(prefix + id)) {
      localStorage.removeItem(prefix + id);
      reload();
    }
  }
  return {
    accounts,
    rename,
    pending,
    reload,
    discard,
    error: (id: string) => errors[prefix + id],
  };
}
