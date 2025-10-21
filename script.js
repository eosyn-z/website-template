// Configuration - Update these paths to match your folder structure
const CONFIG = {
    // Define your content folders here
    contentFolders: [
        { name: 'Projects', path: 'content/projects', description: 'My creative and technical projects' },
        { name: 'Thoughts', path: 'content/thoughts', description: 'Ideas, reflections, and insights' },
        { name: 'Learning', path: 'content/learning', description: 'Notes and resources from my learning journey' },
        { name: 'Resources', path: 'content/resources', description: 'Useful tools, links, and references' }
    ],
    // File extensions to look for
    supportedExtensions: ['.md', '.markdown'],
    // Maximum excerpt length
    maxExcerptLength: 150
};

// Global state
let manifest = null; // Loaded from manifest.json
let contentData = {};
let currentSection = 'home';
let currentPage = null;
let contentCache = new Map(); // Cache for fetched content
let lastLoadTime = 0;
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes cache
let knowledgeGraph = { backlinks: {}, links: [] }; // Knowledge graph from manifest
let citationIndex = { byType: {}, byPage: {}, stats: {} }; // Citation index from manifest
let siteSettings = {}; // Feature flags from settings.txt

// Global state for notes
let currentNoteKey = 'general';

// Initialize the application
document.addEventListener('DOMContentLoaded', async function() {
    window.pageLoadTime = Date.now(); // Track page load time for uptime command

    // Load settings first
    await loadSiteSettings();

    // Load manifest first
    await loadManifest();

    // Initialize theme
    initializeTheme();

    // Load home content and wait for it to complete
    await loadHomeContent();

    initializeNavigation();
    loadAllContent();
    setupEventListeners();
    setupRouting();
    loadDiscordPresence(); // Load Discord presence on startup
    initializeNotesSystem(); // Initialize notes sidebar

    // Initialize feature flags
    if (typeof initializeDesktopMode === 'function') {
        initializeDesktopMode();
    }

    // Initialize ticker after content is loaded and stats are updated
    await initializeTicker();

    // Ensure home section is visible on initial load
    setTimeout(() => {
        const homeSection = document.getElementById('home');
        if (homeSection) {
            homeSection.classList.add('active');
        }
    }, 100);
});

// Load manifest.json
async function loadManifest() {
    try {
        const response = await fetch('manifest.json');
        if (!response.ok) {
            console.warn('manifest.json not found, citations and graph features will be disabled');
            manifest = {
                pages: [],
                citationIndex: { byType: {}, byPage: {}, stats: {} },
                knowledgeGraph: { nodes: [], links: [], backlinks: {} }
            };
            knowledgeGraph = { backlinks: {}, links: [] };
            citationIndex = { byType: {}, byPage: {}, stats: {} };
            return;
        }
        manifest = await response.json();

        // Initialize knowledgeGraph and citationIndex from manifest
        if (manifest.knowledgeGraph) {
            knowledgeGraph = manifest.knowledgeGraph;
        }
        if (manifest.citationIndex) {
            citationIndex = manifest.citationIndex;
        }

        console.log('📦 Manifest loaded:', {
            pages: manifest.pages.length,
            citations: Object.values(citationIndex.stats || {}).reduce((a, b) => a + b, 0),
            links: knowledgeGraph.links?.length || 0
        });
    } catch (error) {
        console.error('Error loading manifest:', error);
        manifest = {
            pages: [],
            citationIndex: { byType: {}, byPage: {}, stats: {} },
            knowledgeGraph: { nodes: [], links: [], backlinks: {} }
        };
        knowledgeGraph = { backlinks: {}, links: [] };
        citationIndex = { byType: {}, byPage: {}, stats: {} };
    }
}

// Load custom home content from home.html
async function loadHomeContent() {
    try {
        const response = await fetch('home.html');
        if (response.ok) {
            const homeContent = await response.text();
            const homeSection = document.getElementById('home');
            if (homeSection) {
                homeSection.innerHTML = homeContent;
                // Initialize terminal after content is loaded
                initializeTerminal();
                // Populate citation notes after home content loads
                populateCitationNotes();
                // Initialize art gallery after home content loads
                initializeArtGallery();
                console.log('Home content loaded successfully');
            }
        } else {
            console.warn('Failed to fetch home.html, using default');
            setDefaultHomeContent();
        }
    } catch (error) {
        console.error('Error loading home content:', error);
        setDefaultHomeContent();
    }
}

// Set default home content if home.html is not available
function setDefaultHomeContent() {
    const homeSection = document.getElementById('home');
    if (homeSection) {
        homeSection.innerHTML = `
            <div class="welcome-content">
                <h2>Welcome to My Digital Garden</h2>
                <p>This portfolio is automatically generated from my Obsidian vault. Each section below represents a folder in my knowledge base, and each page is a markdown file that gets rendered beautifully here.</p>
                <div class="stats">
                    <div class="stat-item">
                        <span class="stat-number" id="totalPages">0</span>
                        <span class="stat-label">Total Pages</span>
                    </div>
                    <div class="stat-item">
                        <span class="stat-number" id="totalSections">0</span>
                        <span class="stat-label">Sections</span>
                    </div>
                    <div class="stat-item">
                        <span class="stat-number" id="totalWords">0</span>
                        <span class="stat-label">Words</span>
                    </div>
                </div>
            </div>
        `;
    }
}

// Populate citation notes in home page
function populateCitationNotes() {
    if (!manifest || !manifest.citationIndex) {
        return;
    }

    const citationTypes = ['arxiv', 'pubmed', 'nlab'];

    citationTypes.forEach(type => {
        const sourcesList = document.getElementById(`${type}-sources`);
        const writeupsList = document.getElementById(`${type}-writeups`);
        const notesList = document.getElementById(`${type}-notes`);

        if (!sourcesList || !writeupsList || !notesList) return;

        // Get citations for this type
        const typeCitations = manifest.citationIndex.byType[type];

        if (!typeCitations || Object.keys(typeCitations).length === 0) {
            sourcesList.innerHTML = '<li class="no-notes">No sources yet!</li>';
            writeupsList.innerHTML = '<li class="no-notes">No writeups yet!</li>';
            notesList.innerHTML = '<li class="no-notes">No notes yet!</li>';
            return;
        }

        // Clear loading states
        sourcesList.innerHTML = '';
        writeupsList.innerHTML = '';

        // Get most recent 3 sources
        const sources = Object.entries(typeCitations).slice(0, 3);

        // For each cited source
        sources.forEach(([sourceId, sourceData]) => {
            const sourceTitle = sourceData.title || sourceId;
            const pageIds = sourceData.pages;

            // Left column: External source link
            const sourceLi = document.createElement('li');
            sourceLi.innerHTML = `<a href="${sourceData.url}" target="_blank">${sourceTitle}</a>`;
            sourcesList.appendChild(sourceLi);

            // Middle column: Sichu's writeups citing this source (max 3)
            pageIds.slice(0, 3).forEach(pageId => {
                const page = manifest.pages.find(p => p.id === pageId);
                if (page) {
                    const writeupLi = document.createElement('li');
                    const link = document.createElement('a');
                    link.href = '#';
                    link.textContent = page.title;
                    link.addEventListener('click', (e) => {
                        e.preventDefault();
                        showPage(page.section, page.slug);
                    });
                    writeupLi.appendChild(link);
                    writeupsList.appendChild(writeupLi);
                }
            });
        });

        // Right column: User's personal notes (localStorage)
        // This will be populated separately by user note functionality
        notesList.innerHTML = '<li class="no-notes">No notes yet!</li>';
    });
}

// Show pages that cite a specific source
function showPagesCitingSource(type, sourceId, sourceTitle, pageIds) {
    if (!manifest || !pageIds) return;

    // Build HTML for the pages listing
    let pagesHTML = `
        <div class="citing-pages">
            <h3>Articles citing: ${sourceTitle}</h3>
            <ul>
    `;

    pageIds.forEach(pageId => {
        // Find the page data from manifest
        const page = manifest.pages.find(p => p.id === pageId);
        if (page) {
            pagesHTML += `<li><a href="#" onclick="showPage('${page.section}', '${page.slug}')">${page.title}</a></li>`;
        }
    });

    pagesHTML += `
            </ul>
        </div>
    `;

    // Show in a modal or dedicated section
    // For now, let's add it to the main content temporarily
    const mainContent = document.querySelector('.content-wrapper');
    const citingSection = document.createElement('section');
    citingSection.className = 'content-section active';
    citingSection.innerHTML = pagesHTML;

    // Hide all other sections
    document.querySelectorAll('.content-section').forEach(s => s.classList.remove('active'));

    // Add to content
    mainContent.innerHTML = '';
    mainContent.appendChild(citingSection);
}

// Setup event listeners
function setupEventListeners() {
    // Navigation toggle for mobile
    const navToggle = document.getElementById('navToggle');
    const navMenu = document.getElementById('navMenu');

    if (navToggle && navMenu) {
        navToggle.addEventListener('click', () => {
            navMenu.classList.toggle('active');
        });
    }

    // Close modal when clicking outside
    document.addEventListener('click', (e) => {
        const modal = document.querySelector('.modal');
        if (e.target === modal) {
            closeModal();
        }
    });

    // Close modal with escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeModal();
        }
    });

    // Setup drag and drop for file upload
    setupDragAndDrop();
}

// Setup drag and drop functionality
function setupDragAndDrop() {
    const dropZone = document.body;

    // Prevent default drag behaviors
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, preventDefaults, false);
        document.addEventListener(eventName, preventDefaults, false);
    });

    // Highlight drop zone when item is dragged over it
    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, highlight, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, unhighlight, false);
    });

    // Handle dropped files
    dropZone.addEventListener('drop', handleDrop, false);

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    function highlight(e) {
        dropZone.classList.add('drag-highlight');
    }

    function unhighlight(e) {
        dropZone.classList.remove('drag-highlight');
    }

    function handleDrop(e) {
        const dt = e.dataTransfer;
        const files = dt.files;

        handleFiles(files);
    }
}

// Handle uploaded files
function handleFiles(files) {
    const mdFiles = Array.from(files).filter(file =>
        file.name.endsWith('.md') || file.name.endsWith('.markdown')
    );

    if (mdFiles.length === 0) {
        showNotification('Please drop markdown files (.md or .markdown)');
        return;
    }

    mdFiles.forEach(file => {
        const reader = new FileReader();
        reader.onload = function(e) {
            const content = e.target.result;
            const filename = file.name;

            // Parse the file and add to content
            const page = parseMarkdownFile(filename, content);

            // Show dialog to select which section to add the file to
            showSectionSelector(page);
        };
        reader.readAsText(file);
    });
}

