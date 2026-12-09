import './globals.css';

export const metadata = {
  title: 'VisionAid AI | Everyday vision companion',
  description: 'A camera-based accessibility assistant that describes scenes, reads text, and speaks results aloud.',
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
