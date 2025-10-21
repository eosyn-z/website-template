// Desktop Mode - Window Manager System
// Provides OS-style window management for articles and pages

class WindowManager {
    constructor() {
        this.windows = [];
        this.zIndexCounter = 1000;
        this.activeWindow = null;
    }

    createWindow(options) {
        const windowId = `window-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

        const windowEl = document.createElement('div');
        windowEl.className = 'desktop-window';
        windowEl.id = windowId;
        windowEl.style.zIndex = ++this.zIndexCounter;

        const titleBar = document.createElement('div');
        titleBar.className = 'window-titlebar';
        titleBar.innerHTML = `
            <div class="window-dots">
                <span class="window-dot red"></span>
                <span class="window-dot yellow"></span>
                <span class="window-dot green"></span>
            </div>
            <span class="window-title">${options.title || 'Untitled'}</span>
            <div class="window-controls">
                <button class="window-minimize">−</button>
                <button class="window-maximize">□</button>
                <button class="window-close">×</button>
            </div>
        `;

        const contentArea = document.createElement('div');
        contentArea.className = 'window-content';
        contentArea.innerHTML = options.content || '';

        windowEl.appendChild(titleBar);
        windowEl.appendChild(contentArea);
        document.body.appendChild(windowEl);

        // Center window
        const width = options.width || 800;
        const height = options.height || 600;
        windowEl.style.width = `${width}px`;
        windowEl.style.height = `${height}px`;
        windowEl.style.left = `${(window.innerWidth - width) / 2}px`;
        windowEl.style.top = `${(window.innerHeight - height) / 2}px`;

        // Make draggable
        this.makeDraggable(windowEl, titleBar);

        // Add event listeners
        titleBar.querySelector('.window-close').addEventListener('click', () => {
            this.closeWindow(windowId);
        });

        titleBar.querySelector('.window-minimize').addEventListener('click', () => {
            this.minimizeWindow(windowId);
        });

        titleBar.querySelector('.window-maximize').addEventListener('click', () => {
            this.maximizeWindow(windowId);
        });

        windowEl.addEventListener('mousedown', () => {
            this.focusWindow(windowId);
        });

        this.windows.push({
            id: windowId,
            element: windowEl,
            options: options,
            minimized: false,
            maximized: false,
            originalBounds: null
        });

        this.focusWindow(windowId);

        return windowId;
    }

    makeDraggable(windowEl, handle) {
        let isDragging = false;
        let currentX;
        let currentY;
        let initialX;
        let initialY;

        handle.addEventListener('mousedown', (e) => {
            if (e.target.classList.contains('window-dot') ||
                e.target.classList.contains('window-close') ||
                e.target.classList.contains('window-minimize') ||
                e.target.classList.contains('window-maximize')) {
                return;
            }

            isDragging = true;
            initialX = e.clientX - windowEl.offsetLeft;
            initialY = e.clientY - windowEl.offsetTop;
        });

        document.addEventListener('mousemove', (e) => {
            if (isDragging) {
                e.preventDefault();
                currentX = e.clientX - initialX;
                currentY = e.clientY - initialY;

                windowEl.style.left = `${currentX}px`;
                windowEl.style.top = `${currentY}px`;
            }
        });

        document.addEventListener('mouseup', () => {
            isDragging = false;
        });
    }

    focusWindow(windowId) {
        const window = this.windows.find(w => w.id === windowId);
        if (!window) return;

        // Remove focus from all windows
        this.windows.forEach(w => {
            w.element.classList.remove('focused');
        });

        // Focus this window
        window.element.classList.add('focused');
        window.element.style.zIndex = ++this.zIndexCounter;
        this.activeWindow = windowId;
    }

    closeWindow(windowId) {
        const windowIndex = this.windows.findIndex(w => w.id === windowId);
        if (windowIndex === -1) return;

        const window = this.windows[windowIndex];
        window.element.remove();
        this.windows.splice(windowIndex, 1);

        if (this.activeWindow === windowId) {
            this.activeWindow = this.windows.length > 0 ? this.windows[this.windows.length - 1].id : null;
        }
    }

    minimizeWindow(windowId) {
        const window = this.windows.find(w => w.id === windowId);
        if (!window) return;

        window.minimized = !window.minimized;
        if (window.minimized) {
            window.element.style.display = 'none';
        } else {
            window.element.style.display = 'flex';
            this.focusWindow(windowId);
        }
    }

    maximizeWindow(windowId) {
        const window = this.windows.find(w => w.id === windowId);
        if (!window) return;

        window.maximized = !window.maximized;

        if (window.maximized) {
            // Save original bounds
            window.originalBounds = {
                left: window.element.style.left,
                top: window.element.style.top,
                width: window.element.style.width,
                height: window.element.style.height
            };

            // Maximize
            window.element.style.left = '0';
            window.element.style.top = '0';
            window.element.style.width = '100vw';
            window.element.style.height = '100vh';
        } else {
            // Restore original bounds
            if (window.originalBounds) {
                window.element.style.left = window.originalBounds.left;
                window.element.style.top = window.originalBounds.top;
                window.element.style.width = window.originalBounds.width;
                window.element.style.height = window.originalBounds.height;
            }
        }
    }

    openArticle(sectionName, slug) {
        const sectionData = contentData[sectionName];
        if (!sectionData) return;

        const page = sectionData.pages.find(p => p.slug === slug);
        if (!page) return;

        const content = `
            <div class="window-article">
                <h1>${page.title}</h1>
                <div class="article-meta">${formatDate(page.date)}</div>
                <div class="markdown-content">${marked.parse(page.content)}</div>
            </div>
        `;

        this.createWindow({
            title: page.title,
            content: content,
            width: 900,
            height: 700
        });
    }
}

// Global window manager instance
let windowManager = null;

// Initialize desktop mode
function initializeDesktopMode() {
    if (!siteSettings.DESKTOP_MODE_ENABLED) return;

    windowManager = new WindowManager();

    // Add desktop mode toggle to navigation
    const navActions = document.querySelector('.nav-actions');
    if (navActions) {
        const desktopToggle = document.createElement('button');
        desktopToggle.className = 'nav-action-btn';
        desktopToggle.innerHTML = '<span>⌘</span>';
        desktopToggle.title = 'Desktop Mode';
        desktopToggle.onclick = toggleDesktopMode;
        navActions.insertBefore(desktopToggle, navActions.firstChild);
    }
}

let desktopModeActive = false;

function toggleDesktopMode() {
    desktopModeActive = !desktopModeActive;
    document.body.classList.toggle('desktop-mode', desktopModeActive);

    if (desktopModeActive) {
        // Hide main content, show desktop interface
        document.querySelector('.container').style.display = 'none';
        showDesktopInterface();
    } else {
        // Restore normal mode
        document.querySelector('.container').style.display = 'block';
        hideDesktopInterface();
    }
}

function showDesktopInterface() {
    let desktop = document.getElementById('desktop-interface');
    if (!desktop) {
        desktop = document.createElement('div');
        desktop.id = 'desktop-interface';
        desktop.className = 'desktop-interface';
        desktop.innerHTML = `
            <div class="desktop-grid">
                <div class="desktop-icon" data-action="home">
                    <div class="icon">🏠</div>
                    <div class="icon-label">Home</div>
                </div>
                <div class="desktop-icon" data-action="projects">
                    <div class="icon">📁</div>
                    <div class="icon-label">Projects</div>
                </div>
                <div class="desktop-icon" data-action="thoughts">
                    <div class="icon">💭</div>
                    <div class="icon-label">Thoughts</div>
                </div>
                <div class="desktop-icon" data-action="learning">
                    <div class="icon">📚</div>
                    <div class="icon-label">Learning</div>
                </div>
                <div class="desktop-icon" data-action="resources">
                    <div class="icon">🔗</div>
                    <div class="icon-label">Resources</div>
                </div>
            </div>
            <div class="desktop-taskbar">
                <button class="taskbar-btn exit-desktop" title="Exit Desktop Mode">Exit Desktop</button>
                <div class="taskbar-windows"></div>
            </div>
        `;
        document.body.appendChild(desktop);

        // Add icon click handlers
        desktop.querySelectorAll('.desktop-icon').forEach(icon => {
            icon.addEventListener('click', () => {
                const action = icon.dataset.action;
                handleDesktopIconClick(action);
            });
        });

        desktop.querySelector('.exit-desktop').addEventListener('click', toggleDesktopMode);
    }

    desktop.style.display = 'block';
}

function hideDesktopInterface() {
    const desktop = document.getElementById('desktop-interface');
    if (desktop) {
        desktop.style.display = 'none';
    }

    // Close all windows
    if (windowManager) {
        windowManager.windows.forEach(w => windowManager.closeWindow(w.id));
    }
}

function handleDesktopIconClick(action) {
    if (action === 'home') {
        windowManager.createWindow({
            title: 'Home',
            content: '<div class="window-article"><h1>Welcome</h1><p>Welcome to desktop mode!</p></div>',
            width: 600,
            height: 400
        });
    } else {
        // Open section browser
        const sectionData = contentData[action];
        if (sectionData && sectionData.pages) {
            const content = `
                <div class="window-article">
                    <h1>${sectionData.folder.name}</h1>
                    <p>${sectionData.folder.description}</p>
                    <div class="articles-list">
                        ${sectionData.pages.map(page => `
                            <div class="article-item" onclick="windowManager.openArticle('${action}', '${page.slug}')">
                                <h3>${page.title}</h3>
                                <p>${page.excerpt}</p>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
            windowManager.createWindow({
                title: sectionData.folder.name,
                content: content,
                width: 800,
                height: 600
            });
        }
    }
}

// Export for global access
window.windowManager = windowManager;
window.initializeDesktopMode = initializeDesktopMode;
window.toggleDesktopMode = toggleDesktopMode;
