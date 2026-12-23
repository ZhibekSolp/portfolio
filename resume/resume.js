const motion = matchMedia('(prefers-reduced-motion: reduce)');
if (!motion.matches && 'IntersectionObserver' in window) {
  const reveal = element => element.animate(
    [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
    { duration: 460, easing: 'ease-out' }
  );
  reveal(document.querySelector('.resume-intro h1'));
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      if (!motion.matches) reveal(entry.target);
    }
  }, { threshold: .08 });
  for (const section of document.querySelectorAll('.resume-content section, .resume-contact')) {
    observer.observe(section);
  }
}
