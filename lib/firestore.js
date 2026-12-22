import {
  doc,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  query,
  where,
  orderBy,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';

// The Cloudinary cloud was renamed (dot2ulzin -> NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME).
// Stored URLs still name the old cloud, so every read rewrites them. Saving a doc
// from admin then stores the new URL, so the data heals as it is edited.
const OLD_CLOUD = 'https://res.cloudinary.com/dot2ulzin/';
const ENV_CLOUD = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
const NEW_CLOUD = `https://res.cloudinary.com/${ENV_CLOUD && ENV_CLOUD !== 'dot2ulzin' ? ENV_CLOUD : 'shakilxvs'}/`;
function fixUrls(v) {
  if (typeof v === 'string') return v.includes(OLD_CLOUD) ? v.split(OLD_CLOUD).join(NEW_CLOUD) : v;
  if (Array.isArray(v)) return v.map(fixUrls);
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
    const out = {};
    for (const k of Object.keys(v)) out[k] = fixUrls(v[k]);
    return out;
  }
  return v;
}

// ─── Internal helper ─────────────────────────────────────────
// Strips the `id` field from data before writing. Firestore stores doc IDs
// as document keys, NOT as fields inside the doc. Storing `id` as a field
// corrupts later reads (the read returns the stored `id` instead of the
// real document key). Always run write payloads through this helper.
function stripId(data) {
  if (!data || typeof data !== 'object') return data;
  const { id: _id, ...clean } = data;
  return clean;
}

// ─── Portfolio Docs (singleton documents) ────────────────────
export async function getPortfolioDoc(docName) {
  try {
    const ref = doc(db, 'portfolio', docName);
    const snap = await getDoc(ref);
    return snap.exists() ? fixUrls(snap.data()) : null;
  } catch (e) {
    console.error(`getPortfolioDoc(${docName}):`, e);
    return null;
  }
}

export async function setPortfolioDoc(docName, data) {
  try {
    const ref = doc(db, 'portfolio', docName);
    await setDoc(ref, { ...stripId(data), updatedAt: serverTimestamp() }, { merge: true });
    return true;
  } catch (e) {
    console.error(`setPortfolioDoc(${docName}):`, e);
    throw e;
  }
}

// ─── Generic Collection Helpers ───────────────────────────────
export async function getCollection(collectionName, orderField = 'order') {
  try {
    const q = query(collection(db, collectionName), orderBy(orderField, 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ ...fixUrls(d.data()), id: d.id }));
  } catch (e) {
    // fallback without ordering
    try {
      const snap = await getDocs(collection(db, collectionName));
      return snap.docs.map(d => ({ ...fixUrls(d.data()), id: d.id }));
    } catch (e2) {
      console.error(`getCollection(${collectionName}):`, e2);
      return [];
    }
  }
}

