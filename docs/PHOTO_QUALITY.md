# Website photo comparison

The 11 originals total 29.01 MB. Their full-resolution WebP copies total 13.25 MB, a 54.3% reduction across the collection. Each pair has the same dimensions and embedded color profile, where present.

![Center crops at original resolution with originals on the left and WebP copies on the right](photo-quality-crops.webp)

Open either file in a row to inspect the full photo. Sizes use decimal kB. SSIM is the average luminance structural similarity across five 128 × 128 crops per image using 8 × 8 blocks. A value of 1 indicates identical luminance in those samples. This measures sampled detail, not full-image or color similarity.

| Original | Converted | Original kB | WebP kB | Smaller by | Sampled SSIM |
| --- | --- | ---: | ---: | ---: | ---: |
| [5.jpg](../frontend/public/assets/images/5.jpg) | [WebP](../frontend/public/assets/images/5.webp) | 4,818 | 1,274 | 73.6% | 0.971 |
| [6.jpg](../frontend/public/assets/images/6.jpg) | [WebP](../frontend/public/assets/images/6.webp) | 982 | 197 | 79.9% | 0.974 |
| [8.jpg](../frontend/public/assets/images/8.jpg) | [WebP](../frontend/public/assets/images/8.webp) | 4,068 | 1,182 | 70.9% | 0.960 |
| [about/company.jpg](../frontend/public/assets/images/about/company.jpg) | [WebP](../frontend/public/assets/images/about/company.webp) | 192 | 180 | 6.0% | 0.980 |
| [about/team1.jpg](../frontend/public/assets/images/about/team1.jpg) | [WebP](../frontend/public/assets/images/about/team1.webp) | 685 | 71 | 89.7% | 0.977 |
| [blog/chopta.jpg](../frontend/public/assets/images/blog/chopta.jpg) | [WebP](../frontend/public/assets/images/blog/chopta.webp) | 2,726 | 1,908 | 30.0% | 0.967 |
| [blog/hiking1.jpg](../frontend/public/assets/images/blog/hiking1.jpg) | [WebP](../frontend/public/assets/images/blog/hiking1.webp) | 2,125 | 1,586 | 25.4% | 0.972 |
| [blog/hiking3.jpg](../frontend/public/assets/images/blog/hiking3.jpg) | [WebP](../frontend/public/assets/images/blog/hiking3.webp) | 3,120 | 1,824 | 41.5% | 0.937 |
| [blog/valley-of-flowers.jpg](../frontend/public/assets/images/blog/valley-of-flowers.jpg) | [WebP](../frontend/public/assets/images/blog/valley-of-flowers.webp) | 2,170 | 1,385 | 36.2% | 0.935 |
| [blog/winter.jpg](../frontend/public/assets/images/blog/winter.jpg) | [WebP](../frontend/public/assets/images/blog/winter.webp) | 2,585 | 1,961 | 24.1% | 0.969 |
| [hiking-gear.jpg](../frontend/public/assets/images/hiking-gear.jpg) | [WebP](../frontend/public/assets/images/hiking-gear.webp) | 5,536 | 1,678 | 69.7% | 0.949 |
