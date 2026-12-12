import type { Metadata } from "next";
import Navbar from "../../components/Navbar";
import ManifestoSection from "../../components/ManifestoSection";
import Footer from "../../components/Footer";

export const metadata: Metadata = {
  title: "Design Principles | APEX Agent Framework",
  description:
    "Why APEX probes assumptions, compiles tasks into a DAG, and snapshots workspace files before the first write.",
  openGraph: {
    title: "Design Principles | APEX Agent Framework",
    description:
      "Probe before mutating, compile tasks into an acyclic DAG, and restore snapshots on failure.",
  },
};

export default function ManifestoPage() {
  return (
    <div className="min-h-screen bg-[#0A0B0D] text-[#EEF0F5] font-sans selection:bg-[#FF5A26] selection:text-[#0A0B0D] flex flex-col justify-between">
      <Navbar />
      <main className="w-full flex-1">
        <ManifestoSection />
      </main>
      <Footer />
    </div>
  );
}
