import fetch from 'node-fetch';
import fs from 'fs';

export class AppStoreReviewScraper {
  constructor(appId) {
    this.appId = appId;
    this.baseUrl = 'https://itunes.apple.com';
    this.rateLimitDelay = 500; // 0.5 second between requests for faster fetching

    // Complete list of ALL App Store countries (155 total)
    this.allCountries = [
      // Americas
      'us', 'ca', 'mx', 'ar', 'bo', 'br', 'cl', 'co', 'cr', 'do', 'ec', 'sv', 'gt', 'hn', 'ni', 'pa', 'py', 'pe', 'uy', 've',
      // Europe
      'gb', 'ie', 'de', 'at', 'ch', 'fr', 'be', 'lu', 'nl', 'es', 'pt', 'it', 'se', 'no', 'dk', 'fi', 'is',
      'ru', 'ua', 'by', 'pl', 'cz', 'sk', 'hu', 'ro', 'bg', 'hr', 'si', 'rs', 'ba', 'me', 'mk', 'al', 'ee', 'lv', 'lt',
      'tr', 'gr', 'cy', 'mt', 'md',
      // Asia-Pacific
      'jp', 'kr', 'cn', 'hk', 'tw', 'sg', 'my', 'th', 'ph', 'vn', 'id', 'in', 'au', 'nz', 'fj',
      'lk', 'bd', 'np', 'pk', 'af', 'kz', 'kg', 'tj', 'tm', 'uz', 'mn', 'la', 'kh', 'mm', 'bt',
      // Middle East & Africa
      'il', 'ae', 'sa', 'kw', 'qa', 'bh', 'om', 'jo', 'lb', 'eg', 'ma', 'dz', 'tn', 'ly',
      'za', 'ng', 'ke', 'gh', 'tz', 'ug', 'zw', 'bw', 'zm', 'mw', 'mu', 'mg', 'mz', 'ao', 'sz', 'na', 'ls',
      'sn', 'ml', 'bf', 'ne', 'td', 'cf', 'cm', 'gq', 'ga', 'cg', 'cd', 'rw', 'bi', 'dj', 'so', 'et', 'er', 'sd', 'ss',
      // Additional regions
      'az', 'am', 'ge', 'ir', 'iq', 'ye', 'sy', 'ps', 'cy', 'lb'
    ];

    // Available sort methods to get different review sets
    this.sortMethods = ['mostrecent', 'mosthelpful'];

    // Dedupe set to track unique reviews
    this.seenReviewIds = new Set();
  }

  async delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async fetchReviews(country = 'us', page = 1, sortBy = 'mostrecent') {
    const url = `${this.baseUrl}/${country}/rss/customerreviews/page=${page}/id=${this.appId}/sortby=${sortBy}/json`;

    try {
      await this.delay(this.rateLimitDelay);
      const response = await fetch(url);

      // Handle 404 gracefully - app may not exist in this country or no more pages
      if (response.status === 404) {
        console.log(`  No reviews available for ${country.toUpperCase()} (page ${page}) - 404`);
        return [];
      }

      if (!response.ok) {
        console.warn(`  HTTP ${response.status} for ${country.toUpperCase()} page ${page}`);
        return [];
      }

      const data = await response.json();
      return this.parseReviews(data, country, sortBy);
    } catch (error) {
      // Handle network errors gracefully
      console.error(`  Error fetching ${country.toUpperCase()} page ${page}:`, error.message);
      return [];
    }
  }

  parseReviews(data, country, sortBy = 'mostrecent') {
    if (!data.feed || !data.feed.entry) {
      return [];
    }

    const entries = data.feed.entry;
    // Skip first entry which is app info, rest are reviews
    const reviewEntries = entries.slice(1);

    const newReviews = [];

    reviewEntries.forEach(entry => {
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

      // Create unique identifier for deduplication
      // Use content + author + date as unique key since same review might appear in multiple countries
      const uniqueKey = `${reviewData.content}_${reviewData.author}_${reviewData.date.getTime()}`;

      if (!this.seenReviewIds.has(uniqueKey)) {
        this.seenReviewIds.add(uniqueKey);
        newReviews.push(reviewData);
      }
    });

    return newReviews;
  }