// Show section selector for uploaded file
function showSectionSelector(page) {
    const sections = CONFIG.contentFolders.map(f => f.name);
    const selectorHtml = `
        <div class="upload-modal">
            <div class="upload-modal-content">
                <h3>Add "${page.title}" to section:</h3>
                <div class="section-buttons">
                    ${sections.map(section =>
                        `<button onclick="addPageToSection('${section.toLowerCase()}', ${JSON.stringify(page).replace(/"/g, '&quot;')})">${section}</button>`
                    ).join('')}
                </div>
                <button onclick="closeUploadModal()">Cancel</button>
            </div>
        </div>
    `;

    const modalContainer = document.createElement('div');
    modalContainer.innerHTML = selectorHtml;
    document.body.appendChild(modalContainer);
}

// Add page to section
function addPageToSection(sectionName, page) {
    if (!contentData[sectionName]) {
        contentData[sectionName] = {
            folder: CONFIG.contentFolders.find(f => f.name.toLowerCase() === sectionName),
            pages: []
        };
    }

    contentData[sectionName].pages.push(page);
    renderAllContent();
    updateStats();
    closeUploadModal();
    showNotification(`Added "${page.title}" to ${sectionName}`);
}

// Close upload modal
function closeUploadModal() {
    const modal = document.querySelector('.upload-modal');
    if (modal) {
        modal.parentElement.remove();
    }
}

// Show notification
function showNotification(message) {
    const notification = document.createElement('div');
    notification.className = 'notification';
    notification.textContent = message;
    document.body.appendChild(notification);

    setTimeout(() => {
        notification.remove();
    }, 3000);
}

// Initialize navigation
function initializeNavigation() {
    const navMenu = document.getElementById('navMenu');
    if (!navMenu) return;

    // Add navigation items for each content folder
    CONFIG.contentFolders.forEach(folder => {
        const navItem = document.createElement('li');
        navItem.innerHTML = `<a href="#${folder.name.toLowerCase()}" class="nav-link" data-section="${folder.name.toLowerCase()}">${folder.name}</a>`;
        navMenu.appendChild(navItem);
    });

    // Add Nature gallery link if enabled
    if (window.siteSettings && window.siteSettings.NATURE_GALLERY_ENABLED) {
        const natureItem = document.createElement('li');
        natureItem.innerHTML = `<a href="pages/nature.html" class="nav-link">Nature</a>`;
        navMenu.appendChild(natureItem);
    }

    // Add Art gallery link if enabled
    if (window.siteSettings && window.siteSettings.ART_GALLERY_CARD_ENABLED) {
        const artItem = document.createElement('li');
        artItem.innerHTML = `<a href="pages/art.html" class="nav-link">Art</a>`;
        navMenu.appendChild(artItem);
    }

    // Add Sites link
    const sitesItem = document.createElement('li');
    sitesItem.innerHTML = `<a href="pages/sites.html" class="nav-link">Sites</a>`;
    navMenu.appendChild(sitesItem);

    // Add Games link
    const gamesItem = document.createElement('li');
    gamesItem.innerHTML = `<a href="pages/games.html" class="nav-link">Games</a>`;
    navMenu.appendChild(gamesItem);

    // Add click listeners to navigation links
    navMenu.addEventListener('click', (e) => {
        if (e.target.classList.contains('nav-link')) {
            const section = e.target.getAttribute('data-section');
            // Only prevent default for internal sections, not external links
            if (section) {
                e.preventDefault();
                showSection(section);

                // Update active nav link
                document.querySelectorAll('.nav-link').forEach(link => {
                    link.classList.remove('active');
                });
                e.target.classList.add('active');
            }
        }
    });
}

// Load all content from folders
function loadAllContent() {
    showLoading();

    // Build contentData from manifest (already loaded)
    if (!manifest || !manifest.pages) {
        console.warn('No manifest data available');
        hideLoading();
        return;
    }

    // Group pages by section
    contentData = {};
    manifest.pages.forEach(page => {
        const section = page.section;
        if (!contentData[section]) {
            // Find folder config for this section
            const folderConfig = CONFIG.contentFolders.find(f => f.name.toLowerCase() === section);
            contentData[section] = {
                folder: folderConfig || { name: section.charAt(0).toUpperCase() + section.slice(1), path: `content/${section}`, description: '' },
                pages: []
            };
        }
        contentData[section].pages.push(page);
    });

    renderAllContent();
    updateStats();
    hideLoading();

    // Force show home section after content loads
    setTimeout(() => {
        const homeSection = document.getElementById('home');
        if (homeSection) {
            homeSection.classList.add('active');
            initializeTerminal();
        }
    }, 200);
}

// Load content from a specific folder
async function loadFolderContent(folder) {
    const pages = [];

    try {
        // Get list of markdown files in the folder
        const files = await getMarkdownFiles(folder.path);

        for (const file of files) {
            try {
                const content = await fetchMarkdownFile(`${folder.path}/${file}`);
                const page = parseMarkdownFile(file, content);
                if (page) {
                    pages.push(page);
                }
            } catch (error) {
                console.warn(`Could not load ${file}:`, error);
            }
        }

        return {
            folder: folder,
            pages: pages
        };
    } catch (error) {
        console.error(`Error loading folder ${folder.name}:`, error);
        return {
            folder: folder,
            pages: []
        };
    }
}

// Get list of markdown files in a directory
async function getMarkdownFiles(folderPath) {
    // First try to fetch a directory listing endpoint if available
    try {
        const response = await fetch(`${folderPath}/files.json`);
        if (response.ok) {
            const files = await response.json();
            return files.filter(f => f.endsWith('.md') || f.endsWith('.markdown'));
        }
    } catch (error) {
        // Fallback to known files
    }

    // Fallback: Try to discover files by checking common patterns
    const knownFiles = {
        'content/projects': ['website-redesign.md', 'portfolio-site.md', 'web-app.md'],
        'content/thoughts': ['learning-in-public.md', 'coding-journey.md', 'tech-trends.md'],
        'content/learning': ['javascript-fundamentals.md', 'react-basics.md', 'web-development.md'],
        'content/resources': ['development-tools.md', 'useful-links.md', 'learning-resources.md']
    };

    const filesToCheck = knownFiles[folderPath] || [];

    // Check which files actually exist
    const existingFiles = [];
    for (const file of filesToCheck) {
        try {
            const response = await fetch(`${folderPath}/${file}`, { method: 'HEAD' });
            if (response.ok) {
                existingFiles.push(file);
            }
        } catch (error) {
            // File doesn't exist, continue
        }
    }

    return existingFiles;
}

// Fetch markdown file content
async function fetchMarkdownFile(filePath) {
    // Check cache first
    if (contentCache.has(filePath)) {
        const cached = contentCache.get(filePath);
        const age = Date.now() - cached.timestamp;
        if (age < CACHE_DURATION) {
            return cached.content;
        }
    }

    const response = await fetch(filePath);

    if (!response.ok) {
        throw new Error(`Failed to fetch ${filePath}: ${response.status} ${response.statusText}`);
    }

    const content = await response.text();

    // Cache the content
    contentCache.set(filePath, {
        content: content,
        timestamp: Date.now()
    });

    return content;
}

// Parse markdown file into page object
function parseMarkdownFile(filename, content) {
    // NO frontmatter parsing - that's done at build time
    const title = extractTitle(content);
    const cleanContent = removeDuplicateTitle(content, title);

    return {
        title,
        content: cleanContent
        // All other metadata comes from manifest
    };
}

// Parse YAML frontmatter from markdown content
function parseFrontmatter(content) {
    const frontmatterRegex = /^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/;
    const match = content.match(frontmatterRegex);

    if (!match) {
        return {
            frontmatter: {},
            bodyContent: content
        };
    }

    const yamlContent = match[1];
    const bodyContent = match[2];

    // Simple YAML parser for our use case
    const frontmatter = parseSimpleYAML(yamlContent);

    return {
        frontmatter,
        bodyContent
    };
}

// Simple YAML parser (handles our frontmatter structure)
function parseSimpleYAML(yaml) {
    const result = {};
    const lines = yaml.split('\n');
    let currentKey = null;
    let currentArray = null;
    let currentObject = null;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();

        if (!trimmed || trimmed.startsWith('#')) continue;

        // Key: value pairs
        if (line.match(/^(\w+):\s*(.*)$/)) {
            const match = line.match(/^(\w+):\s*(.*)$/);
            const key = match[1];
            const value = match[2].trim();

            if (value === '') {
                // Array or object follows
                currentKey = key;
                currentArray = [];
                result[key] = currentArray;
            } else {
                // Simple value
                result[key] = parseYAMLValue(value);
                currentKey = null;
                currentArray = null;
            }
        }
        // Array item
        else if (line.match(/^\s+-\s+(.*)$/)) {
            const match = line.match(/^\s+-\s+(.*)$/);
            const value = match[1].trim();

            if (value.includes(':')) {
                // Object in array
                currentObject = {};
                currentArray.push(currentObject);
                const [objKey, objValue] = value.split(':').map(s => s.trim());
                currentObject[objKey] = parseYAMLValue(objValue);
            } else {
                // Simple value in array
                currentArray.push(parseYAMLValue(value));
                currentObject = null;
            }
        }
        // Object property in array
        else if (line.match(/^\s+(\w+):\s*(.*)$/) && currentObject) {
            const match = line.match(/^\s+(\w+):\s*(.*)$/);
            const key = match[1];
            const value = match[2].trim();
            currentObject[key] = parseYAMLValue(value);
        }
    }

    return result;
}

// Parse YAML value types
function parseYAMLValue(value) {
    // Remove quotes
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
        return value.slice(1, -1);
    }
    // Boolean
    if (value === 'true') return true;
    if (value === 'false') return false;
    // Number
    if (/^\d+$/.test(value)) return parseInt(value);
    if (/^\d+\.\d+$/.test(value)) return parseFloat(value);
    // String
    return value;
}

// Extract wiki-style links [[Article Name]] from content
function extractWikiLinks(content) {
    const links = [];
    const regex = /\[\[([^\]]+)\]\]/g;
    let match;

    while ((match = regex.exec(content)) !== null) {
        const linkText = match[1].trim();
        // Support [[Article Name|Display Text]] format
        const parts = linkText.split('|');
        const targetTitle = parts[0].trim();
        const displayText = parts[1] ? parts[1].trim() : targetTitle;

        links.push({
            target: targetTitle,
            display: displayText,
            position: match.index
        });
    }

    return links;
}

// Remove duplicate title from markdown content
function removeDuplicateTitle(content, title) {
    // Split content into lines
    const lines = content.split('\n');
    
    // Find the first H1 heading
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].startsWith('# ')) {
            const headingText = lines[i].substring(2).trim();
            // If the heading matches the title, remove it
            if (headingText === title) {
                lines.splice(i, 1);
                // Also remove any empty line that might follow
                if (i < lines.length && lines[i].trim() === '') {
                    lines.splice(i, 1);
                }
                break;
            }
        }
    }
    
    return lines.join('\n');
}

// Extract title from markdown content
function extractTitle(lines) {
    for (const line of lines) {
        if (line.startsWith('# ')) {
            return line.substring(2).trim();
        }
    }
    // Fallback to filename
    return lines[0] || 'Untitled';
}

// Extract excerpt from markdown content
function extractExcerpt(content) {
    // Remove markdown headers and get first paragraph
    const cleanContent = content
        .replace(/^#+\s*/gm, '') // Remove headers
        .replace(/^\*\*.*?\*\*$/gm, '') // Remove bold lines
        .replace(/^-\s*/gm, '') // Remove list markers
        .replace(/\n+/g, ' ') // Replace newlines with spaces
        .trim();
    
    return cleanContent.substring(0, CONFIG.maxExcerptLength) + 
           (cleanContent.length > CONFIG.maxExcerptLength ? '...' : '');
}

// Extract date from markdown content
function extractDate(content) {
    const dateMatch = content.match(/\*Last updated: ([^*]+)\*/);
    if (dateMatch) {
        return dateMatch[1].trim();
    }
    return null;
}

// Get file date as fallback
function getFileDate(filename) {
    return new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
}

// Setup routing for single-page navigation
function setupRouting() {
    // Handle browser back/forward buttons
    window.addEventListener('popstate', (event) => {
        handleRoute();
    });
    
    // Handle hash changes
    window.addEventListener('hashchange', (event) => {
        handleRoute();
    });
    
    // Handle initial page load
    handleRoute();
}

// Handle route navigation
function handleRoute() {
    const url = new URL(window.location);
    const path = url.pathname.substring(1);
    const hash = url.hash.substring(1);

    console.log('handleRoute called:', { path, hash });

    // If we have a hash, use that for routing
    if (hash) {
        const pathParts = hash.split('/');

        if (pathParts.length === 2) {
            const [section, slug] = pathParts;
            console.log('Routing to page:', section, slug);
            showPage(section, slug);
        } else if (pathParts.length === 1 && pathParts[0] !== '') {
            // Handle section-only navigation
            const section = pathParts[0];
            console.log('Routing to section:', section);
            if (section === 'home') {
                showHome();
            } else if (section === 'favorites') {
                showFavorites();
            } else if (section === 'notebook') {
                showNotebook();
            } else {
                showSection(section);
            }
        } else {
            console.log('Routing to home (empty hash)');
            showHome();
        }
    } else if (path === '' || path === 'index.html' || path === '/') {
        console.log('Routing to home (no hash)');
        showHome();
    } else {
        // Try to parse path-based routing
        const pathParts = path.split('/');

        if (pathParts.length === 2) {
            const [section, slug] = pathParts;
            console.log('Path-based routing to:', section, slug);
            // Convert to hash-based routing
            window.location.hash = `${section}/${slug}`;
            showPage(section, slug);
        } else {
            console.log('Routing to home (unrecognized path)');
            showHome();
        }
    }
}

// Render all content
function renderAllContent() {
    const mainContent = document.querySelector('.main-content .content-wrapper');
    
    // Preserve the home section if it exists
    const homeSection = document.getElementById('home');
    const homeHTML = homeSection ? homeSection.outerHTML : '';
    
    // Clear content but preserve home section
    mainContent.innerHTML = homeHTML;
    
    // Render each section
    CONFIG.contentFolders.forEach(folder => {
        const sectionData = contentData[folder.name.toLowerCase()];
        if (sectionData) {
            const sectionElement = createSectionElement(sectionData);
            mainContent.appendChild(sectionElement);
        }
    });
}

// Create section element
function createSectionElement(sectionData) {
    const section = document.createElement('section');
    section.id = sectionData.folder.name.toLowerCase();
    section.className = 'content-section';
    
    const header = document.createElement('div');
    header.className = 'section-header';
    header.innerHTML = `
        <h2 class="section-title">${sectionData.folder.name}</h2>
        <p class="section-description">${sectionData.folder.description}</p>
    `;
    
    const pagesGrid = document.createElement('div');
    pagesGrid.className = 'pages-grid';
    
    if (sectionData.pages.length === 0) {
        pagesGrid.innerHTML = `
            <div class="empty-state">
                <h3>No pages yet</h3>
                <p>Add some markdown files to the <code>${sectionData.folder.path}</code> folder to see them here.</p>
            </div>
        `;
    } else {
        sectionData.pages.forEach(page => {
            const pageCard = createPageCard(page, sectionData.folder.name.toLowerCase());
            pagesGrid.appendChild(pageCard);
        });
    }
    
    section.appendChild(header);
    section.appendChild(pagesGrid);
    
    return section;
}

// Create page card element
function createPageCard(page, sectionName) {
    const card = document.createElement('div');
    card.className = 'page-card';
    card.innerHTML = `
        <h3 class="page-title">${page.title}</h3>
        <p class="page-excerpt">${page.excerpt}</p>
        <div class="page-meta">
            <span class="page-date">${formatDate(page.date)}</span>
        </div>
    `;
    
    card.addEventListener('click', () => {
        showPage(sectionName, page.slug);
    });
    
    return card;
}

// Show individual page
async function showPage(sectionName, slug) {
    console.log('showPage called:', { sectionName, slug, currentPage, currentSection });

    // Check if we're already on this page
    if (currentPage && currentPage.slug === slug && currentSection === sectionName) {
        console.log('Already on this page, skipping');
        return;
    }

    const sectionData = contentData[sectionName];
    if (!sectionData) {
        console.warn('Section not found:', sectionName);
        showHome();
        return;
    }

    const page = sectionData.pages.find(p => p.slug === slug);
    if (!page) {
        console.warn('Page not found:', slug, 'in section:', sectionName);
        showHome();
        return;
    }

    console.log('Loading page:', page.title);

    // If page doesn't have content loaded, fetch it
    if (!page.content) {
        showLoading();
        try {
            // Construct path from section and filename if not present
            const filePath = page.path || `content/${sectionName}/${page.filename}`;
            console.log('Fetching content from:', filePath);
            const content = await fetchMarkdownFile(filePath);
            const parsed = parseMarkdownFile(page.filename, content);
            page.content = parsed.content;
            page.originalContent = content;
            // Store the path for future use
            page.path = filePath;
        } catch (error) {
            console.error(`Failed to load page content: ${error}`);
            hideLoading();
            showHome();
            return;
        }
        hideLoading();
    }

    currentPage = page;
    currentSection = sectionName;

    // Update URL using hash routing for better compatibility
    history.pushState({}, '', `#${sectionName}/${slug}`);

    // Hide all sections
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });

    // Create and show page content
    const mainContent = document.querySelector('.main-content .content-wrapper');

    // Check if there's already an article section, reuse it
    let articleSection = document.getElementById('article-content');
    if (!articleSection) {
        articleSection = document.createElement('section');
        articleSection.id = 'article-content';
        articleSection.className = 'content-section';
        mainContent.appendChild(articleSection);
    }

    articleSection.innerHTML = createPageContent(page, sectionName);
    articleSection.classList.add('active');

    // Generate and show table of contents using original content (with all headers)
    const headers = generateTableOfContents(page.originalContent || page.content);
    showTOC(headers);

    // Add IDs to headers after content is rendered
    setTimeout(() => {
        // If we didn't find headers in markdown, extract from rendered HTML
        if (headers.length === 0) {
            const htmlHeaders = extractHeadersFromDOM();
            if (htmlHeaders.length > 0) {
                showTOC(htmlHeaders);
                headers.push(...htmlHeaders);
            }
        }

        headers.forEach(header => {
            const headerElements = document.querySelectorAll(`h${header.level}`);
            headerElements.forEach((element) => {
                if (element.textContent.trim() === header.title && !element.id) {
                    element.id = header.id;
                }
            });
        });

        // Update favorite button state
        updateFavoriteButton(sectionName, slug);

        // Load article notes
        loadNoteForArticle(sectionName, slug);
    }, 200);

    // Update navigation
    updateNavigation(sectionName);

    // Highlight code blocks
    if (typeof Prism !== 'undefined') {
        Prism.highlightAll();
    }
}

