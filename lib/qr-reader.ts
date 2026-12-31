export type QrReader = (video: HTMLVideoElement) => Promise<string | null>;

// BarcodeDetector ainda não tem tipos oficiais na lib DOM do TypeScript.
interface BarcodeDetectorConstructor {
  new (options: { formats: string[] }): { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> };
  getSupportedFormats(): Promise<string[]>;
}

// Lado maior da imagem analisada: suficiente pra ler o QR da comanda sem
// travar celular simples.
const MAX_FRAME_SIZE = 640;

// Usa o leitor nativo quando o navegador tem (Chrome no Android). Nos outros,
// inclusive todos os do iPhone, baixa um leitor em JavaScript só nessa hora.
export async function createQrReader(): Promise<QrReader> {
  const NativeDetector = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
  if (NativeDetector) {
    const formats = await NativeDetector.getSupportedFormats().catch(() => [] as string[]);
    if (formats.includes('qr_code')) {
      const detector = new NativeDetector({ formats: ['qr_code'] });
      return async (video) => (await detector.detect(video))[0]?.rawValue ?? null;
    }
  }

  const { default: jsQR } = await import('jsqr');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas indisponível.');

  return async (video) => {
    if (!video.videoWidth) return null; // câmera ainda abrindo
    const scale = Math.min(1, MAX_FRAME_SIZE / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    context.drawImage(video, 0, 0, width, height);
    const frame = context.getImageData(0, 0, width, height);
    return jsQR(frame.data, width, height, { inversionAttempts: 'dontInvert' })?.data ?? null;
  };
}