  async getAllReviews(countries = ['us'], maxPages = 50, sortBy = 'mostrecent', progressCallback = null) {
    const allReviews = [];
    let totalFetched = 0;
    let totalCountries = countries.length;
    let countryIndex = 0;

    for (const country of countries) {
      countryIndex++;
      console.log(`Fetching reviews for country: ${country.toUpperCase()} (${countryIndex}/${totalCountries})`);

      if (progressCallback) {
        progressCallback({
          type: 'country',
          country: country.toUpperCase(),
          countryIndex,
          totalCountries,
          totalReviews: totalFetched
        });
      }

      let countryReviews = 0;
      for (let page = 1; page <= maxPages; page++) {
        console.log(`  Page ${page}/${maxPages}`);

        const reviews = await this.fetchReviews(country, page, sortBy);

        if (reviews.length === 0) {
          console.log(`  No more reviews found at page ${page}`);
          break;
        }

        allReviews.push(...reviews);
        countryReviews += reviews.length;
        totalFetched += reviews.length;

        if (progressCallback) {
          progressCallback({
            type: 'progress',
            country: country.toUpperCase(),
            page,
            maxPages,
            countryReviews,
            totalReviews: totalFetched,
            newReviews: reviews.length
          });
        }
      }

      console.log(`  Total reviews from ${country.toUpperCase()}: ${countryReviews}`);
    }

    console.log(`\n✅ Fetch complete! Total reviews: ${totalFetched}`);
    return allReviews;
  }

  // Method to fetch ALL reviews using MAXIMUM extraction strategy
  async getAllReviewsComprehensive(maxPages = 50, progressCallback = null) {
    console.log(`🚀 Starting COMPREHENSIVE fetch from ${this.allCountries.length} countries with ${this.sortMethods.length} sort methods...`);
    console.log(`📊 Theoretical maximum: ${this.allCountries.length} × ${this.sortMethods.length} × ${maxPages} × 50 = ${this.allCountries.length * this.sortMethods.length * maxPages * 50} reviews`);

    // Reset deduplication set for fresh start
    this.seenReviewIds = new Set();

    const allReviews = [];
    let totalFetched = 0;
    let totalCountrySort = this.allCountries.length * this.sortMethods.length;
    let currentIndex = 0;

    // Iterate through all countries and all sort methods
    for (const sortBy of this.sortMethods) {
      console.log(`\n🔄 Starting ${sortBy.toUpperCase()} sort method...`);

      for (const country of this.allCountries) {
        currentIndex++;
        console.log(`Fetching ${country.toUpperCase()} (${sortBy}) - ${currentIndex}/${totalCountrySort}`);

        if (progressCallback) {
          progressCallback({
            type: 'country',
            country: country.toUpperCase(),
            sortBy: sortBy,
            countryIndex: currentIndex,
            totalCountries: totalCountrySort,
            totalReviews: totalFetched
          });
        }

        let countryReviews = 0;
        for (let page = 1; page <= maxPages; page++) {
          const reviews = await this.fetchReviews(country, page, sortBy);

          if (reviews.length === 0) {
            console.log(`  No more reviews found at page ${page}`);
            break;
          }

          // Add unique reviews only
          const beforeCount = allReviews.length;
          allReviews.push(...reviews);
          const afterCount = allReviews.length;
          const newUniqueReviews = afterCount - beforeCount;

          countryReviews += newUniqueReviews;
          totalFetched += newUniqueReviews;

          if (progressCallback) {
            progressCallback({
              type: 'progress',
              country: country.toUpperCase(),
              sortBy: sortBy,
              page,
              maxPages,
              countryReviews,
              totalReviews: totalFetched,
              newReviews: newUniqueReviews,
              duplicatesSkipped: reviews.length - newUniqueReviews
            });
          }

          // Log every 1000 reviews milestone
          if (totalFetched > 0 && totalFetched % 1000 === 0) {
            console.log(`🎯 Milestone: ${totalFetched} unique reviews collected!`);
          }
        }

        console.log(`  Total unique reviews from ${country.toUpperCase()} (${sortBy}): ${countryReviews}`);
      }
    }

    console.log(`\n✅ COMPREHENSIVE fetch complete!`);
    console.log(`📊 Final Results:`);
    console.log(`   - Total unique reviews: ${totalFetched}`);
    console.log(`   - Countries processed: ${this.allCountries.length}`);
    console.log(`   - Sort methods used: ${this.sortMethods.length}`);
    console.log(`   - Deduplication efficiency: ${((this.seenReviewIds.size - totalFetched) / this.seenReviewIds.size * 100).toFixed(1)}% duplicates removed`);

    return allReviews;
  }