export async function addDocument(collectionName, data) {
  try {
    const ref = await addDoc(collection(db, collectionName), {
      ...stripId(data),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (e) {
    console.error(`addDocument(${collectionName}):`, e);
    throw e;
  }
}

export async function updateDocument(collectionName, id, data) {
  try {
    const ref = doc(db, collectionName, id);
    await updateDoc(ref, { ...stripId(data), updatedAt: serverTimestamp() });
    return true;
  } catch (e) {
    console.error(`updateDocument(${collectionName}, ${id}):`, e);
    throw e;
  }
}

export async function deleteDocument(collectionName, id) {
  try {
    await deleteDoc(doc(db, collectionName, id));
    return true;
  } catch (e) {
    console.error(`deleteDocument(${collectionName}, ${id}):`, e);
    throw e;
  }
}

// ─── Skills ───────────────────────────────────────────────────
export const getSkills  = ()       => getCollection('skills');
export const addSkill   = (data)   => addDocument('skills', data);
export const updateSkill = (id, d) => updateDocument('skills', id, d);
export const deleteSkill = (id)    => deleteDocument('skills', id);

// ─── Projects ─────────────────────────────────────────────────
export const getProjects  = ()       => getCollection('projects');
export const addProject   = (data)   => addDocument('projects', data);
export const updateProject = (id, d) => updateDocument('projects', id, d);
export const deleteProject = (id)    => deleteDocument('projects', id);

export async function getFeaturedProjects() {
  // NOTE: Do NOT use compound where + orderBy here — it requires a Firestore
  // composite index and silently fails on deployments without one. We fetch
  // all projects, filter in JS, then sort in JS.
  try {
    const snap = await getDocs(collection(db, 'projects'));
    return snap.docs
      .map(d => ({ id: d.id, ...fixUrls(d.data()) }))
      .filter(p => p.featured === true && p.active !== false)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  } catch (e) {
    console.error('getFeaturedProjects:', e);
    return [];
  }
}

// ─── Apps ─────────────────────────────────────────────────────
export const getApps   = ()       => getCollection('apps');
export const addApp    = (data)   => addDocument('apps', data);
export const updateApp = (id, d)  => updateDocument('apps', id, d);
export const deleteApp = (id)     => deleteDocument('apps', id);

// ─── Files ────────────────────────────────────────────────────
export const getFiles   = ()       => getCollection('files');
export const addFile    = (data)   => addDocument('files', data);
export const updateFile = (id, d)  => updateDocument('files', id, d);
export const deleteFile = (id)     => deleteDocument('files', id);

// ─── Reviews ──────────────────────────────────────────────────
export async function getApprovedReviews() {
  try {
    const q = query(collection(db, 'reviews'), orderBy('approvedAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ ...fixUrls(d.data()), id: d.id }));
  } catch (e) {
    console.error('getApprovedReviews:', e);
    return [];
  }
}

export const getPendingReviews  = () => getCollection('reviews_pending',  'submittedAt');
export const getRejectedReviews = () => getCollection('reviews_rejected', 'rejectedAt');
export const updateReview       = (id, d) => updateDocument('reviews', id, d);
export const deleteReview       = (id)    => deleteDocument('reviews', id);

export async function approveReview(pendingId, data, verified = false) {
  try {
    const { id: _id, ...cleanData } = data;
    const batch = writeBatch(db);
    const approvedRef = doc(collection(db, 'reviews'));
    batch.set(approvedRef, {
      ...cleanData,
      verified,
      approvedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'reviews_pending', pendingId));
    await batch.commit();
    return true;
  } catch (e) {
    console.error('approveReview:', e);
    throw e;
  }
}

export async function rejectReview(pendingId, data) {
  try {
    const { id: _id, ...cleanData } = data;
    const batch = writeBatch(db);
    const rejectedRef = doc(collection(db, 'reviews_rejected'));
    batch.set(rejectedRef, { ...cleanData, rejectedAt: serverTimestamp() });
    batch.delete(doc(db, 'reviews_pending', pendingId));
    await batch.commit();
    return true;
  } catch (e) {
    console.error('rejectReview:', e);
    throw e;
  }
}

export async function restoreReview(rejectedId, data) {
  try {
    const { id: _id, ...cleanData } = data;
    const batch = writeBatch(db);
    const pendingRef = doc(collection(db, 'reviews_pending'));
    batch.set(pendingRef, { ...cleanData, status: 'pending', submittedAt: serverTimestamp() });
    batch.delete(doc(db, 'reviews_rejected', rejectedId));
    await batch.commit();
    return true;
  } catch (e) {
    console.error('restoreReview:', e);
    throw e;
  }
}

export async function unpublishReview(publishedId, data) {
  try {
    const { id: _id, ...cleanData } = data;
    const batch = writeBatch(db);
    const pendingRef = doc(collection(db, 'reviews_pending'));
    batch.set(pendingRef, { ...cleanData, status: 'pending', submittedAt: cleanData.submittedAt || serverTimestamp() });
    batch.delete(doc(db, 'reviews', publishedId));
    await batch.commit();
    return true;
  } catch (e) {
    console.error('unpublishReview:', e);
    throw e;
  }
}

// ─── Messages ─────────────────────────────────────────────────
export async function getMessages() {
  try {
    const q = query(collection(db, 'messages'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...fixUrls(d.data()) }));
  } catch (e) {
    console.error('getMessages:', e);
    return [];
  }
}

export async function getArchivedMessages() {
  try {
    const q = query(collection(db, 'messages_archived'), orderBy('archivedAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...fixUrls(d.data()) }));
  } catch (e) {
    console.error('getArchivedMessages:', e);
    return [];
  }
}

export const updateMessage = (id, d) => updateDocument('messages', id, d);

export async function archiveMessage(id, data) {
  try {
    // Strip `id` field — never store doc ID as a field inside the doc itself.
    // Same pattern as approveReview/rejectReview/restoreReview.
    const { id: _id, ...cleanData } = data;
    const batch = writeBatch(db);
    const archivedRef = doc(collection(db, 'messages_archived'));
    batch.set(archivedRef, { ...cleanData, archivedAt: serverTimestamp() });
    batch.delete(doc(db, 'messages', id));
    await batch.commit();
    return true;
  } catch (e) {
    console.error('archiveMessage:', e);
    throw e;
  }
}

export const deleteMessage = (id) => deleteDocument('messages', id);

// ─── Payment ──────────────────────────────────────────────────
export const getPaymentMethods  = () => getCollection('payment_methods');
export const addPaymentMethod   = (d) => addDocument('payment_methods', d);
export const updatePaymentMethod = (id, d) => updateDocument('payment_methods', id, d);
export const deletePaymentMethod = (id)    => deleteDocument('payment_methods', id);

export const getPaymentCrypto  = () => getCollection('payment_crypto');
export const addPaymentCrypto   = (d) => addDocument('payment_crypto', d);
export const updatePaymentCrypto = (id, d) => updateDocument('payment_crypto', id, d);
export const deletePaymentCrypto = (id)    => deleteDocument('payment_crypto', id);

export const getPaymentGateways  = () => getCollection('payment_gateways');
export const addPaymentGateway   = (d) => addDocument('payment_gateways', d);
export const updatePaymentGateway = (id, d) => updateDocument('payment_gateways', id, d);
export const deletePaymentGateway = (id)    => deleteDocument('payment_gateways', id);

// ─── Batch Order Update ───────────────────────────────────────
export async function batchUpdateOrder(collectionName, items) {
  try {
    const batch = writeBatch(db);
    items.forEach((item, index) => {
      const ref = doc(db, collectionName, item.id);
      batch.update(ref, { order: index });
    });
    await batch.commit();
    return true;
  } catch (e) {
    console.error(`batchUpdateOrder(${collectionName}):`, e);
    throw e;
  }
}

// ─── Seed Data ────────────────────────────────────────────────
export async function seedSampleData() {
  const batch = writeBatch(db);

  // Hero
  batch.set(doc(db, 'portfolio', 'hero'), {
    name: 'Shakil',
    taglines: [
      'CMS & Custom Web Expert',
      'Shopify Developer',
      'Digital Marketing Strategist',
      'eCommerce Growth Hacker',
      'Conversion Rate Optimizer',
    ],
    subtitle: '6+ years building premium stores, marketing systems, and custom web experiences for global brands.',
    stat1Label: 'Projects Done',
    stat1Value: 5000,
    stat2Label: 'Happy Clients',
    stat2Value: 1200,
    stat3Label: 'Countries',
    stat3Value: 47,
    stat4Label: 'Years XP',
    stat4Value: 6,
    cta1Text: 'View My Work',
    cta1Url: '/projects',
    cta2Text: 'Hire Me',
    cta2Url: '/contact',
    profileImageUrl: NEW_CLOUD + 'image/upload/v1/portfolio/profile',
    responseTime: '< 2 hrs',
    updatedAt: serverTimestamp(),
  });

  // About
  batch.set(doc(db, 'portfolio', 'about'), {
    bio: 'I\'m Shakil — a CMS specialist, Shopify developer, and digital marketing expert with 6+ years of experience helping businesses scale online. I\'ve worked with 5000+ global clients across eCommerce, SaaS, and service industries.\n\nI build fast, conversion-focused websites and run data-driven ad campaigns that consistently deliver measurable ROI. My work spans Shopify, WordPress, Wix, Webflow, custom Next.js builds, Meta Ads, Google Ads, and more.',
    cvUrl: 'https://drive.google.com/file/d/your-cv-link',
    stat1Label: 'Projects',
    stat1Value: 5000,
    stat2Label: 'Clients',
    stat2Value: 1200,
    stat3Label: 'Countries',
    stat3Value: 47,
    stat4Label: 'Years',
    stat4Value: 6,
    updatedAt: serverTimestamp(),
  });

  // Contact
  batch.set(doc(db, 'portfolio', 'contact'), {
    phone: '+880 1234 567890',
    email: 'shakilxvs@gmail.com',
    whatsapp: '+880 1234 567890',
    instagram: 'https://instagram.com/shakilxvs',
    linkedin: 'https://linkedin.com/in/shakilxvs',
    twitter: 'https://twitter.com/shakilxvs',
    facebook: 'https://facebook.com/shakilxvs',
    tiktok: 'https://tiktok.com/@shakilxvs',
    workingHours: 'Mon–Fri, 9AM–11PM BST',
    showPhone: true,
    showEmail: true,
    showWhatsapp: true,
    showInstagram: true,
    showLinkedin: true,
    showTwitter: true,
    showFacebook: true,
    showTiktok: true,
    updatedAt: serverTimestamp(),
  });

  // Site Settings
  batch.set(doc(db, 'portfolio', 'siteSettings'), {
    siteName: 'Shakil — CMS & Web Expert',
    metaDescription: 'Shakil is a CMS & Custom Web Expert, Shopify Developer, and Digital Marketer with 6+ years experience and 5000+ global projects.',
    ogImageUrl: '/og-image.png',
    updatedAt: serverTimestamp(),
  });

  // Payment Banks
  batch.set(doc(db, 'portfolio', 'paymentBanks'), {
    bdt: {
      bankName: 'Dutch-Bangla Bank Limited (DBBL)',
      accountName: 'Shakil Ahmed',
      accountNumber: '1234567890',
      routing: 'DBBLDDDH',
      notes: 'For BDT transfers via remittance services',
    },
    usd: {
      bankName: 'Mercury Business Banking',
      accountName: 'Shakil Ahmed',
      accountNumber: '9876543210',
      routing: '026073150',
      notes: 'ACH / Wire / SWIFT accepted',
    },
    updatedAt: serverTimestamp(),
  });

  // Payment Wallets
  batch.set(doc(db, 'portfolio', 'paymentWallets'), {
    bkash: { number: '01234-567890' },
    nagad: { number: '01234-567890' },
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  // Skills
  const skills = [
    { name: 'Shopify Development', icon: '🛒', level: 98, color: '#96bf48', description: 'Custom themes, apps, Liquid, headless Shopify, store optimization', order: 0, active: true },
    { name: 'WordPress', icon: '📝', level: 95, color: '#21759b', description: 'Custom themes, WooCommerce, Elementor, ACF, performance tuning', order: 1, active: true },
    { name: 'Digital Marketing', icon: '📈', level: 92, color: '#00ff88', description: 'Full-funnel strategy, SEO, CRO, analytics, email marketing', order: 2, active: true },
    { name: 'Dropshipping & eCommerce', icon: '📦', level: 90, color: '#ff4500', description: 'Product research, supplier sourcing, store setup, scaling strategies', order: 3, active: true },
    { name: 'Google Ads', icon: '🔍', level: 88, color: '#fbbc04', description: 'Search, Shopping, Display, Performance Max — $50K+/mo managed spend', order: 4, active: true },
    { name: 'Meta Ads', icon: '📘', level: 87, color: '#1877f2', description: 'Facebook & Instagram ads, retargeting, lookalike audiences, creative testing', order: 5, active: true },
    { name: 'UI/UX Design', icon: '🎨', level: 85, color: '#7c3aed', description: 'Figma, wireframing, conversion-focused design, dark mode, design systems', order: 6, active: true },
    { name: 'CMS & Custom Web', icon: '⚡', level: 94, color: '#f59e0b', description: 'Next.js, React, Firebase, headless CMS, custom dashboards', order: 7, active: true },
  ];
  for (const skill of skills) {
    await addDoc(collection(db, 'skills'), { ...skill, createdAt: serverTimestamp() });
  }

  // Projects
  const projects = [
    { title: 'Shopify Fashion Store Redesign', description: 'Complete redesign of a Shopify fashion store with custom Liquid theme, product page optimization, and UX improvements that boosted CVR by 40%.', category: 'CMS', tags: ['Shopify', 'Liquid', 'UI/UX'], thumbnailUrl: 'https://picsum.photos/seed/proj1/800/450', liveUrl: 'https://shopify.com', metrics: '+40% CVR', featured: true, active: true, order: 0 },
    { title: 'WooCommerce Multi-Product Site', description: 'Built a WooCommerce store with 500+ products, custom filtering, subscription products, and Stripe integration.', category: 'CMS', tags: ['WordPress', 'WooCommerce', 'Stripe'], thumbnailUrl: 'https://picsum.photos/seed/proj2/800/450', liveUrl: 'https://wordpress.com', metrics: '500+ Products', featured: true, active: true, order: 1 },
    { title: 'Meta Ads — 4.2x ROAS Campaign', description: 'Managed $15K/month Meta Ads budget for a DTC brand, achieving 4.2x ROAS through creative testing and audience segmentation.', category: 'Marketing', tags: ['Meta Ads', 'DTC', 'ROAS'], thumbnailUrl: 'https://picsum.photos/seed/proj3/800/450', liveUrl: 'https://facebook.com/business', metrics: '4.2x ROAS', featured: true, active: true, order: 2 },
    { title: 'Google Ads $50K/mo Management', description: 'Managed a $50K/month Google Ads account across Search, Shopping, and Performance Max campaigns for an eCommerce brand.', category: 'Marketing', tags: ['Google Ads', 'Shopping', 'PMax'], thumbnailUrl: 'https://picsum.photos/seed/proj4/800/450', liveUrl: 'https://ads.google.com', metrics: '$50K/mo', featured: false, active: true, order: 3 },
    { title: 'Messify — Mess Management App', description: 'Custom Next.js application for mess/hostel management with Firebase backend, real-time updates, and mobile-first design.', category: 'Custom Built', tags: ['Next.js', 'Firebase', 'React'], thumbnailUrl: 'https://picsum.photos/seed/proj5/800/450', liveUrl: 'https://messify.vercel.app', metrics: '500+ Users', featured: false, active: true, order: 4 },
    { title: 'Wishpr — Anonymous Messaging', description: 'A viral anonymous messaging platform built with Next.js and Firebase, reaching 10K+ users in first month.', category: 'Custom Built', tags: ['Next.js', 'Firebase', 'Viral'], thumbnailUrl: 'https://picsum.photos/seed/proj6/800/450', liveUrl: 'https://wishpr.vercel.app', metrics: '10K+ Users', featured: false, active: true, order: 5 },
  ];
  for (const project of projects) {
    await addDoc(collection(db, 'projects'), { ...project, createdAt: serverTimestamp() });
  }

  // Apps
  const apps = [
    { name: 'Messify', url: 'https://messify.vercel.app', status: 'Live', featured: true, active: true, order: 0 },
    { name: 'Wishpr Xvs', url: 'https://wishpr.vercel.app', status: 'Live', featured: false, active: true, order: 1 },
    { name: 'Portfolio CMS', url: 'https://shakilxvs.com', status: 'Live', featured: false, active: true, order: 2 },
  ];
  for (const app of apps) {
    await addDoc(collection(db, 'apps'), { ...app, createdAt: serverTimestamp() });
  }

  // Files
  const files = [
    { name: 'Shopify Launch Checklist', description: 'Complete pre-launch checklist for Shopify stores — 50+ action items covering SEO, speed, payments, and CRO.', type: 'PDF', version: 'v1.0', link: 'https://drive.google.com/file/d/placeholder', price: '', active: true, order: 0 },
    { name: 'eCommerce Ad Strategy Guide', description: 'Proven ad strategy framework used across 200+ successful eCommerce brands. Covers Meta, Google, and TikTok.', type: 'PDF', version: 'v2.1', link: 'https://drive.google.com/file/d/placeholder', price: '', active: true, order: 1 },
    { name: 'Store Audit Template', description: 'Professional Shopify store audit spreadsheet. Identify conversion killers and growth opportunities fast.', type: 'XLSX', version: 'v1.0', link: 'https://buy.stripe.com/placeholder', price: '9.99', active: true, order: 2 },
  ];
  for (const file of files) {
    await addDoc(collection(db, 'files'), { ...file, createdAt: serverTimestamp() });
  }

  // Reviews
  const reviews = [
    { name: 'James Mitchell', email: 'james@example.com', service: 'Shopify Development', rating: 5, text: 'Shakil completely transformed our Shopify store. Sales went up 40% in the first month. Incredible attention to detail and communication throughout the project.', country: 'United States', countryFlag: '🇺🇸', verified: true, videoUrl: '', submittedAt: serverTimestamp(), approvedAt: serverTimestamp() },
    { name: 'Sarah Okonkwo', email: 'sarah@example.com', service: 'Meta Ads Management', rating: 5, text: 'Our ROAS went from 1.8x to 4.2x in 6 weeks. Shakil really knows Meta Ads inside out. Clear reports, proactive communication, and real results.', country: 'United Kingdom', countryFlag: '🇬🇧', verified: true, videoUrl: '', submittedAt: serverTimestamp(), approvedAt: serverTimestamp() },
    { name: 'Carlos Mendez', email: 'carlos@example.com', service: 'WordPress Development', rating: 4, text: 'Great work on our WooCommerce store. Delivered on time and the site loads super fast. Would definitely work with Shakil again on future projects.', country: 'Canada', countryFlag: '🇨🇦', verified: true, videoUrl: '', submittedAt: serverTimestamp(), approvedAt: serverTimestamp() },
  ];
  for (const review of reviews) {
    await addDoc(collection(db, 'reviews'), review);
  }

  return true;
}

// ─── File Download Counter ────────────────────────────────
export async function incrementFileDownload(fileId) {
  try {
    const { increment } = await import('firebase/firestore');
    const ref = doc(db, 'files', fileId);
    await updateDoc(ref, { downloads: increment(1) });
    return true;
  } catch (e) { console.error('incrementFileDownload:', e); return false; }
}

// ─── Message Replies ──────────────────────────────────────
export async function saveMessageReply(messageId, replyText, replyTo) {
  try {
    const ref = doc(db, 'messages', messageId);
    const { arrayUnion } = await import('firebase/firestore');
    await updateDoc(ref, {
      replies: arrayUnion({
        text: replyText,
        to: replyTo,
        sentAt: new Date().toISOString(),
      })
    });
    return true;
  } catch (e) { console.error('saveMessageReply:', e); throw e; }
}

// ─── Custom Pages ─────────────────────────────────────────
export async function getCustomPages() {
  try {
    const ref = doc(db, 'portfolio', 'customPages');
    const snap = await getDoc(ref);
    return snap.exists() ? (fixUrls(snap.data()).pages || []) : [];
  } catch (e) { console.error('getCustomPages:', e); return []; }
}

export async function setCustomPages(pages) {
  try {
    const ref = doc(db, 'portfolio', 'customPages');
    await setDoc(ref, { pages, updatedAt: serverTimestamp() }, { merge: true });
    return true;
  } catch (e) { console.error('setCustomPages:', e); throw e; }
}

// ─── Analytics counters ───────────────────────────────────
export async function trackPageView(page) {
  try {
    const ref = doc(db, 'analytics', 'pageViews');
    const { increment } = await import('firebase/firestore');
    await setDoc(ref, { [page]: increment(1), lastUpdated: serverTimestamp() }, { merge: true });
  } catch {}
}

export async function getAnalytics() {
  try {
    const [pvSnap, msgSnap, revSnap, filesSnap] = await Promise.all([
      getDoc(doc(db, 'analytics', 'pageViews')),
      getDocs(collection(db, 'messages')),
      getDocs(collection(db, 'reviews')),
      getDocs(collection(db, 'files')),
    ]);
    return {
      pageViews: pvSnap.exists() ? fixUrls(pvSnap.data()) : {},
      totalMessages: msgSnap.size,
      totalReviews: revSnap.size,
      totalFiles: filesSnap.size,
    };
  } catch (e) { console.error('getAnalytics:', e); return {}; }
}

// ─── Team Members ─────────────────────────────────────────
export async function getTeamMembers() {
  try {
    const ref = doc(db, 'portfolio', 'teamMembers');
    const snap = await getDoc(ref);
    return snap.exists() ? (fixUrls(snap.data()).members || []) : [];
  } catch (e) { console.error('getTeamMembers:', e); return []; }
}

export async function setTeamMembers(members) {
  try {
    const ref = doc(db, 'portfolio', 'teamMembers');
    await setDoc(ref, { members, updatedAt: serverTimestamp() }, { merge: true });
    return true;
  } catch (e) { console.error('setTeamMembers:', e); throw e; }
}

// ─── Services Page ────────────────────────────────────────
export async function getServices() {
  try {
    const ref = doc(db, 'portfolio', 'services');
    const snap = await getDoc(ref);
    return snap.exists() ? fixUrls(snap.data()) : null;
  } catch (e) {
    console.error('getServices:', e);
    return null;
  }
}

export async function setServices(data) {
  try {
    const ref = doc(db, 'portfolio', 'services');
    await setDoc(ref, { ...data, updatedAt: serverTimestamp() }, { merge: true });
    return true;
  } catch (e) {
    console.error('setServices:', e);
    throw e;
  }
}

// ─── CRM — Clients ────────────────────────────────────────────
export async function getClients() {
  try {
    const snap = await getDocs(collection(db, 'clients'));
    return snap.docs.map(d => ({ id: d.id, ...fixUrls(d.data()) }));
  } catch (e) { console.error('getClients:', e); return []; }
}

export async function addClient(data) {
  try {
    const ref = await addDoc(collection(db, 'clients'), {
      ...stripId(data), createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (e) { console.error('addClient:', e); throw e; }
}

export async function updateClient(id, data) {
  try {
    await updateDoc(doc(db, 'clients', id), { ...stripId(data), updatedAt: serverTimestamp() });
    return true;
  } catch (e) { console.error('updateClient:', e); throw e; }
}

export async function deleteClient(id) {
  try {
    await deleteDoc(doc(db, 'clients', id));
    return true;
  } catch (e) { console.error('deleteClient:', e); throw e; }
}

export async function getClientByUsername(username) {
  try {
    const q = query(collection(db, 'clients'), where('username', '==', username.toLowerCase()));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return { id: snap.docs[0].id, ...fixUrls(snap.docs[0].data()) };
  } catch (e) { console.error('getClientByUsername:', e); return null; }
}

export async function getClientByEmail(email) {
  try {
    const q = query(collection(db, 'clients'), where('email', '==', email.toLowerCase()));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return { id: snap.docs[0].id, ...fixUrls(snap.docs[0].data()) };
  } catch (e) { console.error('getClientByEmail:', e); return null; }
}

export async function getClientById(id) {
  try {
    const snap = await getDoc(doc(db, 'clients', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...fixUrls(snap.data()) };
  } catch (e) { console.error('getClientById:', e); return null; }
}

// ─── CRM — Portal Projects ────────────────────────────────────
export async function getClientProjects(clientId) {
  try {
    const q = query(collection(db, 'portal_projects'), where('clientId', '==', clientId));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...fixUrls(d.data()) }))
      .sort((a,b) => {
        const at = a.createdAt?.seconds ?? 0;
        const bt = b.createdAt?.seconds ?? 0;
        return bt - at;
      });
  } catch (e) { console.error('getClientProjects:', e); return []; }
}

export async function getAllPortalProjects() {
  try {
    const q = query(collection(db, 'portal_projects'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...fixUrls(d.data()) }));
  } catch (e) { console.error('getAllPortalProjects:', e); return []; }
}

export async function addPortalProject(data) {
  try {
    const ref = await addDoc(collection(db, 'portal_projects'), { ...stripId(data), createdAt: serverTimestamp() });
    return ref.id;
  } catch (e) { console.error('addPortalProject:', e); throw e; }
}

export async function updatePortalProject(id, data) {
  try {
    await updateDoc(doc(db, 'portal_projects', id), { ...stripId(data), updatedAt: serverTimestamp() });
    return true;
  } catch (e) { console.error('updatePortalProject:', e); throw e; }
}

export async function deletePortalProject(id) {
  try {
    await deleteDoc(doc(db, 'portal_projects', id));
    return true;
  } catch (e) { console.error('deletePortalProject:', e); throw e; }
}

// ─── CRM — Tasks ──────────────────────────────────────────────
export async function getProjectTasks(projectId) {
  try {
    const q = query(collection(db, 'portal_tasks'), where('projectId', '==', projectId));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...fixUrls(d.data()) }))
      .sort((a,b) => {
        const at = a.createdAt?.seconds ?? 0;
        const bt = b.createdAt?.seconds ?? 0;
        return at - bt;
      });
  } catch (e) { console.error('getProjectTasks:', e); return []; }
}

export async function addTask(data) {
  try {
    const ref = await addDoc(collection(db, 'portal_tasks'), { ...stripId(data), createdAt: serverTimestamp() });
    return ref.id;
  } catch (e) { console.error('addTask:', e); throw e; }
}

export async function updateTask(id, data) {
  try {
    await updateDoc(doc(db, 'portal_tasks', id), { ...stripId(data), updatedAt: serverTimestamp() });
    return true;
  } catch (e) { console.error('updateTask:', e); throw e; }
}

export async function deleteTask(id) {
  try {
    await deleteDoc(doc(db, 'portal_tasks', id));
    return true;
  } catch (e) { console.error('deleteTask:', e); throw e; }
}

// ─── CRM — Invoices ───────────────────────────────────────────
export async function getClientInvoices(clientId) {
  try {
    const q = query(collection(db, 'portal_invoices'), where('clientId', '==', clientId));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...fixUrls(d.data()) }))
      .sort((a,b) => {
        const at = a.createdAt?.seconds ?? 0;
        const bt = b.createdAt?.seconds ?? 0;
        return bt - at;
      });
  } catch (e) { console.error('getClientInvoices:', e); return []; }
}

export async function getAllInvoices() {
  try {
    const q = query(collection(db, 'portal_invoices'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...fixUrls(d.data()) }));
  } catch (e) { console.error('getAllInvoices:', e); return []; }
}

export async function addInvoice(data) {
  try {
    const ref = await addDoc(collection(db, 'portal_invoices'), { ...stripId(data), createdAt: serverTimestamp() });
    return ref.id;
  } catch (e) { console.error('addInvoice:', e); throw e; }
}

export async function updateInvoice(id, data) {
  try {
    await updateDoc(doc(db, 'portal_invoices', id), { ...stripId(data), updatedAt: serverTimestamp() });
    return true;
  } catch (e) { console.error('updateInvoice:', e); throw e; }
}

export async function deleteInvoice(id) {
  try {
    await deleteDoc(doc(db, 'portal_invoices', id));
    return true;
  } catch (e) { console.error('deleteInvoice:', e); throw e; }
}

// ─── CRM — Portal Messages ────────────────────────────────────
export async function getPortalMessages(clientId) {
  try {
    const q = query(collection(db, 'portal_messages'), where('clientId', '==', clientId));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...fixUrls(d.data()) }))
      .sort((a,b) => {
        const at = a.sentAt?.seconds ?? 0;
        const bt = b.sentAt?.seconds ?? 0;
        return at - bt;
      });
  } catch (e) { console.error('getPortalMessages:', e); return []; }
}

