import readline from 'readline';
import { AppStoreReviewScraper } from './reviewScraper.js';

class ReviewScraperCLI {
  constructor() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });
    this.scraper = null;
    this.reviews = [];
  }

  async question(prompt) {
    return new Promise((resolve) => {
      this.rl.question(prompt, resolve);
    });
  }

  async start() {
    console.log('🍎 Apple App Store Review Scraper');
    console.log('=====================================\n');

    const appId = await this.question('Enter App Store App ID (e.g., 1546796934 for Rock Identifier): ');
    this.scraper = new AppStoreReviewScraper(appId);

    while (true) {
      await this.showMenu();
    }
  }

  async showMenu() {
    console.log('\n📋 Main Menu:');
    console.log('1. Fetch reviews');
    console.log('2. Filter reviews');
    console.log('3. View statistics');
    console.log('4. Export reviews');
    console.log('5. Exit');

    const choice = await this.question('\nSelect an option (1-5): ');

    switch (choice) {
      case '1':
        await this.fetchReviews();
        break;
      case '2':
        await this.filterReviews();
        break;
      case '3':
        await this.viewStats();
        break;
      case '4':
        await this.exportReviews();
        break;
      case '5':
        console.log('Goodbye!');
        this.rl.close();
        process.exit(0);
        break;
      default:
        console.log('Invalid option. Please try again.');
    }
  }

  async fetchReviews() {
    console.log('\n📥 Fetch Reviews');
    console.log('================');

    const countries = await this.question('Enter countries (comma-separated, e.g., us,uk,ca) [default: us]: ');
    const countryList = countries ? countries.split(',').map(c => c.trim()) : ['us'];

    const maxPages = await this.question('Enter max pages per country [default: 5]: ');
    const pages = maxPages ? parseInt(maxPages) : 5;

    const sortBy = await this.question('Sort by (mostrecent/mosthelpful) [default: mostrecent]: ');
    const sort = sortBy || 'mostrecent';

    console.log('\n🔄 Fetching reviews...');
    this.reviews = await this.scraper.getAllReviews(countryList, pages, sort);

    console.log(`\n✅ Fetched ${this.reviews.length} reviews successfully!`);
  }

  async filterReviews() {
    if (this.reviews.length === 0) {
      console.log('\n❌ No reviews loaded. Please fetch reviews first.');
      return;
    }

    console.log('\n🔍 Filter Reviews');
    console.log('==================');

    const filters = {};

    const minRating = await this.question('Minimum rating (1-5) [press enter to skip]: ');
    if (minRating) filters.minRating = parseInt(minRating);

    const maxRating = await this.question('Maximum rating (1-5) [press enter to skip]: ');
    if (maxRating) filters.maxRating = parseInt(maxRating);

    const version = await this.question('Specific version [press enter to skip]: ');
    if (version) filters.version = version;

    const fromDate = await this.question('From date (YYYY-MM-DD) [press enter to skip]: ');
    if (fromDate) filters.fromDate = fromDate;

    const toDate = await this.question('To date (YYYY-MM-DD) [press enter to skip]: ');
    if (toDate) filters.toDate = toDate;

    const countries = await this.question('Countries (comma-separated) [press enter to skip]: ');
    if (countries) filters.countries = countries.split(',').map(c => c.trim());

    const keyword = await this.question('Keyword in review content [press enter to skip]: ');
    if (keyword) filters.keyword = keyword;

    const filteredReviews = this.scraper.filterReviews(this.reviews, filters);

    console.log(`\n✅ Filter applied! Found ${filteredReviews.length} reviews matching criteria.`);

    const useFiltered = await this.question('Use filtered results for future operations? (y/n): ');
    if (useFiltered.toLowerCase() === 'y') {
      this.reviews = filteredReviews;
    }
  }

  async viewStats() {
    if (this.reviews.length === 0) {
      console.log('\n❌ No reviews loaded. Please fetch reviews first.');
      return;
    }

    console.log('\n📊 Review Statistics');
    console.log('====================');

    const stats = this.scraper.getReviewStats(this.reviews);

    console.log(`Total Reviews: ${stats.totalReviews}`);
    console.log(`Average Rating: ${stats.averageRating}/5.0`);

    console.log('\nRating Distribution:');
    Object.entries(stats.ratingDistribution).forEach(([rating, count]) => {
      const percentage = ((count / stats.totalReviews) * 100).toFixed(1);
      console.log(`  ${rating} stars: ${count} (${percentage}%)`);
    });

    console.log('\nTop 5 Versions:');
    const topVersions = Object.entries(stats.versionDistribution)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 5);
    topVersions.forEach(([version, count]) => {
      console.log(`  ${version}: ${count} reviews`);
    });

    console.log('\nCountry Distribution:');
    Object.entries(stats.countryDistribution).forEach(([country, count]) => {
      console.log(`  ${country}: ${count} reviews`);
    });

    console.log(`\nDate Range: ${stats.dateRange.earliest.toDateString()} to ${stats.dateRange.latest.toDateString()}`);
  }

  async exportReviews() {
    if (this.reviews.length === 0) {
      console.log('\n❌ No reviews loaded. Please fetch reviews first.');
      return;
    }

    console.log('\n💾 Export Reviews');
    console.log('==================');

    const format = await this.question('Export format (json/csv) [default: json]: ');
    const filename = await this.question('Filename (without extension) [default: reviews]: ');

    const exportFormat = format || 'json';
    const exportFilename = filename || 'reviews';

    if (exportFormat === 'csv') {
      await this.scraper.exportToCSV(this.reviews, `${exportFilename}.csv`);
    } else {
      await this.scraper.exportToJSON(this.reviews, `${exportFilename}.json`);
    }

    console.log('\n✅ Export completed successfully!');
  }
}

export default ReviewScraperCLI;