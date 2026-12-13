import FilmSlateBootSSR from "../components/FilmSlateBootSSR";
import Shot01HeroContent from "../components/Shot01HeroContent";
import StoryboardShell from "../components/StoryboardShell";

export default function Home() {
  return (
    <>
      <FilmSlateBootSSR />
      <StoryboardShell heroSlot={<Shot01HeroContent />} />
    </>
  );
}
