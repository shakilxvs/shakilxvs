import "server-only";
import type { Renderers } from "../cms-page";
import { renderers as about } from "./about.render";
import { renderers as blocks } from "./blocks.render";
import { renderers as careers } from "./careers.render";
import { renderers as contact } from "./contact.render";
import { renderers as home } from "./home.render";
import { renderers as identity } from "./identity.render";
import { renderers as insights } from "./insights.render";
import { renderers as legal } from "./legal.render";
import { renderers as log } from "./log.render";
import { renderers as services } from "./services.render";
import { renderers as shop } from "./shop.render";
import { renderers as team } from "./team.render";
import { renderers as work } from "./work.render";

/**
 * Every section renderer, for the visual editor's preview route only (/preview/<slug>), which can
 * show any page. Public pages import just their own map, so this never ships to visitors.
 */
export const ALL_RENDERERS: Renderers = { ...blocks, ...home, ...services, ...work, ...about, ...team, ...careers, ...insights, ...log, ...contact, ...legal, ...shop, ...identity };
