import type { Metadata } from "next";
import { ClusterProvider } from "@/components/ClusterProvider";
import { HeaderBar } from "@/components/HeaderBar";
import "./globals.css";

export const metadata: Metadata = {
  title: "PartPulse Nagpur — Industrial Spare-Part Blood Bank",
  description:
    "Zero-inventory SOS network for SMEs across Hingna MIDC, Butibori MIDC, and MIHAN Nagpur.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen overflow-x-hidden bg-slate-950 text-slate-100 antialiased">
        <ClusterProvider>
          <HeaderBar />
          <main className="mx-auto max-w-7xl px-3 py-4 sm:px-4 sm:py-5">{children}</main>
        </ClusterProvider>
      </body>
    </html>
  );
}
