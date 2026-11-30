import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'TradeVanta', description: 'TradeVanta trading platform' };
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
 return <html lang="en"><body>{children}</body></html>;
}