// Update favorite button to reflect current state
function updateFavoriteButton(sectionName, slug) {
    const key = `${sectionName}/${slug}`;
    const favorites = JSON.parse(localStorage.getItem('favorites') || '[]');
    const starIcon = document.querySelector('.favorite-btn .star-icon');

    if (starIcon) {
        starIcon.textContent = favorites.includes(key) ? '★' : '☆';
    }
}

// Show home page
function showHome() {
    // Check if we're already on home
    if (currentSection === 'home' && !currentPage) {
        return;
    }

    currentPage = null;
    currentSection = 'home';

    // Update URL using hash routing
    history.pushState({}, '', '#');

    // Hide all sections
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });

    // Show home section
    const homeSection = document.getElementById('home');
    if (homeSection) {
        homeSection.classList.add('active');

        // Check if home section is empty and reload content if needed
        if (!homeSection.innerHTML.trim()) {
            loadHomeContent().then(() => updateStats());
        } else {
            // Re-initialize terminal if returning to home
            initializeTerminal();
            // Update stats to populate the status display
            updateStats();
            // Reload Discord presence if the card is empty
            const discordCard = document.getElementById('discord-presence');
            if (discordCard && !discordCard.querySelector('.discord-card')) {
                loadDiscordPresence();
            }
        }
    } else {
        // Create home section and load content
        const mainContent = document.querySelector('.main-content .content-wrapper');
        const newHomeSection = document.createElement('section');
        newHomeSection.id = 'home';
        newHomeSection.className = 'content-section active';
        mainContent.insertBefore(newHomeSection, mainContent.firstChild);

        // Load home content
        loadHomeContent();

        // Re-render all content sections
        renderAllContent();
        updateStats();
    }

    // Hide table of contents and reset TOC sidebar
    hideTOC();
    resetTOCSidebar();

    // Update navigation
    updateNavigation('home');
}

