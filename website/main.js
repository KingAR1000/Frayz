document.documentElement.classList.add("js");

const observer = new IntersectionObserver(
  entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add("in");
        observer.unobserve(entry.target);
      }
    }
  },
  { rootMargin: "0px 0px -8% 0px" }
);

for (const el of document.querySelectorAll(".reveal")) {
  observer.observe(el);
}
