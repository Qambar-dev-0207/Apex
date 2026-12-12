"use client";

import dynamic from "next/dynamic";
import Navbar from "../components/Navbar";
import HeroSection from "../components/HeroSection";
import ManifestoSection from "../components/ManifestoSection";
import ArchitectureSection from "../components/ArchitectureSection";
import OrchestrationSection from "../components/OrchestrationSection";
import ModelRoutingSection from "../components/ModelRoutingSection";
import MemorySection from "../components/MemorySection";
import EvolutionSection from "../components/EvolutionSection";
import ResearchSection from "../components/ResearchSection";
import EvalsSection from "../components/EvalsSection";
import UseCasesSection from "../components/UseCasesSection";
import FinalCTA from "../components/FinalCTA";
import Footer from "../components/Footer";

const SpatialGraphSection = dynamic(
  () => import("../components/SpatialGraphSection"),
  {
    ssr: false,
    loading: () => (
      <section
        id="topology"
        className="w-full bg-[#0A0B0D] border-b border-[rgba(238,240,245,0.09)]"
        aria-label="3D Spatial Topology"
      >
        <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)] p-8">
          <div className="h-[480px] rounded-2xl bg-[#101216] border border-[rgba(238,240,245,0.09)] flex items-center justify-center font-code text-[13px] text-[#848D9C]">
            Loading interactive 3D topology...
          </div>
        </div>
      </section>
    ),
  }
);

export default function Home() {
  return (
    <div className="min-h-screen bg-[#0A0B0D] text-[#EEF0F5] font-sans selection:bg-[#FF5A26] selection:text-[#0A0B0D]">
      <a
        href="#hero"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 z-[100] px-4 py-2 bg-[#EEF0F5] text-[#0A0B0D] text-[13px] font-medium rounded-lg"
      >
        Skip to main content
      </a>

      <Navbar />

      <main id="main-content" className="w-full">
        <HeroSection />
        <ManifestoSection />
        <ArchitectureSection />
        <OrchestrationSection />
        <ModelRoutingSection />
        <MemorySection />
        <SpatialGraphSection />
        <EvolutionSection />
        <ResearchSection />
        <EvalsSection />
        <UseCasesSection />
        <FinalCTA />
      </main>

      <Footer />
    </div>
  );
}
