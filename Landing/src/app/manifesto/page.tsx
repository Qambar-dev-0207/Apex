import type { Metadata } from "next";
import Navbar from "../../components/Navbar";
import WatchTaskSection from "../../components/WatchTaskSection";
import Footer from "../../components/Footer";

export const metadata: Metadata = {
  title: "Watch a task run | APEX",
  description:
    "Captured AgentHarness run showing verification failure, pre-write snapshot rollback, and clean recovery.",
};

export default function ManifestoPage() {
  return (
    <div className="min-h-screen bg-graph-paper text-[#111111] flex flex-col justify-between relative z-10">
      <Navbar />
      <main id="main-content" className="w-full flex-1">
        <WatchTaskSection />
      </main>
      <Footer />
    </div>
  );
}
