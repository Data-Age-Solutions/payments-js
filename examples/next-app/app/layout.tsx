export const metadata = { title: "Payments example" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui", maxWidth: 480, margin: "48px auto" }}>{children}</body>
    </html>
  );
}
