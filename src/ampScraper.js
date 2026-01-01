import fetch from 'node-fetch';

/**
 * AMP API Scraper - Uses Apple's internal AMP API to fetch more reviews
 * This can fetch significantly more reviews than the RSS feed (~15,000+)
 */
export class AmpAppStoreReviewScraper {
  constructor(appId) {
    this.appId = appId;
    this.token = null;
    this.tokenExpiry = null;

    // AMP API configuration
    this.config = {
      baseUrl: 'https://amp-api.apps.apple.com/v1',
      tokenRefreshInterval: 30 * 60 * 1000, // 30 minutes
      requestDelay: 300, // 300ms between requests
      maxRetries: 3,
      reviewsPerRequest: 10, // AMP API returns 10 reviews per request
    };

    // User agents for rotation
    this.userAgents = [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    ];
    this.currentUserAgentIndex = 0;

    // Track seen reviews for deduplication
    this.seenReviewIds = new Set();
  }

  getNextUserAgent() {
    const userAgent = this.userAgents[this.currentUserAgentIndex];
    this.currentUserAgentIndex = (this.currentUserAgentIndex + 1) % this.userAgents.length;
    return userAgent;
  }

  async delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Extract bearer token from Apple's App Store website
   * The token is embedded in the JavaScript files
   */
  async getToken(country = 'us') {
    // Check if we have a valid cached token
    if (this.token && this.tokenExpiry && Date.now() < this.tokenExpiry) {
      return this.token;
    }

    console.log('🔑 Fetching new bearer token from Apple...');

    try {
      // First, fetch the App Store page to get the JS bundle URL
      const appStoreUrl = `https://apps.apple.com/${country}/app/id${this.appId}`;

      const pageResponse = await fetch(appStoreUrl, {
        headers: {
          'User-Agent': this.getNextUserAgent(),
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        }
      });

      if (!pageResponse.ok) {
        throw new Error(`Failed to fetch App Store page: ${pageResponse.status}`);
      }

      const html = await pageResponse.text();

      // Look for the JavaScript bundle that contains the token
      // Pattern: look for JWT token in the page or linked scripts
      const tokenPatterns = [
        /bearer%20([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)/i,
        /bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)/i,
        /"token":"([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)"/i,
        /eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/
      ];

      for (const pattern of tokenPatterns) {
        const match = html.match(pattern);
        if (match) {
          this.token = match[1] || match[0];
          this.tokenExpiry = Date.now() + this.config.tokenRefreshInterval;
          console.log('✅ Bearer token extracted successfully');
          return this.token;
        }
      }

      // If not found in HTML, try to find and fetch the JS bundle
      const scriptMatch = html.match(/src="([^"]*index[^"]*\.js)"/);
      if (scriptMatch) {
        const scriptUrl = scriptMatch[1].startsWith('http')
          ? scriptMatch[1]
          : `https://apps.apple.com${scriptMatch[1]}`;

        console.log('📜 Fetching JavaScript bundle for token...');

        const scriptResponse = await fetch(scriptUrl, {
          headers: {
            'User-Agent': this.getNextUserAgent(),
            'Accept': '*/*',
          }
        });

        if (scriptResponse.ok) {
          const scriptContent = await scriptResponse.text();

          for (const pattern of tokenPatterns) {
            const match = scriptContent.match(pattern);
            if (match) {
              this.token = match[1] || match[0];
              this.tokenExpiry = Date.now() + this.config.tokenRefreshInterval;
              console.log('✅ Bearer token extracted from JS bundle');
              return this.token;
            }
          }
        }
      }

      // Fallback: Try the media API token endpoint
      console.log('🔄 Trying alternative token source...');
      const mediaTokenUrl = 'https://apps.apple.com/';
      const mediaResponse = await fetch(mediaTokenUrl, {
        headers: {
          'User-Agent': this.getNextUserAgent(),
          'Accept': 'text/html,application/xhtml+xml',
        }
      });

      if (mediaResponse.ok) {
        const mediaHtml = await mediaResponse.text();
        const metaMatch = mediaHtml.match(/name="web-experience-app\/config\/environment"\s+content="([^"]+)"/);

        if (metaMatch) {
          try {
            const configData = JSON.parse(decodeURIComponent(metaMatch[1]));
            if (configData.MEDIA_API?.token) {
              this.token = configData.MEDIA_API.token;
              this.tokenExpiry = Date.now() + this.config.tokenRefreshInterval;
              console.log('✅ Bearer token extracted from config');
              return this.token;
            }
          } catch (e) {
            console.warn('Could not parse config:', e.message);
          }
        }
      }

      throw new Error('Could not extract bearer token from Apple website');
    } catch (error) {
      console.error('❌ Token extraction failed:', error.message);
      throw error;
    }
  }

  /**
   * Fetch reviews using the AMP API
   */
  async fetchReviewsWithAmpApi(country = 'us', offset = 0) {
    const token = await this.getToken(country);

    // AMP API endpoint for reviews
    const url = `${this.config.baseUrl}/catalog/${country}/apps/${this.appId}/reviews?offset=${offset}&platform=web&additionalPlatforms=appletv,ipad,iphone,mac`;

    try {
      await this.delay(this.config.requestDelay);

      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'User-Agent': this.getNextUserAgent(),
          'Accept': 'application/json',
          'Accept-Language': 'en-US,en;q=0.9',
          'Origin': 'https://apps.apple.com',
          'Referer': `https://apps.apple.com/${country}/app/id${this.appId}`,
        }
      });

      if (response.status === 401) {
        // Token expired, clear and retry
        console.log('🔄 Token expired, refreshing...');
        this.token = null;
        this.tokenExpiry = null;
        return this.fetchReviewsWithAmpApi(country, offset);
      }

      if (!response.ok) {
        if (response.status === 404) {
          return { reviews: [], hasMore: false };
        }
        throw new Error(`AMP API error: ${response.status}`);
      }

      const data = await response.json();
      return this.parseAmpReviews(data, country);
    } catch (error) {
      console.error(`Error fetching reviews at offset ${offset}:`, error.message);
      return { reviews: [], hasMore: false };
    }
  }

  /**
   * Parse reviews from AMP API response
   */
  parseAmpReviews(data, country) {
    const reviews = [];
    let hasMore = false;

    if (data.data && Array.isArray(data.data)) {
      for (const item of data.data) {
        const attrs = item.attributes || {};

        const review = {
          id: item.id || '',
          author: attrs.userName || 'Anonymous',
          rating: attrs.rating || 0,
          title: attrs.title || '',
          content: attrs.review || '',
          date: attrs.date ? new Date(attrs.date) : new Date(),
          country: country.toUpperCase(),
          version: attrs.developerResponse?.id ? 'Unknown' : 'Unknown', // AMP API doesn't always include version
          voteSum: 0,
          voteCount: 0,
          source: 'amp-api'
        };

        // Deduplication
        if (!this.seenReviewIds.has(review.id) && review.content.length > 0) {
          this.seenReviewIds.add(review.id);
          reviews.push(review);
        }
      }
    }

    // Check if there are more reviews
    if (data.next) {
      hasMore = true;
    }

    return { reviews, hasMore };
  }

  /**
   * Fetch all reviews for a country using AMP API with pagination
   */
  async fetchAllReviewsForCountry(country = 'us', maxReviews = 5000, progressCallback = null) {
    console.log(`📱 Fetching reviews for ${country.toUpperCase()} using AMP API...`);

    const allReviews = [];
    let offset = 0;
    let hasMore = true;
    let consecutiveEmpty = 0;

    while (hasMore && allReviews.length < maxReviews && consecutiveEmpty < 3) {
      const result = await this.fetchReviewsWithAmpApi(country, offset);

      if (result.reviews.length === 0) {
        consecutiveEmpty++;
      } else {
        consecutiveEmpty = 0;
        allReviews.push(...result.reviews);

        if (progressCallback) {
          progressCallback({
            type: 'progress',
            country: country.toUpperCase(),
            offset,
            reviewsFetched: allReviews.length,
            newReviews: result.reviews.length
          });
        }
      }

      hasMore = result.hasMore;
      offset += this.config.reviewsPerRequest;

      // Log progress every 100 reviews
      if (allReviews.length % 100 === 0 && allReviews.length > 0) {
        console.log(`  📊 ${country.toUpperCase()}: ${allReviews.length} reviews fetched...`);
      }
    }

    console.log(`  ✅ ${country.toUpperCase()}: ${allReviews.length} total reviews`);
    return allReviews;
  }

  /**
   * Fetch reviews from multiple countries
   */
  async fetchReviewsFromCountries(countries = ['us'], maxReviewsPerCountry = 5000, progressCallback = null) {
    console.log(`🌍 Starting AMP API fetch from ${countries.length} countries...`);
    this.seenReviewIds = new Set();

    const allReviews = [];
    let countryIndex = 0;

    for (const country of countries) {
      countryIndex++;
      console.log(`\n📍 Processing ${country.toUpperCase()} (${countryIndex}/${countries.length})...`);

      if (progressCallback) {
        progressCallback({
          type: 'country',
          country: country.toUpperCase(),
          countryIndex,
          totalCountries: countries.length,
          totalReviews: allReviews.length
        });
      }

      try {
        const countryReviews = await this.fetchAllReviewsForCountry(
          country,
          maxReviewsPerCountry,
          progressCallback
        );
        allReviews.push(...countryReviews);
      } catch (error) {
        console.error(`  ❌ Error fetching ${country.toUpperCase()}:`, error.message);
      }

      // Brief pause between countries
      await this.delay(500);
    }

    console.log(`\n🎯 AMP API fetch complete! Total unique reviews: ${allReviews.length}`);
    return allReviews;
  }

  /**
   * Fast fetch - Priority countries only
   */
  async getFastReviews(maxReviewsPerCountry = 2000, progressCallback = null) {
    const priorityCountries = [
      'us', 'gb', 'ca', 'au', 'de', 'fr', 'es', 'it', 'br', 'mx',
      'jp', 'kr', 'in', 'cn', 'nl', 'ru', 'pl', 'se', 'no', 'dk'
    ];

    return this.fetchReviewsFromCountries(priorityCountries, maxReviewsPerCountry, progressCallback);
  }

  /**
   * Maximum fetch - All major countries
   */
  async getMaximumReviews(maxReviewsPerCountry = 5000, progressCallback = null) {
    const allCountries = [
      'us', 'ca', 'mx', 'br', 'ar', 'cl', 'co', 'pe',
      'gb', 'de', 'fr', 'it', 'es', 'pt', 'nl', 'be', 'at', 'ch',
      'se', 'no', 'dk', 'fi', 'pl', 'ru', 'ua', 'cz', 'hu', 'ro',
      'jp', 'kr', 'cn', 'hk', 'tw', 'sg', 'my', 'th', 'ph', 'vn', 'id', 'in',
      'au', 'nz', 'za', 'ae', 'sa', 'eg', 'tr', 'il'
    ];

    return this.fetchReviewsFromCountries(allCountries, maxReviewsPerCountry, progressCallback);
  }
}
