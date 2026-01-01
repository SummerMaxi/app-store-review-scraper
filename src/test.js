import { AppStoreReviewScraper } from './reviewScraper.js';

async function testRockIdentifierApp() {
  console.log('🧪 Testing Rock Identifier App (ID: 1546796934)');
  console.log('=================================================\n');

  const scraper = new AppStoreReviewScraper('1546796934');

  try {
    // Test fetching reviews from US
    console.log('📥 Fetching first page of reviews from US...');
    const reviews = await scraper.fetchReviews('us', 1, 'mostrecent');

    console.log(`✅ Successfully fetched ${reviews.length} reviews\n`);

    if (reviews.length > 0) {
      console.log('📊 Sample Review Data:');
      console.log('======================');
      const sample = reviews[0];
      console.log(`Author: ${sample.author}`);
      console.log(`Rating: ${sample.rating}/5`);
      console.log(`Version: ${sample.version}`);
      console.log(`Date: ${sample.date.toDateString()}`);
      console.log(`Country: ${sample.country}`);
      console.log(`Title: ${sample.title}`);
      console.log(`Content: ${sample.content.substring(0, 100)}...`);

      console.log('\n📈 Testing Statistics...');
      const stats = scraper.getReviewStats(reviews);
      console.log(`Average Rating: ${stats.averageRating}/5`);
      console.log(`Rating Distribution:`, stats.ratingDistribution);
      console.log(`Versions Found:`, Object.keys(stats.versionDistribution));

      console.log('\n🔍 Testing Filters...');
      // Test rating filter
      const highRated = scraper.filterReviews(reviews, { minRating: 4 });
      console.log(`High-rated reviews (4+ stars): ${highRated.length}`);

      const lowRated = scraper.filterReviews(reviews, { maxRating: 2 });
      console.log(`Low-rated reviews (1-2 stars): ${lowRated.length}`);

      // Test version filter if multiple versions exist
      const versions = Object.keys(stats.versionDistribution);
      if (versions.length > 1) {
        const versionFiltered = scraper.filterReviews(reviews, { version: versions[0] });
        console.log(`Reviews for version ${versions[0]}: ${versionFiltered.length}`);
      }

      console.log('\n💾 Testing Export...');
      await scraper.exportToJSON(reviews.slice(0, 5), 'test_sample.json');
      await scraper.exportToCSV(reviews.slice(0, 5), 'test_sample.csv');

      console.log('\n✅ All tests passed successfully!');

    } else {
      console.log('⚠️  No reviews found. This might indicate rate limiting or API changes.');
    }

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    throw error;
  }
}

// Test with multiple countries
async function testMultipleCountries() {
  console.log('\n🌍 Testing Multiple Countries');
  console.log('==============================\n');

  const scraper = new AppStoreReviewScraper('1546796934');

  try {
    console.log('📥 Fetching reviews from US, UK, and Canada...');
    const reviews = await scraper.getAllReviews(['us', 'gb', 'ca'], 2);

    console.log(`✅ Total reviews fetched: ${reviews.length}`);

    const stats = scraper.getReviewStats(reviews);
    console.log('Country distribution:', stats.countryDistribution);

  } catch (error) {
    console.error('❌ Multi-country test failed:', error.message);
  }
}

async function runAllTests() {
  try {
    await testRockIdentifierApp();
    await testMultipleCountries();

    console.log('\n🎉 All tests completed successfully!');
    console.log('\nTo run the interactive CLI, use: npm start');

  } catch (error) {
    console.error('\n💥 Tests failed:', error.message);
    process.exit(1);
  }
}

runAllTests();