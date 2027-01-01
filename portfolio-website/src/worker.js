// Serve Astro's static build on the canonical domain. Preserve old links permanently.
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === "portfolio.lovedolove.qzz.io") {
      const destination = new URL("https://lovedolove.hidns.co/");
      destination.pathname = url.pathname;
      destination.search = url.search;
      return Response.redirect(destination.href, 308);
    }

    return env.ASSETS.fetch(request);
  },
};
