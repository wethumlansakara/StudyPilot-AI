import HeroBackdrop from "./cinematic/HeroBackdrop";

// Opening of a public page: a large centred title over the floating scene
function PublicHero({ title, description }) {
  return (
    <header className="relative isolate -mt-21 overflow-hidden px-5 pb-16 pt-36 text-center lg:pb-28 lg:pt-48">
      <HeroBackdrop />
      <h1 className="mx-auto max-w-4xl text-balance text-[2.75rem] font-extrabold leading-[1.05] sm:text-6xl lg:text-7xl">{title}</h1>
      <p className="mx-auto mt-5 max-w-2xl text-balance text-lg leading-relaxed text-foreground-soft sm:text-xl">{description}</p>
    </header>
  );
}

export default PublicHero;
