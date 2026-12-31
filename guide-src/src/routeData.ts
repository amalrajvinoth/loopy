// Each guide page tells search engines its one address and its other language (tools/seo.py lists the same
// pages in sitemap.xml). The address is always loopykids.de/guide/..., also on the github.io copy and in the
// Cloudflare copy, so only one address counts. Plain tags: nothing is loaded from there.
import { getCollection } from "astro:content";
import { defineRouteMiddleware } from "@astrojs/starlight/route-data";
import { ALL } from "./games";

const SITE = "https://loopykids.de/guide/";
const url = (slug: string) => SITE + slug + (slug ? "/" : "");
const slugOf = (id: string) => id.replace(/(^|\/)index$/, "").replace(/^index$/, "");
let known: Set<string> | undefined;

export const onRequest = defineRouteMiddleware(async (context, next) => {
  const route = context.locals.starlightRoute;
  // No <meta name="generator">: Astro and Starlight each add one with their version, which only tells a
  // stranger which tools (and which versions) build the guide (issue #518).
  route.head = route.head.filter((t) => !(t.tag === "meta" && t.attrs?.name === "generator"));
  // A game's guide page and the game itself used to share one title ("Tens and Ones"), so search could show the
  // text page where the playable one fits better. The guide page now says it is the how-to. The German one is
  // the only German page about a game that Google can read, so it leads with what people search for.
  const gameGuide = /^(de\/)?games\/(?:[a-z-]+\/[a-z0-9-]+|todays-10)$/.exec(route.id);
  if (gameGuide) {
    const name = route.entry.data.title;
    const game = gameGuide[1] ? ALL.find((x) => "de/" + x.slug === route.id) : undefined;
    const how = !gameGuide[1] ? `How to play ${name} | loopy guide`
      : !game ? `So spielst du ${name} | loopy-Anleitung`
      : `${game.de}${game.de.endsWith("?") ? "" : ":"} ${game.seoDe} | loopy-Anleitung`;
    route.head = route.head.map((t) =>
      t.tag === "title" ? { ...t, content: how } : t.tag === "meta" && t.attrs?.property === "og:title" ? { ...t, attrs: { ...t.attrs, content: how } } : t,
    );
  }
  if (route.id !== "404") {
    known ??= new Set((await getCollection("docs")).filter((e) => !e.data.draft).map((e) => slugOf(e.id)));
    const slug = slugOf(route.id);
    const german = slug === "de" || slug.startsWith("de/");
    const english = german ? (slug === "de" ? "" : slug.slice(3)) : slug;
    const germanSlug = english ? "de/" + english : "de";
    // A German page that is only the English one shown instead (no German file) belongs to the English address.
    route.head.push({ tag: "link", attrs: { rel: "canonical", href: url(german && known.has(germanSlug) ? germanSlug : english) } });
    if (known.has(english) && known.has(germanSlug)) {
      route.head.push(
        { tag: "link", attrs: { rel: "alternate", hreflang: "en", href: url(english) } },
        { tag: "link", attrs: { rel: "alternate", hreflang: "de", href: url(germanSlug) } },
        { tag: "link", attrs: { rel: "alternate", hreflang: "x-default", href: url(english) } },
      );
    }
  }
  await next();
});