// Create page content
function createPageContent(page, sectionName) {
    // Generate table of contents
    const toc = generateTableOfContents(page.content);

    // Remove the first H1 from content if it matches the page title (to avoid duplication)
    let contentToRender = page.content;
    const firstH1Match = contentToRender.match(/^#\s+(.+?)$/m);
    if (firstH1Match && firstH1Match[1].trim() === page.title.trim()) {
        contentToRender = contentToRender.replace(/^#\s+.+?$/m, '').trim();
    }

    // Process wiki-links in content
    const contentWithLinks = renderWikiLinks(contentToRender);

    // Get backlinks for this page
    const backlinks = getBacklinksForPage(sectionName, page.slug);
    let backlinksHtml = '';

    if (backlinks.length > 0) {
        backlinksHtml = `
            <div class="backlinks-section">
                <h3 class="backlinks-title">🔗 Linked References (${backlinks.length})</h3>
                <div class="backlinks-list">
                    ${backlinks.map(bl => `
                        <div class="backlink-item" onclick="showPage('${bl.sourceSection}', '${bl.sourceSlug}')">
                            <span class="backlink-title">${bl.sourceTitle}</span>
                            <span class="backlink-section">${bl.sourceSection}</span>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    // Get citations for this page
    const citations = getCitationsForPage(sectionName, page.slug);
    let citationsHtml = '';

    if (citations.length > 0) {
        const citationsByType = {};
        citations.forEach(citation => {
            const type = citation.type || 'other';
            if (!citationsByType[type]) {
                citationsByType[type] = [];
            }
            citationsByType[type].push(citation);
        });

        const typeIcons = {
            arxiv: '📄',
            pubmed: '🔬',
            nlab: '📐',
            doi: '🔗',
            web: '🌐'
        };

        const typeLabels = {
            arxiv: 'arXiv Papers',
            pubmed: 'PubMed Articles',
            nlab: 'nLab Entries',
            doi: 'DOI References',
            web: 'Web Resources'
        };

        citationsHtml = `
            <div class="citations-section">
                <h3 class="citations-title">📚 Sources & References (${citations.length})</h3>
                ${Object.entries(citationsByType).map(([type, sources]) => `
                    <div class="citation-type-group">
                        <h4 class="citation-type-title">${typeIcons[type] || '📄'} ${typeLabels[type] || type.toUpperCase()}</h4>
                        <div class="citations-list">
                            ${sources.map(source => `
                                <div class="citation-item">
                                    <a href="${source.url}" target="_blank" rel="noopener noreferrer" class="citation-link">
                                        <span class="citation-title">${source.title}</span>
                                        ${source.authors ? `<span class="citation-authors">${source.authors.join(', ')}</span>` : ''}
                                        ${source.year ? `<span class="citation-year">(${source.year})</span>` : ''}
                                    </a>
                                    ${source.notes ? `<p class="citation-notes">${source.notes}</p>` : ''}
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    return `
        <section class="page-content">
            <div class="page-header">
                <div class="page-header-top">
                    <nav class="breadcrumb">
                        <a href="#" onclick="showHome(); return false;">Home</a>
                        <span class="separator">/</span>
                        <a href="#" onclick="showSection('${sectionName}'); return false;">${sectionName.charAt(0).toUpperCase() + sectionName.slice(1)}</a>
                        <span class="separator">/</span>
                        <span class="current">${page.title}</span>
                    </nav>
                    <div class="page-actions">
                        <button class="action-btn favorite-btn" onclick="toggleFavorite('${sectionName}', '${page.slug}')" title="Favorite">
                            <span class="star-icon">☆</span>
                        </button>
                        <button class="action-btn share-btn" onclick="shareArticle('${sectionName}', '${page.slug}', '${page.title.replace(/'/g, "\\'")}', event)" title="Share">
                            <span>🔗</span>
                        </button>
                        <button class="action-btn save-btn" onclick="saveArticle('${sectionName}', '${page.slug}', '${page.title.replace(/'/g, "\\'")}', event)" title="Save">
                            <span>💾</span>
                        </button>
                    </div>
                </div>
                <h1 class="page-title">${page.title}</h1>
                <div class="page-meta">
                    <span class="page-date">${formatDate(page.date)}</span>
                </div>
            </div>
            <div class="page-body">
                <div class="markdown-content">${marked.parse(contentWithLinks)}</div>
                ${citationsHtml}
                ${backlinksHtml}
            </div>
            <div class="page-footer">
                <a href="#" onclick="showHome(); return false;" class="back-link">← Back to Home</a>
                <a href="#" onclick="showSection('${sectionName}'); return false;" class="back-link">← Back to ${sectionName.charAt(0).toUpperCase() + sectionName.slice(1)}</a>
            </div>
        </section>
    `;
}

// Update navigation state
function updateNavigation(activeSection) {
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
    });
    
    const activeLink = document.querySelector(`[data-section="${activeSection}"]`);
    if (activeLink) {
        activeLink.classList.add('active');
    }
}

// Show section
function showSection(sectionName) {
    // Check if we're already on this section
    if (currentSection === sectionName && !currentPage) {
        return;
    }

    // If we're on an article page, go to home first
    if (currentPage) {
        showHome();
        // Wait for home to render, then show the specific section
        setTimeout(() => {
            showSectionDirect(sectionName);
        }, 100);
        return;
    }

    // Show section directly
    showSectionDirect(sectionName);
}

// Show section directly without going to home first
function showSectionDirect(sectionName) {
    // Hide all sections
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });

    // Show target section
    const targetSection = document.getElementById(sectionName);
    if (targetSection) {
        targetSection.classList.add('active');
    }

    currentSection = sectionName;
    currentPage = null;

    // Update URL
    history.pushState({}, '', `#${sectionName}`);

    // Hide table of contents and reset TOC sidebar
    hideTOC();
    resetTOCSidebar();

    // Update navigation
    updateNavigation(sectionName);
}

// Update stats
function updateStats() {
    let totalPages = 0;
    let totalSections = 0;
    let totalWords = 0;

    // Count pages, sections (headers), and words from actual content
    Object.values(contentData).forEach(section => {
        if (section && section.pages) {
            totalPages += section.pages.length;

            // Calculate word count and header count for each page
            section.pages.forEach(page => {
                if (page && page.content) {
                    const wordCount = countWords(page.content);
                    const headerCount = countHeaders(page.content);
                    totalWords += wordCount;
                    totalSections += headerCount;
                }
            });
        }
    });

    const totalPagesElement = document.getElementById('totalPages');
    const totalSectionsElement = document.getElementById('totalSections');
    const totalWordsElement = document.getElementById('totalWords');

    if (totalPagesElement) {
        totalPagesElement.textContent = totalPages;
    } else {
        console.warn('totalPages element not found in DOM');
    }
    if (totalSectionsElement) {
        totalSectionsElement.textContent = totalSections;
    } else {
        console.warn('totalSections element not found in DOM');
    }
    if (totalWordsElement) {
        totalWordsElement.textContent = formatWordCount(totalWords);
    } else {
        console.warn('totalWords element not found in DOM');
    }

    console.log('Stats updated:', { totalPages, totalSections, totalWords });
}

// Count headers in markdown content
function countHeaders(content) {
    if (!content || typeof content !== 'string') {
        return 0;
    }

    // Count all markdown headers (# ## ### #### ##### ######)
    const headerMatches = content.match(/^#{1,6}\s+/gm);
    return headerMatches ? headerMatches.length : 0;
}

// Count words in markdown content
function countWords(content) {
    if (!content || typeof content !== 'string') {
        return 0;
    }

    // Remove markdown syntax and count words
    const cleanContent = content
        .replace(/#+\s*/g, '') // Remove headers
        .replace(/\*\*([^*]+)\*\*/g, '$1') // Remove bold
        .replace(/\*([^*]+)\*/g, '$1') // Remove italic
        .replace(/`([^`]+)`/g, '$1') // Remove inline code
        .replace(/```[\s\S]*?```/g, '') // Remove code blocks
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Remove links, keep text
        .replace(/!\[([^\]]*)\]\([^)]+\)/g, '') // Remove images
        .replace(/^\s*[-*+]\s+/gm, '') // Remove list markers
        .replace(/^\s*\d+\.\s+/gm, '') // Remove numbered list markers
        .replace(/^\s*>\s*/gm, '') // Remove blockquote markers
        .replace(/\n+/g, ' ') // Replace newlines with spaces
        .replace(/\s+/g, ' ') // Replace multiple spaces with single space
        .trim();

    // Split by spaces and filter out empty strings
    const words = cleanContent.split(' ').filter(word => word.length > 0);
    return words.length;
}

// Format word count for display
function formatWordCount(count) {
    if (count >= 1000) {
        return (count / 1000).toFixed(1) + 'k';
    }
    return count.toString();
}


// Generate table of contents from markdown content
function generateTableOfContents(content) {
    const headers = [];

    if (!content) {
        return headers;
    }

    const lines = content.split(/\r?\n/);

    lines.forEach((line, index) => {
        const headerMatch = line.match(/^(#{1,6})\s+(.+)$/);
        if (headerMatch) {
            const level = headerMatch[1].length;
            const title = headerMatch[2].replace(/\r$/, '').trim();
            const id = title.toLowerCase()
                .replace(/[^a-z0-9\s-]/g, '')
                .replace(/\s+/g, '-')
                .replace(/-+/g, '-')
                .replace(/^-|-$/g, '');

            headers.push({
                level,
                title,
                id,
                line: index
            });
        }
    });

    return headers;
}

// Extract headers from rendered DOM
function extractHeadersFromDOM() {
    const headers = [];
    const headerElements = document.querySelectorAll('.markdown-content h1, .markdown-content h2, .markdown-content h3, .markdown-content h4, .markdown-content h5, .markdown-content h6');

    headerElements.forEach((element, index) => {
        const level = parseInt(element.tagName.substring(1));
        const title = element.textContent.trim();
        const id = element.id || title.toLowerCase()
            .replace(/[^a-z0-9\s-]/g, '')
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '');

        // Add ID to element if it doesn't have one
        if (!element.id) {
            element.id = id;
        }

        headers.push({
            level,
            title,
            id,
            line: index
        });
    });

    return headers;
}

// Show table of contents sidebar
function showTOC(headers) {
    const sidebar = document.getElementById('toc-sidebar');
    const tocNav = document.getElementById('toc-nav');

    if (!sidebar || !tocNav) {
        return;
    }

    // Clear existing TOC
    tocNav.innerHTML = '';

    if (headers.length === 0) {
        sidebar.classList.remove('visible');
        return;
    }

    // Filter out the first H1 (main title)
    const filteredHeaders = headers.filter((header, index) => {
        return !(index === 0 && header.level === 1);
    });

    if (filteredHeaders.length === 0) {
        sidebar.classList.remove('visible');
        return;
    }

    // Build hierarchical structure
    const tocTree = buildTOCTree(filteredHeaders);

    // Render the tree (depth 0 = root level)
    renderTOCTree(tocTree, tocNav, 0);

    // Show sidebar
    sidebar.classList.add('visible');

    // Set up scroll spy after a short delay to ensure DOM is ready
    setTimeout(() => {
        setupScrollSpy(filteredHeaders);
    }, 100);
}

// Build hierarchical TOC tree structure
function buildTOCTree(headers) {
    const tree = [];
    const stack = [];

    headers.forEach(header => {
        const node = {
            ...header,
            children: []
        };

        // Find the appropriate parent
        while (stack.length > 0 && stack[stack.length - 1].level >= header.level) {
            stack.pop();
        }

        if (stack.length === 0) {
            // Top level item
            tree.push(node);
        } else {
            // Child of the last item in stack
            stack[stack.length - 1].children.push(node);
        }

        stack.push(node);
    });

    return tree;
}

// Render TOC tree recursively
function renderTOCTree(nodes, container, depth = 0) {
    nodes.forEach(node => {
        const item = document.createElement('div');
        item.className = 'toc-item';
        item.dataset.headerId = node.id; // Store header ID for easy lookup

        const link = document.createElement('div');
        link.className = `toc-link h${node.level}`;
        link.dataset.headerId = node.id; // Store ID on link for scroll spy

        // Add toggle arrow if node has children
        if (node.children.length > 0) {
            const toggle = document.createElement('span');
            toggle.className = 'toc-toggle';
            toggle.innerHTML = '▼';

            // Auto-collapse second layer (depth 0 means root items, their children are depth 1)
            if (depth === 0) {
                toggle.classList.add('collapsed');
            }

            toggle.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleTOCChildren(item, true); // true = manual toggle
            };
            link.appendChild(toggle);
        } else {
            // Add spacing for alignment
            const spacer = document.createElement('span');
            spacer.style.width = '16px';
            spacer.style.flexShrink = '0';
            link.appendChild(spacer);
        }

        const titleSpan = document.createElement('span');
        titleSpan.textContent = node.title;
        titleSpan.style.cursor = 'pointer';
        titleSpan.onclick = (e) => {
            e.preventDefault();
            scrollToHeader(node.id);
        };
        link.appendChild(titleSpan);

        item.appendChild(link);

        // Render children if they exist
        if (node.children.length > 0) {
            const childContainer = document.createElement('div');
            childContainer.className = 'toc-children';

            // Auto-collapse second layer children
            if (depth === 0) {
                childContainer.classList.add('collapsed');
            }

            renderTOCTree(node.children, childContainer, depth + 1);
            item.appendChild(childContainer);
        }

        container.appendChild(item);
    });
}

// Toggle TOC children visibility
function toggleTOCChildren(item, isManual = false) {
    const childContainer = item.querySelector('.toc-children');
    const toggle = item.querySelector('.toc-toggle');

    if (childContainer && toggle) {
        childContainer.classList.toggle('collapsed');
        toggle.classList.toggle('collapsed');

        // Mark as manually toggled if user clicked it
        if (isManual) {
            item.dataset.manualToggle = 'true';
        }
    }
}

// Hide table of contents sidebar
function hideTOC() {
    const sidebar = document.getElementById('toc-sidebar');
    if (sidebar) {
        sidebar.classList.remove('visible');
    }
}

// Reset TOC sidebar to default structure
function resetTOCSidebar() {
    const sidebar = document.getElementById('toc-sidebar');
    if (sidebar) {
        sidebar.innerHTML = `
            <div class="toc-content">
                <h3 class="toc-title">Table of Contents</h3>
                <nav id="toc-nav" class="toc-nav">
                    <!-- TOC links will be populated by JavaScript -->
                </nav>
            </div>

            <!-- Article-specific notes (appears below TOC) -->
            <div id="article-notes" class="article-notes">
                <div class="notes-header">
                    <h3 class="notes-title">Article Notes</h3>
                </div>
                <div id="article-notes-content" class="notes-content">
                    <textarea id="article-notes-editor" class="notes-editor" placeholder="Notes for this article..."></textarea>
                    <div class="notes-footer">
                        <span id="article-note-status" class="note-status"></span>
                    </div>
                    <div id="article-notes-history" class="notes-history"></div>
                </div>
            </div>
        `;

        // Re-initialize article notes event handlers with auto-save and history tracking
        const articleNotesEditor = document.getElementById('article-notes-editor');

        if (articleNotesEditor) {
            // Auto-save on input with debouncing
            let saveTimeout;
            articleNotesEditor.addEventListener('input', () => {
                clearTimeout(saveTimeout);
                saveTimeout = setTimeout(() => {
                    saveNoteForCurrentArticleWithHistory();
                }, 1000); // Auto-save after 1 second of inactivity
            });

            // Also save on blur (when user leaves the textarea)
            articleNotesEditor.addEventListener('blur', () => {
                clearTimeout(saveTimeout);
                saveNoteForCurrentArticleWithHistory();
            });
        }
    }
}

// Scroll to a specific header
function scrollToHeader(headerId) {
    const element = document.getElementById(headerId);
    if (element) {
        element.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });
    }
}

// Set up scroll spy to highlight current section
function setupScrollSpy(headers) {
    let previouslyExpandedItems = new Set();

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                // Remove active class from all TOC links
                document.querySelectorAll('.toc-link').forEach(link => {
                    link.classList.remove('active');
                });

                // Add active class to current section
                const activeLink = document.querySelector(`.toc-link[data-header-id="${entry.target.id}"]`);
                if (activeLink) {
                    activeLink.classList.add('active');

                    // Collect all parent items that need to be expanded
                    const parentsToExpand = [];
                    let parentItem = activeLink.closest('.toc-item').parentElement;
                    while (parentItem && parentItem.classList.contains('toc-children')) {
                        const parentTocItem = parentItem.closest('.toc-item');
                        if (parentTocItem) {
                            parentsToExpand.push(parentTocItem);
                        }
                        parentItem = parentItem.parentElement.closest('.toc-item')?.parentElement;
                    }

                    // Collapse previously auto-expanded items that aren't in the current path
                    previouslyExpandedItems.forEach(item => {
                        // Don't collapse if manually toggled or if it's in the current path
                        if (item.dataset.manualToggle !== 'true' && !parentsToExpand.includes(item)) {
                            const toggle = item.querySelector(':scope > .toc-link > .toc-toggle');
                            const children = item.querySelector(':scope > .toc-children');
                            if (toggle && children && !children.classList.contains('collapsed')) {
                                toggle.classList.add('collapsed');
                                children.classList.add('collapsed');
                            }
                        }
                    });

                    // Expand parents in current path and track them
                    const newExpandedItems = new Set();
                    parentsToExpand.forEach(parentTocItem => {
                        const toggle = parentTocItem.querySelector(':scope > .toc-link > .toc-toggle');
                        const children = parentTocItem.querySelector(':scope > .toc-children');
                        if (toggle && children && children.classList.contains('collapsed')) {
                            // Only expand if not manually collapsed
                            if (parentTocItem.dataset.manualToggle !== 'true') {
                                toggle.classList.remove('collapsed');
                                children.classList.remove('collapsed');
                                newExpandedItems.add(parentTocItem);
                            }
                        } else if (toggle && children && !children.classList.contains('collapsed')) {
                            // Already expanded, track it
                            if (parentTocItem.dataset.manualToggle !== 'true') {
                                newExpandedItems.add(parentTocItem);
                            }
                        }
                    });

                    previouslyExpandedItems = newExpandedItems;
                }
            }
        });
    }, {
        rootMargin: '-20% 0px -70% 0px'
    });

    // Observe all headers
    headers.forEach(header => {
        const element = document.getElementById(header.id);
        if (element) {
            observer.observe(element);
        }
    });
}

// Utility functions
function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}

function showLoading() {
    // Loading indicator placeholder
}

function hideLoading() {
    // Loading is handled by renderAllContent
}

function showError(message) {
    const mainContent = document.querySelector('.main-content .content-wrapper');
    if (mainContent) {
        mainContent.innerHTML = `
            <div class="empty-state">
                <h3>Error</h3>
                <p>${message}</p>
            </div>
        `;
    }
}

// Export for potential use in other scripts
window.PortfolioApp = {
    showSection,
    showPage,
    showHome,
    contentData
};

// Make functions available globally for inline onclick handlers
window.addPageToSection = addPageToSection;
window.closeUploadModal = closeUploadModal;
window.showSection = showSection;
window.showHome = showHome;

// Article action functions
window.toggleFavorite = toggleFavorite;
window.shareArticle = shareArticle;
window.saveArticle = saveArticle;
window.openNotebook = openNotebook;

// Toggle favorite status for an article
function toggleFavorite(sectionName, slug) {
    const key = `${sectionName}/${slug}`;
    let favorites = JSON.parse(localStorage.getItem('favorites') || '[]');

    const starIcon = document.querySelector('.favorite-btn .star-icon');

    if (favorites.includes(key)) {
        // Remove from favorites
        favorites = favorites.filter(f => f !== key);
        if (starIcon) starIcon.textContent = '☆';
        showNotification('Removed from favorites');
    } else {
        // Add to favorites
        favorites.push(key);
        if (starIcon) starIcon.textContent = '★';
        showNotification('Added to favorites');
    }

    localStorage.setItem('favorites', JSON.stringify(favorites));
}

// Share article
function shareArticle(sectionName, slug, title, event) {
    event.preventDefault();
    const url = `${window.location.origin}${window.location.pathname}#${sectionName}/${slug}`;

    if (navigator.share) {
        navigator.share({
            title: title,
            url: url
        }).catch(() => {
            // Fallback if share fails
            copyToClipboard(url);
        });
    } else {
        // Fallback for browsers without Web Share API
        copyToClipboard(url);
    }
}

// Save article to local storage
function saveArticle(sectionName, slug, title, event) {
    event.preventDefault();

    const sectionData = contentData[sectionName];
    if (!sectionData) return;

    const page = sectionData.pages.find(p => p.slug === slug);
    if (!page) return;

    let savedArticles = JSON.parse(localStorage.getItem('savedArticles') || '[]');

    const articleData = {
        key: `${sectionName}/${slug}`,
        section: sectionName,
        slug: slug,
        title: page.title,
        content: page.content,
        date: page.date,
        savedAt: new Date().toISOString()
    };

    // Check if already saved
    const existingIndex = savedArticles.findIndex(a => a.key === articleData.key);
    if (existingIndex >= 0) {
        savedArticles[existingIndex] = articleData;
        showNotification('Article updated in saved collection');
    } else {
        savedArticles.push(articleData);
        showNotification('Article saved for offline reading');
    }

    localStorage.setItem('savedArticles', JSON.stringify(savedArticles));
}

// Copy text to clipboard
function copyToClipboard(text) {
    if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => {
            showNotification('Link copied to clipboard');
        }).catch(() => {
            fallbackCopyToClipboard(text);
        });
    } else {
        fallbackCopyToClipboard(text);
    }
}

// Fallback clipboard copy
function fallbackCopyToClipboard(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
        document.execCommand('copy');
        showNotification('Link copied to clipboard');
    } catch (err) {
        showNotification('Failed to copy link');
    }
    document.body.removeChild(textarea);
}

// Track terminal event handlers to prevent duplicates
let terminalClickHandler = null;
let terminalKeyHandler = null;

// Initialize terminal command system
function initializeTerminal() {
    const terminalInput = document.getElementById('terminal-input');
    const terminalHistory = document.getElementById('terminal-history');

    if (!terminalInput || !terminalHistory) {
        return;
    }

    // Remove old keydown handler if it exists
    if (terminalKeyHandler) {
        terminalInput.removeEventListener('keydown', terminalKeyHandler);
    }

    // Create new keydown handler
    terminalKeyHandler = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const command = terminalInput.value.trim();
            if (command) {
                const history = document.getElementById('terminal-history');
                executeTerminalCommand(command.toLowerCase(), history);
                terminalInput.value = '';
            }
        }
    };

    // Add keydown handler for Enter key
    terminalInput.addEventListener('keydown', terminalKeyHandler);

    // Add click handler to focus terminal (only once)
    if (!terminalClickHandler) {
        terminalClickHandler = (e) => {
            if (e.target.closest('.terminal-window')) {
                const input = document.getElementById('terminal-input');
                if (input) input.focus();
            }
        };
        document.addEventListener('click', terminalClickHandler);
    }

    // Focus the input
    terminalInput.focus();
}

