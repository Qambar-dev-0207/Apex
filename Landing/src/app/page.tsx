import dynamic from "next/dynamic";
import Navbar from "../components/Navbar";
import HeroSection from "../components/HeroSection";
import HowItWorksSection from "../components/HowItWorksSection";
import ArchitectureSection from "../components/ArchitectureSection";
import ModelsSection from "../components/ModelsSection";
import MemorySection from "../components/MemorySection";
import EvidenceSection from "../components/EvidenceSection";
import Footer from "../components/Footer";

const WatchTaskSection = dynamic(() => import("../components/WatchTaskSection"));
const RecoverySection = dynamic(() => import("../components/RecoverySection"));
const GetStartedSection = dynamic(() => import("../components/GetStartedSection"));

export default function Home() {
  return (
    <div className="min-h-screen text-[#111111] relative z-10">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 z-[100] inline-flex items-center min-h-[44px] px-4 ink-btn-primary font-ui text-[13.5px] font-medium"
      >
        Skip to main content
      </a>

      <Navbar />

      <main id="main-content" className="w-full">
        <HeroSection />
        <WatchTaskSection />
        <HowItWorksSection />
        <ArchitectureSection />
        <ModelsSection />
        <MemorySection />
        <RecoverySection />
        <EvidenceSection />
        <GetStartedSection />
      </main>

      <Footer />
    </div>
  );
}
