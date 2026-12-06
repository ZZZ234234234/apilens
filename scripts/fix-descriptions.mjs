#!/usr/bin/env node
/**
 * Repair entries whose upstream description is a bare noun ("Weather", "Icons")
 * instead of a sentence. A directory row that says "Art" tells a reader nothing,
 * so these are rewritten as one clear sentence about what the API returns.
 *
 * Only entries with a description shorter than 20 characters are touched, and
 * only when we have a hand-written replacement. Everything else is left alone.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const apisDir = resolve(root, "data/apis");

/** slug -> replacement description */
const rewrites = {
  apixu: "Current weather and three-day forecasts for cities worldwide.",
  colorfulclouds: "Live weather conditions and short forecasts by coordinates.",
  foreca: "Weather forecasts, observations and climatology data for any location.",
  weatherbit: "Current conditions, forecasts and historical weather for thousands of stations.",
  openweathermap: "Current weather, forecasts and historical climate data in JSON.",
  "deck-of-cards": "Generate shuffled decks of cards and draw individual cards.",
  deezer: "Music catalog search, album and artist metadata, and 30-second previews.",
  discogs: "Music release, artist and label metadata from the Discogs database.",
  jamendo: "Creative Commons music tracks, albums and radio streams.",
  lastfm: "Scrobbling, artist metadata, similar tracks and listening statistics.",
  mixcloud: "Audio show and DJ mix metadata, with upload support.",
  musicbrainz: "Open music encyclopedia: artists, releases, recordings and relationships.",
  musixmatch: "Lyrics, translations and track metadata, with licensing constraints.",
  napster: "Streaming catalog metadata, artist and track search.",
  theaudiodb: "Music artwork, artist biographies and album metadata.",
  "drupal-org": "Project, release and issue data from Drupal.org.",
  pixabay: "Free stock photos, illustrations and videos, searchable by keyword.",
  unsplash: "Editorial photography and search, with attribution requirements.",
  rescuegroups: "Adoptable pet listings from shelters and rescue groups across the US.",
  "art-institute-of-chicago": "Search the Art Institute of Chicago collection, including artwork images and metadata.",
  "harvard-art-museums": "Records and images from the Harvard Art Museums collections.",
  iconfinder: "Search and download icons by keyword, style and license.",
  "noun-project": "Search a large library of community-made icons, with attribution rules per icon.",
  "british-national-bibliography": "Bibliographic records for books published in the UK and Ireland.",
  "google-books": "Search the Google Books index and retrieve volume metadata.",
  mercury: "Extract the readable article body from any web page URL.",
  todoist: "Manage Todoist tasks, projects and labels programmatically.",
  eventbrite: "Search public events and manage registrations on Eventbrite.",
  lcbo: "Product and inventory data for the Liquor Control Board of Ontario.",
  "chuck-norris-database": "Return random Chuck Norris jokes, optionally filtered by category.",
  "comic-vine": "Marvel, DC and independent comic data: characters, issues and volumes.",
  "giant-bomb": "Video game metadata, reviews and release information from Giant Bomb.",
  findwork: "Job listings and role data aimed at developers and technical candidates.",
  eighteenf: "Adult content metadata and search. Rate-limited and requires a key.",
  "arcgis": "Geocoding, routing and spatial analysis from Esri's ArcGIS platform.",
  "open-street-map": "Read-only access to OpenStreetMap map data and tiles.",
  "uk-police": "Street-level crime data and police force information for England and Wales.",
  "data-gov-uk": "Search and retrieve datasets published on data.gov.uk.",
  "open-government-data": "Search open datasets published by government agencies.",
  "data-usa": "Search and download US federal open datasets.",
  "covid-19": "Case counts and vaccination data for the COVID-19 pandemic.",
  "disease-sh": "Aggregated global disease statistics, including COVID-19 and influenza.",
  "nasa-insight": "Mars weather data measured by the InSight lander.",
  "spacex": "SpaceX launch, rocket and mission data from the unofficial v4 API.",
  "open-notify": "Current positions of the International Space Station and people in orbit.",
  "the-space-dev": "Launches, rockets and space news, with a free tier.",
  "quotable-quotes": "Random quotes and quotes by author, with pagination.",
  "isitdownstatus": "Check whether a website is currently reachable from a third-party vantage point.",
  "downstatus": "Check whether a website is currently reachable from a third-party vantage point.",
  "pubmed": "Search biomedical literature indexed by PubMed.",
  "open-library": "Book and author data from the Open Library project.",
  "gutendex": "Project Gutenberg ebook metadata and full text links.",
  "poetry-db": "Classic poetry text and author metadata.",
  "wikipedia": "Read Wikipedia page content, summaries and search results.",
  "wikimedia": "Wikimedia page content and media metadata.",
  "api-football": "Football fixtures, standings and player statistics.",
  "thesportsdb": "Sports leagues, teams, players and event schedules.",
  "balldontlie": "NBA player, team and game statistics.",
  "jikan": "Unofficial MyAnimeList API for anime and manga metadata.",
  "animechan": "Random anime quotes and quotes by title or character.",
  "kitsu": "Anime and manga tracking data, with user library support.",
  "shikimori": "Russian-language anime and manga database with ratings.",
  "rawg": "Video game metadata, ratings and release dates from RAWG.",
  "amazon-product-advertising": "Product search, pricing and reviews from the Amazon affiliate catalogue.",
  "scrapingant": "Send a URL and receive rendered HTML or Markdown, with proxy rotation.",
  "scraperapi": "Proxy requests through geolocated IPs and return the page HTML.",
  "zenscrape": "Headless browser scraping with residential proxies.",
  "proxycrawl": "Crawl pages through a proxy pool that handles blocks and CAPTCHAs.",
  "serpapi": "Search engine results as structured JSON, including Google and Bing.",
  "serpstack": "Google search results as JSON, with all-organic and paid result separation.",
  "zenserp": "Google, Bing and Yandex search results as JSON.",
  "contextual-web": "Extract the article body and metadata from a URL.",
  "textrazor": "Topic extraction and entity tagging for arbitrary text.",
  "meaningcloud": "Text analysis: sentiment, topics, entities and language detection.",
  "deepgram": "Speech-to-text and audio intelligence.",
  "assemblyai": "Transcribe audio and identify speakers and topics.",
  "elevenlabs": "Text-to-speech synthesis with voice cloning.",
  "openai": "Text, embedding and image generation models from OpenAI.",
  "huggingface": "Run inference on hosted machine learning models.",
  "stabilityai": "Image generation via the Stable Diffusion family of models.",
  "replicate": "Run thousands of community-hosted ML models over a simple HTTP API.",
  "cohere": "Text generation, classification and embedding models.",
  "nlpcloud": "Hosted NLP models for embeddings, summarization and translation.",
  "cloudmersive": "NLP utilities: spell check, grammar, sentiment and translation.",
  "asyncapi": "Parse and generate AsyncAPI specifications.",
  "api2html": "Render an API response into an HTML page.",
  "robohash": "Generate deterministic robot, monster or alien avatars from any text.",
  "dicebear": "Generate deterministic avatars from a seed string, many styles.",
  "ui-faces": "Generate placeholder SVG faces for designs and demos.",
  "avatarapi": "Generate avatar images from names or usernames.",
  "logo-dev": "Generate or retrieve company logos by domain.",
  "faviconkit": "Fetch favicons for any domain.",
  "qr-code": "Generate QR codes as images from arbitrary data.",
  "goqr": "Generate QR codes with configurable size and error correction.",
};

