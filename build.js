const fs = require('fs').promises;
const path = require('path');
const yaml = require('js-yaml');

// Configuration
const CONFIG = {
    contentFolders: [
        { name: 'Projects', path: 'content/projects' },
        { name: 'Thoughts', path: 'content/thoughts' },
        { name: 'Learning', path: 'content/learning' },
        { name: 'Resources', path: 'content/resources' }
    ],
    outputFile: 'manifest.json'
};

// Main build function
async function build() {
    console.log('🔨 Building manifest...');

    const manifest = {
        pages: [],
        citationIndex: {
            byType: {}, // {arxiv: {id: [pageIds]}, pubmed: {id: [pageIds]}}
            byPage: {}, // {pageId: [citations]}
            stats: {}   // {arxiv: count, pubmed: count}
        },
        knowledgeGraph: {
            nodes: [],
            links: [],
            backlinks: {}
        },
        buildTime: new Date().toISOString()
    };

    // Process each content folder
    for (const folder of CONFIG.contentFolders) {
        console.log(`📂 Processing ${folder.name}...`);
        await processFolder(folder, manifest);
    }

    // Build knowledge graph
    buildKnowledgeGraph(manifest);

    // Write manifest
    await fs.writeFile(
        CONFIG.outputFile,
        JSON.stringify(manifest, null, 2),
        'utf-8'
    );

    console.log('✅ Manifest build complete!');
    console.log(`   Pages: ${manifest.pages.length}`);
    console.log(`   Citations: ${Object.values(manifest.citationIndex.stats).reduce((a, b) => a + b, 0)}`);
    console.log(`   Links: ${manifest.knowledgeGraph.links.length}`);

    // Build gallery images.json
    await buildGallery();

    // Build recommended sites
    await buildSites();
}

// Build gallery/images.json from settings.txt
async function buildGallery() {
    console.log('\n🖼️  Building gallery...');

    // Parse config/settings.txt for nature images
    const settingsContent = await fs.readFile('config/settings.txt', 'utf-8');
    const natureImages = [];
    const lines = settingsContent.split('\n');

    lines.forEach(line => {
        line = line.trim();
        if (line.startsWith('NATURE_IMAGE=')) {
            const data = line.substring('NATURE_IMAGE='.length);
            const parts = data.split('|').map(s => s.trim());

            if (parts.length === 6) {
                const [url, group, vibe, weather, time, credit] = parts;
                natureImages.push({
                    filename: url,
                    tags: [group, vibe, weather, time].filter(t => t && t !== 'null'),
                    group: group === 'null' ? null : group,
                    vibe: vibe === 'null' ? null : vibe,
                    weather: weather === 'null' ? null : weather,
                    time: time === 'null' ? null : time,
                    credit: credit === 'null' ? null : credit
                });
            }
        }
    });

    // Scan gallery/art folder for art images
    const artPath = path.join(__dirname, 'gallery', 'art');
    const artImages = [];

    try {
        const files = await fs.readdir(artPath);
        const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];

        for (const file of files) {
            const ext = path.extname(file).toLowerCase();
            if (imageExtensions.includes(ext)) {
                // Generate title from filename
                const title = path.basename(file, ext)
                    .replace(/[-_]/g, ' ')
                    .replace(/\b\w/g, l => l.toUpperCase());

                artImages.push({
                    filename: file,
                    title: title,
                    tags: ['art'],
                    category: 'misc',
                    description: `Artwork: ${title}`
                });
            }
        }
    } catch (error) {
        console.log('   Creating gallery/art/ folder...');
        await fs.mkdir(artPath, { recursive: true });
    }

    // Write images.json
    const imagesData = {
        nature: natureImages,
        art: artImages
    };

    await fs.writeFile(
        path.join('gallery', 'images.json'),
        JSON.stringify(imagesData, null, 2),
        'utf-8'
    );

    console.log('✅ Gallery build complete!');
    console.log(`   Nature images: ${natureImages.length}`);
    console.log(`   Art images: ${artImages.length}`);
}

