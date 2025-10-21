// Simple Bookmark Manager using localStorage
class BookmarkManager {
    constructor() {
        this.storageKey = 'userBookmarks';
        this.bookmarks = this.load();
    }

    // Load bookmarks from localStorage
    load() {
        try {
            const stored = localStorage.getItem(this.storageKey);
            return stored ? JSON.parse(stored) : [];
        } catch (error) {
            console.error('Failed to load bookmarks:', error);
            return [];
        }
    }

    // Save bookmarks to localStorage
    save() {
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(this.bookmarks));
            return true;
        } catch (error) {
            console.error('Failed to save bookmarks:', error);
            return false;
        }
    }

    // Add a bookmark
    add(site) {
        // Check if already bookmarked
        if (this.isBookmarked(site.url)) {
            return false;
        }

        this.bookmarks.push({
            title: site.title,
            url: site.url,
            description: site.description || '',
            tags: site.tags || [],
            addedAt: new Date().toISOString()
        });

        return this.save();
    }

    // Remove a bookmark
    remove(url) {
        const index = this.bookmarks.findIndex(b => b.url === url);
        if (index > -1) {
            this.bookmarks.splice(index, 1);
            return this.save();
        }
        return false;
    }

    // Check if URL is bookmarked
    isBookmarked(url) {
        return this.bookmarks.some(b => b.url === url);
    }

    // Get all bookmarks
    getAll() {
        return this.bookmarks;
    }

    // Search bookmarks
    search(query) {
        const lowerQuery = query.toLowerCase();
        return this.bookmarks.filter(b =>
            b.title.toLowerCase().includes(lowerQuery) ||
            b.description.toLowerCase().includes(lowerQuery) ||
            b.tags.some(tag => tag.toLowerCase().includes(lowerQuery))
        );
    }

    // Get count
    count() {
        return this.bookmarks.length;
    }

    // Clear all bookmarks
    clear() {
        this.bookmarks = [];
        return this.save();
    }

    // Export bookmarks as JSON
    export() {
        return JSON.stringify(this.bookmarks, null, 2);
    }

    // Import bookmarks from JSON
    import(jsonString) {
        try {
            const imported = JSON.parse(jsonString);
            if (Array.isArray(imported)) {
                this.bookmarks = imported;
                return this.save();
            }
            return false;
        } catch (error) {
            console.error('Failed to import bookmarks:', error);
            return false;
        }
    }
}

// Create global instance
window.bookmarkManager = new BookmarkManager();
