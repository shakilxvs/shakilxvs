/**
 * LogBook posts ported from the legacy /log (shakilxvs.com/log, captured 2026-12-22).
 * Shaped like the future `log_posts` table; pages read it through ./queries only.
 * Legacy SEO keyword tags were trimmed to the five most useful per post.
 */
import type { LogPost } from "./types";

export const LOG_POSTS: LogPost[] = [
  {
    id: "tKnWNOllPlSGBzUab6IE",
    type: "photo",
    title: "Where the Waves Meet My Soul",
    caption: "Somewhere between the endless blue sky and the whispering waves of Chittagong, I found a moment of peace. Walking alone along the shore, with green mountains on the horizon and the ocean at my feet, I realized that sometimes the most beautiful journeys are the quiet ones. No destination, no rush, just me, the sea, and a thousand unspoken thoughts.\n\nChittagong, Bangladesh.",
    postedAt: "2026-10-31T22:07:00.000Z",
    media: {
      path: "v1793484455/log/dhhsqbfwxdlra5zn9wuo.jpg",
      width: 1824,
      height: 1368,
      alt: "Discover a peaceful moment on the beautiful coastline of Chittagong, Bangladesh. Enjoy breathtaking ocean views, distant green mountains, endless blue skies, and the beauty of walking alone by the sea."
    },
    tags: [
      "beach",
      "nature",
      "ocean",
      "solitude",
      "peaceful moments"
    ],
    featured: true
  },
  {
    id: "EvqVxKN7qr2JHSXPcoTv",
    type: "photo",
    title: "Afternoon Nap",
    caption: "A peaceful close-up of a sleeping kitten resting on a notebook. The soft fur textures, relaxed posture, and warm indoor lighting create a calming scene that captures the comfort and innocence of a quiet afternoon.",
    postedAt: "2026-08-30T00:50:00.000Z",
    media: {
      path: "v1788051034/log/pq8mdem1dbk2g8ua8lzc.jpg",
      width: 810,
      height: 1080,
      alt: "A heartwarming pet photography capture by Shakil Ahmed (shakilxvs), featuring a sleeping kitten resting peacefully on a notebook in soft indoor light."
    },
    tags: [
      "cat photography",
      "kitten photography",
      "pet photography",
      "animal photography",
      "sleeping cat"
    ],
    featured: true
  },
  {
    id: "syPNnoallkEfUdjmrIvt",
    type: "photo",
    title: "Through the Lens — An Eye in Focus",
    caption: "A close-up portrait exploring the details of the human eye, framed through transparent glasses and dramatic light. The strong contrast between shadow and highlights creates an intimate, almost cinematic feel.",
    postedAt: "2026-08-30T00:23:00.000Z",
    media: {
      path: "v1788049448/log/amtc4azmnneaqh1q1daq.jpg",
      width: 1459,
      height: 1824,
      alt: "A dramatic close-up eye portrait by Shakil Ahmed (shakilxvs), exploring light, shadow, detail, and composition through creative photography."
    },
    tags: [
      "eye photography",
      "eye portrait",
      "close-up photography",
      "macro photography",
      "portrait photography"
    ],
    featured: true
  },
  {
    id: "7MUmnrH5M196po9dFKBd",
    type: "photo",
    title: "Riverbank at Golden Hour",
    caption: "A quiet riverbank glowing under the warm evening sky, where a traditional wooden boat rests by the shore and a grazing cow adds a touch of rural life. A peaceful glimpse of Bangladesh’s timeless countryside.",
    postedAt: "2026-08-30T00:07:00.000Z",
    media: {
      path: "v1788048485/log/a3rtcs0qeia4g9tgpzwc.jpg",
      width: 1299,
      height: 1732,
      alt: "A peaceful rural Bangladesh landscape featuring a river, traditional wooden boat, grazing cow, and golden evening light."
    },
    tags: [
      "Bangladesh",
      "River",
      "Riverbank",
      "Golden Hour",
      "Sunset"
    ],
    featured: true
  },
  {
    id: "9hYskNIHSCPEUxoeD7vw",
    type: "photo",
    title: "Golden Carriage",
    caption: "A striking view of a yellow railway carriage bathed in warm afternoon light. The strong contrast between light and shadow, geometric lines, and deep shadows creates a bold and cinematic atmosphere.",
    postedAt: "2026-08-30T01:02:00.000Z",
    media: {
      path: "v1788051749/log/ann6f9wsqhx5zfe6cstn.jpg",
      width: 1083,
      height: 1353,
      alt: "A cinematic photograph of a yellow railway carriage captured in warm sunlight, featuring strong geometric lines, dramatic shadows, and rich golden tones by Shakil Ahmed."
    },
    tags: [
      "train photography",
      "railway photography",
      "yellow train",
      "railway carriage"
    ],
    featured: false
  },
  {
    id: "jh9R8gKCOwJsg1SEWQB4",
    type: "photo",
    title: "Echoes of Time",
    caption: "An old brick house standing quietly beneath the open sky, with weathered walls, wooden details, and greenery slowly taking over. The worn textures and warm tones capture the character and beauty of an aging structure.",
    postedAt: "2026-08-30T01:01:00.000Z",
    media: {
      path: "v1788051676/log/ov3lgo17q85po5yjrhse.jpg",
      width: 1200,
      height: 1500,
      alt: "A warm-toned architectural photograph of an old brick house, capturing weathered textures, aged wooden details, and the quiet character of a timeless structure by Shakil Ahmed."
    },
    tags: [
      "old house",
      "old building",
      "brick architecture",
      "architectural photography",
      "heritage photography"
    ],
    featured: false
  },
  {
    id: "lRZMq7tWbnCGmn3iuGvD",
    type: "photo",
    title: "Between Journeys",
    caption: "A quiet moment at a railway station, where a man rests beside a bright yellow train. The warm sunlight, strong colors, and stillness of the scene capture an honest glimpse of life between journeys.",
    postedAt: "2026-08-30T00:59:00.000Z",
    media: {
      path: "v1788051597/log/tayxnglbiagpzhd7oq99.jpg",
      width: 1199,
      height: 1499,
      alt: "A candid railway station photograph capturing a quiet moment beside a yellow train, blending warm light, vivid colors, and documentary-style street photography by Shakil Ahmed."
    },
    tags: [
      "railway photography",
      "railway station",
      "documentary photography",
      "human moments",
      "everyday life"
    ],
    featured: false
  },
  {
    id: "2pIJbyHem8n1BOeukYGe",
    type: "photo",
    title: "Quiet Watch",
    caption: "A quiet portrait of a black dog resting on an old brick wall, captured outdoors with a soft, blurred background. The natural light, textures, and calm expression create a raw and atmospheric moment from everyday life.",
    postedAt: "2026-08-30T00:56:00.000Z",
    media: {
      path: "v1788051405/log/yjyxqbpwwenggensvewa.jpg",
      width: 1368,
      height: 1824,
      alt: "A candid outdoor portrait of a black dog resting on a brick wall, captured by Shakil Ahmed with natural light, soft background, and an authentic street photography feel."
    },
    tags: [
      "black dog",
      "dog photography",
      "animal photography",
      "pet photography",
      "street photography"
    ],
    featured: false
  },
  {
    id: "cnEPp34VUGdO0zo7Cxj8",
    type: "photo",
    title: "A Quiet Moment of Focus",
    caption: "A candid indoor portrait capturing a moment of focus and reflection with a laptop. The contrast between the dark clothing and bright surroundings creates a clean, minimal composition, while the upward gaze adds a thoughtful and aspirational mood.",
    postedAt: "2026-08-30T00:48:00.000Z",
    media: {
      path: "v1788050923/log/lnjl6gzh3amnlkjpbu2u.jpg",
      width: 1368,
      height: 1824,
      alt: "A candid lifestyle portrait by Shakil Ahmed (shakilxvs), featuring a quiet moment with a laptop and a thoughtful, minimal indoor composition."
    },
    tags: [
      "lifestyle photography",
      "indoor photography",
      "laptop photography"
    ],
    featured: false
  },
  {
    id: "Qmyh3xK6gtg9ejn5cX9E",
    type: "photo",
    title: "Two Souls, One View",
    caption: "A black-and-white moment shared between two people overlooking a quiet natural landscape. Framed from behind, the photograph captures a sense of companionship, reflection, and stillness, with deep shadows and the surrounding trees creating a timeless atmosphere.",
    postedAt: "2026-08-30T00:45:00.000Z",
    media: {
      path: "v1788050752/log/ld1jlbwvtklhonezf3zt.jpg",
      width: 1440,
      height: 1920,
      alt: "A black-and-white photography moment by Shakil Ahmed (shakilxvs), capturing companionship and quiet reflection against a peaceful natural landscape."
    },
    tags: [
      "black and white photography",
      "monochrome photography",
      "portrait photography",
      "nature photography",
      "candid photography"
    ],
    featured: false
  },
  {
    id: "St4opt1JZ4VjasBYzZrx",
    type: "photo",
    title: "Out of Focus — A Moment in Light",
    caption: "An intentionally blurred and atmospheric portrait created through soft focus, warm light, and strong highlights. The image turns an ordinary indoor moment into an abstract visual study of light, movement, and perspective.",
    postedAt: "2026-08-30T00:29:00.000Z",
    media: {
      path: "v1788049773/log/kqata2nht0katavukn7h.jpg",
      width: 1367,
      height: 1824,
      alt: "An atmospheric blurred portrait from Shakil Ahmed’s photography log, exploring soft focus, warm light, perspective, and experimental visual composition."
    },
    tags: [
      "portrait photography",
      "abstract photography",
      "blurred photography",
      "soft focus",
      "experimental photography"
    ],
    featured: false
  },
  {
    id: "WLKFPm1jOHb9uIFxPwLf",
    type: "photo",
    title: "Golden Hour by the Water",
    caption: "A quiet portrait captured during golden hour beside the water. The warm evening light, open landscape, and natural expression create a calm and reflective atmosphere. A simple moment outdoors, framed by soft skies and the peaceful surroundings.",
    postedAt: "2026-08-30T00:18:00.000Z",
    media: {
      path: "v1788049095/log/ku1bsoegsosdso2at5b1.jpg",
      width: 1367,
      height: 1824,
      alt: "A natural outdoor portrait captured during golden hour beside the water, featuring warm evening light, soft skies, and a peaceful landscape."
    },
    tags: [
      "portrait",
      "golden hour",
      "outdoor photography",
      "nature",
      "sunset"
    ],
    featured: false
  }
];
