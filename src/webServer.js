import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import open from 'open';
import { AppStoreReviewScraper } from './reviewScraper.js';
import { OptimizedAppStoreReviewScraper } from './optimizedScraper.js';
import { AmpAppStoreReviewScraper } from './ampScraper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Store scrapers for reuse
const scrapers = new Map();
const optimizedScrapers = new Map();
const ampScrapers = new Map();

// API Routes
app.post('/api/fetch-reviews', async (req, res) => {
  try {
    const { appId, countries = ['us'], maxPages = 3, fetchMode = 'custom' } = req.body;

    if (!appId) {
      return res.json({ success: false, error: 'App ID is required' });
    }

    console.log(`🔄 Fetching reviews for App ID: ${appId}`);
    console.log(`📍 Fetch mode: ${fetchMode}`);
    console.log(`📄 Max pages per country: ${maxPages}`);

    // Get or create scraper
    let scraper = scrapers.get(appId);
    if (!scraper) {
      scraper = new AppStoreReviewScraper(appId);
      scrapers.set(appId, scraper);
    }

    let reviews;

    // Determine fetch strategy
    switch (fetchMode) {
      case 'optimized-fast':
        console.log(`🚀 Starting OPTIMIZED FAST fetch (priority countries)`);
        let optimizedScraper = optimizedScrapers.get(appId);
        if (!optimizedScraper) {
          optimizedScraper = new OptimizedAppStoreReviewScraper(appId);
          optimizedScrapers.set(appId, optimizedScraper);
        }
        reviews = await optimizedScraper.getFastReviews(maxPages);
        break;
      case 'optimized-maximum':
        console.log(`🌍 Starting OPTIMIZED MAXIMUM fetch (all countries)`);
        let optimizedScraperMax = optimizedScrapers.get(appId);
        if (!optimizedScraperMax) {
          optimizedScraperMax = new OptimizedAppStoreReviewScraper(appId);
          optimizedScrapers.set(appId, optimizedScraperMax);
        }
        reviews = await optimizedScraperMax.getMaximumReviews(maxPages);
        break;
      case 'comprehensive':
        console.log(`📍 Starting COMPREHENSIVE fetch (all countries + all sort methods)`);
        reviews = await scraper.getAllReviewsComprehensive(maxPages);
        break;
      case 'all-countries':
        console.log(`📍 Fetching from ALL ${scraper.allCountries.length} countries`);
        reviews = await scraper.getAllReviewsFromAllCountries(maxPages);
        break;
      case 'major-countries':
        console.log(`📍 Fetching from 16 major countries`);
        reviews = await scraper.getAllReviewsFromMajorCountries(maxPages);
        break;
      case 'amp-fast':
        console.log(`⚡ Starting AMP API FAST fetch (20 priority countries)`);
        let ampScraperFast = ampScrapers.get(appId);
        if (!ampScraperFast) {
          ampScraperFast = new AmpAppStoreReviewScraper(appId);
          ampScrapers.set(appId, ampScraperFast);
        }
        reviews = await ampScraperFast.getFastReviews(2000);
        break;
      case 'amp-maximum':
        console.log(`⚡ Starting AMP API MAXIMUM fetch (50 countries)`);
        let ampScraperMax = ampScrapers.get(appId);
        if (!ampScraperMax) {
          ampScraperMax = new AmpAppStoreReviewScraper(appId);
          ampScrapers.set(appId, ampScraperMax);
        }
        reviews = await ampScraperMax.getMaximumReviews(5000);
        break;
      case 'custom':
      default:
        console.log(`📍 Countries: ${countries.join(', ')}`);
        reviews = await scraper.getAllReviews(countries, maxPages);
        break;
    }

    console.log(`✅ Successfully fetched ${reviews.length} reviews`);

    res.json({
      success: true,
      reviews: reviews,
      count: reviews.length,
      fetchMode: fetchMode
    });

  } catch (error) {
    console.error('❌ Error fetching reviews:', error);
    res.json({
      success: false,
      error: error.message
    });
  }
});

// New endpoint for real-time progress updates
app.post('/api/fetch-reviews-stream', async (req, res) => {
  try {
    const { appId, countries = ['us'], maxPages = 3, fetchMode = 'custom' } = req.body;

    if (!appId) {
      return res.json({ success: false, error: 'App ID is required' });
    }

    // Set up Server-Sent Events
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });

    let scraper = scrapers.get(appId);
    if (!scraper) {
      scraper = new AppStoreReviewScraper(appId);
      scrapers.set(appId, scraper);
    }

    const progressCallback = (progress) => {
      res.write(`data: ${JSON.stringify(progress)}\n\n`);
    };

    let reviews;

    try {
      switch (fetchMode) {
        case 'comprehensive':
          reviews = await scraper.getAllReviewsComprehensive(maxPages, progressCallback);
          break;
        case 'all-countries':
          reviews = await scraper.getAllReviewsFromAllCountries(maxPages, 'mostrecent', progressCallback);
          break;
        case 'major-countries':
          reviews = await scraper.getAllReviewsFromMajorCountries(maxPages, 'mostrecent', progressCallback);
          break;
        case 'custom':
        default:
          reviews = await scraper.getAllReviews(countries, maxPages, 'mostrecent', progressCallback);
          break;
      }

      // Send final result
      res.write(`data: ${JSON.stringify({
        type: 'complete',
        reviews: reviews,
        count: reviews.length
      })}\n\n`);

    } catch (error) {
      res.write(`data: ${JSON.stringify({
        type: 'error',
        error: error.message
      })}\n\n`);
    }

    res.end();

  } catch (error) {
    console.error('❌ Error in streaming fetch:', error);
    res.json({
      success: false,
      error: error.message
    });
  }
});

