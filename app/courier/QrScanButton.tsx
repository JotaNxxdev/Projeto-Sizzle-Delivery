'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { QrCode } from 'lucide-react';
import Button from '@/components/ui/Button';
import { createQrReader } from '@/lib/qr-reader';

const SCAN_INTERVAL_MS = 150;
// Todo código de pedido começa assim. Outro QR que passe na frente da câmera
// (Wi-Fi, cardápio de mesa) é ignorado e a leitura continua.
const ORDER_CODE_PATTERN = /^PED-[A-Z0-9]+$/i;

function subscribeNoop() {
  return () => {};
}
function hasCamera() {
  return Boolean(navigator.mediaDevices?.getUserMedia);
}
function getServerSupport() {
  return false;
}

export default function QrScanButton({ onScan }: { onScan: (code: string) => void }) {
  // useSyncExternalStore evita o mismatch de hidratação: no servidor sempre
  // retorna false, e só assume o valor real depois de montar no navegador.
  const supported = useSyncExternalStore(subscribeNoop, hasCamera, getServerSupport);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!scanning) return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function start() {
      try {
        // A câmera vem primeiro: o iPhone só libera logo depois do toque.
        const camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        stream = camera;
        const readQr = await createQrReader();
        const video = videoRef.current;
        if (cancelled || !video) {
          camera.getTracks().forEach((track) => track.stop());
          return;
        }
        video.srcObject = camera;
        await video.play();

        const scan = async () => {
          // Erro pontual em um quadro: tenta de novo no próximo.
          const value = (await readQr(video).catch(() => null))?.trim();
          if (cancelled) return;
          if (value && ORDER_CODE_PATTERN.test(value)) {
            setScanning(false);
            onScanRef.current(value);
            return;
          }
          timer = setTimeout(scan, SCAN_INTERVAL_MS);
        };
        scan();
      } catch (err) {
        if (cancelled) return;
        console.error('[Sizzle] Erro ao abrir leitor de QR code:', err);
        setScanError('Não foi possível abrir a câmera. Libere a permissão no navegador ou digite o código.');
        setScanning(false);
      }
    }

    start();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [scanning]);

  if (!supported) return null;

  return (
    <div style={{ marginBottom: 'var(--space-4)' }}>
      {!scanning ? (
        <Button
          type="button"
          variant="secondary"
          fullWidth
          size="lg"
          icon={<QrCode size={18} aria-hidden="true" />}
          onClick={() => {
            setScanError(null);
            setScanning(true);
          }}
        >
          Escanear QR code
        </Button>
      ) : (
        <div>
          <video ref={videoRef} className="qr-scanner-video" muted playsInline />
          <p className="hint-text">Aponte para o QR code da comanda.</p>
          <Button type="button" variant="secondary" fullWidth onClick={() => setScanning(false)}>
            Cancelar
          </Button>
        </div>
      )}
      {scanError && <p className="ui-field-error">{scanError}</p>}
    </div>
  );
}
