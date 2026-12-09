import './globals.css';

export const metadata = {
  title: 'Sight Assistant',
  description: 'AI-based accessibility assistant for visually impaired people',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
