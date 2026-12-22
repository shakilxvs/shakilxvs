import type { TaskPriority, TaskStatus } from "./schema";

export const STATUS_LABELS: Record<TaskStatus, string> = { todo: "To do", in_progress: "In progress", done: "Done" };
export const PRIORITY_LABELS: Record<TaskPriority, string> = { low: "Low", normal: "Normal", high: "High", urgent: "Urgent" };

export const LIMITS = {
  businessName: 60,
  categoryName: 40,
  taskTitle: 200,
  notes: 5000,
  completionNote: 3000,
  comment: 5000,
  /** Rich description HTML; XVSTask dropped its cap, this is a sanity bound. */
  description: 200_000,
  notificationEmails: 10,
  attachmentsPerTask: 10,
  attachmentBytes: 10 * 1024 * 1024,
} as const;

/** The 32 categories every new business starts with (XVSTask's seed trigger, now done in createBusiness). */
export const DEFAULT_CATEGORIES: ReadonlyArray<{ name: string; icon: string; color: string }> = [
  { name: "Shopify", icon: "shopping-bag", color: "#4f7b65" },
  { name: "Discount", icon: "percent", color: "#d27a3f" },
  { name: "Sale", icon: "badge-percent", color: "#c46e39" },
  { name: "Video", icon: "video", color: "#8d70b0" },
  { name: "Email", icon: "mail", color: "#5d8e9b" },
  { name: "Marketing", icon: "megaphone", color: "#c58b35" },
  { name: "Design", icon: "palette", color: "#a8758b" },
  { name: "Development", icon: "code-2", color: "#557f91" },
  { name: "Coding", icon: "terminal", color: "#527d88" },
  { name: "Theme development", icon: "panel-top", color: "#638b79" },
  { name: "App development", icon: "blocks", color: "#727ab0" },
  { name: "Bug fixing", icon: "bug", color: "#bf674e" },
  { name: "QA & Testing", icon: "clipboard-check", color: "#ad874e" },
  { name: "API & Integration", icon: "plug", color: "#6b8b9e" },
  { name: "Automation", icon: "workflow", color: "#9877a4" },
  { name: "SEO", icon: "search-check", color: "#6c997c" },
  { name: "Content", icon: "file-text", color: "#bb8c52" },
  { name: "Copywriting", icon: "notebook-pen", color: "#b27765" },
  { name: "Social media", icon: "instagram", color: "#b66b80" },
  { name: "Ads & Campaigns", icon: "chart-no-axes-combined", color: "#c58a38" },
  { name: "Analytics", icon: "chart-line", color: "#688f9a" },
  { name: "Product listing", icon: "list-checks", color: "#7b8a68" },
  { name: "Product sourcing", icon: "package-search", color: "#9a845d" },
  { name: "Supplier", icon: "truck", color: "#648b87" },
  { name: "Inventory", icon: "boxes", color: "#6f9277" },
  { name: "Warehouse", icon: "warehouse", color: "#7b836e" },
  { name: "Orders", icon: "shopping-basket", color: "#a77955" },
  { name: "Customer support", icon: "headset", color: "#6f8b9f" },
  { name: "Research", icon: "microscope", color: "#9278a7" },
  { name: "Finance", icon: "wallet", color: "#8b8a63" },
  { name: "Operations", icon: "settings-2", color: "#7e897b" },
  { name: "Other", icon: "shapes", color: "#8a857e" },
];

/** XVSTask's system actor name, kept so imported and new system events read the same. */
export const SYSTEM_ACTOR = { username: "taskxvs-system", displayName: "XVSTASK system" } as const;

/** XVSTask's reminder windows (days before the deadline). */
export const REMINDER_DAYS = [7, 2, 1] as const;

/** Delay detection and the "created" date use Dhaka time, as in XVSTask (D9-3: parity first). */
export const WORK_ZONE = "Asia/Dhaka";
export const DEFAULT_OWNER_ZONE = "America/New_York";