export async function getAllPortalMessages() {
  try {
    const q = query(collection(db, 'portal_messages'), orderBy('sentAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...fixUrls(d.data()) }));
  } catch (e) { console.error('getAllPortalMessages:', e); return []; }
}

export async function sendPortalMessage(data) {
  try {
    const ref = await addDoc(collection(db, 'portal_messages'), {
      ...stripId(data),
      sentAt: serverTimestamp(),
      read: false,
    });
    return ref.id;
  } catch (e) { console.error('sendPortalMessage:', e); throw e; }
}

export async function markPortalMessageRead(id) {
  try {
    await updateDoc(doc(db, 'portal_messages', id), { read: true });
    return true;
  } catch (e) { console.error('markPortalMessageRead:', e); return false; }
}

// ─── CRM — Portal Files ───────────────────────────────────────
export async function getProjectFiles(projectId) {
  try {
    const q = query(collection(db, 'portal_files'), where('projectId', '==', projectId));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...fixUrls(d.data()) }))
      .sort((a,b) => {
        const at = a.createdAt?.seconds ?? 0;
        const bt = b.createdAt?.seconds ?? 0;
        return bt - at;
      });
  } catch (e) { console.error('getProjectFiles:', e); return []; }
}

export async function addPortalFile(data) {
  try {
    const ref = await addDoc(collection(db, 'portal_files'), { ...stripId(data), createdAt: serverTimestamp() });
    return ref.id;
  } catch (e) { console.error('addPortalFile:', e); throw e; }
}