app.post('/api/export', async (req, res) => {
  try {
    const { reviews, format = 'json' } = req.body;

    if (!reviews || reviews.length === 0) {
      return res.json({ success: false, error: 'No reviews to export' });
    }

    // Create a temporary scraper for export functionality
    const scraper = new AppStoreReviewScraper('temp');

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `reviews_${timestamp}.${format}`;

    if (format === 'csv') {
      await scraper.exportToCSV(reviews, filename);
    } else {
      await scraper.exportToJSON(reviews, filename);
    }

    console.log(`💾 Exported ${reviews.length} reviews to data/${filename}`);

    res.json({
      success: true,
      filename: filename,
      count: reviews.length
    });

  } catch (error) {
    console.error('❌ Error exporting data:', error);
    res.json({
      success: false,
      error: error.message
    });
  }
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    port: PORT
  });
});

// Get app info from iTunes Lookup API
app.get('/api/app-info/:appId', async (req, res) => {
  try {
    const { appId } = req.params;
    const { country = 'us' } = req.query;

    const response = await fetch(
      `https://itunes.apple.com/lookup?id=${appId}&country=${country}`
    );

    if (!response.ok) {
      return res.json({ success: false, error: 'Failed to fetch app info' });
    }

    const data = await response.json();

    if (data.resultCount === 0) {
      return res.json({ success: false, error: 'App not found' });
    }

    const appData = data.results[0];
    res.json({
      success: true,
      app: {
        id: appId,
        name: appData.trackName,
        icon: appData.artworkUrl512 || appData.artworkUrl100,
        developer: appData.artistName,
        averageRating: appData.averageUserRating,
        ratingCount: appData.userRatingCount,
        version: appData.version,
        releaseDate: appData.releaseDate,
        bundleId: appData.bundleId
      }
    });
  } catch (error) {
    console.error('Error fetching app info:', error);
    res.json({ success: false, error: error.message });
  }
});

// Save reviews to persistent storage
app.post('/api/save-reviews', async (req, res) => {
  try {
    const { appId, reviews, appInfo } = req.body;

    if (!appId) {
      return res.json({ success: false, error: 'App ID is required' });
    }

    const appsDir = path.join(__dirname, '../data/apps');

    // Ensure directory exists
    if (!fs.existsSync(appsDir)) {
      fs.mkdirSync(appsDir, { recursive: true });
    }

    const filepath = path.join(appsDir, `${appId}.json`);

    const data = {
      appId,
      appInfo,
      reviews: reviews || [],
      lastUpdated: new Date().toISOString()
    };

    fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
    console.log(`💾 Saved ${reviews?.length || 0} reviews for app ${appId}`);

    res.json({ success: true, filepath: `data/apps/${appId}.json` });
  } catch (error) {
    console.error('Error saving reviews:', error);
    res.json({ success: false, error: error.message });
  }
});

// Load saved reviews for an app
app.get('/api/load-reviews/:appId', async (req, res) => {
  try {
    const { appId } = req.params;
    const filepath = path.join(__dirname, `../data/apps/${appId}.json`);

    if (!fs.existsSync(filepath)) {
      return res.json({ success: false, error: 'No saved data for this app' });
    }

    const data = JSON.parse(fs.readFileSync(filepath, 'utf-8'));
    res.json({ success: true, ...data });
  } catch (error) {
    console.error('Error loading reviews:', error);
    res.json({ success: false, error: error.message });
  }
});

// List all saved apps
app.get('/api/saved-apps', async (req, res) => {
  try {
    const appsDir = path.join(__dirname, '../data/apps');

    if (!fs.existsSync(appsDir)) {
      return res.json({ success: true, apps: [] });
    }

    const files = fs.readdirSync(appsDir).filter(f => f.endsWith('.json'));
    const apps = [];

    for (const file of files) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(appsDir, file), 'utf-8'));
        apps.push({
          appId: data.appId,
          appInfo: data.appInfo,
          reviewCount: data.reviews?.length || 0,
          lastUpdated: data.lastUpdated
        });
      } catch (e) {
        console.warn(`Could not read ${file}:`, e.message);
      }
    }

    res.json({ success: true, apps });
  } catch (error) {
    console.error('Error listing saved apps:', error);
    res.json({ success: false, error: error.message });
  }
});

// Delete saved app data
app.delete('/api/saved-apps/:appId', async (req, res) => {
  try {
    const { appId } = req.params;
    const filepath = path.join(__dirname, `../data/apps/${appId}.json`);

    if (fs.existsSync(filepath)) {
      fs.unlinkSync(filepath);
      console.log(`🗑️ Deleted saved data for app ${appId}`);
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting saved app:', error);
    res.json({ success: false, error: error.message });
  }
});

// Serve the main page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({
    success: false,
    error: 'Internal server error'
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Not found'
  });
});

// Start server
app.listen(PORT, async () => {
  console.log('🍎 Apple App Store Review Scraper');
  console.log('=================================');
  console.log(`🌐 Server running at: http://localhost:${PORT}`);
  console.log(`📁 Data will be saved to: ./data/`);
  console.log('🔄 Ready to fetch reviews!\n');

  // Auto-open browser
  try {
    console.log('🌐 Opening Chrome browser...');
    await open(`http://localhost:${PORT}`, { app: { name: 'google chrome' } });
  } catch (error) {
    console.log('⚠️  Could not auto-open Chrome. Please visit: http://localhost:3000');
  }
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down server...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n👋 Shutting down server...');
  process.exit(0);
});