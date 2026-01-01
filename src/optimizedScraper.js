import fetch from 'node-fetch';
import fs from 'fs';

export class OptimizedAppStoreReviewScraper {
  constructor(appId) {
    this.appId = appId;
    this.baseUrl = 'https://itunes.apple.com';

    // Optimized configuration based on successful scrapers
    this.config = {
      minDelay: 200,      // Minimum delay between requests (0.2s)
      maxDelay: 400,      // Maximum delay between requests (0.4s)
      backoffMultiplier: 2, // Exponential backoff multiplier
      maxRetries: 5,      // Maximum retry attempts
      batchSize: 20,      // Process reviews in batches
      concurrentRequests: 3, // Number of concurrent country requests
    };

    // Multiple user agents for rotation
    this.userAgents = [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/120.0',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    ];

    // High-priority countries that typically have the most reviews
    this.priorityCountries = [
      'us', 'gb', 'ca', 'au', 'de', 'fr', 'es', 'it', 'br', 'mx',
      'jp', 'kr', 'in', 'cn', 'hk', 'tw', 'sg', 'my', 'th', 'ph'
    ];

    // All countries for comprehensive coverage
    this.allCountries = [
      // Americas
      'us', 'ca', 'mx', 'ar', 'bo', 'br', 'cl', 'co', 'cr', 'do', 'ec', 'sv', 'gt', 'hn', 'ni', 'pa', 'py', 'pe', 'uy', 've',
      // Europe
      'gb', 'ie', 'de', 'at', 'ch', 'fr', 'be', 'lu', 'nl', 'es', 'pt', 'it', 'se', 'no', 'dk', 'fi', 'is',
      'ru', 'ua', 'by', 'pl', 'cz', 'sk', 'hu', 'ro', 'bg', 'hr', 'si', 'rs', 'ba', 'me', 'mk', 'al', 'ee', 'lv', 'lt',
      'tr', 'gr', 'cy', 'mt', 'md',
      // Asia-Pacific
      'jp', 'kr', 'cn', 'hk', 'tw', 'sg', 'my', 'th', 'ph', 'vn', 'id', 'in', 'au', 'nz', 'fj',
      'lk', 'bd', 'np', 'pk', 'kz', 'kg', 'tj', 'tm', 'uz', 'mn', 'la', 'kh', 'mm',
      // Middle East & Africa
      'il', 'ae', 'sa', 'kw', 'qa', 'bh', 'om', 'jo', 'lb', 'eg', 'ma', 'dz', 'tn',
      'za', 'ng', 'ke', 'gh', 'tz', 'ug', 'zw', 'bw', 'zm', 'mw', 'mu', 'mg', 'mz', 'ao', 'sz', 'na'
    ];

    this.sortMethods = ['mostrecent', 'mosthelpful'];
    this.seenReviewIds = new Set();
    this.currentUserAgentIndex = 0;
  }

  // Random delay with jitter to avoid detection
  async randomDelay() {
    const delay = Math.random() * (this.config.maxDelay - this.config.minDelay) + this.config.minDelay;
    return new Promise(resolve => setTimeout(resolve, delay));
  }

  // Get next user agent for rotation
  getNextUserAgent() {
    const userAgent = this.userAgents[this.currentUserAgentIndex];
    this.currentUserAgentIndex = (this.currentUserAgentIndex + 1) % this.userAgents.length;
    return userAgent;
  }

  // Optimized fetch with retry logic and exponential backoff
  async fetchWithRetry(url, retryCount = 0) {
    await this.randomDelay();

    const headers = {
      'User-Agent': this.getNextUserAgent(),
      'Accept': 'application/json, text/plain, */*',
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept-Encoding': 'gzip, deflate, br',
      'Cache-Control': 'no-cache',
      'Pragma': 'no-cache',
      'Sec-Fetch-Dest': 'empty',
      'Sec-Fetch-Mode': 'cors',
      'Sec-Fetch-Site': 'cross-site'
    };

    try {
      const response = await fetch(url, { headers });

      if (!response.ok) {
        // 404 means no reviews for this country/page - don't retry, just return empty
        if (response.status === 404) {
          return { feed: { entry: [] } }; // Return empty structure
        }

        if (response.status === 429 || response.status === 503) {
          // Rate limited or service unavailable - exponential backoff
          if (retryCount < this.config.maxRetries) {
            const backoffDelay = Math.pow(this.config.backoffMultiplier, retryCount) * 1000;
            console.log(`Rate limited. Waiting ${backoffDelay}ms before retry ${retryCount + 1}`);
            await new Promise(resolve => setTimeout(resolve, backoffDelay));
            return this.fetchWithRetry(url, retryCount + 1);
          }
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      if (retryCount < this.config.maxRetries) {
        const backoffDelay = Math.pow(this.config.backoffMultiplier, retryCount) * 500;
        console.log(`Request failed. Retrying in ${backoffDelay}ms...`);
        await new Promise(resolve => setTimeout(resolve, backoffDelay));
        return this.fetchWithRetry(url, retryCount + 1);
      }
      throw error;
    }
  }

  // Parse reviews with advanced deduplication
  parseReviews(data, country, sortBy = 'mostrecent') {
    if (!data.feed || !data.feed.entry) {
      return [];
    }

    const entries = data.feed.entry.slice(1); // Skip app info
    const newReviews = [];

    entries.forEach(entry => {
      const reviewData = {
        id: entry.id?.label || '',
        author: entry.author?.name?.label || 'Anonymous',
        rating: parseInt(entry['im:rating']?.label) || 0,
        version: entry['im:version']?.label || '',
        title: entry.title?.label || '',
        content: entry.content?.label || '',
        date: new Date(entry.updated?.label),
        country: country.toUpperCase(),
        sortBy: sortBy,
        voteSum: parseInt(entry['im:voteSum']?.label) || 0,
        voteCount: parseInt(entry['im:voteCount']?.label) || 0
      };

      // Enhanced deduplication using multiple fields
      const uniqueKey = `${reviewData.content.substring(0, 100)}_${reviewData.author}_${reviewData.rating}_${reviewData.version}`;

      if (!this.seenReviewIds.has(uniqueKey) && reviewData.content.length > 10) {
        this.seenReviewIds.add(uniqueKey);
        newReviews.push(reviewData);
      }
    });

    return newReviews;
  }

  // Fast batch processing for single country/sort combination
  async fetchCountryReviewsBatch(country, sortBy, maxPages = 50, progressCallback = null) {
    const reviews = [];
    let consecutiveEmptyPages = 0;

    for (let page = 1; page <= maxPages; page++) {
      const url = `${this.baseUrl}/${country}/rss/customerreviews/page=${page}/id=${this.appId}/sortby=${sortBy}/json`;

      try {
        const data = await this.fetchWithRetry(url);
        const pageReviews = this.parseReviews(data, country, sortBy);

        if (pageReviews.length === 0) {
          consecutiveEmptyPages++;
          if (consecutiveEmptyPages >= 2) {
            console.log(`  No more reviews found after ${page} pages for ${country.toUpperCase()} (${sortBy})`);
            break;
          }
        } else {
          consecutiveEmptyPages = 0;
          reviews.push(...pageReviews);

          if (progressCallback) {
            progressCallback({
              type: 'progress',
              country: country.toUpperCase(),
              sortBy,
              page,
              maxPages,
              newReviews: pageReviews.length,
              totalReviews: reviews.length
            });
          }
        }
      } catch (error) {
        console.error(`Error fetching ${country}/${sortBy}/page/${page}:`, error.message);
        break;
      }
    }

    return reviews;
  }

  // Concurrent processing with controlled concurrency
  async processCountriesConcurrently(countries, sortBy, maxPages, progressCallback) {
    const results = [];

    // Process countries in batches to avoid overwhelming the server
    for (let i = 0; i < countries.length; i += this.config.concurrentRequests) {
      const batch = countries.slice(i, i + this.config.concurrentRequests);

      const batchPromises = batch.map(async (country) => {
        console.log(`Processing ${country.toUpperCase()} (${sortBy})...`);
        return this.fetchCountryReviewsBatch(country, sortBy, maxPages, progressCallback);
      });

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults.flat());

      // Brief pause between batches
      if (i + this.config.concurrentRequests < countries.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    return results;
  }

  // Ultra-fast priority method - focuses on countries with most reviews
  async getFastReviews(maxPages = 50, progressCallback = null) {
    console.log(`🚀 Starting FAST fetch from ${this.priorityCountries.length} priority countries...`);
    this.seenReviewIds = new Set();

    const allReviews = [];

    for (const sortBy of this.sortMethods) {
      console.log(`\n📊 Processing ${sortBy.toUpperCase()} sort...`);

      const sortResults = await this.processCountriesConcurrently(
        this.priorityCountries,
        sortBy,
        maxPages,
        progressCallback
      );

      allReviews.push(...sortResults);
      console.log(`✅ ${sortBy.toUpperCase()} complete: ${sortResults.length} new reviews`);
    }

    console.log(`\n🎯 FAST fetch complete! Total unique reviews: ${allReviews.length}`);
    return allReviews;
  }

  // Maximum coverage method - all countries
  async getMaximumReviews(maxPages = 50, progressCallback = null) {
    console.log(`🌍 Starting MAXIMUM fetch from ${this.allCountries.length} countries...`);
    this.seenReviewIds = new Set();

    const allReviews = [];

    for (const sortBy of this.sortMethods) {
      console.log(`\n📊 Processing ${sortBy.toUpperCase()} sort...`);

      const sortResults = await this.processCountriesConcurrently(
        this.allCountries,
        sortBy,
        maxPages,
        progressCallback
      );

      allReviews.push(...sortResults);
      console.log(`✅ ${sortBy.toUpperCase()} complete: ${sortResults.length} new reviews`);
    }

    console.log(`\n🎯 MAXIMUM fetch complete! Total unique reviews: ${allReviews.length}`);
    return allReviews;
  }

  // Get comprehensive statistics
  getDetailedStats(reviews) {
    if (reviews.length === 0) return null;

    const stats = {
      totalReviews: reviews.length,
      averageRating: (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(2),
      ratingDistribution: {},
      versionDistribution: {},
      countryDistribution: {},
      sortMethodDistribution: {},
      dateRange: {
        earliest: new Date(Math.min(...reviews.map(r => r.date))),
        latest: new Date(Math.max(...reviews.map(r => r.date)))
      }
    };

    reviews.forEach(review => {
      stats.ratingDistribution[review.rating] = (stats.ratingDistribution[review.rating] || 0) + 1;
      stats.versionDistribution[review.version] = (stats.versionDistribution[review.version] || 0) + 1;
      stats.countryDistribution[review.country] = (stats.countryDistribution[review.country] || 0) + 1;
      stats.sortMethodDistribution[review.sortBy] = (stats.sortMethodDistribution[review.sortBy] || 0) + 1;
    });

    return stats;
  }
}