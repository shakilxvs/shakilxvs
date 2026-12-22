/**
 * Projects ported from the legacy site (shakilxvs.com/projects, captured 2026-12-22).
 * Shaped like the future `projects` table; pages read it through ./queries only.
 *
 * Text and screenshots are the owner's published content. Outcome numbers are not
 * included: none were verified, so case studies show "[Verified figure]" slots instead.
 *
 * The home page features the studio's concept projects (./concepts.ts); these client projects
 * stay in the Work archive, unfeatured. The legacy store entries are retired (./retired.ts):
 * seeded as archived rows and left out of the public lists.
 */
import { CONCEPT_PROJECTS } from "./concepts";
import { isRetiredProject } from "./retired";
import { withProjectDefaults, type Project, type ProjectSeed } from "./types";

const LEGACY_PROJECTS: ProjectSeed[] = [
  {
    slug: "waypoint-dentistry-website",
    title: "Waypoint Dentistry Website Revamp",
    client: "Waypoint Dentistry",
    practice: "websites-platforms",
    industry: "Healthcare",
    summary: "Modern, fast, and patient-friendly dental website built with a CMS for easy updates and better conversions.",
    body: [
      "This project focused on redesigning and optimizing the Waypoint Dentistry website to create a clean, trustworthy, and user-friendly experience for patients. The goal was to improve usability, increase appointment bookings, and ensure the site performs well across all devices. The CMS setup allows the client to easily manage and update content without technical knowledge."
    ],
    stack: [
      "CMS"
    ],
    tags: [
      "Website Design",
      "Healthcare",
      "UX/UI",
      "Performance Optimization"
    ],
    image: {
      path: "v1776414006/portfolio/media/j9san9atcxwf1kjvdzm0.png",
      alt: "Waypoint Dentistry website, home page",
      width: 2856,
      height: 1646
    },
    liveUrl: "https://waypointdentistry.com/",
    featured: false,
    order: 1
  },
  {
    slug: "foolproofdoctor",
    title: "FoolProofDoctor",
    client: "FoolProofDoctor",
    practice: "product-engineering",
    industry: "Finance",
    summary: "Custom-built website for a financing brand.",
    body: [],
    stack: [
      "Custom build"
    ],
    tags: [
      "Finance"
    ],
    image: {
      path: "v1781548625/portfolio/media/gfiytqku4ymddloqevb9.png",
      alt: "FoolProofDoctor website, home page",
      width: 2866,
      height: 1664
    },
    liveUrl: "https://foolproofdoctor.com/",
    featured: false,
    order: 2,
    draft: true
  },
  {
    slug: "rosalia-boutique-shopify-store",
    title: "Rosalia Boutique Shopify Store",
    client: "Rosalia Boutique",
    practice: "commerce-engineering",
    industry: "Fashion",
    summary: "Elegant and high-converting Shopify store designed for a boutique brand with a focus on mobile shopping experience.",
    body: [
      "This project involved building and optimizing a Shopify store for Rosalia Boutique, a fashion brand focused on delivering a premium shopping experience. The design highlights products with clean layouts, strong visuals, and a smooth browsing flow to encourage purchases. Special attention was given to mobile performance, ensuring most users can shop easily on their phones."
    ],
    stack: [
      "Shopify"
    ],
    tags: [
      "Fashion",
      "UX/UI",
      "Mobile Optimization"
    ],
    image: {
      path: "v1776414175/portfolio/media/t7398uzosxp2roazer88.png",
      alt: "Rosalia Boutique website, home page",
      width: 2940,
      height: 1672
    },
    liveUrl: "https://rosaliaboutiquecharleston.com/",
    featured: false,
    order: 3
  },
  {
    slug: "ga-luxury-fashion-shopify-store",
    title: "GA Luxury – Fashion Shopify Store",
    client: "GA Luxury",
    practice: "commerce-engineering",
    industry: "Fashion",
    summary: "A premium Shopify store built with the Loft theme, designed to deliver a refined and elegant shopping experience for a fashion brand.",
    body: [
      "GA Luxury is a fashion-focused e-commerce store developed on Shopify using the Loft theme. The project aimed to create a sophisticated and visually appealing online presence that reflects a high-end brand identity.",
      "The website features a clean and elegant layout, responsive design, and well-structured product pages to ensure smooth navigation across all devices. Special attention was given to maintaining a luxury aesthetic, optimizing user flow, and presenting products in a visually compelling way.",
      "This project demonstrates the ability to build polished and brand-focused Shopify stores tailored for the fashion industry, combining aesthetics with usability to create a seamless shopping experience."
    ],
    stack: [
      "Shopify",
      "Loft theme"
    ],
    tags: [
      "Fashion",
      "Luxury",
      "UI/UX"
    ],
    image: {
      path: "v1774726946/portfolio/media/tkjalrmvbxc9wv9tswg7.png",
      alt: "GA Luxury website, home page",
      width: 1269,
      height: 827
    },
    liveUrl: "https://www.galuxuryjudaica.com/",
    featured: false,
    order: 4
  },
  {
    slug: "no-escape-mma-fightwear-shopify-store",
    title: "No Escape – MMA Fightwear Shopify Store",
    client: "No Escape",
    practice: "commerce-engineering",
    industry: "Sports",
    summary: "A bold and user-friendly Shopify store built with the Release theme, designed for an MMA fighting gear brand.",
    body: [
      "No Escape is an MMA-focused e-commerce store developed on Shopify using the Release theme. The project aimed to create a strong, energetic, and impactful online presence that reflects the intensity and toughness of the fightwear brand.",
      "The website features a bold design style, responsive layout, and well-structured product pages to ensure smooth navigation across all devices. Special attention was given to brand identity, product visibility, and user experience to create an engaging shopping journey.",
      "By customizing the Release theme, this project delivers a powerful and conversion-focused store tailored for a niche sports audience. It showcases the ability to design Shopify stores that match brand personality while maintaining usability and performance."
    ],
    stack: [
      "Shopify",
      "Release theme"
    ],
    tags: [
      "Sports",
      "MMA",
      "UI/UX"
    ],
    image: {
      path: "v1774727721/portfolio/media/e0piamhf0weh6lj70ok5.png",
      alt: "No Escape website, home page",
      width: 1817,
      height: 826
    },
    liveUrl: "https://noescapefightwear.com/",
    featured: false,
    order: 5
  },
  {
    slug: "bella-essense-women-s-clothing-shopify-store",
    title: "Bella Essense – Women’s Clothing Shopify Store",
    client: "Bella Essense",
    practice: "commerce-engineering",
    industry: "Fashion",
    summary: "A clean and user-friendly Shopify store built with the Prestige theme, designed for a women’s clothing brand with an elegant shopping experience.",
    body: [
      "Bella Essense is a women’s clothing e-commerce store developed on Shopify using the Prestige theme. The project focused on creating a refined and elegant online presence that resonates with modern fashion consumers.",
      "The website features a minimal yet sophisticated design, responsive layout, and well-structured product pages to ensure seamless navigation across all devices. Special attention was given to visual hierarchy, branding consistency, and product presentation to enhance user engagement.",
      "By customizing the Prestige theme, this project delivers a polished and scalable Shopify store that reflects elegance and modern fashion trends while maintaining performance and usability."
    ],
    stack: [
      "Shopify",
      "Prestige theme"
    ],
    tags: [
      "Fashion",
      "Women",
      "UI/UX"
    ],
    image: {
      path: "v1774728456/portfolio/media/zzachwfv5hy2zbrjcql7.png",
      alt: "Bella Essense website, home page",
      width: 1747,
      height: 827
    },
    liveUrl: "https://www.bellaessense.com/",
    featured: false,
    order: 6
  },
  {
    slug: "luxeelevate-travel-adventure-shopify-store",
    title: "LuxeElevate – Travel & Adventure Shopify Store",
    client: "LuxeElevate",
    practice: "commerce-engineering",
    industry: "Travel",
    summary: "A dynamic and user-friendly Shopify store built with the Sense theme, designed for unique travel products targeting adventure enthusiasts.",
    body: [
      "LuxeElevate is a Shopify store developed using the Sense theme, focusing on providing innovative travel products for adventure seekers. The project aimed to create a visually engaging and intuitive online shopping experience that inspires exploration and travel.",
      "The website features a clean and responsive design, organized product pages, and intuitive navigation for seamless browsing across all devices. Special attention was given to product presentation, storytelling visuals, and user experience to encourage engagement and purchases.",
      "By customizing the Sense theme, this project delivers a polished, scalable Shopify store that aligns with the adventurous spirit of the brand while maintaining usability and performance."
    ],
    stack: [
      "Shopify",
      "Sense theme"
    ],
    tags: [
      "Travel"
    ],
    image: {
      path: "v1774734662/portfolio/media/fiyh7mrldt2mubfbsgdc.png",
      alt: "LuxeElevate website, home page",
      width: 1171,
      height: 822
    },
    liveUrl: "https://www.luxeelevateco.com/",
    featured: false,
    order: 7
  },
  {
    slug: "takehot-de-winter-comfort-shopify-store",
    title: "TakeHOT DE – Winter Comfort Shopify Store",
    client: "TakeHOT DE",
    practice: "commerce-engineering",
    industry: "Home & living",
    summary: "A warm and user-friendly Shopify store built with the Focal theme, designed to showcase winter-special warming products for ultimate comfort.",
    body: [
      "TakeHOT DE is a Shopify store developed using the Focal theme, focusing on winter-special products that provide comfort and warmth. The project aimed to create a visually inviting and intuitive online shopping experience for customers during the colder seasons.",
      "The website features a responsive design, organized product pages, and smooth navigation across all devices. Special attention was given to seasonal visuals, product presentation, and usability to ensure an engaging shopping experience.",
      "By customizing the Focal theme, this project delivers a polished and scalable Shopify store that emphasizes warmth and coziness while maintaining performance and user-friendliness."
    ],
    stack: [
      "Shopify",
      "Focal theme"
    ],
    tags: [
      "Winter Products"
    ],
    image: {
      path: "v1774736440/portfolio/media/vplcxgwkdaq6ej0zmqle.png",
      alt: "TakeHOT DE website, home page",
      width: 1747,
      height: 823
    },
    liveUrl: "http://handwarmer.com.de/",
    featured: false,
    order: 8
  },
  {
    slug: "yahooweme-fashion-shopify-store",
    title: "YahooWeme – Fashion Shopify Store",
    client: "YahooWeme",
    practice: "commerce-engineering",
    industry: "Fashion",
    summary: "A modern and user-friendly Shopify store built with the Pipeline theme, designed to showcase stylish and contemporary fashion collections.",
    body: [
      "YahooWeme is a fashion-focused Shopify store developed using the Pipeline theme. The project aimed to create a sleek, stylish, and modern online shopping experience that highlights contemporary fashion collections for women.",
      "The website features a clean and responsive design, organized product pages, and intuitive navigation for seamless browsing on all devices. Special attention was given to visual aesthetics, brand identity, and product presentation to enhance engagement and conversions.",
      "By customizing the Pipeline theme, this project delivers a polished, scalable Shopify store that appeals to fashion-forward consumers while maintaining usability and performance."
    ],
    stack: [
      "Shopify",
      "Pipeline theme"
    ],
    tags: [
      "Fashion",
      "Women"
    ],
    image: {
      path: "v1774729930/portfolio/media/m1ku4zpg5qqevjaqbop8.png",
      alt: "YahooWeme website, home page",
      width: 1182,
      height: 824
    },
    liveUrl: "https://yahooweme.com/",
    featured: false,
    order: 9
  },
  {
    slug: "shoppylight-multi-niche-shopify-store",
    title: "ShoppyLight – Multi-Niche Shopify Store",
    client: "ShoppyLight",
    practice: "commerce-engineering",
    industry: "Multi-category",
    summary: "A versatile and user-friendly Shopify store built with the Pipeline theme, designed to showcase products across pet supplies, jewelry, and fashion collections.",
    body: [
      "ShoppyLight is a multi-niche Shopify store developed using the Pipeline theme. The project focused on creating a flexible, modern, and engaging online shopping experience that caters to multiple product categories, including fashion, jewelry, and pet products.",
      "The website features a clean, responsive design, organized product pages, and intuitive navigation for seamless browsing across devices. Special attention was given to product presentation, category organization, and brand cohesion to ensure a smooth and enjoyable shopping experience.",
      "By customizing the Pipeline theme, this project delivers a polished and scalable Shopify store that successfully handles multiple niches while maintaining usability, performance, and a professional appearance."
    ],
    stack: [
      "Shopify",
      "Pipeline theme"
    ],
    tags: [
      "Fashion",
      "Jewelry",
      "Pets"
    ],
    image: {
      path: "v1774733659/portfolio/media/pcrseilsv6qy3nxhqzw7.png",
      alt: "ShoppyLight website, home page",
      width: 1177,
      height: 821
    },
    liveUrl: "https://shoppylight.com/",
    featured: false,
    order: 10
  },
  {
    slug: "loulou-undergarments-shopify-store",
    title: "LouLou – Undergarments Shopify Store",
    client: "LouLou",
    practice: "commerce-engineering",
    industry: "Fashion",
    summary: "A clean and user-friendly Shopify store built with the Pipeline theme, crafted for a modern undergarments brand.",
    body: [
      "LouLou is an undergarments-focused e-commerce store developed on Shopify using the Pipeline theme. The project aimed to create a comfortable, elegant, and intuitive online shopping experience that aligns with the brand’s intimate apparel identity.",
      "The website features a responsive design, organized product sections, and smooth navigation to ensure an effortless browsing experience across all devices. Special attention was given to product presentation, user flow, and maintaining a stylish yet approachable aesthetic.",
      "This project demonstrates the ability to customize Shopify themes to create a polished, brand-aligned online store that enhances customer trust and supports sales growth."
    ],
    stack: [
      "Shopify",
      "Pipeline theme"
    ],
    tags: [
      "Fashion",
      "Apparel"
    ],
    image: {
      path: "v1774644023/portfolio/media/pwdplztruymxrebz74pl.png",
      alt: "LouLou website, home page",
      width: 1386,
      height: 824
    },
    liveUrl: null,
    featured: false,
    order: 11
  },
  {
    slug: "pelli-shoes-shopify-store",
    title: "Pelli – Shoes Shopify Store",
    client: "Pelli",
    practice: "commerce-engineering",
    industry: "Fashion",
    summary: "A modern and user-friendly Shopify store built with the Impulse theme, crafted for a shoes brand to deliver a smooth shopping experience.",
    body: [
      "Pelli is a Shopify store developed for a footwear brand using the Impulse theme. The project focused on creating an engaging and seamless shopping experience, highlighting products in a visually appealing and easy-to-navigate format.",
      "The store features a clean and responsive design, structured product pages, and optimized user flow for desktop and mobile devices. Emphasis was placed on product presentation, branding consistency, and a modern interface to enhance customer engagement.",
      "This project demonstrates the ability to customize premium Shopify themes for fashion brands, delivering a polished online store that attracts customers and drives sales."
    ],
    stack: [
      "Shopify",
      "Impulse theme"
    ],
    tags: [
      "Fashion",
      "Footwear",
      "UI/UX"
    ],
    image: {
      path: "v1774644789/portfolio/media/xsu8kpk9xxctkp6ucm5y.png",
      alt: "Pelli website, home page",
      width: 1265,
      height: 819
    },
    liveUrl: "https://pellishoes.com/",
    featured: false,
    order: 12
  },
  {
    slug: "emily-b-dermacosmetics-e-commerce-store",
    title: "Emily B. – Dermacosmetics E-commerce Store",
    client: "Emily B.",
    practice: "commerce-engineering",
    industry: "Beauty",
    summary: "A premium Shopify store built with the Impulse theme, designed to deliver a clean and elegant shopping experience for a dermacosmetics brand.",
    body: [
      "Emily B. is a dermacosmetics-focused e-commerce store developed on Shopify using the Impulse theme. The project aimed to create a sophisticated and trustworthy online presence that aligns with the standards of modern skincare and beauty brands.",
      "The website features a clean, elegant design with well-structured product pages and smooth navigation, ensuring a seamless user experience across all devices. Special attention was given to visual hierarchy, branding consistency, and product presentation to build customer trust and engagement.",
      "This project highlights the ability to craft high-end Shopify stores using premium themes, transforming them into polished, brand-focused platforms that enhance both usability and aesthetics."
    ],
    stack: [
      "Shopify",
      "Impulse theme"
    ],
    tags: [
      "Beauty",
      "Skincare"
    ],
    image: {
      path: "v1774643272/portfolio/media/t2gtktqbdykzoj8057dh.png",
      alt: "Emily B. website, home page",
      width: 1806,
      height: 829
    },
    liveUrl: "https://emily-boutique-california.com/",
    featured: false,
    order: 13
  },
  {
    slug: "tongue-press-oral-care-shopify-store",
    title: "Tongue Press – Oral Care Shopify Store",
    client: "Tongue Press",
    practice: "commerce-engineering",
    industry: "Health",
    summary: "A clean and user-friendly Shopify store built with the Minimog theme, designed for an oral care brand.",
    body: [
      "Tongue Press is an oral care e-commerce store developed on Shopify using the Minimog theme. The project focused on creating a clean, trustworthy, and easy-to-navigate online shopping experience tailored to health-conscious consumers.",
      "The website features a minimal and responsive design, well-structured product pages, and intuitive navigation to ensure smooth browsing across all devices. Special attention was given to clarity, product presentation, and building user trust through a clean and professional interface.",
      "By customizing the Minimog theme, this project delivers a polished and scalable Shopify store that aligns with modern healthcare and wellness branding while maintaining usability and performance."
    ],
    stack: [
      "Shopify",
      "Minimog theme"
    ],
    tags: [
      "Healthcare",
      "Oral Care"
    ],
    image: {
      path: "v1774728843/portfolio/media/vv5pd0jq8i2mcjdwg0zs.png",
      alt: "Tongue Press website, home page",
      width: 1816,
      height: 828
    },
    liveUrl: "https://thetonguepress.com/",
    featured: false,
    order: 14
  },
  {
    slug: "dahabe-golden-jewelry-shopify-store",
    title: "Dahabe – Golden Jewelry Shopify Store",
    client: "Dahabe",
    practice: "commerce-engineering",
    industry: "Jewelry",
    summary: "An elegant and user-friendly Shopify store built with the Impulse theme, designed to showcase exquisite golden jewelry pieces for all occasions.",
    body: [
      "Dahabe is a premium jewelry Shopify store developed using the Impulse theme. The project focused on creating a luxurious and elegant online shopping experience that highlights exquisite golden jewelry for diverse occasions.",
      "The website features a responsive design, visually rich product pages, and intuitive navigation for seamless browsing on all devices. Special attention was given to product presentation, high-quality imagery, and brand cohesion to enhance user engagement and convey a sense of luxury.",
      "By customizing the Impulse theme, this project delivers a polished and scalable Shopify store that reflects sophistication and elegance while maintaining usability and performance."
    ],
    stack: [
      "Shopify",
      "Impulse theme"
    ],
    tags: [
      "Jewelry",
      "Luxury"
    ],
    image: {
      path: "v1774734271/portfolio/media/nrdx0ybmfkedmwlngqsz.png",
      alt: "Dahabe website, home page",
      width: 1179,
      height: 820
    },
    liveUrl: "https://dahabe.com/",
    featured: false,
    order: 15
  },
  {
    slug: "saeed-jewellery-luxury-gold-jewelry-shopify-store",
    title: "Saeed Jewellery – Luxury Gold Jewelry Shopify Store",
    client: "Saeed Jewellery",
    practice: "commerce-engineering",
    industry: "Jewelry",
    summary: "A sophisticated and user-friendly Shopify store built with the Impulse theme, designed to showcase stunning and luxurious gold jewelry collections.",
    body: [
      "Saeed Jewellery is a premium jewelry Shopify store developed using the Impulse theme. The project focused on creating a sophisticated, elegant, and engaging online shopping experience that highlights luxurious gold jewelry collections.",
      "The website features a responsive design, visually appealing product pages, and intuitive navigation for smooth browsing across all devices. Special attention was given to product presentation, high-quality imagery, and branding consistency to convey luxury and craftsmanship.",
      "By customizing the Impulse theme, this project delivers a polished and scalable Shopify store that reflects the elegance and sophistication of the brand while maintaining usability and performance."
    ],
    stack: [
      "Shopify",
      "Impulse theme"
    ],
    tags: [
      "Jewelry"
    ],
    image: {
      path: "v1774735504/portfolio/media/naoq3ru5yy4d7o9kwqmn.png",
      alt: "Saeed Jewellery website, home page",
      width: 1178,
      height: 828
    },
    liveUrl: "https://saeedjewellery.com/",
    featured: false,
    order: 16
  },
  {
    slug: "amy-s-pet-supplies-premium-pet-food-shopify-store",
    title: "Amy’s Pet Supplies – Premium Pet Food Shopify Store",
    client: "Amy’s Pet Supplies",
    practice: "commerce-engineering",
    industry: "Pets",
    summary: "A clean and user-friendly Shopify store built with the Minion theme, designed for a premium and nutritious pet food brand.",
    body: [
      "Amy’s Pet Supplies is a Shopify store developed using the Minion theme, aimed at providing a seamless shopping experience for pet owners seeking high-quality, nutritious products. The live website showcases premium pet food offerings with a clean and engaging interface.",
      "The store features a responsive design, structured product pages, and intuitive navigation to ensure smooth browsing on all devices. Special attention was given to product presentation, brand consistency, and usability to build trust and encourage customer purchases.",
      "By customizing the Minion theme, this project delivers a polished and scalable Shopify store that reflects the quality and care associated with premium pet nutrition."
    ],
    stack: [
      "Shopify",
      "Minion theme"
    ],
    tags: [
      "Pets",
      "Pet Food"
    ],
    image: {
      path: "v1774729736/portfolio/media/g9jf1qvomgvie1prxwq5.png",
      alt: "Amy’s Pet Supplies website, home page",
      width: 1181,
      height: 820
    },
    liveUrl: "https://www.amyspetsupplies.co.uk/",
    featured: false,
    order: 17
  },
  {
    slug: "glamour-garden-women-s-fashion-shopify-store",
    title: "Glamour Garden – Women’s Fashion Shopify Store",
    client: "Glamour Garden",
    practice: "commerce-engineering",
    industry: "Fashion",
    summary: "A stylish and user-friendly Shopify store built with the Prestige theme, designed for a women’s fashion brand.",
    body: [
      "Glamour Garden is a women’s fashion e-commerce store developed on Shopify using the Prestige theme. The project focused on creating a visually appealing and elegant online shopping experience tailored to modern fashion audiences.",
      "The website features a clean and sophisticated design, responsive layout, and well-structured product pages to ensure smooth navigation across all devices. Special attention was given to branding consistency, product presentation, and user experience to enhance engagement and conversions.",
      "By customizing the Prestige theme, this project delivers a polished and scalable Shopify store that reflects a glamorous and modern fashion identity while maintaining usability and performance."
    ],
    stack: [
      "Shopify",
      "Prestige theme"
    ],
    tags: [
      "Fashion",
      "Women",
      "UI/UX"
    ],
    image: {
      path: "v1774728653/portfolio/media/e4s1zotp8zfbdrmmyt1t.png",
      alt: "Glamour Garden website, home page",
      width: 1716,
      height: 817
    },
    liveUrl: "https://glamourgarden.nl/",
    featured: false,
    order: 18
  },
  {
    slug: "ferrachi-men-s-fashion-shopify-store",
    title: "Ferrachi – Men’s Fashion Shopify Store",
    client: "Ferrachi",
    practice: "commerce-engineering",
    industry: "Fashion",
    summary: "A modern and stylish Shopify store built with the Release theme, designed to showcase sophisticated men’s fashion collections.",
    body: [
      "Ferrachi is a men’s fashion Shopify store developed using the Release theme. The project focused on creating a sleek, elegant, and engaging online shopping experience that reflects modern men’s style and sophistication.",
      "The website features a clean and responsive design, well-structured product pages, and intuitive navigation for seamless browsing on all devices. Special attention was given to aesthetics, branding consistency, and product presentation to enhance user engagement and conversions.",
      "By customizing the Release theme, this project delivers a polished and scalable Shopify store that appeals to fashion-conscious men while maintaining usability and performance."
    ],
    stack: [
      "Shopify",
      "Release theme"
    ],
    tags: [
      "Fashion"
    ],
    image: {
      path: "v1774734073/portfolio/media/b0f0lkfdvw7a8yeoqkps.png",
      alt: "Ferrachi website, home page",
      width: 1175,
      height: 818
    },
    liveUrl: "https://ferrachi.com/",
    featured: false,
    order: 19
  },
  {
    slug: "dazi-jewellery-jewelry-shopify-store",
    title: "Dazi Jewellery – Jewelry Shopify Store",
    client: "Dazi Jewellery",
    practice: "commerce-engineering",
    industry: "Jewelry",
    summary: "A visually appealing Shopify store built with the Kalles theme, designed for a jewelry brand to showcase products elegantly.",
    body: [
      "Dazi Jewellery is a Shopify e-commerce store developed using the Kalles theme, crafted for a premium jewelry brand. The project focused on creating a polished, elegant, and user-friendly shopping experience that reflects the luxury and craftsmanship of the products.",
      "The website features a responsive design, clean product layouts, and intuitive navigation to ensure smooth browsing across all devices. Special attention was given to product presentation, visual hierarchy, and branding consistency to engage customers and drive conversions.",
      "By customizing the Kalles theme, this project delivers a refined and scalable Shopify store that aligns with high-end fashion standards while maintaining usability and performance."
    ],
    stack: [
      "Shopify",
      "Kalles theme"
    ],
    tags: [
      "Jewelry",
      "Fashion"
    ],
    image: {
      path: "v1774729252/portfolio/media/w2zxqpkqxezbsv8bhbr6.png",
      alt: "Dazi Jewellery website, home page",
      width: 1800,
      height: 825
    },
    liveUrl: "http://dazijewelry.com/",
    featured: false,
    order: 20
  }
];

/** Every seeded project, retired ones included (the seed writes those as archived rows). */
export const PROJECTS: Project[] = [...LEGACY_PROJECTS.map(withProjectDefaults), ...CONCEPT_PROJECTS];

/** What the public site lists when it reads the seed (no database): retired entries left out. */
export const PUBLIC_SEED_PROJECTS: Project[] = PROJECTS.filter((p) => !isRetiredProject(p));
