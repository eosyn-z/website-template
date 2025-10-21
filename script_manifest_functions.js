// ==================== MANIFEST-BASED FUNCTIONS ====================
// These functions replace client-side parsing/building with manifest lookups

// Get knowledge graph data (from manifest)
function getKnowledgeGraph() {
    if (!manifest) return { nodes: [], links: [], backlinks: {} };
    return manifest.knowledgeGraph;
}

// Get backlinks for a specific page (from manifest)
function getBacklinksForPage(sectionName, slug) {
    if (!manifest) return [];
    const pageId = `${sectionName}/${slug}`;
    return manifest.knowledgeGraph.backlinks[pageId] || [];
}

// Get citations for a specific page (from manifest)
function getCitationsForPage(sectionName, slug) {
    if (!manifest) return [];
    const pageId = `${sectionName}/${slug}`;
    return manifest.citationIndex.byPage[pageId] || [];
}

// Get citation statistics (from manifest)
function getCitationStats() {
    if (!manifest) return {};
    return manifest.citationIndex.stats;
}

// Get all pages citing a specific source (from manifest)
function getPagesCitingSource(type, sourceId) {
    if (!manifest ||!manifest.citationIndex.byType[type] || 
        !manifest.citationIndex.byType[type][sourceId]) {
        return [];
    }
    return manifest.citationIndex.byType[type][sourceId].pages;
}

// Convert wiki-style links to clickable HTML links (uses manifest for lookup)
function renderWikiLinks(content) {
    if (!manifest) return content;

    // Create lookup map from manifest
    const titleToPage = {};
    manifest.pages.forEach(page => {
        titleToPage[page.title.toLowerCase()] = {
            section: page.section,
            slug: page.slug
        };
    });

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