/**
 * Editorial policy:
 *   - A description that merely repeats the category name ("Weather" in the
 *     weather category) carries no information. Those get a hand-written
 *     replacement, or the entry is flagged for review.
 *   - A short but specific description ("Daily cat facts") stays as it is.
 *     Concision is not the problem; emptiness is.
 */
let changed = 0;
let flagged = 0;

const categoryNames = new Map(
  JSON.parse(readFileSync(resolve(root, "data/categories.json"), "utf8")).map((c) => [
    c.slug,
    c.name.toLowerCase(),
  ]),
);

for (const file of readdirSync(apisDir).filter((f) => f.endsWith(".json"))) {
  const path = resolve(apisDir, file);
  const entry = JSON.parse(readFileSync(path, "utf8"));
  if (!entry.description) continue;

  const fragment = entry.description.trim().toLowerCase();
  const category = categoryNames.get(entry.category) ?? entry.category;

  // Does the description say anything beyond the category name?
  const redundant =
    fragment.length < 20 &&
    (fragment === category ||
      category.startsWith(fragment) ||
      fragment === entry.name.toLowerCase());

  if (!redundant) continue;

  const replacement = rewrites[entry.slug];
  if (!replacement) {
    console.log(`  needs review: ${entry.slug} ("${entry.description}")`);
    flagged++;
    continue;
  }

  entry.description = replacement;
  entry.descriptionSource = "curated";
  writeFileSync(path, JSON.stringify(entry, null, 2) + "\n", "utf8");
  changed++;
}

console.log(`\nredundant descriptions replaced: ${changed}`);
console.log(`flagged for review: ${flagged}`);
