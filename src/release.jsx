import React, { useEffect, useState } from "react";
import {
  ArrowDownTrayIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
} from "@heroicons/react/24/outline";

function useDownload() {
  const [download, setDownload] = useState(null);
  useEffect(() => window.olivaDesktop?.onUpdateProgress?.(setDownload), []);
  return download;
}

export function ReleaseBadge({ release, open, onClick }) {
  const download = useDownload();
  const version = download?.version || release?.version;
  if (!version && !release?.error) return null;
  const label = download
    ? download.percent === 100
      ? "Validando atualização"
      : `Baixando Oliva ${version} · ${download.percent}%`
    : version
      ? "Atualização disponível"
      : "Falha na verificação de atualizações";
  const Icon = download
    ? ArrowDownTrayIcon
    : version
      ? ArrowPathIcon
      : ExclamationCircleIcon;
  return (
    <button
      className="release-badge"
      data-error={!version || undefined}
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={open}
      title={
        version && !download ? `Oliva ${version} pronto para instalar` : label
      }
      onClick={onClick}
    >
      <Icon aria-hidden="true" />
      {version && (
        <span>
          {download
            ? download.percent === 100
              ? "Validando…"
              : `${download.percent}%`
            : `Atualizar · ${version}`}
        </span>
      )}
    </button>
  );
}

const announced = new Set();
export function ReleaseNotice({ release, hidden }) {
  const version = release?.version;
  const [visible, setVisible] = useState(null);
  useEffect(() => {
    if (!version || hidden || announced.has(version)) return;
    announced.add(version);
    setVisible(version);
    const timer = setTimeout(() => setVisible(null), 6000);
    return () => {
      clearTimeout(timer);
      setVisible(null);
    };
  }, [version, hidden]);
  if (hidden || !version || visible !== version) return null;
  return (
    <div role="status" className="toast release-notice">
      <CheckCircleIcon aria-hidden="true" />
      <div>
        Oliva {version} pronto para instalar
        {release.automatic && (
          <small>Instalação na próxima abertura.</small>
        )}
      </div>
    </div>
  );
}

export function ReleaseSummary({
  release,
  checking,
  installing,
  installError,
  reason,
}) {
  const download = useDownload();
  const busy = checking || installing || download;
  const error = !busy && (installError || release?.error);
  const version = download?.version || release?.version;
  const Icon = error
    ? ExclamationCircleIcon
    : busy
      ? ArrowPathIcon
      : CheckCircleIcon;
  const title = installing
    ? "Instalando atualização"
    : download
      ? download.percent === 100
        ? "Validando atualização"
        : "Baixando atualização"
      : checking
        ? "Verificando atualizações"
        : error
          ? installError
            ? "Instalação interrompida"
            : "Falha na verificação"
          : version
            ? "Pronta para instalar"
            : "Oliva atualizado";
  const detail = installing
    ? "O Oliva vai reiniciar."
    : busy
      ? null
      : error ||
        (version &&
          (reason ||
            (release.automatic
              ? "Reinicie agora ou deixe a instalação para a próxima abertura do Oliva."
              : "Ao atualizar, o Oliva vai reiniciar.")));
  return (
    <div className="release-summary" data-error={!!error || undefined}>
      <div className="release-heading" role="status">
        <Icon
          aria-hidden="true"
          className={busy ? "release-spin" : undefined}
        />
        <div>
          <strong>{title}</strong>
          <small>
            {[
              version || release?.current,
              download ? "GitHub Releases" : release?.source,
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </div>
      </div>
      {download && (
        <div className="release-progress">
          <progress
            max="100"
            value={download.percent}
            aria-label="Download da atualização"
          />
          <span>{download.percent}%</span>
        </div>
      )}
      {detail && <p>{detail}</p>}
    </div>
  );
}