export async function deletePortalFile(id) {
  try {
    await deleteDoc(doc(db, 'portal_files', id));
    return true;
  } catch (e) { console.error('deletePortalFile:', e); throw e; }
}

// ─── Dashboard Stats ──────────────────────────────────────
export async function getDashboardStats() {
  try {
    const [
      clientsSnap, projectsSnap, invoicesSnap,
      messagesSnap, portalMsgSnap, reviewsSnap,
    ] = await Promise.all([
      getDocs(collection(db, 'clients')),
      getDocs(collection(db, 'portal_projects')),
      getDocs(collection(db, 'portal_invoices')),
      getDocs(collection(db, 'messages')),
      getDocs(collection(db, 'portal_messages')),
      getDocs(collection(db, 'reviews')),
    ]);

    const invoices = invoicesSnap.docs.map(d => fixUrls(d.data()));
    const totalInvoiced  = invoices.reduce((s,i) => s + Number(i.amount||0), 0);
    const totalPaid      = invoices.filter(i=>i.status==='Paid').reduce((s,i) => s + Number(i.amount||0), 0);
    const totalOutstanding = invoices.filter(i=>i.status!=='Paid').reduce((s,i) => s + Number(i.amount||0), 0);

    const projects = projectsSnap.docs.map(d => fixUrls(d.data()));
    const projectsByStatus = {
      Planning:    projects.filter(p=>p.status==='Planning').length,
      'In Progress': projects.filter(p=>p.status==='In Progress').length,
      Review:      projects.filter(p=>p.status==='Review').length,
      Completed:   projects.filter(p=>p.status==='Completed').length,
    };

    const unreadPortal   = portalMsgSnap.docs.filter(d=>!fixUrls(d.data()).read && fixUrls(d.data()).from==='client').length;
    const unreadContact  = messagesSnap.docs.filter(d=>!fixUrls(d.data()).read).length;

    return {
      totalClients:      clientsSnap.size,
      totalProjects:     projectsSnap.size,
      activeProjects:    projects.filter(p=>p.status!=='Completed'&&p.status!=='Cancelled').length,
      totalInvoiced,
      totalPaid,
      totalOutstanding,
      totalInvoices:     invoicesSnap.size,
      unpaidInvoices:    invoices.filter(i=>i.status==='Unpaid'||i.status==='Overdue').length,
      unreadMessages:    unreadContact + unreadPortal,
      totalReviews:      reviewsSnap.size,
      projectsByStatus,
    };
  } catch (e) { console.error('getDashboardStats:', e); return null; }
}