function executeTerminalCommand(cmd, terminalHistory) {
    // Add command to history
    const cmdLine = document.createElement('div');
    cmdLine.className = 'terminal-line';
    cmdLine.style.marginTop = '1rem';
    cmdLine.innerHTML = `<span class="terminal-prompt">$</span> <span>${cmd}</span>`;
    terminalHistory.appendChild(cmdLine);

    // Process command
    const output = document.createElement('div');
    output.className = 'terminal-output';

    switch(cmd) {
        case 'p':
        case 'projects':
            output.innerHTML = '<span style="color: #ff79c6;">→ navigating to projects...</span>';
            setTimeout(() => window.showSection('projects'), 500);
            break;

        case 't':
        case 'thoughts':
            output.innerHTML = '<span style="color: #8be9fd;">→ navigating to thoughts...</span>';
            setTimeout(() => window.showSection('thoughts'), 500);
            break;

        case 'l':
        case 'learning':
            output.innerHTML = '<span style="color: #f1fa8c;">→ navigating to learning...</span>';
            setTimeout(() => window.showSection('learning'), 500);
            break;

        case 'r':
        case 'resources':
            output.innerHTML = '<span style="color: #bd93f9;">→ navigating to resources...</span>';
            setTimeout(() => window.showSection('resources'), 500);
            break;

        case 'help':
            output.innerHTML = `
                <span style="color: #50fa7b;">Navigation:</span><br>
                <span style="color: #ff79c6;">p, projects</span> - View projects<br>
                <span style="color: #8be9fd;">t, thoughts</span> - View thoughts<br>
                <span style="color: #f1fa8c;">l, learning</span> - View learning notes<br>
                <span style="color: #bd93f9;">r, resources</span> - View resources<br><br>
                <span style="color: #50fa7b;">System:</span><br>
                <span style="color: #f8f8f2;">clear</span> - Clear terminal<br>
                <span style="color: #f8f8f2;">status</span> - Show stats<br>
                <span style="color: #f8f8f2;">whoami</span> - Show identity<br>
                <span style="color: #f8f8f2;">about</span> - About Lu Sichu<br>
                <span style="color: #f8f8f2;">date</span> - Current date<br>
                <span style="color: #f8f8f2;">uptime</span> - Page uptime<br>
                <span style="color: #f8f8f2;">pwd</span> - Current directory<br>
                <span style="color: #f8f8f2;">neofetch</span> - System info<br>
                <span style="color: #f8f8f2;">theme</span> - Show current theme<br>
                <span style="color: #f8f8f2;">theme [name]</span> - Change theme<br><br>
                <span style="color: #50fa7b;">Fun:</span><br>
                <span style="color: #f8f8f2;">cat</span> - Meow<br>
                <span style="color: #f8f8f2;">coffee</span> - Brew coffee<br>
                <span style="color: #f8f8f2;">matrix</span> - Red or blue pill?<br>
                <span style="color: #f8f8f2;">fortune</span> - Random quote<br>
                <span style="color: #f8f8f2;">echo [text]</span> - Echo text<br>
                <span style="color: #f8f8f2;">rave</span> - Party mode!<br>
                <span style="color: #f8f8f2;">alice</span> - Enter wonderland
            `;
            break;

        case 'clear':
            terminalHistory.innerHTML = '';
            return;

        case 'status':
            const pagesEl = document.getElementById('totalPages');
            const sectionsEl = document.getElementById('totalSections');
            const wordsEl = document.getElementById('totalWords');
            const pages = pagesEl ? pagesEl.textContent : '0';
            const sections = sectionsEl ? sectionsEl.textContent : '0';
            const words = wordsEl ? wordsEl.textContent : '0';
            output.innerHTML = `Documents: <span class="status-val">${pages}</span> Concepts: <span class="status-val">${sections}</span> Words: <span class="status-val">${words}</span> GPU: <span class="status-val" style="color: #ff5555;">poor</span>`;
            break;

        case 'whoami':
            output.innerHTML = '<span class="bright">Lu Sichu</span>';
            break;

        case 'ls':
            output.innerHTML = `
                <span class="cmd-shortcut p">[p]</span> projects/
                <span class="cmd-shortcut t">[t]</span> thoughts/
                <span class="cmd-shortcut l">[l]</span> learning/
                <span class="cmd-shortcut r">[r]</span> resources/
            `;
            break;

        case 'cat':
            output.innerHTML = '🐱 <span style="color: #ff79c6;">meow</span>';
            break;

        case 'coffee':
            output.innerHTML = '☕ <span style="color: #8b4513;">Brewing coffee... done! Here you go: ☕</span>';
            break;

        case 'matrix':
            output.innerHTML = '<span style="color: #ff0000;">🔴</span> or <span style="color: #0000ff;">🔵</span>? The choice is yours...';
            break;

        case 'vim':
        case 'emacs':
            output.innerHTML = '<span style="color: #ff5555;">Error: Editor wars detected. Please choose peace.</span>';
            break;

        case 'sudo':
            output.innerHTML = '<span style="color: #ff5555;">Nice try, but you\'re not root here.</span>';
            break;

        case 'rm -rf /':
            output.innerHTML = '<span style="color: #ff5555;">🚫 I\'m not going to do that, Dave.</span>';
            break;

        case 'hello':
        case 'hi':
            output.innerHTML = '<span style="color: #8be9fd;">Hello! Welcome to my digital garden 🌱</span>';
            break;

        case 'about':
            output.innerHTML = `<span style="color: #f8f8f2;">Lu Sichu - Category theorist, HoTT enthusiast, bridging mathematics and biology.</span><br>
                <span style="color: #bd93f9;">Interests:</span> Higher categories, ∞-groupoids, topos theory, complex systems<br>
                <span style="color: #8be9fd;">Currently:</span> Exploring the computational nature of biological systems`;
            break;

        case 'date':
            output.innerHTML = `<span style="color: #f1fa8c;">${new Date().toString()}</span>`;
            break;

        case 'uptime':
            const uptimeMs = Date.now() - (window.pageLoadTime || Date.now());
            const uptimeSecs = Math.floor(uptimeMs / 1000);
            const uptimeMins = Math.floor(uptimeSecs / 60);
            const uptimeHours = Math.floor(uptimeMins / 60);
            output.innerHTML = `<span style="color: #50fa7b;">Uptime: ${uptimeHours}h ${uptimeMins % 60}m ${uptimeSecs % 60}s</span>`;
            break;

        case 'pwd':
            output.innerHTML = '<span style="color: #8be9fd;">/home/lu_sichu/digital_garden</span>';
            break;

        case 'echo':
            output.innerHTML = '<span style="color: #f8f8f2;">echo: missing operand</span>';
            break;

        case 'neofetch':
        case 'fetch':
            output.innerHTML = `<pre style="color: #bd93f9;">
    ╭─────────╮    <span style="color: #f8f8f2;">lu@sichu</span>
    │  ∞  ∞  │    <span style="color: #f8f8f2;">--------</span>
    │    >    │    <span style="color: #ff79c6;">OS:</span> Web Browser
    │   ___   │    <span style="color: #ff79c6;">Shell:</span> JavaScript
    ╰─────────╯    <span style="color: #ff79c6;">Theme:</span> Dracula
                   <span style="color: #ff79c6;">Editor:</span> Obsidian
                   <span style="color: #ff79c6;">Uptime:</span> ∞
</pre>`;
            break;

        case 'python':
        case 'python3':
            output.innerHTML = '<span style="color: #f1fa8c;">Python 3.14.159 (main, Jan 1 2024, 00:00:00)<br>Type "exit()" to exit<br>>>> </span><span style="color: #ff5555;">Error: This is just a simulation!</span>';
            break;

        case 'make':
            output.innerHTML = '<span style="color: #50fa7b;">make: *** No targets specified and no makefile found.  Stop.</span>';
            break;

        case 'fortune':
            const fortunes = [
                '"A monad is just a monoid in the category of endofunctors, what\'s the problem?"',
                '"Mathematics is the music of reason." — James Joseph Sylvester',
                '"The essence of mathematics lies in its freedom." — Georg Cantor',
                '"Pure mathematics is, in its way, the poetry of logical ideas." — Einstein'
            ];
            const randomFortune = fortunes[Math.floor(Math.random() * fortunes.length)];
            output.innerHTML = `<span style="color: #bd93f9; font-style: italic;">${randomFortune}</span>`;
            break;

        case 'hack':
        case 'hacker':
            output.innerHTML = '<span style="color: #50fa7b;">Accessing mainframe...</span><br><span style="color: #ff5555;">ACCESS DENIED</span><br><span style="color: #f8f8f2;">Nice try though 😎</span>';
            break;

        case 'rave':
            output.innerHTML = '<span style="color: #ff79c6;">🎉 PARTY MODE ACTIVATED! 🎉</span><br><span style="color: #8be9fd;">Press ESC to exit</span>';
            setTimeout(() => activateRaveMode(), 100);
            break;

        case 'alice':
            applyTheme('alice');
            output.innerHTML = '<span style="color: #ffb3d9;">✨ Welcome to Wonderland ✨</span>';
            break;

        case 'theme':
            const currentTheme = getCurrentTheme();
            const availableThemes = getAvailableThemes();
            output.innerHTML = `<span style="color: var(--accent-tertiary);">Current theme: ${currentTheme}</span><br>
                <span style="color: var(--text-secondary);">Available themes: ${availableThemes.join(', ')}</span><br>
                <span style="color: var(--text-secondary);">Usage: theme [name]</span>`;
            break;

        default:
            // Check for theme commands
            if (cmd.startsWith('theme ')) {
                const themeName = cmd.substring(6).trim();
                const availableThemes = getAvailableThemes();
                if (availableThemes.includes(themeName)) {
                    const displayName = applyTheme(themeName);
                    output.innerHTML = `<span style="color: var(--accent-success);">✓ Switched to ${displayName} theme</span>`;
                } else {
                    output.innerHTML = `<span style="color: var(--accent-error);">Unknown theme: ${themeName}</span><br>
                        <span style="color: var(--text-secondary);">Available: ${availableThemes.join(', ')}</span>`;
                }
            } else
            // Check for echo with arguments
            if (cmd.startsWith('echo ')) {
                const text = cmd.substring(5);
                output.innerHTML = `<span style="color: #f8f8f2;">${text}</span>`;
            } else {
                output.innerHTML = `<span style="color: #ff5555;">Command not found: ${cmd}</span><br><span style="color: #888;">Type 'help' for available commands</span>`;
            }
    }

    terminalHistory.appendChild(output);

    // Scroll to bottom
    const terminal = document.querySelector('.terminal-content');
    if (terminal) {
        terminal.scrollTop = terminal.scrollHeight;
    }
}

// Rave mode functionality
let raveInterval = null;
let raveActive = false;

function activateRaveMode() {
    if (raveActive) return;
    raveActive = true;

    // Start 3D party mode with rainbow stars and glitter
    if (window.startPartyMode) {
        window.startPartyMode();
    }

    // ESC key to exit
    const escHandler = (e) => {
        if (e.key === 'Escape') {
            deactivateRaveMode();
            document.removeEventListener('keydown', escHandler);
        }
    };
    document.addEventListener('keydown', escHandler);
}

function deactivateRaveMode() {
    if (!raveActive) return;
    raveActive = false;

    // Stop 3D party mode
    if (window.stopPartyMode) {
        window.stopPartyMode();
    }
}

// Alice mode functionality
let aliceActive = false;
let originalStyles = null;

function toggleAliceMode() {
    if (!aliceActive) {
        activateAliceMode();
    } else {
        deactivateAliceMode();
    }
}

function activateAliceMode() {
    if (aliceActive) return;
    aliceActive = true;

    // Save original styles
    const root = document.documentElement;
    originalStyles = {
        '--bg-primary': getComputedStyle(root).getPropertyValue('--bg-primary'),
        '--bg-secondary': getComputedStyle(root).getPropertyValue('--bg-secondary'),
        '--text-primary': getComputedStyle(root).getPropertyValue('--text-primary'),
    };

    // Create style override
    const aliceStyle = document.createElement('style');
    aliceStyle.id = 'alice-mode-styles';
    aliceStyle.textContent = `
        body {
            background: linear-gradient(135deg, #ffd4e5 0%, #ffc9e0 50%, #ffb3d9 100%) !important;
            transition: all 0.5s ease;
        }

        .container {
            background: rgba(255, 240, 250, 0.95) !important;
        }

        .header {
            background: linear-gradient(135deg, #ffb3d9 0%, #ffc9e0 100%) !important;
        }

        .navigation {
            background: #ffd4e5 !important;
        }

        .nav-link {
            color: #d946aa !important;
        }

        .nav-link:hover,
        .nav-link.active {
            color: #ff79c6 !important;
        }

        .toc-sidebar {
            background: #ffe8f5 !important;
            border-color: #ffc9e0 !important;
        }

        .page-card {
            background: #fff0f9 !important;
            border-color: #ffc9e0 !important;
        }

        .page-card:hover {
            box-shadow: 0 8px 25px rgba(255, 121, 198, 0.3) !important;
        }

        .markdown-content h1 {
            color: #d946aa !important;
        }

        .markdown-content h2 {
            color: #ff79c6 !important;
        }

        .markdown-content h3 {
            color: #ffb3d9 !important;
        }

        .markdown-content {
            color: #5a2342 !important;
        }

        .terminal-window {
            background: #fff0f9 !important;
            border-color: #ffc9e0 !important;
        }

        .terminal-header {
            background: #ffc9e0 !important;
        }

        .terminal-content {
            background: #fff5fc !important;
            color: #5a2342 !important;
        }

        .footer {
            background: #ffd4e5 !important;
            color: #5a2342 !important;
        }

        .section-header {
            border-bottom-color: #ffc9e0 !important;
        }

        .section-title,
        .page-title {
            color: #d946aa !important;
        }

        code {
            background: #ffe8f5 !important;
            color: #d946aa !important;
        }

        pre {
            background: #fff0f9 !important;
            border-color: #ffc9e0 !important;
        }

        blockquote {
            background: linear-gradient(135deg, #ffe8f5 0%, #ffd4e5 100%) !important;
            border-left-color: #ff79c6 !important;
        }
    `;
    document.head.appendChild(aliceStyle);
}

function deactivateAliceMode() {
    if (!aliceActive) return;
    aliceActive = false;

    const aliceStyle = document.getElementById('alice-mode-styles');
    if (aliceStyle) {
        aliceStyle.remove();
    }
}

// Discord Rich Presence Integration
async function loadDiscordPresence() {
    try {
        // First, load the settings file to get the user ID
        const settingsResponse = await fetch('config/settings.txt');
        if (!settingsResponse.ok) {
            return;
        }

        const settingsText = await settingsResponse.text();
        const userIdMatch = settingsText.match(/DISCORD_USER_ID=(\d+)/);

        if (!userIdMatch) {
            return;
        }

        const userId = userIdMatch[1];

        // Fetch Discord presence from Lanyard API
        const response = await fetch(`https://api.lanyard.rest/v1/users/${userId}`);
        const data = await response.json();

        if (data.success) {
            displayDiscordPresence(data.data);
        }
    } catch (error) {
        // Silently fail for Discord presence
    }
}

