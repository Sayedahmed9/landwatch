import "./globals.css";
import type { Metadata } from "next";
import { NavBar } from "@/components/NavBar";

export const metadata: Metadata = {
  title: "LANDWATCH — Land acquisition delay risk",
  description: "Predictive analytics for early detection of land acquisition delays",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-slate-50 antialiased">
        <NavBar />

        <div className="flex-1">{children}</div>

        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p>
              LANDWATCH · SIH26017 · Decision support for a human officer, not a decision-maker.
            </p>
            <p>
              Made by <span className="font-medium text-slate-700">Sayed Ahmed</span> · All data
              shown is synthetic and labelled as such.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
