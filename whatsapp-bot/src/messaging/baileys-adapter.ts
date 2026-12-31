import path from 'node:path';
import makeWASocket, { DisconnectReason, fetchLatestBaileysVersion, useMultiFileAuthState } from 'baileys';
import type { WASocket } from 'baileys';
import qrcodeTerminal from 'qrcode-terminal';
import { normalizeWhatsappPhone, toWhatsappJid } from '../wa-phone';
import type { IncomingMessage, MessagingAdapter } from './adapter';

export interface BaileysAdapterOptions {
  restaurantId: string;
  sessionsRoot: string;
  // Se não for passado, o QR Code é só impresso no terminal (uso pelo
  // scripts/connect.ts). O index.ts (bootstrap de todos os restaurantes)
  // normalmente já espera a sessão existir — ver README sobre o pareamento.
  onQr?: (qr: string) => void;
  // Disparado quando a conexão realmente abre (pareamento concluído) — usado
  // por scripts/connect.ts pra saber a hora certa de encerrar o processo,
  // em vez de um tempo fixo que pode expirar antes da pessoa escanear.
  onOpen?: () => void;
}

function extractText(message: NonNullable<import('baileys').WAMessage['message']>): string | null {
  return message.conversation ?? message.extendedTextMessage?.text ?? null;
}

// A biblioteca escreve muito log interno, que esconderia o QR Code e os
// avisos do próprio robô.
const silentLogger = {
  level: 'silent',
  child: () => silentLogger,
  trace: () => {},
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const FIRST_RETRY_MS = 3 * 1000;
const MAX_RETRY_MS = 5 * 60 * 1000;

export class BaileysAdapter implements MessagingAdapter {
  private socket: WASocket | null = null;
  private connected = false;
  private failedAttempts = 0;
  private handler: ((message: IncomingMessage) => Promise<void>) | null = null;

  constructor(private readonly options: BaileysAdapterOptions) {}

  onMessage(handler: (message: IncomingMessage) => Promise<void>): void {
    this.handler = handler;
  }

  async start(): Promise<void> {
    const authFolder = path.join(this.options.sessionsRoot, this.options.restaurantId);
    const { state, saveCreds } = await useMultiFileAuthState(authFolder);
    const { version } = await fetchLatestBaileysVersion();

    const socket = makeWASocket({
      auth: state,
      version,
      printQRInTerminal: false,
      logger: silentLogger,
      // Senão o celular entende que a pessoa está no computador e para de
      // tocar as notificações dela.
      markOnlineOnConnect: false,
    });
    this.socket = socket;

    socket.ev.on('creds.update', saveCreds);

    socket.ev.on('connection.update', (update) => {
      if (update.qr) {
        if (this.options.onQr) {
          this.options.onQr(update.qr);
        } else {
          qrcodeTerminal.generate(update.qr, { small: true });
        }
      }

      if (update.connection === 'open') {
        console.log(`[Bot ${this.options.restaurantId}] Conectado ao WhatsApp.`);
        this.connected = true;
        this.failedAttempts = 0;
        this.options.onOpen?.();
      }

      if (update.connection === 'close') {
        this.connected = false;
        const statusCode = (update.lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output
          ?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;

        if (loggedOut) {
          console.error(
            `[Bot ${this.options.restaurantId}] Sessão deslogada pelo WhatsApp — é preciso escanear o QR Code de novo (ver README, "npm run connect").`
          );
          return;
        }

        // O próprio WhatsApp pede uma reconexão imediata logo após o QR Code.
        if (statusCode === DisconnectReason.restartRequired) {
          this.reconnect(0);
          return;
        }

        // Espera cada vez mais: insistir várias vezes por segundo, com a
        // internet fora, é o tipo de coisa que faz o WhatsApp bloquear.
        const delay = Math.min(FIRST_RETRY_MS * 2 ** this.failedAttempts, MAX_RETRY_MS);
        this.failedAttempts += 1;
        console.warn(`[Bot ${this.options.restaurantId}] Conexão caiu, tentando de novo em ${Math.round(delay / 1000)}s.`);
        this.reconnect(delay);
      }
    });

    socket.ev.on('messages.upsert', ({ messages, type }) => {
      if (type !== 'notify') return;

      for (const msg of messages) {
        if (!msg.message || msg.key.fromMe) continue;

        const jid = msg.key.remoteJid;
        const messageId = msg.key.id;
        if (!jid || !messageId) continue;
        // Ignora grupos e o status do WhatsApp — o bot só atende conversa
        // individual.
        if (jid.endsWith('@g.us') || jid === 'status@broadcast') continue;

        const text = extractText(msg.message);
        if (text === null) continue;

        const incoming: IncomingMessage = {
          waJid: jid,
          // Conta nova pode vir com um endereço interno (@lid) no lugar do
          // telefone; aí o telefone de verdade está no campo alternativo.
          phone: normalizeWhatsappPhone(jid.endsWith('@lid') ? (msg.key.remoteJidAlt ?? jid) : jid),
          text,
          messageId,
        };

        if (this.handler) {
          this.handler(incoming).catch((err) =>
            console.error(`[Bot ${this.options.restaurantId}] Erro ao processar mensagem de ${incoming.phone}:`, err)
          );
        }
      }
    });
  }

  private reconnect(delayMs: number): void {
    setTimeout(() => {
      this.start().catch((err) => {
        console.error(`[Bot ${this.options.restaurantId}] Erro ao reconectar:`, err);
        this.failedAttempts += 1;
        this.reconnect(Math.min(FIRST_RETRY_MS * 2 ** this.failedAttempts, MAX_RETRY_MS));
      });
    }, delayMs);
  }

  isConnected(): boolean {
    return this.connected;
  }

  // Pergunta ao WhatsApp em vez de montar o endereço na mão: conta antiga no
  // Brasil pode estar registrada sem o nono dígito, e a mensagem se perderia.
  async findJid(phone: string): Promise<string | null> {
    if (!this.socket) throw new Error('Socket do WhatsApp ainda não conectado.');
    const results = await this.socket.onWhatsApp(toWhatsappJid(phone));
    // Sem resposta é falha de rede, não "número sem conta".
    if (!results) throw new Error('O WhatsApp não respondeu à consulta do número.');
    return results.find((result) => result.exists)?.jid ?? null;
  }

  async sendText(waJid: string, text: string): Promise<void> {
    if (!this.socket) throw new Error('Socket do WhatsApp ainda não conectado.');
    await this.socket.sendMessage(waJid, { text });
  }
}
