import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  weight: ["400", "500", "600"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://apex-livid-six.vercel.app"),
  title: "APEX — Local-first Python agent framework with snapshot rollback",
  description:
    "A local-first Python orchestration framework that compiles goals into dependency-ordered Task DAGs, runs multi-file edits inside guarded sandboxes, and restores clean state from SHA-256 snapshots on failure.",
  keywords: [
    "APEX agent framework",
    "Python agent orchestration",
    "Task DAG",
    "AgentHarness rollback",
    "CodeCompass AST",
    "local-first AI agent",
    "Ollama agent framework",
  ],
  authors: [{ name: "Qambar", url: "https://github.com/Qambar-dev-0207" }],
  openGraph: {
    title: "APEX — Local-first Python agent framework with snapshot rollback",
    description:
      "Compile engineering goals into Task DAGs, edit files atomically, and roll back failed mutations from pre-write snapshots.",
    type: "website",
    url: "https://apex-livid-six.vercel.app",
    siteName: "APEX Agent Framework",
  },
  twitter: {
    card: "summary_large_image",
    title: "APEX — Local-first Python agent framework",
    description:
      "Task DAG orchestration, guarded file edits, and automatic snapshot rollback in Python.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} dark scroll-smooth`}>
      <body className="bg-[#0A0B0D] text-[#EEF0F5] antialiased selection:bg-[#FF5A26] selection:text-[#0A0B0D] min-h-screen overflow-x-hidden font-sans">
        {children}
      </body>
    </html>
  );
}
