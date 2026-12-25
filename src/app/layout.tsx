import type { Metadata, Viewport } from "next";
import "@fontsource/archivo-black/latin-400.css";
import "@fontsource-variable/dm-sans";
import "@fontsource/caveat/700.css";
import "./poster.css";
import "./workspace.css";
import "./globals.css";
import "./reaper.css";
import { AuthProvider } from "@/lib/auth-context";
import { ThemeProvider } from "@/components/ThemeProvider";
import { RegionProvider } from "@/lib/region-context";
import { ToastContainer } from "@/components/Toast";
import { ConfirmationDialogContainer } from "@/components/ConfirmationModal";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "https://oath-phi.vercel.app",
  ),
  title: "OATH — Keep your word",
  description:
    "Set a goal, choose your stakes and share proof with someone you trust.",
  openGraph: {
    title: "OATH — Keep your word",
    description: "Make an oath and prove you kept it.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body suppressHydrationWarning className="h-full">
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
        >
          <RegionProvider>
            <AuthProvider>
              {children}
              <ToastContainer />
              <ConfirmationDialogContainer />
            </AuthProvider>
          </RegionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
