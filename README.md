# Apple App Store Review Scraper

A comprehensive Node.js application to fetch, filter, and export ALL Apple App Store reviews with support for 100+ countries, advanced filtering, and dark mode interface.

## Features

- 🍎 **Comprehensive Review Fetching**: Pull ALL reviews from any App Store app
- 🌍 **Global Coverage**: Support for 100+ countries worldwide
- 🚀 **Three Fetch Modes**:
  - Custom countries (specify your own)
  - Major countries (16 top markets)
  - All countries (100+ worldwide)
- 🔍 **Advanced Filtering**: Filter by ratings, versions, dates, countries, and keywords
- 📊 **Real-time Statistics**: Live analytics and progress tracking
- 💾 **Export Options**: Export filtered results to JSON or CSV
- 🌙 **Dark Mode Interface**: Beautiful dark theme optimized for long sessions
- ⭐ **Smart Star Display**: Shows only filled stars (no empty ones)
- 🎯 **Intelligent Rate Limiting**: Optimized delays to maximize throughput

## Installation

1. Clone or download this project
2. Install dependencies:
```bash
npm install
```

## Usage

### Quick Start
```bash
npm start
```

Choose between:
1. **🌐 Web Interface** - Beautiful browser interface that opens in Chrome automatically
2. **💻 Command Line Interface** - Terminal-based interactive mode

### Web Interface (Recommended)
```bash
npm run web
```

- **🌙 Dark Mode Interface**: Beautiful dark theme optimized for long review sessions
- **🌍 Global Fetch Options**: Choose from Custom, Major Countries (16), or All Countries (100+)
- **⚡ Real-time Progress**: Live updates while fetching thousands of reviews
- **🔍 Advanced Filtering**: Filter by rating, version, country, keyword with instant results
- **📊 Live Statistics**: Real-time analytics on review distribution
- **⭐ Smart Star Display**: Clean rating display with only filled stars
- **💾 Instant Export**: Export filtered results to JSON/CSV
- **📱 Responsive Design**: Works perfectly on all screen sizes

Perfect for comprehensive review analysis - capable of fetching all 60,000+ reviews!

### Command Line Interface
```bash
npm run cli
```

Traditional terminal-based interface for:
- Fetching reviews from multiple countries
- Applying various filters
- Viewing detailed statistics
- Exporting results to JSON/CSV

### Test Mode
```bash
npm test
```

Runs automated tests with the Rock Identifier app to verify functionality.

## App Store App ID

To find an app's ID, look at its App Store URL:
- Example: `https://apps.apple.com/us/app/rock-identifier-stone-id/id1546796934`
- The ID is: `1546796934`

## Filtering Options

The app supports filtering reviews by:

- **Rating Range**: Filter by minimum/maximum star ratings (1-5)
- **App Version**: Filter reviews for specific app versions
- **Date Range**: Filter by review submission dates
- **Countries**: Filter by specific countries (US, UK, CA, etc.)
- **Keywords**: Search for specific terms in review content

## Export Formats

### JSON Export
```json
[
  {
    "id": "review_id",
    "author": "User Name",
    "rating": 5,
    "version": "2.19.0",
    "title": "Great app!",
    "content": "This app is amazing...",
    "date": "2025-10-31T19:39:18.000Z",
    "country": "US",
    "voteSum": 10,
    "voteCount": 12
  }
]
```

### CSV Export
Includes all review data in spreadsheet-friendly format with proper escaping.

## Country Codes

Common country codes for fetching reviews:
- `us` - United States
- `gb` - United Kingdom
- `ca` - Canada
- `au` - Australia
- `de` - Germany
- `fr` - France
- `jp` - Japan
- `in` - India

## API Rate Limiting

The scraper includes a 1-second delay between requests to avoid hitting Apple's rate limits. For large-scale scraping, consider:
- Using proxy rotation
- Implementing longer delays
- Splitting requests across multiple sessions

## Example Statistics Output

```
📊 Review Statistics
====================
Total Reviews: 294
Average Rating: 3.80/5.0

Rating Distribution:
  5 stars: 135 (45.9%)
  4 stars: 42 (14.3%)
  3 stars: 24 (8.2%)
  2 stars: 31 (10.5%)
  1 stars: 62 (21.1%)

Top 5 Versions:
  2.19.0: 89 reviews
  2.18.0: 76 reviews
  2.14.0: 45 reviews

Country Distribution:
  US: 98 reviews
  GB: 98 reviews
  CA: 98 reviews

Date Range: Wed Oct 30 2025 to Fri Oct 31 2025
```

## File Structure

```
├── src/
│   ├── index.js          # Main entry point
│   ├── cli.js            # Interactive CLI interface
│   ├── reviewScraper.js  # Core scraping functionality
│   └── test.js           # Test suite
├── data/                 # Export directory for JSON/CSV files
├── package.json
└── README.md
```

## Dependencies

- `node-fetch`: For making HTTP requests to Apple's API
- `readline`: For interactive CLI prompts

## Legal Notice

This tool is for educational and research purposes. Please respect Apple's terms of service and implement appropriate rate limiting when scraping data. Consider using official APIs when available.

## Example: Rock Identifier App

The included tests use the Rock Identifier app (ID: 1546796934) as an example. This app has active reviews across multiple countries and versions, making it perfect for testing all features.

## Contributing

Feel free to submit issues and enhancement requests!