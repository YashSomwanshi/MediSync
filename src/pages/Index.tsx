import { useState } from "react";
import { HeroSection, FeaturesSection, AboutSection, ContactSection } from "@/components/ui/hero-section";
import { Header } from "@/components/ui/header";
import { Footer } from "@/components/ui/footer";
import { AuthDialog } from "@/components/auth/auth-dialog";

const Index = () => {
  const [authOpen, setAuthOpen] = useState(false);

  return (
    <div className="min-h-screen">
      <Header onGetStarted={() => setAuthOpen(true)} />
      <HeroSection onGetStarted={() => setAuthOpen(true)} />
      <FeaturesSection />
      <AboutSection />
      <ContactSection />
      <Footer />
      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
    </div>
  );
};

export default Index;
