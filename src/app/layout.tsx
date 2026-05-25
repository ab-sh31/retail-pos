import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/app/providers";
import { ToastViewport } from "@/hooks/use-toast";
import TopBar from "@/components/TopBar";
import TabbedNav from "@/components/TabbedNav";

export const metadata: Metadata = {
  title: "Retail POS",
  description: "Cashier station for sales and returns.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-surface text-ink">
        {/* Pre-hydration theme script — applies .dark class before paint so
            we never flash the light theme. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('pos-theme');if(!t){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}if(t==='dark'){document.documentElement.classList.add('dark');}}catch(e){}})();`,
          }}
        />
        <Providers>
          <div className="sticky top-0 z-30">
            <TopBar />
          </div>
          <div className="sticky top-14 z-20">
            <TabbedNav />
          </div>
          <main className="flex-1 overflow-auto">{children}</main>
          <ToastViewport />
        </Providers>
      </body>
    </html>
  );
}