// ─── Project by Slug ──────────────────────────────────────
export async function getProjectBySlug(slug) {
  try {
    const q = query(collection(db, 'projects'), where('slug', '==', slug));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return { id: snap.docs[0].id, ...fixUrls(snap.docs[0].data()) };
  } catch (e) { console.error('getProjectBySlug:', e); return null; }
}

// ─── FAQ ──────────────────────────────────────────────────
export async function getFAQ() {
  try {
    const ref = doc(db, 'portfolio', 'faq');
    const snap = await getDoc(ref);
    return snap.exists() ? (fixUrls(snap.data()).items || []) : [];
  } catch (e) { console.error('getFAQ:', e); return []; }
}

export async function setFAQ(items) {
  try {
    const ref = doc(db, 'portfolio', 'faq');
    await setDoc(ref, { items, updatedAt: serverTimestamp() }, { merge: true });
    return true;
  } catch (e) { console.error('setFAQ:', e); throw e; }
}

// ─── Blog Posts ───────────────────────────────────────────
export async function getAllBlogPosts() {
  try {
    const snap = await getDocs(collection(db, 'blog_posts'));
    return snap.docs.map(d => ({ id: d.id, ...fixUrls(d.data()) }))
      .sort((a, b) => {
        const at = a.createdAt?.seconds ?? 0;
        const bt = b.createdAt?.seconds ?? 0;
        return bt - at;
      });
  } catch (e) { console.error('getAllBlogPosts:', e); return []; }
}