// Display Discord presence in the header
function displayDiscordPresence(data) {
    const presenceCard = document.getElementById('discord-presence');

    const { discord_user, discord_status, spotify, activities } = data;

    // Find the main activity (not Spotify)
    const mainActivity = activities?.find(a => a.name !== 'Spotify');

    // Update ticker with Discord activity
    updateActivityTicker(discord_status, spotify, mainActivity);

    if (!presenceCard) return;

    // Only add initial-load class if this is the first time
    const isInitialLoad = !presenceCard.querySelector('.discord-card');
    const cardClass = isInitialLoad ? 'discord-card initial-load' : 'discord-card';

    // Build banner background style - only use image, not color
    let bannerStyle = '';
    if (discord_user.banner) {
        const bannerUrl = `https://cdn.discordapp.com/banners/${discord_user.id}/${discord_user.banner}.png?size=512`;
        bannerStyle = `style="background-image: linear-gradient(rgba(0,0,0,0.3), rgba(0,0,0,0.3)), url('${bannerUrl}'); background-size: cover; background-position: center;"`;
    }

    let presenceHTML = `
        <div class="${cardClass}" ${bannerStyle}>
            <div class="discord-layout">
                <div class="discord-avatar-column">
                    <img src="https://cdn.discordapp.com/avatars/${discord_user.id}/${discord_user.avatar}.png?size=128"
                         alt="${discord_user.username}"
                         class="discord-avatar">
                </div>
                <div class="discord-content-column">
                    <div class="discord-info">
                        <div class="discord-username-pill">${discord_user.username}</div>
                    </div>
    `;

    // Add current activity if present
    if (mainActivity) {
        presenceHTML += `
            <div class="discord-activity">
                <div class="activity-name">${mainActivity.name}</div>
                ${mainActivity.details ? `<div class="activity-details">${mainActivity.details}</div>` : ''}
                ${mainActivity.state ? `<div class="activity-state">${mainActivity.state}</div>` : ''}
            </div>
        `;
    }

    // Add Spotify info if listening
    if (spotify) {
        presenceHTML += `
            <div class="discord-spotify">
                <div class="spotify-header">
                    <span class="spotify-icon">🎵</span>
                    Listening to Spotify
                </div>
                <div class="spotify-song">${spotify.song}</div>
                <div class="spotify-artist">by ${spotify.artist}</div>
            </div>
        `;
    }

    // Add KV data if present
    if (data.kv && data.kv.location) {
        presenceHTML += `
            <div class="discord-location">
                <span class="location-icon">📍</span>
                ${data.kv.location}
            </div>
        `;
    }

    // Add status pill and social icons at the bottom of content column
    // Use first letter of status for the circular indicator
    const statusInitial = discord_status.charAt(0).toUpperCase();
    presenceHTML += `
                    <div class="discord-footer">
                        <div class="discord-status-pill ${discord_status}" title="${discord_status}">${statusInitial}</div>
                        <div class="social-links-icons">
                            <a href="https://x.com/lu_sichu" target="_blank" class="social-icon-btn twitter" title="@lu_sichu">
                                <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
                                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                                </svg>
                            </a>
                            <a href="https://discord.com" target="_blank" class="social-icon-btn discord" title="Discord">
                                <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
                                    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515a.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0a12.64 12.64 0 0 0-.617-1.25a.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057a19.9 19.9 0 0 0 5.993 3.03a.078.078 0 0 0 .084-.028a14.09 14.09 0 0 0 1.226-1.994a.076.076 0 0 0-.041-.106a13.107 13.107 0 0 1-1.872-.892a.077.077 0 0 1-.008-.128a10.2 10.2 0 0 0 .372-.292a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127a12.299 12.299 0 0 1-1.873.892a.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028a19.839 19.839 0 0 0 6.002-3.03a.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419c0-1.333.956-2.419 2.157-2.419c1.21 0 2.176 1.096 2.157 2.42c0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419c0-1.333.955-2.419 2.157-2.419c1.21 0 2.176 1.096 2.157 2.42c0 1.333-.946 2.418-2.157 2.418z"/>
                                </svg>
                            </a>
                            <a href="https://github.com" target="_blank" class="social-icon-btn github" title="GitHub">
                                <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
                                    <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
                                </svg>
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
    presenceCard.innerHTML = presenceHTML;

    // Update ticker with Discord data
    updateTickerWithDiscord(data);

    // Refresh presence every 30 seconds
    setTimeout(() => loadDiscordPresence(), 30000);
}

// Load settings from config/settings.txt
async function loadSiteSettings() {
    try {
        const response = await fetch('config/settings.txt');
        if (!response.ok) return;

        const text = await response.text();
        const lines = text.split('\n');

        lines.forEach(line => {
            line = line.trim();
            if (line && !line.startsWith('#')) {
                const [key, value] = line.split('=').map(s => s.trim());
                if (key && value) {
                    // Convert true/false strings to booleans
                    if (value.toLowerCase() === 'true') {
                        siteSettings[key] = true;
                    } else if (value.toLowerCase() === 'false') {
                        siteSettings[key] = false;
                    } else {
                        siteSettings[key] = value;
                    }
                }
            }
        });

        // Expose to window for access from other scripts
        window.siteSettings = siteSettings;

        // Update site title if set
        if (siteSettings.SITE_TITLE) {
            const siteTitleElement = document.querySelector('.site-title');
            if (siteTitleElement) {
                siteTitleElement.textContent = siteSettings.SITE_TITLE;
            }
        }
    } catch (e) {
        // Settings file not available, use defaults
    }
}

// Update activity ticker with Discord data
async function updateActivityTicker(status, spotify, activity) {
    const tickerContent = document.getElementById('ticker-content');
    if (!tickerContent) return;

    let items = [];

    // Load MOTD
    try {
        const response = await fetch('motd.txt');
        if (response.ok) {
            const motd = await response.text();
            items.push(`📌 ${motd.trim()}`);
        }
    } catch (e) {
        // MOTD not available
    }

    // Status indicator
    const statusColors = {
        online: '#50fa7b',
        idle: '#f1fa8c',
        dnd: '#ff5555',
        offline: '#6272a4'
    };
    const statusColor = statusColors[status] || statusColors.offline;
    items.push(`<span style="color: ${statusColor};">● ${status.toUpperCase()}</span>`);

    // Spotify
    if (spotify) {
        items.push(`🎵 ${spotify.song} — ${spotify.artist}`);
    }

    // Other activity
    if (activity) {
        let activityText = `🎮 ${activity.name}`;
        if (activity.details) {
            activityText += ` — ${activity.details}`;
        }
        if (activity.state) {
            activityText += ` (${activity.state})`;
        }
        items.push(activityText);
    }

    // Build ticker HTML with duplicated content for seamless loop
    const tickerHTML = items.map(item => `<span class="ticker-item">${item}</span>`).join('');
    tickerContent.innerHTML = tickerHTML + tickerHTML; // Duplicate for seamless scroll
}

// ==================== NOTES SYSTEM ====================

// Initialize notes system
function initializeNotesSystem() {
    // Article notes with auto-save and history tracking
    const articleNotesEditor = document.getElementById('article-notes-editor');

    if (articleNotesEditor) {
        // Auto-save on input with debouncing
        let saveTimeout;
        articleNotesEditor.addEventListener('input', () => {
            clearTimeout(saveTimeout);
            saveTimeout = setTimeout(() => {
                saveNoteForCurrentArticleWithHistory();
            }, 1000); // Auto-save after 1 second of inactivity
        });

        // Also save on blur (when user leaves the textarea)
        articleNotesEditor.addEventListener('blur', () => {
            clearTimeout(saveTimeout);
            saveNoteForCurrentArticleWithHistory();
        });
    }
}

// Open notebook page
function openNotebook(event) {
    if (event) event.preventDefault();
    showNotebook();
}

// Show notebook page
function showNotebook() {
    currentPage = null;
    currentSection = 'notebook';

    history.pushState({}, '', '#notebook');

    // Hide all sections
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });

    const notes = JSON.parse(localStorage.getItem('articleNotes') || '{}');
    const allArticles = getAllArticles();
    const noteKeys = Object.keys(notes);
    const notesCount = noteKeys.length;
    const totalArticles = allArticles.length;
    const percentage = totalArticles > 0 ? Math.round((notesCount / totalArticles) * 100) : 0;

    // Build notebook sidebar content
    let sidebarHtml = `
        <div class="toc-content">
            <h3 class="toc-title">📓 My Notes</h3>
            <div class="notebook-stats-mini">
                <div>${notesCount} notes</div>
                <div>${percentage}% annotated</div>
            </div>
            <nav class="toc-nav">
                <div class="toc-item">
                    <div class="toc-link active" data-note-key="general" onclick="loadNotebookNote('general')">
                        <span style="width: 16px; flex-shrink: 0;"></span>
                        <span>📝 General Notes</span>
                    </div>
                </div>
    `;

    if (notesCount > 0) {
        noteKeys.forEach(key => {
            const [section, slug] = key.split('/');
            const article = allArticles.find(a => a.section === section && a.slug === slug);
            const title = article ? article.title : key;

            sidebarHtml += `
                <div class="toc-item">
                    <div class="toc-link" data-note-key="${key}" onclick="loadNotebookNote('${key}')">
                        <span style="width: 16px; flex-shrink: 0;"></span>
                        <span>${title}</span>
                    </div>
                </div>
            `;
        });
    }

    sidebarHtml += `
            </nav>
        </div>
    `;

    // Show TOC sidebar with notes list
    const tocSidebar = document.getElementById('toc-sidebar');
    if (tocSidebar) {
        tocSidebar.innerHTML = sidebarHtml;
        tocSidebar.classList.add('visible');
    }

    // Create main notebook content
    const mainContent = document.querySelector('.main-content .content-wrapper');
    const generalNotes = localStorage.getItem('generalNotes') || '';

    // Check if there's already a notebook section, reuse it
    let notebookSection = document.getElementById('notebook-content');
    if (!notebookSection) {
        notebookSection = document.createElement('section');
        notebookSection.id = 'notebook-content';
        notebookSection.className = 'content-section';
        mainContent.appendChild(notebookSection);
    }

    let html = `
        <div class="page-content">
            <div class="page-header">
                <h1 class="page-title">📓 My Notebook</h1>
                <div class="notebook-stats">
                    <div class="stat-badge">
                        <span class="stat-number">${notesCount}</span>
                        <span class="stat-label">Article Notes</span>
                    </div>
                    <div class="stat-badge">
                        <span class="stat-number">${percentage}%</span>
                        <span class="stat-label">Articles Annotated</span>
                    </div>
                </div>
            </div>
            <div class="page-body">
                <div id="notebook-editor-container" class="notebook-editor-container">
                    <div class="notebook-note-header">
                        <h2 id="notebook-note-title">📝 General Notes</h2>
                        <button id="delete-current-note" class="delete-note-btn" style="display: none;" onclick="deleteCurrentNotebookNote()">🗑️ Delete Note</button>
                    </div>
                    <textarea id="notebook-editor" class="notebook-editor" placeholder="Write your notes here...">${generalNotes}</textarea>
                    <div class="notebook-editor-footer">
                        <button id="save-notebook-note" class="save-note-btn">Save Note</button>
                        <span id="notebook-status" class="note-status"></span>
                    </div>
                </div>
            </div>
        </div>
    `;

    notebookSection.innerHTML = html;
    notebookSection.classList.add('active');

    // Set up save handler
    const saveBtn = document.getElementById('save-notebook-note');
    const editor = document.getElementById('notebook-editor');

    if (saveBtn && editor) {
        saveBtn.addEventListener('click', () => {
            saveCurrentNotebookNote();
        });

        editor.addEventListener('blur', () => {
            saveCurrentNotebookNote();
        });
    }

    // Store current note key
    window.currentNotebookNoteKey = 'general';

    // Update navigation
    updateNavigation('notebook');
}

// Get all articles from contentData
function getAllArticles() {
    const articles = [];
    for (const [sectionName, sectionData] of Object.entries(contentData)) {
        if (sectionData && sectionData.pages) {
            sectionData.pages.forEach(page => {
                articles.push({
                    section: sectionName,
                    slug: page.slug,
                    title: page.title
                });
            });
        }
    }
    return articles;
}

// Load a specific note in the notebook page
function loadNotebookNote(noteKey) {
    window.currentNotebookNoteKey = noteKey;

    const editor = document.getElementById('notebook-editor');
    const titleElement = document.getElementById('notebook-note-title');
    const deleteBtn = document.getElementById('delete-current-note');

    if (!editor || !titleElement) return;

    // Update sidebar active state
    document.querySelectorAll('#toc-sidebar .toc-link').forEach(link => {
        link.classList.remove('active');
        if (link.dataset.noteKey === noteKey) {
            link.classList.add('active');
        }
    });

    if (noteKey === 'general') {
        const generalNotes = localStorage.getItem('generalNotes') || '';
        editor.value = generalNotes;
        titleElement.textContent = '📝 General Notes';
        if (deleteBtn) deleteBtn.style.display = 'none';
    } else {
        const notes = JSON.parse(localStorage.getItem('articleNotes') || '{}');
        const note = notes[noteKey] || '';
        editor.value = note;

        const [section, slug] = noteKey.split('/');
        const allArticles = getAllArticles();
        const article = allArticles.find(a => a.section === section && a.slug === slug);
        const title = article ? article.title : noteKey;

        titleElement.innerHTML = `${title} <a href="#${section}/${slug}" class="view-article-link" onclick="showPage('${section}', '${slug}')">View Article →</a>`;
        if (deleteBtn) deleteBtn.style.display = 'inline-block';
    }

    editor.focus();
}

// Save current notebook note
function saveCurrentNotebookNote() {
    const editor = document.getElementById('notebook-editor');
    if (!editor || !window.currentNotebookNoteKey) return;

    const noteKey = window.currentNotebookNoteKey;

    if (noteKey === 'general') {
        localStorage.setItem('generalNotes', editor.value);
    } else {
        const notes = JSON.parse(localStorage.getItem('articleNotes') || '{}');
        if (editor.value.trim()) {
            notes[noteKey] = editor.value;
        } else {
            delete notes[noteKey];
        }
        localStorage.setItem('articleNotes', JSON.stringify(notes));
    }

    showNoteStatus('notebook-status', 'Saved!');
}

// Delete current notebook note
function deleteCurrentNotebookNote() {
    if (!window.currentNotebookNoteKey || window.currentNotebookNoteKey === 'general') return;

    if (!confirm('Delete this note?')) return;

    const noteKey = window.currentNotebookNoteKey;
    const notes = JSON.parse(localStorage.getItem('articleNotes') || '{}');
    delete notes[noteKey];
    localStorage.setItem('articleNotes', JSON.stringify(notes));

    showNotification('Note deleted');

    // Reload notebook page
    showNotebook();
}

// Load note for current article
function loadNoteForArticle(sectionName, slug) {
    const noteKey = `${sectionName}/${slug}`;
    currentNoteKey = noteKey;

    const notes = JSON.parse(localStorage.getItem('articleNotes') || '{}');
    const history = JSON.parse(localStorage.getItem('articleNotesHistory') || '{}');
    const editor = document.getElementById('article-notes-editor');

    if (editor) {
        editor.value = notes[noteKey] || '';
    }

    // Display edit history
    const historyContainer = document.getElementById('article-notes-history');
    if (historyContainer && history[noteKey] && history[noteKey].length > 0) {
        const historyItems = history[noteKey]
            .slice(-5) // Show last 5 edits
            .reverse()
            .map(item => {
                const date = new Date(item.timestamp);
                const timeStr = date.toLocaleString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                });
                return `<div class="history-item">
                    <span class="history-time">${timeStr}</span>
                    <button class="history-restore-btn" onclick="restoreNoteFromHistory('${noteKey}', ${item.timestamp})">Restore</button>
                </div>`;
            })
            .join('');

        historyContainer.innerHTML = `
            <div class="history-header">Edit History (last 5)</div>
            ${historyItems}
        `;
    } else if (historyContainer) {
        historyContainer.innerHTML = '';
    }

    // Show article notes section
    const articleNotes = document.getElementById('article-notes');
    if (articleNotes) {
        articleNotes.style.display = 'block';
    }
}

// Save note for current article with history tracking
function saveNoteForCurrentArticleWithHistory() {
    const editor = document.getElementById('article-notes-editor');
    if (!editor || !currentNoteKey) return;

    const notes = JSON.parse(localStorage.getItem('articleNotes') || '{}');
    const history = JSON.parse(localStorage.getItem('articleNotesHistory') || '{}');

    const newContent = editor.value;
    const oldContent = notes[currentNoteKey] || '';

    // Only save if content has changed
    if (newContent === oldContent) return;

    // Add to history before updating (keep old version)
    if (oldContent.trim()) {
        if (!history[currentNoteKey]) {
            history[currentNoteKey] = [];
        }
        history[currentNoteKey].push({
            content: oldContent,
            timestamp: Date.now()
        });

        // Keep only last 20 history items per note
        if (history[currentNoteKey].length > 20) {
            history[currentNoteKey] = history[currentNoteKey].slice(-20);
        }

        localStorage.setItem('articleNotesHistory', JSON.stringify(history));
    }

    // Save current note
    if (newContent.trim()) {
        notes[currentNoteKey] = newContent;
    } else {
        delete notes[currentNoteKey];
    }

    localStorage.setItem('articleNotes', JSON.stringify(notes));
    showNoteStatus('article-note-status', 'Saved');

    // Refresh history display
    if (currentPage) {
        const [section, slug] = currentNoteKey.split('/');
        loadNoteForArticle(section, slug);
    }
}

// Restore note from history
function restoreNoteFromHistory(noteKey, timestamp) {
    const history = JSON.parse(localStorage.getItem('articleNotesHistory') || '{}');

    if (!history[noteKey]) return;

    const historyItem = history[noteKey].find(item => item.timestamp === timestamp);
    if (!historyItem) return;

    const editor = document.getElementById('article-notes-editor');
    if (editor) {
        editor.value = historyItem.content;
        saveNoteForCurrentArticleWithHistory();
        showNotification('Note restored from history');
    }
}

// Legacy function for backward compatibility
function saveNoteForCurrentArticle() {
    saveNoteForCurrentArticleWithHistory();
}

// Delete article note
function deleteArticleNote(key) {
    const notes = JSON.parse(localStorage.getItem('articleNotes') || '{}');
    delete notes[key];
    localStorage.setItem('articleNotes', JSON.stringify(notes));
    loadAllNotesToNotebook();
    showNotification('Note deleted');
}

// Navigate to article
function navigateToArticle(section, slug) {
    const modal = document.getElementById('notebook-modal');
    if (modal) {
        modal.classList.remove('visible');
    }
    showPage(section, slug);
}

// Show note status message
function showNoteStatus(statusId, message) {
    const status = document.getElementById(statusId);
    if (status) {
        status.textContent = message;
        status.classList.add('visible');
        setTimeout(() => {
            status.classList.remove('visible');
        }, 2000);
    }
}

// Show favorites page
function showFavorites() {
    currentPage = null;
    currentSection = 'favorites';

    history.pushState({}, '', '#favorites');

    // Hide all sections
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });

    // Create favorites section
    const mainContent = document.querySelector('.main-content .content-wrapper');
    const favorites = JSON.parse(localStorage.getItem('favorites') || '[]');

    // Check if there's already a favorites section, reuse it
    let favoritesSection = document.getElementById('favorites-content');
    if (!favoritesSection) {
        favoritesSection = document.createElement('section');
        favoritesSection.id = 'favorites-content';
        favoritesSection.className = 'content-section';
        mainContent.appendChild(favoritesSection);
    }

    let html = `
        <div class="page-content">
            <div class="page-header">
                <h1 class="page-title">⭐ My Favorites</h1>
            </div>
            <div class="page-body">
    `;

    if (favorites.length === 0) {
        html += `
            <div class="empty-state">
                <h3>No favorites yet</h3>
                <p>Click the ⭐ star icon on any article to add it to your favorites.</p>
            </div>
        `;
    } else {
        html += '<div class="pages-grid">';

        favorites.forEach(key => {
            const [section, slug] = key.split('/');
            const sectionData = contentData[section];
            if (sectionData) {
                const page = sectionData.pages.find(p => p.slug === slug);
                if (page) {
                    html += `
                        <div class="page-card" onclick="showPage('${section}', '${slug}')">
                            <h3 class="page-title">${page.title}</h3>
                            <p class="page-excerpt">${page.excerpt}</p>
                            <div class="page-meta">
                                <span class="page-date">${formatDate(page.date)}</span>
                            </div>
                        </div>
                    `;
                }
            }
        });

        html += '</div>';
    }

    html += `
            </div>
        </div>
    `;

    favoritesSection.innerHTML = html;
    favoritesSection.classList.add('active');

    // Hide TOC and reset sidebar
    hideTOC();
    resetTOCSidebar();

    // Update navigation
    updateNavigation('favorites');
}

// Make functions available globally
window.deleteArticleNote = deleteArticleNote;
window.navigateToArticle = navigateToArticle;
window.showFavorites = showFavorites;
window.showNotebook = showNotebook;
window.loadNotebookNote = loadNotebookNote;
window.deleteCurrentNotebookNote = deleteCurrentNotebookNote;
window.restoreNoteFromHistory = restoreNoteFromHistory;
window.performSearch = performSearch;
window.getKnowledgeGraph = getKnowledgeGraph;
window.getBacklinksForPage = getBacklinksForPage;

// ==================== SEARCH SYSTEM ====================

// Perform search across all articles
function performSearch() {
    const searchInput = document.getElementById('search-input');
    const query = searchInput?.value.trim().toLowerCase();

    if (!query) {
        showNotification('Please enter a search term');
        return;
    }

    const results = searchArticles(query);
    showSearchResults(query, results);
}

// Search through all articles
function searchArticles(query) {
    const results = [];
    const queryTerms = query.toLowerCase().split(/\s+/).filter(t => t.length > 0);

    for (const [sectionName, sectionData] of Object.entries(contentData)) {
        if (!sectionData || !sectionData.pages) continue;

        sectionData.pages.forEach(page => {
            const titleLower = page.title.toLowerCase();
            const contentLower = page.content.toLowerCase();
            const excerptLower = page.excerpt.toLowerCase();

            // Calculate relevance score
            let score = 0;
            let titleMatch = false;
            let contentMatches = [];

            queryTerms.forEach(term => {
                // Title matches are worth more
                if (titleLower.includes(term)) {
                    score += 10;
                    titleMatch = true;
                }

                // Find content matches with context
                const regex = new RegExp(`(.{0,50})(${escapeRegex(term)})(.{0,50})`, 'gi');
                let match;
                while ((match = regex.exec(contentLower)) !== null && contentMatches.length < 3) {
                    score += 1;
                    contentMatches.push({
                        before: match[1],
                        match: match[2],
                        after: match[3]
                    });
                }
            });

            if (score > 0) {
                results.push({
                    section: sectionName,
                    slug: page.slug,
                    title: page.title,
                    excerpt: page.excerpt,
                    date: page.date,
                    score: score,
                    titleMatch: titleMatch,
                    contentMatches: contentMatches
                });
            }
        });
    }

    // Sort by relevance score (highest first)
    results.sort((a, b) => b.score - a.score);

    return results;
}

// Escape special regex characters
function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Highlight search terms in text
function highlightSearchTerms(text, query) {
    const queryTerms = query.toLowerCase().split(/\s+/).filter(t => t.length > 0);
    let highlighted = text;

    queryTerms.forEach(term => {
        const regex = new RegExp(`(${escapeRegex(term)})`, 'gi');
        highlighted = highlighted.replace(regex, '<mark class="search-highlight">$1</mark>');
    });

    return highlighted;
}

// Show search results page
function showSearchResults(query, results) {
    currentPage = null;
    currentSection = 'search';

    history.pushState({}, '', `#search?q=${encodeURIComponent(query)}`);

    // Hide all sections
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });

    const mainContent = document.querySelector('.main-content .content-wrapper');

    let html = `
        <section class="page-content">
            <div class="page-header">
                <h1 class="page-title">🔍 Search Results</h1>
                <p class="search-query">Searching for: <strong>"${query}"</strong></p>
                <p class="search-count">${results.length} result${results.length !== 1 ? 's' : ''} found</p>
            </div>
            <div class="page-body">
    `;

    if (results.length === 0) {
        html += `
            <div class="empty-state">
                <h3>No results found</h3>
                <p>Try different search terms or browse sections directly.</p>
            </div>
        `;
    } else {
        html += '<div class="search-results">';

        results.forEach(result => {
            const highlightedTitle = highlightSearchTerms(result.title, query);
            const sectionLabel = result.section.charAt(0).toUpperCase() + result.section.slice(1);

            html += `
                <div class="search-result-card" onclick="showPage('${result.section}', '${result.slug}')">
                    <div class="search-result-header">
                        <h3 class="search-result-title">${highlightedTitle}</h3>
                        <span class="search-result-section">${sectionLabel}</span>
                    </div>
                    <p class="search-result-excerpt">${highlightSearchTerms(result.excerpt, query)}</p>
            `;

            // Show content matches if available
            if (result.contentMatches.length > 0) {
                html += '<div class="search-result-matches">';
                result.contentMatches.slice(0, 2).forEach(match => {
                    const contextText = `...${match.before}${match.match}${match.after}...`;
                    html += `<div class="search-match">${highlightSearchTerms(contextText, query)}</div>`;
                });
                html += '</div>';
            }

            html += `
                    <div class="search-result-meta">
                        <span class="search-result-date">${formatDate(result.date)}</span>
                        <span class="search-result-score">Relevance: ${result.score}</span>
                    </div>
                </div>
            `;
        });

        html += '</div>';
    }

    html += `
            </div>
        </section>
    `;

    mainContent.innerHTML = html;

    // Hide TOC and reset sidebar
    hideTOC();
    resetTOCSidebar();

    // Update navigation
    updateNavigation('search');
}