  // Method to fetch ALL reviews from ALL countries (single sort)
  async getAllReviewsFromAllCountries(maxPages = 50, sortBy = 'mostrecent', progressCallback = null) {
    console.log(`🌍 Starting comprehensive fetch from ${this.allCountries.length} countries...`);
    // Reset deduplication for this session
    this.seenReviewIds = new Set();
    return await this.getAllReviews(this.allCountries, maxPages, sortBy, progressCallback);
  }

  // Method to fetch from major countries only (faster option)
  async getAllReviewsFromMajorCountries(maxPages = 50, sortBy = 'mostrecent', progressCallback = null) {
    const majorCountries = [
      'us', 'gb', 'ca', 'au', 'de', 'fr', 'es', 'it', 'nl', 'br', 'mx', 'jp', 'kr', 'in', 'ru', 'cn'
    ];
    console.log(`🌍 Starting fetch from ${majorCountries.length} major countries...`);
    // Reset deduplication for this session
    this.seenReviewIds = new Set();
    return await this.getAllReviews(majorCountries, maxPages, sortBy, progressCallback);
  }

  filterReviews(reviews, filters = {}) {
    return reviews.filter(review => {
      // Filter by rating
      if (filters.minRating && review.rating < filters.minRating) return false;
      if (filters.maxRating && review.rating > filters.maxRating) return false;

      // Filter by version
      if (filters.version && review.version !== filters.version) return false;

      // Filter by date range
      if (filters.fromDate && review.date < new Date(filters.fromDate)) return false;
      if (filters.toDate && review.date > new Date(filters.toDate)) return false;

      // Filter by country
      if (filters.countries && !filters.countries.map(c => c.toUpperCase()).includes(review.country)) return false;

      // Filter by keyword in content
      if (filters.keyword && !review.content.toLowerCase().includes(filters.keyword.toLowerCase())) return false;

      return true;
    });
  }

  exportToJSON(reviews, filename = 'reviews.json') {
    const filepath = `./data/${filename}`;

    fs.writeFileSync(filepath, JSON.stringify(reviews, null, 2));
    console.log(`Reviews exported to ${filepath}`);
  }

  exportToCSV(reviews, filename = 'reviews.csv') {
    const filepath = `./data/${filename}`;

    if (reviews.length === 0) {
      console.log('No reviews to export');
      return;
    }

    // CSV headers
    const headers = ['ID', 'Author', 'Rating', 'Version', 'Title', 'Content', 'Date', 'Country', 'VoteSum', 'VoteCount'];

    // Convert reviews to CSV format
    const csvContent = [
      headers.join(','),
      ...reviews.map(review => [
        `"${review.id}"`,
        `"${review.author}"`,
        review.rating,
        `"${review.version}"`,
        `"${review.title.replace(/"/g, '""')}"`,
        `"${review.content.replace(/"/g, '""')}"`,
        review.date.toISOString(),
        review.country,
        review.voteSum,
        review.voteCount
      ].join(','))
    ].join('\n');

    fs.writeFileSync(filepath, csvContent);
    console.log(`Reviews exported to ${filepath}`);
  }

  getReviewStats(reviews) {
    if (reviews.length === 0) return null;

    const ratingCounts = {};
    const versionCounts = {};
    const countryCounts = {};

    let totalRating = 0;

    reviews.forEach(review => {
      // Rating distribution
      ratingCounts[review.rating] = (ratingCounts[review.rating] || 0) + 1;
      totalRating += review.rating;

      // Version distribution
      versionCounts[review.version] = (versionCounts[review.version] || 0) + 1;

      // Country distribution
      countryCounts[review.country] = (countryCounts[review.country] || 0) + 1;
    });

    return {
      totalReviews: reviews.length,
      averageRating: (totalRating / reviews.length).toFixed(2),
      ratingDistribution: ratingCounts,
      versionDistribution: versionCounts,
      countryDistribution: countryCounts,
      dateRange: {
        earliest: new Date(Math.min(...reviews.map(r => r.date))),
        latest: new Date(Math.max(...reviews.map(r => r.date)))
      }
    };
  }
}