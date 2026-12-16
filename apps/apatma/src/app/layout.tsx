import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { AuthProvider } from "../context/AuthContext";
import { ThemeProvider } from "../context/ThemeContext";
import { DataProvider } from "../context/DataContext";
import { Sidebar } from "../components/Sidebar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});


export const metadata: Metadata = {
  title: "Apatma",
  description: "Real-time tenant records, leases, and unit allocation powered by Supabase.",
  icons: {
    icon: "/logo-centered.png",
    shortcut: "/logo-centered.png",
    apple: "/logo-centered.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <Script
          id="extension-and-theme-guard"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              try {
                var filterExtErr = function(e) {
                  var src = (e && (e.filename || (e.reason && (e.reason.stack || e.reason.message)))) || '';
                  var msg = (e && (e.message || (e.reason && (e.reason.message || e.reason)))) || String(e || '');
                  if (
                    src.indexOf('chrome-extension://') !== -1 ||
                    src.indexOf('moz-extension://') !== -1 ||
                    msg.indexOf('MetaMask') !== -1 ||
                    msg.indexOf('inpage.js') !== -1 ||
                    msg.indexOf('Failed to connect to MetaMask') !== -1
                  ) {
                    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
                    if (e.preventDefault) e.preventDefault();
                    return true;
                  }
                };
                window.addEventListener('error', filterExtErr, true);
                window.addEventListener('unhandledrejection', filterExtErr, true);

                var s = localStorage.getItem('apatma_theme');
                if (s === 'dark') {
                  document.documentElement.classList.add('dark');
                } else {
                  document.documentElement.classList.remove('dark');
                }
              } catch (e) {}
            `,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <ThemeProvider>
          <AuthProvider>
            <DataProvider>
              <Sidebar>{children}</Sidebar>
            </DataProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