// Setup search input listeners
document.addEventListener('DOMContentLoaded', function() {
    const searchInput = document.getElementById('search-input');
    if (searchInput) {
        // Search on Enter key
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                performSearch();
            }
        });
    }

    // Load saved theme
    loadTheme();
});

// ==================== THEME SYSTEM ====================

// Theme definitions
const themes = {
    dracula: {
        '--bg-primary': '#282a36',
        '--bg-secondary': '#44475a',
        '--bg-tertiary': '#1e1e1e',
        '--text-primary': '#f8f8f2',
        '--text-secondary': '#6272a4',
        '--accent-primary': '#bd93f9',
        '--accent-secondary': '#ff79c6',
        '--accent-tertiary': '#8be9fd',
        '--accent-success': '#50fa7b',
        '--accent-warning': '#f1fa8c',
        '--accent-error': '#ff5555',
        '--border-color': '#6272a4',
        '--header-gradient-start': '#44475a',
        '--header-gradient-end': '#6272a4'
    },
    light: {
        '--bg-primary': '#ffffff',
        '--bg-secondary': '#f5f5f5',
        '--bg-tertiary': '#e8e8e8',
        '--text-primary': '#2e3440',
        '--text-secondary': '#4c566a',
        '--accent-primary': '#5e81ac',
        '--accent-secondary': '#b48ead',
        '--accent-tertiary': '#88c0d0',
        '--accent-success': '#a3be8c',
        '--accent-warning': '#ebcb8b',
        '--accent-error': '#bf616a',
        '--border-color': '#d8dee9',
        '--header-gradient-start': '#e5e9f0',
        '--header-gradient-end': '#d8dee9'
    },
    nord: {
        '--bg-primary': '#2e3440',
        '--bg-secondary': '#3b4252',
        '--bg-tertiary': '#2e3440',
        '--text-primary': '#eceff4',
        '--text-secondary': '#d8dee9',
        '--accent-primary': '#88c0d0',
        '--accent-secondary': '#b48ead',
        '--accent-tertiary': '#8fbcbb',
        '--accent-success': '#a3be8c',
        '--accent-warning': '#ebcb8b',
        '--accent-error': '#bf616a',
        '--border-color': '#4c566a',
        '--header-gradient-start': '#3b4252',
        '--header-gradient-end': '#4c566a'
    },
    monokai: {
        '--bg-primary': '#272822',
        '--bg-secondary': '#3e3d32',
        '--bg-tertiary': '#1e1e1b',
        '--text-primary': '#f8f8f2',
        '--text-secondary': '#75715e',
        '--accent-primary': '#ae81ff',
        '--accent-secondary': '#f92672',
        '--accent-tertiary': '#66d9ef',
        '--accent-success': '#a6e22e',
        '--accent-warning': '#e6db74',
        '--accent-error': '#f92672',
        '--border-color': '#75715e',
        '--header-gradient-start': '#3e3d32',
        '--header-gradient-end': '#75715e'
    },
    alice: {
        '--bg-primary': '#fff0f9',
        '--bg-secondary': '#ffe8f5',
        '--bg-tertiary': '#ffd4e5',
        '--text-primary': '#5a2342',
        '--text-secondary': '#8b4570',
        '--accent-primary': '#ff79c6',
        '--accent-secondary': '#d946aa',
        '--accent-tertiary': '#ffb3d9',
        '--accent-success': '#ec4899',
        '--accent-warning': '#f472b6',
        '--accent-error': '#be185d',
        '--border-color': '#ffc9e0',
        '--header-gradient-start': '#ffb3d9',
        '--header-gradient-end': '#ffc9e0'
    }
};

