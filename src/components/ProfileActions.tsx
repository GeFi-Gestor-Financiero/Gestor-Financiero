import React, { useEffect, useRef, useState } from "react";
import { Download, LayoutTemplate, Trash2, UserRoundX, X } from "lucide-react";
import { writeMessage } from "../lib/writeErrors";

export type ProfileAction = "backup" | "reset" | "delete";

const actions = {
  backup: {
    label: "Descargar una copia",
    description:
      "Se descargará un archivo JSON con todos tus movimientos de GeFi, incluidos los que están en la papelera o pendientes de sincronización. El archivo contiene información financiera personal.",
    confirm: "Descargar copia",
    icon: Download,
  },
  reset: {
    label: "Borrar datos",
    description:
      "Se borrarán tus movimientos, cuentas de dinero, préstamos, gastos fijos y cierres de GeFi. Tus ajustes volverán a sus valores iniciales y podrás seguir iniciando sesión. Esta acción es irreversible.",
    confirm: "Borrar mis datos",
    icon: Trash2,
  },
  delete: {
    label: "Borrar cuenta",
    description:
      "Se borrarán tus datos y tu cuenta de GeFi, y se cerrará tu sesión. Tu cuenta de Google y los servicios financieros externos seguirán disponibles. Esta acción es irreversible.",
    confirm: "Borrar mi cuenta",
    icon: UserRoundX,
  },
};

export default function ProfileActions({
  name,
  email,
  close,
  openClassic,
  execute,
}: {
  name: string;
  email?: string;
  close: () => void;
  openClassic: () => void;
  execute: (action: ProfileAction) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const working = useRef(false);
  const [action, setAction] = useState<ProfileAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const selected = action ? actions[action] : null;
  async function confirm() {
    if (!action || working.current) return;
    working.current = true;
    setBusy(true);
    setError("");
    try {
      await execute(action);
      close();
    } catch (error) {
      setError(
        writeMessage(
          error,
          "No se pudo completar la acción. Revisá la conexión e intentá nuevamente.",
        ),
      );
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="profile-dialog"
      aria-labelledby="profile-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!working.current) close();
      }}
    >
      <header>
        <h2 id="profile-dialog-title">{selected?.label || "Tu perfil"}</h2>
        <button
          type="button"
          autoFocus
          aria-label="Cerrar"
          disabled={busy}
          onClick={close}
        >
          <X />
        </button>
      </header>
      {selected ? (
        <>
          <p>{selected.description}</p>
          {error && <p role="alert">{error}</p>}
          <div className="profile-confirm">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setAction(null);
                setError("");
              }}
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={busy}
              className={action === "backup" ? "primary" : "profile-danger"}
              onClick={confirm}
            >
              {busy ? "Procesando…" : selected.confirm}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            {name}
            {email && (
              <>
                <br />
                <span>{email}</span>
              </>
            )}
          </p>
          <div className="profile-options">
            <button type="button" onClick={openClassic}>
              <LayoutTemplate /> Volver al diseño clásico
            </button>
            {(Object.keys(actions) as ProfileAction[]).map((key) => {
              const { icon: Icon, label } = actions[key];
              return (
                <button type="button" key={key} onClick={() => setAction(key)}>
                  <Icon />
                  {label}
                </button>
              );
            })}
          </div>
        </>
      )}
    </dialog>
  );
}
