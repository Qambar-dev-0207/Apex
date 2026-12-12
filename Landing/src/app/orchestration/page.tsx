import type { Metadata } from "next";
import Navbar from "../../components/Navbar";
import OrchestrationSection from "../../components/OrchestrationSection";
import Footer from "../../components/Footer";

export const metadata: Metadata = {
  title: "Orchestration Pipeline | APEX Agent Framework",
  description:
    "Five deterministic dispatch stages connecting pre-LLM filtering, DAG planning, model routing, and rollback verification.",
  openGraph: {
    title: "Orchestration Pipeline | APEX Agent Framework",
    description:
      "From natural-language prompt to dependency-ordered Task DAG execution and verified file rollback.",
  },
};

export default function OrchestrationPage() {
  return (
    <div className="min-h-screen bg-[#0A0B0D] text-[#EEF0F5] font-sans selection:bg-[#FF5A26] selection:text-[#0A0B0D] flex flex-col justify-between">
      <Navbar />
      <main className="w-full flex-1">
        <OrchestrationSection />
      </main>
      <Footer />
    </div>
  );
}
