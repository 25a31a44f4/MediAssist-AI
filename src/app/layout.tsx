import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MEDIASSIST AI – All-in-One Healthcare Platform",
  description:
    "Interactive frontend prototype for MediAssist AI: Patient Registration, AI Appointment Scheduling, Smart Queue Management, Doctor Consultation, MediAssist AI, Laboratory, Pharmacy, Billing, and Hospital Business Intelligence.",
  openGraph: {
    title: "MEDIASSIST AI – All-in-One Healthcare Platform",
    description:
      "Cream Skyfall Smart Healthcare Management SaaS Dashboard Prototype.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="cream-skyfall-bg antialiased">{children}</body>
    </html>
  );
}
