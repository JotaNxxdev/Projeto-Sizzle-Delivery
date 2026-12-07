'use client';

import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import FileUpload from '@/components/ui/FileUpload';

export default function MenuItemImageField({ initialUrl }: { initialUrl?: string | null }) {
  const { showToast } = useToast();
  const [preview, setPreview] = useState(initialUrl ?? '');
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  async function handleFileSelect(file: File) {
    // Preview instantâneo local — o upload de verdade acontece em paralelo,
    // sem nunca guardar o arquivo inteiro em base64 no formulário (mesmo
    // padrão de RestaurantSettingsForm).
    setPreview(URL.createObjectURL(file));
    setUploading(true);
    try {
      const uploadData = new FormData();
      uploadData.set('file', file);
      const response = await fetch('/api/upload', { method: 'POST', body: uploadData });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || 'Não foi possível enviar a imagem.');
      setUploadedUrl(body.url);
    } catch (err) {
      console.error('[Sizzle] Erro ao enviar foto do prato:', err);
      const message = err instanceof Error ? err.message : 'Não foi possível enviar a imagem.';
      showToast(message, 'error');
      setPreview(initialUrl ?? '');
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      {uploadedUrl && <input type="hidden" name="imageUrl" value={uploadedUrl} />}
      <FileUpload label="Foto do prato" previewUrl={preview || null} loading={uploading} onFileSelect={handleFileSelect} />
    </>
  );
}