// Process a folder
async function processFolder(folder, manifest) {
    try {
        const files = await fs.readdir(folder.path);
        const mdFiles = files.filter(f => f.endsWith('.md') || f.endsWith('.markdown'));

        for (const file of mdFiles) {
            await processMarkdownFile(folder, file, manifest);
        }
    } catch (error) {
        console.error(`Error processing folder ${folder.name}:`, error.message);
    }
}

// Process a single markdown file
async function processMarkdownFile(folder, filename, manifest) {
    const filePath = path.join(folder.path, filename);
    const content = await fs.readFile(filePath, 'utf-8');

    // Parse frontmatter and content
    const { frontmatter, bodyContent } = parseFrontmatter(content);

    // Extract metadata
    const slug = filename.replace(/\.(md|markdown)$/, '').toLowerCase();
    const sectionName = folder.name.toLowerCase();
    const pageId = `${sectionName}/${slug}`;

    // Extract title
    const title = frontmatter.title || extractTitle(bodyContent) || filename;

    // Extract excerpt
    const excerpt = frontmatter.excerpt || extractExcerpt(bodyContent);

    // Extract wiki links
    const wikiLinks = extractWikiLinks(bodyContent);

    // Create page object
    const page = {
        id: pageId,
        section: sectionName,
        slug: slug,
        title: title,
        excerpt: excerpt,
        date: frontmatter.date || new Date().toISOString().split('T')[0],
        tags: frontmatter.tags || [],
        sources: frontmatter.sources || [],
        wikiLinks: wikiLinks,
        filename: filename
    };

    manifest.pages.push(page);

    // Process citations
    if (page.sources && page.sources.length > 0) {
        processCitations(page, manifest);
    }
}

// Parse frontmatter from markdown
function parseFrontmatter(content) {
    const frontmatterRegex = /^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/;
    const match = content.match(frontmatterRegex);

    if (!match) {
        return {
            frontmatter: {},
            bodyContent: content
        };
    }

    try {
        const frontmatter = yaml.load(match[1]);
        const bodyContent = match[2];
        return { frontmatter, bodyContent };
    } catch (error) {
        console.error('Error parsing frontmatter:', error.message);
        return {
            frontmatter: {},
            bodyContent: content
        };
    }
}

// Extract title from markdown content
function extractTitle(content) {
    const lines = content.split('\n');
    for (const line of lines) {
        if (line.startsWith('# ')) {
            return line.substring(2).trim();
        }
    }
    return null;
}

// Extract excerpt from markdown content
function extractExcerpt(content) {
    const cleanContent = content
        .replace(/^#+\s*/gm, '')
        .replace(/^\*\*.*?\*\*$/gm, '')
        .replace(/^-\s*/gm, '')
        .replace(/\[\[([^\]]+)\]\]/g, '$1')
        .replace(/\n+/g, ' ')
        .trim();

    return cleanContent.substring(0, 150) +
           (cleanContent.length > 150 ? '...' : '');
}

// Extract wiki-style links [[Article Name]]
function extractWikiLinks(content) {
    const links = [];
    const regex = /\[\[([^\]]+)\]\]/g;
    let match;

    while ((match = regex.exec(content)) !== null) {
        const linkText = match[1].trim();
        const parts = linkText.split('|');
        const target = parts[0].trim();
        const display = parts[1] ? parts[1].trim() : target;

        links.push({ target, display });
    }

    return links;
}

// Process citations and build citation index
function processCitations(page, manifest) {
    const pageId = page.id;

    // Store citations for this page
    manifest.citationIndex.byPage[pageId] = page.sources;

    // Index by type
    page.sources.forEach(source => {
        const type = source.type || 'unknown';

        // Initialize type if needed
        if (!manifest.citationIndex.byType[type]) {
            manifest.citationIndex.byType[type] = {};
        }

        // Extract source ID
        const sourceId = extractSourceId(source.url, type);

        if (!manifest.citationIndex.byType[type][sourceId]) {
            manifest.citationIndex.byType[type][sourceId] = {
                url: source.url,
                title: source.title,
                pages: []
            };
        }

        // Add page to source's page list
        if (!manifest.citationIndex.byType[type][sourceId].pages.includes(pageId)) {
            manifest.citationIndex.byType[type][sourceId].pages.push(pageId);
        }

        // Update stats
        manifest.citationIndex.stats[type] = (manifest.citationIndex.stats[type] || 0) + 1;
    });
}

