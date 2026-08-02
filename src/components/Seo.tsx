import { Helmet } from "react-helmet-async";

const SITE = "https://fxkontrol.online";

interface SeoProps {
  title: string;
  description: string;
  /** Route path, e.g. "/pricing". Used for canonical + og:url. */
  path: string;
  noindex?: boolean;
}

/**
 * Per-route head tags. Self-referencing canonical + og:url so crawlers
 * never attribute a route's metadata to the homepage.
 */
export function Seo({ title, description, path, noindex }: SeoProps) {
  const url = `${SITE}${path}`;
  return (
    <Helmet>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={url} />
      {noindex && <meta name="robots" content="noindex,follow" />}
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:type" content="website" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
    </Helmet>
  );
}

export default Seo;
