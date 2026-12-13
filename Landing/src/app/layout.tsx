import type { Metadata } from "next";
import { Instrument_Serif, IBM_Plex_Sans, IBM_Plex_Mono, Covered_By_Your_Grace } from "next/font/google";
import { DoodleSprite } from "../components/DoodleSprite";
import "./globals.css";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  weight: "400",
  style: ["normal", "italic"],
});

const ibmSans = IBM_Plex_Sans({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
  preload: false,
  weight: ["400", "500", "600"],
});

const ibmMono = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  preload: false,
  weight: ["400", "500"],
});

const handwritten = Covered_By_Your_Grace({
  subsets: ["latin"],
  variable: "--font-note",
  display: "swap",
  preload: false,
  weight: "400",
});

const CANONICAL_URL = "https://apex-livid-six.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(CANONICAL_URL),
  title: "APEX — Local-first multi-agent Python framework with checkpoint rollback",
  description:
    "APEX plans tasks as graphs of dependent steps, routes work across local and cloud models, verifies edits against syntax and tests, and restores files from pre-write checkpoints when a step fails.",
  alternates: {
    canonical: CANONICAL_URL,
  },
  authors: [{ name: "Mohammed Qambar Syed", url: "https://github.com/Qambar-dev-0207" }],
  openGraph: {
    title: "APEX — Local-first multi-agent Python framework",
    description:
      "Plan dependent task steps, verify file edits deterministically, and restore clean checkpoints when checks fail.",
    type: "website",
    url: CANONICAL_URL,
    siteName: "APEX Agent Framework",
  },
  twitter: {
    card: "summary_large_image",
    title: "APEX — Local-first multi-agent Python framework",
    description:
      "Dependency-ordered task graphs, deterministic file checks, and pre-write checkpoint rollback in Python.",
  },
};

const SOFTWARE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareSourceCode",
  name: "APEX",
  description:
    "Local-first multi-agent Python framework that plans tasks as dependency graphs, checks edits, and restores pre-write file checkpoints on failure.",
  codeRepository: "https://github.com/Qambar-dev-0207/Apex",
  programmingLanguage: "Python",
  runtimePlatform: "Python 3.10+",
  license: "https://opensource.org/licenses/MIT",
  url: CANONICAL_URL,
  author: {
    "@type": "Person",
    name: "Mohammed Qambar Syed",
    url: "https://github.com/Qambar-dev-0207",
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
      className={`${instrumentSerif.variable} ${ibmSans.variable} ${ibmMono.variable} ${handwritten.variable}`}
    >
      <body className="bg-graph-paper text-[#111111] antialiased selection:bg-[#111111] selection:text-[#F4F1EA] min-h-screen overflow-x-hidden">
        <DoodleSprite />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(SOFTWARE_JSON_LD) }}
        />
        {children}
      </body>
    </html>
  );
}