export async function getPublishedBlogPosts() {
  try {
    const q = query(collection(db, 'blog_posts'), where('status', '==', 'published'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...fixUrls(d.data()) }))
      .sort((a, b) => {
        const at = a.publishedAt?.seconds ?? a.createdAt?.seconds ?? 0;
        const bt = b.publishedAt?.seconds ?? b.createdAt?.seconds ?? 0;
        return bt - at;
      });
  } catch (e) { console.error('getPublishedBlogPosts:', e); return []; }
}

export async function getBlogPostBySlug(slug) {
  try {
    const q = query(collection(db, 'blog_posts'), where('slug', '==', slug));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return { id: snap.docs[0].id, ...fixUrls(snap.docs[0].data()) };
  } catch (e) { console.error('getBlogPostBySlug:', e); return null; }
}

export async function addBlogPost(data) {
  try {
    const ref = await addDoc(collection(db, 'blog_posts'), {
      ...stripId(data), createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (e) { console.error('addBlogPost:', e); throw e; }
}

export async function updateBlogPost(id, data) {
  try {
    await updateDoc(doc(db, 'blog_posts', id), { ...stripId(data), updatedAt: serverTimestamp() });
    return true;
  } catch (e) { console.error('updateBlogPost:', e); throw e; }
}

export async function deleteBlogPost(id) {
  try {
    await deleteDoc(doc(db, 'blog_posts', id));
    return true;
  } catch (e) { console.error('deleteBlogPost:', e); throw e; }
}

// ─── Log Feature — Settings ───────────────────────────────
// logSettings lives inside the `portfolio` collection as a
// single document (same pattern as hero, about, contact, faq, services).
// Fields: page_title, page_subtitle, page_enabled.
export async function getLogSettings() {
  try {
    const ref = doc(db, 'portfolio', 'logSettings');
    const snap = await getDoc(ref);
    return snap.exists() ? fixUrls(snap.data()) : null;
  } catch (e) { console.error('getLogSettings:', e); return null; }
}

export async function setLogSettings(data) {
  try {
    const ref = doc(db, 'portfolio', 'logSettings');
    await setDoc(ref, { ...stripId(data), updatedAt: serverTimestamp() }, { merge: true });
    return true;
  } catch (e) { console.error('setLogSettings:', e); throw e; }
}

// ─── Log Feature — Posts ──────────────────────────────────
// Sort keys (featured DESC, post_date DESC) are computed in JS
// to avoid requiring a Firestore composite index. This matches
// the getFeaturedProjects pattern elsewhere in this file.
export async function getPublishedLogPosts() {
  try {
    const q = query(collection(db, 'logPosts'), where('published', '==', true));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => ({ id: d.id, ...fixUrls(d.data()) }))
      .sort((a, b) => {
        // Featured first
        const fa = a.featured ? 1 : 0;
        const fb = b.featured ? 1 : 0;
        if (fa !== fb) return fb - fa;
        // Then by post_date DESC (newer first)
        const ta = a.post_date?.seconds ?? 0;
        const tb = b.post_date?.seconds ?? 0;
        return tb - ta;
      });
  } catch (e) { console.error('getPublishedLogPosts:', e); return []; }
}

export async function getAllLogPosts() {
  try {
    const snap = await getDocs(collection(db, 'logPosts'));
    return snap.docs
      .map(d => ({ id: d.id, ...fixUrls(d.data()) }))
      .sort((a, b) => {
        const ta = a.created_at?.seconds ?? 0;
        const tb = b.created_at?.seconds ?? 0;
        return tb - ta;
      });
  } catch (e) { console.error('getAllLogPosts:', e); return []; }
}

export async function getLogPostById(id) {
  try {
    const snap = await getDoc(doc(db, 'logPosts', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...fixUrls(snap.data()) };
  } catch (e) { console.error('getLogPostById:', e); return null; }
}

export async function addLogPost(data) {
  try {
    const ref = await addDoc(collection(db, 'logPosts'), {
      ...stripId(data),
      views: 0,
      created_at: serverTimestamp(),
    });
    return ref.id;
  } catch (e) { console.error('addLogPost:', e); throw e; }
}

export async function updateLogPost(id, data) {
  try {
    await updateDoc(doc(db, 'logPosts', id), {
      ...stripId(data),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (e) { console.error('updateLogPost:', e); throw e; }
}

export async function deleteLogPost(id) {
  try {
    await deleteDoc(doc(db, 'logPosts', id));
    return true;
  } catch (e) { console.error('deleteLogPost:', e); throw e; }
}

// Public fire-and-forget view counter. Firestore rules enforce
// that the ONLY field this write can change is `views`, and only
// by +1, and only on published posts — so this is safe to call
// without auth.
export async function incrementLogPostViews(id) {
  try {
    const { increment } = await import('firebase/firestore');
    await updateDoc(doc(db, 'logPosts', id), { views: increment(1) });
    return true;
  } catch (e) {
    // Swallow — view count is non-critical, never surface errors
    return false;
  }
}
