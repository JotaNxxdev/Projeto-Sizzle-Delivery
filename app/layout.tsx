import type { Metadata, Viewport } from 'next';
import { GeistSans } from 'geist/font/sans';
import './theme.css';
import './globals.css';
import { CartProvider } from '@/contexts/CartContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { ConfirmProvider } from '@/contexts/ConfirmContext';
import { FavoritesProvider } from '@/contexts/FavoritesContext';
import BottomNav from '@/components/BottomNav';
import ServiceWorkerRegister from '@/components/ServiceWorkerRegister';

export const metadata: Metadata = {
  title: 'Sizzle | Delivery',
  description: 'Peça comida dos melhores restaurantes perto de você.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icons/icon-192.png',
    apple: '/icons/icon-192.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#fdfbf8',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-br" className={GeistSans.variable}>
      <body>
        <ServiceWorkerRegister />
        <ToastProvider>
          <ConfirmProvider>
            <CartProvider>
              <FavoritesProvider>
                <div id="app-container">{children}</div>
                <BottomNav />
              </FavoritesProvider>
            </CartProvider>
          </ConfirmProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
