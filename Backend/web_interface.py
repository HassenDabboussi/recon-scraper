import asyncio
import json
import logging
import time
from pathlib import Path
from urllib.parse import urlparse

import flask
from flask import Flask, jsonify, render_template, request

# Import the updated ReconScraper
from recon_scraper import ReconScraper

# Resolve key project paths
BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
FRONTEND_DIR = PROJECT_ROOT / 'Front-end'
TEMPLATE_DIR = FRONTEND_DIR / 'HTML'
STATIC_DIR = FRONTEND_DIR
RESULTS_DIR = BASE_DIR / 'results'
LEGACY_RESULTS_DIR = PROJECT_ROOT / 'recon_scraper' / 'results'

# Ensure required directories exist
RESULTS_DIR.mkdir(parents=True, exist_ok=True)

# Configure logging to write to backend scraper log
LOG_FILE = BASE_DIR / 'scraper.log'
logging.basicConfig(
    level=logging.DEBUG,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(LOG_FILE, encoding='utf-8'),
        logging.StreamHandler()
    ],
    force=True
)

app = Flask(
    __name__,
    template_folder=str(TEMPLATE_DIR),
    static_folder=str(STATIC_DIR),
    static_url_path='/static'
)

app.config['UPLOAD_FOLDER'] = str(RESULTS_DIR)
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024

logging.info(f"Upload folder absolute path: {app.config['UPLOAD_FOLDER']}")

@app.route('/')
def index():
    logging.info("Serving index page")
    return render_template('index.html')

@app.route('/api/scrape', methods=['POST'])
def scrape():
    logging.info("Received scrape request")
    data = request.json
    target_url = data.get('url')
    keywords = data.get('keywords', '').split(',')
    depth = int(data.get('depth', 1))
    max_urls = int(data.get('max_urls', 100))
    ignore_robots = data.get('ignore_robots', False)
    
    if not target_url:
        logging.error("Target URL required")
        return jsonify({'error': 'Target URL required', 'log': 'Check scraper.log for details'}), 400
    
    keywords = [k.strip() for k in keywords if k.strip()]
    
    try:
        logging.info(f"Initializing scraper for {target_url}")
        scraper = ReconScraper(
            target_url=target_url,
            keywords=keywords,
            depth=depth,
            output_dir=Path(app.config['UPLOAD_FOLDER']),
            max_urls=max_urls,
            ignore_robots=ignore_robots
        )
        
        logging.info("Running scraper crawl")
        asyncio.run(scraper.crawl())
        
        logging.info("Saving scraper results")
        scraper.save_results()

        timestamp = time.strftime("%Y%m%d-%H%M%S")
        base_filename = f"recon_{urlparse(target_url).netloc}_{timestamp}"
        json_path = Path(app.config['UPLOAD_FOLDER']) / f"{base_filename}.json"
        csv_path = Path(app.config['UPLOAD_FOLDER']) / f"{base_filename}.csv"

        results = []
        if json_path.exists():
            with json_path.open('r', encoding='utf-8') as f:
                results = json.load(f)
        else:
            logging.warning(f"JSON file not found: {json_path}")

        logging.info(f"Scrape completed with {len(scraper.results)} results")
        return jsonify({
            'status': 'success',
            'message': f'Scraping completed with {len(scraper.results)} results',
            'visitedUrls': len(scraper.visited_urls),
            'results': results,
            'files': {
                'json': f"{base_filename}.json" if json_path.exists() else '',
                'csv': f"{base_filename}.csv" if csv_path.exists() else ''
            },
            'log': 'Check scraper.log for detailed request and error information'
        })
        
    except Exception as e:
        logging.error(f"Scrape failed: {str(e)}", exc_info=True)
        return jsonify({
            'error': f'Scraping failed: {str(e)}',
            'log': 'Check scraper.log for detailed error information'
        }), 500

@app.route('/downloads/<path:filename>')
def download_file(filename):
    try:
        logging.info(f"Attempting to serve file download: {filename}")
        logging.info(f"Upload folder path: {app.config['UPLOAD_FOLDER']}")
        
        # Check if file exists in the configured upload folder
        direct_path = Path(app.config['UPLOAD_FOLDER']) / filename
        logging.info(f"Full file path: {direct_path}")
        logging.info(f"File exists: {direct_path.exists()}")
        
        if direct_path.exists() and direct_path.is_file():
            logging.info(f"File found at path: {direct_path}")
            return flask.send_file(
                direct_path,
                as_attachment=True,
                download_name=filename
            )
        
        # If the file wasn't found in the configured path, try the root results folder
        alt_path = LEGACY_RESULTS_DIR / filename
        logging.info(f"Trying alternative path: {alt_path}")
        logging.info(f"Alternative path exists: {alt_path.exists()}")
        
        if alt_path.exists() and alt_path.is_file():
            logging.info(f"File found at alternative path: {alt_path}")
            return flask.send_file(
                alt_path,
                as_attachment=True,
                download_name=filename
            )
        
        # For debugging purposes, list all files in both directories
        logging.info("Listing all files in upload folder:")
        if direct_path.parent.exists():
            for f in direct_path.parent.iterdir():
                logging.info(f"  - {f.name}")
        
        logging.info("Listing all files in legacy results folder:")
        if LEGACY_RESULTS_DIR.exists():
            for f in LEGACY_RESULTS_DIR.iterdir():
                logging.info(f"  - {f.name}")
        
        # File not found in either location
        logging.error(f"File not found: {filename}")
        return jsonify({'error': f'File {filename} not found in either results folder'}), 404
        
    except Exception as e:
        logging.error(f"Download failed: {str(e)}", exc_info=True)
        return jsonify({'error': f'Download failed: {str(e)}'}), 500

@app.route('/results')
def list_results():
    logging.info("Serving results page")
    files = []
    upload_folder = Path(app.config['UPLOAD_FOLDER'])
    for file in upload_folder.iterdir():
        if file.suffix in {'.json', '.csv'}:
            files.append({
                'name': file.name,
                'path': f"/downloads/{file.name}",
                'size': file.stat().st_size,
                'date': time.ctime(file.stat().st_ctime)
            })
    
    return render_template('results.html', files=files)

if __name__ == '__main__':
    logging.info("Starting Flask app")
    app.run(debug=True, host='0.0.0.0', port=5000)