// Extract source ID from URL
function extractSourceId(url, type) {
    try {
        switch (type) {
            case 'arxiv':
                const arxivMatch = url.match(/arxiv\.org\/abs\/(.+?)(?:[?#]|$)/);
                return arxivMatch ? arxivMatch[1] : url;

            case 'pubmed':
                const pubmedMatch = url.match(/pubmed\.ncbi\.nlm\.nih\.gov\/(\d+)/);
                return pubmedMatch ? pubmedMatch[1] : url;

            case 'nlab':
                const nlabMatch = url.match(/ncatlab\.org\/nlab\/show\/(.+?)(?:[?#]|$)/);
                return nlabMatch ? decodeURIComponent(nlabMatch[1]) : url;

            case 'doi':
                const doiMatch = url.match(/doi\.org\/(.+?)(?:[?#]|$)/);
                return doiMatch ? doiMatch[1] : url;

            default:
                return url;
        }
    } catch (e) {
        return url;
    }
}

// Build knowledge graph from all pages
function buildKnowledgeGraph(manifest) {
    // Create title lookup map
    const titleToPage = {};
    manifest.pages.forEach(page => {
        titleToPage[page.title.toLowerCase()] = page;
    });

    // Build nodes and links
    manifest.pages.forEach(page => {
        // Add node
        manifest.knowledgeGraph.nodes.push({
            id: page.id,
            title: page.title,
            section: page.section,
            slug: page.slug,
            excerpt: page.excerpt
        });

        // Initialize backlinks
        manifest.knowledgeGraph.backlinks[page.id] = [];

        // Process wiki links
        page.wikiLinks.forEach(link => {
            const targetPage = titleToPage[link.target.toLowerCase()];

            if (targetPage) {
                // Add link
                manifest.knowledgeGraph.links.push({
                    source: page.id,
                    target: targetPage.id,
                    type: 'wiki-link'
                });

                // Add backlink
                if (!manifest.knowledgeGraph.backlinks[targetPage.id]) {
                    manifest.knowledgeGraph.backlinks[targetPage.id] = [];
                }

                manifest.knowledgeGraph.backlinks[targetPage.id].push({
                    sourceId: page.id,
                    sourceTitle: page.title,
                    sourceSection: page.section,
                    sourceSlug: page.slug
                });
            }
        });
    });
}

// Build sites.json from config/sites.txt
async function buildSites() {
    console.log('\n🔗 Building recommended sites...');

    try {
        const sitesContent = await fs.readFile('config/sites.txt', 'utf-8');
        const sites = [];
        const lines = sitesContent.split('\n');

        lines.forEach(line => {
            line = line.trim();
            if (line.startsWith('SITE=')) {
                const data = line.substring('SITE='.length);
                const parts = data.split('|').map(s => s.trim());

                if (parts.length >= 4) {
                    const [title, url, description, tagsString] = parts;
                    const tags = tagsString.split(',').map(t => t.trim()).filter(t => t);

                    sites.push({
                        title,
                        url,
                        description,
                        tags
                    });
                }
            }
        });

        // Write sites.json
        const sitesData = {
            version: '1.0',
            lastUpdated: new Date().toISOString().split('T')[0],
            sites: sites
        };

        await fs.writeFile(
            'sites.json',
            JSON.stringify(sitesData, null, 2),
            'utf-8'
        );

        console.log('✅ Sites build complete!');
        console.log(`   Recommended sites: ${sites.length}`);
    } catch (error) {
        console.log('⚠️  No sites.txt found, skipping recommended sites');
    }
}

// Run build
build().catch(error => {
    console.error('❌ Build failed:', error);
    process.exit(1);
});
