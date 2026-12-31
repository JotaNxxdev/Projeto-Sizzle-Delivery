import { describe, expect, it } from 'vitest';
import { detectImageType } from './image-type';

const text = (value: string) => new TextEncoder().encode(value);

describe('detectImageType', () => {
  it('reconhece os formatos aceitos', () => {
    expect(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe('image/jpeg');
    expect(detectImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.mime).toBe('image/png');
    expect(detectImageType(text('GIF89a...'))?.mime).toBe('image/gif');
    expect(detectImageType(text('RIFF1234WEBPVP8 '))?.mime).toBe('image/webp');
  });

  it('recusa o que não é imagem, inclusive vazio', () => {
    expect(detectImageType(text('<script>alert(1)</script>'))).toBeNull();
    expect(detectImageType(text('<svg onload=alert(1)>'))).toBeNull();
    expect(detectImageType(text('RIFF1234WAVEfmt '))).toBeNull();
    expect(detectImageType(new Uint8Array())).toBeNull();
  });
});
