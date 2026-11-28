import { getPortfolioDoc, getSkills, getFeaturedProjects, getApprovedReviews, getLogSettings, getPublishedLogPosts } from '@/lib/firestore';
import Hero from '@/components/portfolio/Hero';
import Marquee from '@/components/portfolio/Marquee';
import About from '@/components/portfolio/About';
import Skills from '@/components/portfolio/Skills';
import FeaturedProjects from '@/components/portfolio/FeaturedProjects';
import ReviewsTeaser from '@/components/portfolio/ReviewsTeaser';
import CTABanner from '@/components/portfolio/CTABanner';
import TrackPage from '@/components/TrackPage';

export const revalidate = 0;

export async function generateMetadata() {
  const defaultTitle       = 'Shakil Ahmed | Software Developer & Digital Product Builder';
  const defaultDescription = 'Shakil Ahmed is a software developer and digital product builder based in Bangladesh, creating web applications, SaaS products, and eCommerce experiences.';
  const defaultKeywords    = 'Shakil Ahmed, Shakil XVS, shakilxvs, software developer, digital product builder, full-stack developer, web application development, SaaS development, Next.js, React, TypeScript, Firebase, AI applications, eCommerce engineering';

  try {
    const s = await getPortfolioDoc('siteSettings');
    const seo = s?.seo?.home || {};
    // Keep stale legacy CMS/freelancer copy from overriding the current public identity.
    // Custom admin SEO values remain supported when they use the updated positioning.
    const isLegacyPositioning = (value = '') =>
      /freelance website|cms expert|5000\+|47\+?\s*countries/i.test(value);
    const title = seo.title && !isLegacyPositioning(seo.title)
      ? seo.title
      : defaultTitle;
    const description = seo.description && !isLegacyPositioning(seo.description)
      ? seo.description
      : defaultDescription;
    const ogImage     = s?.ogImageUrl   || null;
    const images      = ogImage
      ? [{ url: ogImage, width: 1200, height: 630, alt: title }]
      : [];
    return {
      title,
      description,
      keywords: defaultKeywords,
      alternates: { canonical: 'https://shakilxvs.com' },
      openGraph: {
        title,
        description,
        url: 'https://shakilxvs.com',
        siteName: 'Shakil Ahmed',
        images,
        type: 'website',
        locale: 'en_US',
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        creator: '@shakilxvs',
        ...(ogImage ? { images: [ogImage] } : {}),
      },
    };
  } catch {
    return {
      title: defaultTitle,
      description: defaultDescription,
      keywords: defaultKeywords,
      alternates: { canonical: 'https://shakilxvs.com' },
    };
  }
}

export default async function HomePage() {
  const [hero, about, skills, featuredProjects, reviews, siteSettings, contact, logSettings, logPosts] = await Promise.all([
    getPortfolioDoc('hero').catch(()=>null),
    getPortfolioDoc('about').catch(()=>null),
    getSkills().catch(()=>[]),
    getFeaturedProjects().catch(()=>[]),
    getApprovedReviews().catch(()=>[]),
    getPortfolioDoc('siteSettings').catch(()=>null),
    getPortfolioDoc('contact').catch(()=>null),
    getLogSettings().catch(()=>null),
    getPublishedLogPosts().catch(()=>[]),
  ]);

  // Hero links to /log if the feature is enabled AND at least 1 published post exists
  const logLinkEnabled = !!logSettings?.page_enabled && logPosts.length > 0;

  // sameAs — merge Firestore contact values with hardcoded fallbacks, deduplicated
  const sameAs = [...new Set([
    contact?.linkedin,
    contact?.twitter,
    contact?.instagram  || 'https://www.instagram.com/shakilxvs',
    contact?.facebook   || 'https://www.facebook.com/shakilxvso',
    contact?.github     || 'https://github.com/shakilxvs',
  ].filter(Boolean))];

  const reviewCount = reviews?.length || 0;
  const avgRating   = reviewCount > 0
    ? (reviews.reduce((s, r) => s + (Number(r.rating) || 5), 0) / reviewCount).toFixed(1)
    : null;

  // ── Person schema ───────────────────────────────────────────
  const personSchema = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: 'Shakil Ahmed',
    alternateName: 'Shakil',
    jobTitle: 'Software Developer & Digital Product Builder',
    url: 'https://shakilxvs.com',
    email: contact?.email || 'shakilxvs@gmail.com',
    telephone: contact?.phone || '',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Dhaka',
      addressCountry: 'BD',
    },
    sameAs,
    knowsAbout: [
      'Software Development', 'Full-Stack Development', 'Digital Product Development',
      'SaaS Development', 'Web Application Development', 'AI-Powered Applications',
      'Next.js', 'React', 'TypeScript', 'JavaScript', 'Python', 'Firebase',
      'Node.js', 'Tailwind CSS', 'Git', 'API Integration',
      'eCommerce Engineering', 'Shopify', 'WordPress', 'WooCommerce', 'CMS Development',
    ],
    description: 'Software developer and digital product builder based in Bangladesh. Builds web applications, SaaS products, AI-enabled tools, and eCommerce experiences.',
  };

  // ── ProfessionalService schema ──────────────────────────────
  const serviceSchema = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    name: 'Shakil Ahmed — Software Development & Digital Products',
    url: 'https://shakilxvs.com',
    description: 'Software development, web applications, SaaS products, AI-enabled tools, and eCommerce engineering.',
    priceRange: '$$',
    areaServed: 'Worldwide',
    founder: { '@type': 'Person', name: 'Shakil Ahmed' },
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Web Development & Marketing Services',
      itemListElement: [
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Shopify Development', description: 'Custom Shopify themes, Liquid development, headless Shopify, store setup and optimisation.' } },
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'WordPress Development', description: 'Custom WordPress themes, WooCommerce stores, plugin development, and performance tuning.' } },
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'SaaS Development', description: 'Full-stack SaaS platforms using Next.js, React, and Firebase.' } },
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Web App Development', description: 'Custom web applications, business dashboards, portals, and CMS systems.' } },
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Digital Marketing', description: 'Meta Ads, Google Ads, TikTok Ads, SEO, and conversion rate optimisation.' } },
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'CMS Development', description: 'Custom CMS, Webflow, Squarespace, and headless CMS development.' } },
      ],
    },
    ...(avgRating && reviewCount >= 3 ? {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: avgRating,
        reviewCount: String(reviewCount),
        bestRating: '5',
        worstRating: '1',
      },
    } : {}),
  };

  // ── WebSite schema with SearchAction ───────────────────────
  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Shakil Ahmed — Software Developer & Digital Product Builder',
    alternateName: 'Shakil Ahmed Portfolio',
    url: 'https://shakilxvs.com',
    author: { '@type': 'Person', name: 'Shakil Ahmed' },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: 'https://shakilxvs.com/projects?search={search_term_string}',
      },
      'query-input': 'required name=search_term_string',
    },
  };

  const sec  = siteSettings?.sections || {};
  const show = (key) => sec[key] !== false;
  const badge = siteSettings?.badge || null;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personSchema) }}/>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceSchema) }}/>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}/>
      <TrackPage page="home" />
      {show('hero')     && <Hero data={hero} badge={badge} logLinkEnabled={logLinkEnabled} />}
      {show('marquee')  && <Marquee />}
      {show('about')    && <About data={about} />}
      {show('skills')   && <Skills data={skills} />}
      {show('projects') && <FeaturedProjects projects={featuredProjects} />}
      {show('reviews')  && <ReviewsTeaser reviews={reviews} />}
      {show('cta')      && <CTABanner />}
    </>
  );
}
