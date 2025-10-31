/**
 * ReconScraper - Modern UI Interactions
 * Streamlined front-end logic shared by the index and results pages.
 */

document.addEventListener('DOMContentLoaded', () => {
    const state = {
        keywords: [],
        downloads: { json: '', csv: '' }
    };

    const el = (id) => document.getElementById(id);

    const keywordInput = el('keywordInput');
    const addKeywordBtn = el('addKeywordBtn');
    const keywordsList = el('keywordsList');
    const scraperForm = el('scraperForm');
    const errorMessage = el('errorMessage');
    const loadingIndicator = el('loadingIndicator');
    const resultsContainer = el('resultsContainer');
    const logContainer = el('scrapingLog');
    const jsonDownloadBtn = el('jsonDownloadBtn');
    const csvDownloadBtn = el('csvDownloadBtn');
    const resultsTable = el('resultsTable');
    const visitedCount = el('visitedUrlsCount');
    const resultsCount = el('resultsCount');

    const hide = (element) => {
        if (element) element.style.display = 'none';
    };

    const show = (element, display = 'block') => {
        if (element) element.style.display = display;
    };

    const toggleButtons = document.querySelectorAll('.section-toggle');
    toggleButtons.forEach((button) => {
        button.addEventListener('click', () => {
            const targetId = button.getAttribute('data-target');
            const target = el(targetId);
            const icon = button.querySelector('i');

            if (!target || !icon) {
                return;
            }

            target.classList.toggle('show');
            icon.classList.toggle('bi-chevron-up');
            icon.classList.toggle('bi-chevron-down');
        });
    });

    const renderKeywords = () => {
        if (!keywordsList) {
            return;
        }

        keywordsList.innerHTML = '';
        state.keywords.forEach((keyword, index) => {
            const pill = document.createElement('span');
            pill.className = 'keyword-pill';
            pill.innerHTML = `${keyword} <span class="remove-keyword" data-index="${index}">×</span>`;
            keywordsList.appendChild(pill);
        });

        keywordsList.querySelectorAll('.remove-keyword').forEach((removeBtn) => {
            removeBtn.addEventListener('click', (event) => {
                const index = Number.parseInt(event.currentTarget.getAttribute('data-index'), 10);
                if (!Number.isNaN(index)) {
                    state.keywords.splice(index, 1);
                    renderKeywords();
                }
            });
        });
    };

    const addKeyword = (value) => {
        const keyword = value?.trim();
        if (!keyword || state.keywords.includes(keyword)) {
            return;
        }
        state.keywords.push(keyword);
        renderKeywords();
        if (keywordInput) {
            keywordInput.value = '';
        }
    };

    addKeywordBtn?.addEventListener('click', () => addKeyword(keywordInput?.value));

    keywordInput?.addEventListener('keypress', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            addKeyword(keywordInput.value);
        }
    });

    const addLog = (message) => {
        if (!logContainer) {
            return;
        }

        const line = document.createElement('div');
        const now = new Date();
        const timestamp = `[${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}]`;
        line.innerHTML = `<span class="log-timestamp">${timestamp}</span> ${message}`;
        logContainer.appendChild(line);
        logContainer.scrollTop = logContainer.scrollHeight;
    };

    window.addLog = addLog;

    const resetLog = () => {
        if (logContainer) {
            logContainer.innerHTML = '<div>$ Initializing scraper...</div>';
        }
    };

    const applyRowHover = () => {
        const rows = document.querySelectorAll('#resultsTable tr');
        rows.forEach((row) => {
            row.addEventListener('mouseenter', () => row.classList.add('highlight'));
            row.addEventListener('mouseleave', () => row.classList.remove('highlight'));
        });
    };

    const buildResultsTable = (results = []) => {
        if (!resultsTable) {
            return;
        }

        resultsTable.innerHTML = '';

        results.forEach((result) => {
            result.findings.forEach((finding) => {
                const row = document.createElement('tr');

                const urlCell = document.createElement('td');
                const urlBadge = document.createElement('span');
                urlBadge.className = 'url-badge';
                urlBadge.textContent = result.url;
                urlBadge.title = result.url;
                urlCell.appendChild(urlBadge);
                row.appendChild(urlCell);

                const titleCell = document.createElement('td');
                titleCell.textContent = result.title;
                row.appendChild(titleCell);

                const keywordCell = document.createElement('td');
                keywordCell.textContent = finding.keyword;
                row.appendChild(keywordCell);

                const occurrencesCell = document.createElement('td');
                occurrencesCell.textContent = finding.occurrences;
                row.appendChild(occurrencesCell);

                resultsTable.appendChild(row);
            });
        });

        applyRowHover();
    };

    const updateCounters = (visited = 0, found = 0) => {
        if (visitedCount) {
            visitedCount.textContent = visited;
        }
        if (resultsCount) {
            resultsCount.textContent = found;
        }
    };

    const resetInterface = () => {
        if (errorMessage) {
            errorMessage.style.display = 'none';
            errorMessage.textContent = '';
        }
        resetLog();
        show(loadingIndicator);
        hide(resultsContainer);
        setTimeout(() => loadingIndicator?.scrollIntoView({ behavior: 'smooth' }), 300);
    };

    const restoreButton = (button) => {
        if (!button) {
            return;
        }
        button.innerHTML = '<i class="bi bi-search"></i> Start Reconnaissance';
        button.disabled = false;
    };

    scraperForm?.addEventListener('submit', async (event) => {
        event.preventDefault();

        const submitBtn = scraperForm.querySelector('button[type="submit"]');
        if (submitBtn) {
            submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Processing...';
            submitBtn.disabled = true;
        }

        const url = el('urlInput')?.value?.trim();
        const depth = Number.parseInt(el('depthInput')?.value ?? '1', 10) || 1;
        const maxUrls = Number.parseInt(el('maxUrlsInput')?.value ?? '10', 10) || 10;
        const ignoreRobots = Boolean(el('ignoreRobotsInput')?.checked);

        if (!url) {
            if (errorMessage) {
                errorMessage.textContent = 'Please enter a target URL';
                errorMessage.style.display = 'block';
            }
            restoreButton(submitBtn);
            return;
        }

        resetInterface();
        addLog(`Initialization of reconnaissance for ${url}`);
        addLog(`Configured keywords: ${state.keywords.join(', ') || 'None'}`);
        addLog(`Depth: ${depth}, Maximum URLs: ${maxUrls}`);
        addLog(`Ignore robots.txt: ${ignoreRobots}`);

        try {
            const response = await fetch('/api/scrape', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    url,
                    keywords: state.keywords.join(','),
                    depth,
                    max_urls: maxUrls,
                    ignore_robots: ignoreRobots
                })
            });

            const data = await response.json();
            if (!response.ok || data.error) {
                throw new Error(data.error || 'Error during the request');
            }

            state.downloads = data.files || { json: '', csv: '' };
            updateCounters(data.visitedUrls, data.results.length);
            addLog('Reconnaissance completed successfully');
            addLog(`${data.visitedUrls} URLs visited`);
            addLog(`${data.results.length} results found`);
            if (data.log) {
                addLog(data.log);
            }

            buildResultsTable(data.results);
            hide(loadingIndicator);
            show(resultsContainer);
        } catch (error) {
            console.error('ReconScraper error:', error);
            if (errorMessage) {
                errorMessage.textContent = `Error: ${error.message}. Check scraper.log for more details.`;
                errorMessage.style.display = 'block';
            }
            addLog(`Error: ${error.message}`);
            hide(loadingIndicator);
        } finally {
            restoreButton(submitBtn);
        }
    });

    jsonDownloadBtn?.addEventListener('click', () => {
        if (state.downloads.json) {
            window.location.href = `/downloads/${state.downloads.json}`;
        }
    });

    csvDownloadBtn?.addEventListener('click', () => {
        if (state.downloads.csv) {
            window.location.href = `/downloads/${state.downloads.csv}`;
        }
    });

    // Initialise page state
    hide(loadingIndicator);
    if (resultsContainer && resultsTable && resultsTable.children.length) {
        show(resultsContainer);
        applyRowHover();
    } else {
        hide(resultsContainer);
    }

    renderKeywords();
    applyRowHover();
});