// Change theme
function changeTheme(themeName) {
    const theme = themes[themeName];
    if (!theme) return;

    const root = document.documentElement;
    for (const [property, value] of Object.entries(theme)) {
        root.style.setProperty(property, value);
    }

    // Save theme preference
    localStorage.setItem('selectedTheme', themeName);
    showNotification(`Theme changed to ${themeName.charAt(0).toUpperCase() + themeName.slice(1)}`);
}

// Load saved theme on page load
function loadTheme() {
    const savedTheme = localStorage.getItem('selectedTheme') || 'dracula';
    const themeSelect = document.getElementById('theme-select');

    if (themeSelect) {
        themeSelect.value = savedTheme;
    }

    changeTheme(savedTheme);
}

// ==================== KNOWLEDGE GRAPH SYSTEM ====================

// Build knowledge graph from all content
function buildKnowledgeGraph() {
    knowledgeGraph.nodes = [];
    knowledgeGraph.links = [];
    knowledgeGraph.backlinks = {};

    // Create lookup map: title -> {section, slug}
    const titleToPage = {};

    // First pass: Create all nodes
    for (const [sectionName, sectionData] of Object.entries(contentData)) {
        if (!sectionData || !sectionData.pages) continue;

        sectionData.pages.forEach(page => {
            const pageId = `${sectionName}/${page.slug}`;

            // Add node
            knowledgeGraph.nodes.push({
                id: pageId,
                title: page.title,
                section: sectionName,
                slug: page.slug,
                excerpt: page.excerpt,
                wikiLinks: page.wikiLinks || []
            });

            // Map title to page for link resolution
            titleToPage[page.title.toLowerCase()] = {
                section: sectionName,
                slug: page.slug,
                id: pageId
            };

            // Initialize backlinks array
            knowledgeGraph.backlinks[pageId] = [];
        });
    }

    // Second pass: Create links based on wiki-links
    knowledgeGraph.nodes.forEach(node => {
        if (!node.wikiLinks || node.wikiLinks.length === 0) return;

        node.wikiLinks.forEach(link => {
            const targetKey = link.target.toLowerCase();
            const targetPage = titleToPage[targetKey];

            if (targetPage) {
                // Add forward link
                knowledgeGraph.links.push({
                    source: node.id,
                    target: targetPage.id,
                    type: 'wiki-link',
                    linkText: link.target
                });

                // Add backlink
                if (knowledgeGraph.backlinks[targetPage.id]) {
                    knowledgeGraph.backlinks[targetPage.id].push({
                        sourceId: node.id,
                        sourceTitle: node.title,
                        sourceSection: node.section,
                        sourceSlug: node.slug
                    });
                }
            }
        });
    });

    console.log('Knowledge Graph built:', {
        nodes: knowledgeGraph.nodes.length,
        links: knowledgeGraph.links.length,
        backlinksCount: Object.keys(knowledgeGraph.backlinks).length
    });
}

// Convert wiki-style links to clickable HTML links
function renderWikiLinks(content) {
    // Create lookup map
    const titleToPage = {};
    for (const [sectionName, sectionData] of Object.entries(contentData)) {
        if (!sectionData || !sectionData.pages) continue;
        sectionData.pages.forEach(page => {
            titleToPage[page.title.toLowerCase()] = {
                section: sectionName,
                slug: page.slug
            };
        });
    }

    // Handle undefined content
    if (!content) return '';

    // Replace [[Article Name]] with clickable links
    return content.replace(/\[\[([^\]]+)\]\]/g, (match, linkText) => {
        const parts = linkText.split('|');
        const targetTitle = parts[0].trim();
        const displayText = parts[1] ? parts[1].trim() : targetTitle;

        const targetPage = titleToPage[targetTitle.toLowerCase()];

        if (targetPage) {
            return `<a href="#${targetPage.section}/${targetPage.slug}" class="wiki-link" onclick="showPage('${targetPage.section}', '${targetPage.slug}'); return false;">${displayText}</a>`;
        } else {
            // Link doesn't resolve - show as broken link
            return `<span class="wiki-link-broken" title="Page not found">${displayText}</span>`;
        }
    });
}

// Get knowledge graph data (for external consumption)
function getKnowledgeGraph() {
    return {
        nodes: knowledgeGraph.nodes,
        links: knowledgeGraph.links,
        backlinks: knowledgeGraph.backlinks
    };
}

// Get backlinks for a specific page
function getBacklinksForPage(sectionName, slug) {
    const pageId = `${sectionName}/${slug}`;
    return knowledgeGraph.backlinks[pageId] || [];
}

// ==================== CITATION SYSTEM ====================

// Build citation index from all content
function buildCitationIndex() {
    citationIndex.byType = {};
    citationIndex.byPage = {};
    citationIndex.stats = {};

    // Process all pages
    for (const [sectionName, sectionData] of Object.entries(contentData)) {
        if (!sectionData || !sectionData.pages) continue;

        sectionData.pages.forEach(page => {
            const pageId = `${sectionName}/${page.slug}`;

            if (!page.sources || page.sources.length === 0) return;

            // Store citations for this page
            citationIndex.byPage[pageId] = page.sources;

            // Index by type
            page.sources.forEach(source => {
                const type = source.type || 'unknown';

                // Initialize type if needed
                if (!citationIndex.byType[type]) {
                    citationIndex.byType[type] = {};
                }

                // Extract ID from URL
                const sourceId = extractSourceId(source.url, type);

                if (!citationIndex.byType[type][sourceId]) {
                    citationIndex.byType[type][sourceId] = {
                        url: source.url,
                        title: source.title,
                        pages: []
                    };
                }

                // Add this page to the source's page list
                citationIndex.byType[type][sourceId].pages.push({
                    pageId: pageId,
                    section: sectionName,
                    slug: page.slug,
                    title: page.title
                });

                // Update stats
                citationIndex.stats[type] = (citationIndex.stats[type] || 0) + 1;
            });
        });
    }

    console.log('Citation Index built:', {
        types: Object.keys(citationIndex.byType),
        stats: citationIndex.stats,
        totalPages: Object.keys(citationIndex.byPage).length
    });
}

// Extract source ID from URL based on type
function extractSourceId(url, type) {
    try {
        switch (type) {
            case 'arxiv':
                const arxivMatch = url.match(/arxiv\.org\/abs\/(.+)$/);
                return arxivMatch ? arxivMatch[1] : url;

            case 'pubmed':
                const pubmedMatch = url.match(/pubmed\.ncbi\.nlm\.nih\.gov\/(\d+)/);
                return pubmedMatch ? pubmedMatch[1] : url;

            case 'nlab':
                const nlabMatch = url.match(/ncatlab\.org\/nlab\/show\/(.+)$/);
                return nlabMatch ? decodeURIComponent(nlabMatch[1]) : url;

            case 'doi':
                const doiMatch = url.match(/doi\.org\/(.+)$/);
                return doiMatch ? doiMatch[1] : url;

            default:
                return url;
        }
    } catch (e) {
        return url;
    }
}

// Get citations for a specific page
function getCitationsForPage(sectionName, slug) {
    const pageId = `${sectionName}/${slug}`;
    return citationIndex.byPage[pageId] || [];
}

// Get citation statistics
function getCitationStats() {
    return citationIndex.stats;
}

// Get all pages citing a specific source
function getPagesCitingSource(type, sourceId) {
    if (!citationIndex.byType[type] || !citationIndex.byType[type][sourceId]) {
        return [];
    }
    return citationIndex.byType[type][sourceId].pages;
}

// Make citation functions available globally
window.getCitationsForPage = getCitationsForPage;
window.getCitationStats = getCitationStats;
window.getPagesCitingSource = getPagesCitingSource;

// ==================== ART GALLERY SYSTEM ====================

async function initializeArtGallery() {
    console.log('Art gallery init called');
    console.log('Settings:', window.siteSettings);

    // Check if art gallery is enabled
    if (!window.siteSettings || !window.siteSettings.ART_GALLERY_CARD_ENABLED) {
        console.log('Art gallery disabled or settings not loaded');
        return;
    }

    console.log('Art gallery enabled, loading images...');

    try {
        const response = await fetch('gallery/images.json');
        const data = await response.json();
        const images = data.art || [];

        console.log('Art images loaded:', images.length);

        if (images.length > 0) {
            // Show the art gallery card
            const card = document.getElementById('art-gallery-card');
            console.log('Card element:', card);
            if (card) {
                card.style.display = 'block';
                console.log('Card displayed!');

                // Initialize carousel
                renderArtGallery(images);
            }
        } else {
            console.log('No art images found');
        }
    } catch (error) {
        console.error('Error loading art gallery:', error);
    }
}

let currentArtIndex = 0;
let artImages = [];
const IMAGES_PER_VIEW = 3; // Show 3 images at a time (max 5)

function renderArtGallery(images) {
    artImages = images;
    currentArtIndex = 0;
    updateArtCarousel();
}

function updateArtCarousel() {
    const track = document.getElementById('art-carousel');
    const titleEl = document.getElementById('gallery-title');
    const tagsEl = document.getElementById('gallery-tags');

    if (!track || artImages.length === 0) return;

    // Calculate how many images to show (max 5, but show less if we don't have that many)
    const numToShow = Math.min(IMAGES_PER_VIEW, artImages.length);

    // Build HTML for visible images
    let imagesHTML = '';
    for (let i = 0; i < numToShow; i++) {
        const index = (currentArtIndex + i) % artImages.length;
        const image = artImages[index];
        const imageUrl = image.filename.startsWith('http')
            ? image.filename
            : `gallery/art/${image.filename}`;
        imagesHTML += `<img src="${imageUrl}" alt="${image.title || 'Artwork'}" title="${image.title || 'Artwork'}">`;
    }

    track.innerHTML = imagesHTML;

    // Update title with current image
    const currentImage = artImages[currentArtIndex];
    if (titleEl) {
        titleEl.textContent = `${currentArtIndex + 1}/${artImages.length}`;
    }

    // Update tags with current image tags
    if (tagsEl && currentImage.tags) {
        tagsEl.innerHTML = currentImage.tags.map(tag =>
            `<span class="gallery-tag">${tag}</span>`
        ).join('');
    }
}

function nextArtImage() {
    currentArtIndex = (currentArtIndex + 1) % artImages.length;
    updateArtCarousel();
}

function prevArtImage() {
    currentArtIndex = (currentArtIndex - 1 + artImages.length) % artImages.length;
    updateArtCarousel();
}

// Make functions globally accessible
window.artGalleryNext = nextArtImage;
window.artGalleryPrev = prevArtImage;

// ==================== TICKER SYSTEM ====================

async function initializeTicker() {
    const tickerContainer = document.querySelector('.ticker-container');
    const tickerMotd = document.getElementById('ticker-motd');
    const tickerRecent = document.getElementById('ticker-recent');

    if (!tickerMotd || !tickerRecent || !tickerContainer) {
        console.warn('Ticker elements not found in DOM');
        return;
    }

    // Load MOTD from config/settings.txt
    try {
        const response = await fetch('config/settings.txt');
        if (response.ok) {
            const settingsText = await response.text();
            const motdMatch = settingsText.match(/MOTD=(.+)/);
            if (motdMatch) {
                tickerMotd.textContent = motdMatch[1].trim();
            } else {
                tickerMotd.textContent = 'Welcome to my knowledge base!';
            }
        } else {
            tickerMotd.textContent = 'Welcome to my knowledge base!';
        }
    } catch (error) {
        console.warn('Could not load config/settings.txt, using default');
        tickerMotd.textContent = 'Welcome to my knowledge base!';
    }

    // Get most recent article from manifest
    if (manifest && manifest.pages && manifest.pages.length > 0) {
        // Just get the first page (or you can sort by date if available)
        const recentPage = manifest.pages[0];
        const sectionName = recentPage.section.charAt(0).toUpperCase() + recentPage.section.slice(1);
        tickerRecent.textContent = `Most recent: ${recentPage.title} [${sectionName}]`;
    } else {
        tickerRecent.textContent = 'Most recent: No articles yet';
    }

    // Show ticker once content is loaded
    tickerContainer.classList.add('loaded');
    console.log('Ticker initialized and displayed');
}

// Update ticker with Discord presence data
function updateTickerWithDiscord(data) {
    const tickerContent = document.getElementById('ticker-content');
    if (!tickerContent) return;

    const { discord_status, spotify, activities } = data;

    // Build ticker items dynamically
    let items = [];

    // 1. Online status
    items.push(`<span class="ticker-item">ONLINE [${discord_status.toUpperCase()}]</span>`);

    // 2. Spotify if playing
    if (spotify) {
        items.push(`<span class="ticker-item">Now playing: ${spotify.song} by ${spotify.artist}</span>`);
    }

    // 3. Discord activity if present (not Spotify)
    const mainActivity = activities?.find(a => a.name !== 'Spotify');
    if (mainActivity) {
        let activityText = `Activity: ${mainActivity.name}`;
        if (mainActivity.details) activityText += ` - ${mainActivity.details}`;
        items.push(`<span class="ticker-item">${activityText}</span>`);
    }

    // 4. Most recent article
    if (manifest && manifest.pages && manifest.pages.length > 0) {
        const recentPage = manifest.pages[0];
        const sectionName = recentPage.section.charAt(0).toUpperCase() + recentPage.section.slice(1);
        items.push(`<span class="ticker-item">Most recent: ${recentPage.title} [${sectionName}]</span>`);
    }

    // 5. MOTD (keep existing)
    const tickerMotd = document.getElementById('ticker-motd');
    if (tickerMotd && tickerMotd.textContent !== 'Loading...') {
        items.push(`<span class="ticker-item">${tickerMotd.textContent}</span>`);
    }

    // Update ticker content
    tickerContent.innerHTML = items.join('');
}
