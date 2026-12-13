import type { Metadata } from "next";
import Navbar from "../../components/Navbar";
import HowItWorksSection from "../../components/HowItWorksSection";
import Footer from "../../components/Footer";

export const metadata: Metadata = {
  title: "How it works | APEX",
  description:
    "Five ordered stages from intent filtering and task graph compilation to deterministic file verification.",
};

export default function OrchestrationPage() {
  return (
    <div className="min-h-screen bg-graph-paper text-[#111111] flex flex-col justify-between relative z-10">
      <Navbar />
      <main id="main-content" className="w-full flex-1">
        <HowItWorksSection />
      </main>
      <Footer />
    </div>
  );
}
