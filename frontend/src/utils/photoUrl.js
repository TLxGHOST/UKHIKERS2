// Existing trek records can still contain the original local photo paths.
const bundledPhotos = new Set([
  "/assets/images/5.jpg",
  "/assets/images/6.jpg",
  "/assets/images/8.jpg",
  "/assets/images/about/company.jpg",
  "/assets/images/about/team1.jpg",
  "/assets/images/blog/chopta.jpg",
  "/assets/images/blog/hiking1.jpg",
  "/assets/images/blog/hiking3.jpg",
  "/assets/images/blog/valley-of-flowers.jpg",
  "/assets/images/blog/winter.jpg",
  "/assets/images/hiking-gear.jpg",
]);

export function photoUrl(src) {
  return bundledPhotos.has(src) ? src.slice(0, -4) + ".webp" : src;
}
