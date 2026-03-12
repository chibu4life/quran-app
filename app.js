/* ============================================
   AL-QUR'AN APP — Main Application Logic
   ============================================ */

const API_BASE = 'https://api.alquran.cloud/v1';

// State
const state = {
    surahs: [],
    currentSurah: null,
    currentArabicVerses: [],
    currentTranslationVerses: [],
    audioVerses: [],
    currentAudioIndex: -1,
    isPlaying: false,
    bookmarks: JSON.parse(localStorage.getItem('quran-bookmarks') || '[]'),
    lastRead: JSON.parse(localStorage.getItem('quran-lastread') || 'null'),
    arabicFontSize: parseInt(localStorage.getItem('quran-arabic-size') || '28'),
    translationFontSize: parseInt(localStorage.getItem('quran-translation-size') || '16'),
    theme: localStorage.getItem('quran-theme') || 'dark',
};

// DOM Elements
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const els = {
    sidebar: $('#sidebar'),
    sidebarOverlay: $('#sidebarOverlay'),
    surahList: $('#surahList'),
    searchInput: $('#searchInput'),
    hamburgerBtn: $('#hamburgerBtn'),
    mainContent: $('#mainContent'),
    welcomeScreen: $('#welcomeScreen'),
    versesContainer: $('#versesContainer'),
    loadingScreen: $('#loadingScreen'),
    versesList: $('#versesList'),
    surahHeaderCard: $('#surahHeaderCard'),
    surahArabicTitle: $('#surahArabicTitle'),
    surahEnglishTitle: $('#surahEnglishTitle'),
    revelationBadge: $('#revelationBadge'),
    ayahCountBadge: $('#ayahCountBadge'),
    bismillah: $('#bismillah'),
    currentSurahName: $('#currentSurahName'),
    currentSurahMeta: $('#currentSurahMeta'),
    themeToggle: $('#themeToggle'),
    // Audio
    audioElement: $('#audioElement'),
    audioPlayer: $('#audioPlayer'),
    audioSurahName: $('#audioSurahName'),
    audioAyahNum: $('#audioAyahNum'),
    playPauseBtn: $('#playPauseBtn'),
    prevAyahBtn: $('#prevAyahBtn'),
    nextAyahBtn: $('#nextAyahBtn'),
    audioProgress: $('#audioProgress'),
    currentTime: $('#currentTime'),
    totalTime: $('#totalTime'),
    // Panels
    bookmarksBtn: $('#bookmarksBtn'),
    settingsBtn: $('#settingsBtn'),
    bookmarksPanel: $('#bookmarksPanel'),
    settingsPanel: $('#settingsPanel'),
    panelOverlay: $('#panelOverlay'),
    closeBmPanel: $('#closeBmPanel'),
    closeSettingsPanel: $('#closeSettingsPanel'),
    bookmarksList: $('#bookmarksList'),
    // Settings
    fontDecrease: $('#fontDecrease'),
    fontIncrease: $('#fontIncrease'),
    fontSizeDisplay: $('#fontSizeDisplay'),
    transFontDecrease: $('#transFontDecrease'),
    transFontIncrease: $('#transFontIncrease'),
    transFontSizeDisplay: $('#transFontSizeDisplay'),
    darkThemeBtn: $('#darkThemeBtn'),
    lightThemeBtn: $('#lightThemeBtn'),
};

/* ---------- Initialization ---------- */
async function init() {
    applyTheme(state.theme);
    applyFontSizes();
    await loadSurahs();
    setupEventListeners();

    // Restore last read
    if (state.lastRead) {
        loadSurah(state.lastRead.surahNumber);
    }
}

/* ---------- API ---------- */
async function fetchJSON(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json.data;
}

async function loadSurahs() {
    try {
        state.surahs = await fetchJSON(`${API_BASE}/surah`);
        renderSurahList(state.surahs);
    } catch (err) {
        console.error('Failed to load surahs:', err);
        els.surahList.innerHTML = `<p style="padding:20px;color:var(--text-muted);text-align:center;">Failed to load surahs. Please check your internet connection and refresh.</p>`;
    }
}

async function loadSurah(number) {
    // Stop any currently playing audio and reset audio state
    els.audioElement.pause();
    els.audioElement.removeAttribute('src');
    state.isPlaying = false;
    state.currentAudioIndex = -1;
    state.audioVerses = [];
    updatePlayPauseUI();

    showLoading();

    // Scroll the main content area to the top immediately
    els.mainContent.scrollTo({ top: 0, behavior: 'instant' });
    window.scrollTo({ top: 0, behavior: 'instant' });

    try {
        const data = await fetchJSON(
            `${API_BASE}/surah/${number}/editions/quran-uthmani,en.asad`
        );

        const arabicEdition = data[0];
        const englishEdition = data[1];

        // Fix double Bismillah by stripping it from the first ayah's text
        if (number !== 1 && number !== 9) {
            const bismillahUthmani = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ";
            if (arabicEdition.ayahs[0].text.startsWith(bismillahUthmani)) {
                arabicEdition.ayahs[0].text = arabicEdition.ayahs[0].text.replace(bismillahUthmani, '');
            }
        }

        state.currentSurah = arabicEdition;
        state.currentArabicVerses = arabicEdition.ayahs;
        state.currentTranslationVerses = englishEdition.ayahs;

        // Update top bar
        els.currentSurahName.textContent = `${arabicEdition.englishName} — ${arabicEdition.name}`;
        els.currentSurahMeta.textContent = `${arabicEdition.englishNameTranslation} · ${arabicEdition.numberOfAyahs} Ayahs · ${arabicEdition.revelationType}`;

        // Update surah header
        els.surahArabicTitle.textContent = arabicEdition.name;
        els.surahEnglishTitle.textContent = `${arabicEdition.englishName} — ${arabicEdition.englishNameTranslation}`;
        els.revelationBadge.textContent = arabicEdition.revelationType;
        els.ayahCountBadge.textContent = `${arabicEdition.numberOfAyahs} Ayahs`;

        // Hide bismillah for Surah At-Tawba (9)
        els.bismillah.style.display = number === 9 ? 'none' : 'block';

        renderVerses();

        // Load audio data
        loadAudioData(number);

        // Mark active in sidebar
        $$('.surah-item').forEach(el => el.classList.remove('active'));
        const activeItem = $(`.surah-item[data-surah="${number}"]`);
        if (activeItem) {
            activeItem.classList.add('active');
            activeItem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }

        // Save last read
        state.lastRead = { surahNumber: number };
        localStorage.setItem('quran-lastread', JSON.stringify(state.lastRead));

        showVerses();

        // Scroll to top again after verses are rendered
        els.mainContent.scrollTo({ top: 0, behavior: 'instant' });
        window.scrollTo({ top: 0, behavior: 'instant' });

        // Close sidebar on mobile
        closeSidebar();

    } catch (err) {
        console.error('Failed to load surah:', err);
        els.versesList.innerHTML = `<p style="padding:40px;text-align:center;color:var(--text-muted);">Failed to load surah. Please try again.</p>`;
        showVerses();
    }
}

async function loadAudioData(surahNumber) {
    try {
        const data = await fetchJSON(`${API_BASE}/surah/${surahNumber}/ar.alafasy`);
        state.audioVerses = data.ayahs;
        els.audioSurahName.textContent = state.currentSurah.englishName;
        els.audioAyahNum.textContent = '';
    } catch (err) {
        console.error('Failed to load audio:', err);
        state.audioVerses = [];
    }
}

/* ---------- Rendering ---------- */
function renderSurahList(surahs) {
    els.surahList.innerHTML = surahs.map(s => `
        <div class="surah-item" data-surah="${s.number}" role="button" tabindex="0">
            <div class="surah-num">${s.number}</div>
            <div class="surah-details">
                <div class="surah-name-en">${s.englishName}</div>
                <div class="surah-meta-line">${s.englishNameTranslation} · ${s.numberOfAyahs} ayahs</div>
            </div>
            <div class="surah-name-ar">${s.name}</div>
        </div>
    `).join('');
}

function renderVerses() {
    const arabic = state.currentArabicVerses;
    const translation = state.currentTranslationVerses;

    els.versesList.innerHTML = arabic.map((ayah, i) => {
        const isBookmarked = state.bookmarks.some(
            b => b.surahNumber === state.currentSurah.number && b.ayahNumber === ayah.numberInSurah
        );
        const delay = Math.min(i * 50, 500);

        return `
            <div class="verse-card" style="animation-delay:${delay}ms" data-ayah="${ayah.numberInSurah}">
                <div class="verse-top-row">
                    <div class="verse-number">${ayah.numberInSurah}</div>
                    <div class="verse-actions">
                        <button class="verse-action-btn ${isBookmarked ? 'bookmarked' : ''}" 
                                data-action="bookmark" data-ayah="${ayah.numberInSurah}" 
                                title="${isBookmarked ? 'Remove bookmark' : 'Bookmark this verse'}">
                            <svg viewBox="0 0 24 24" fill="${isBookmarked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2">
                                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
                            </svg>
                        </button>
                        <button class="verse-action-btn" data-action="play" data-ayah-index="${i}" title="Play this verse">
                            <svg viewBox="0 0 24 24" fill="currentColor">
                                <path d="M8 5v14l11-7z"/>
                            </svg>
                        </button>
                    </div>
                </div>
                <div class="verse-arabic">${ayah.text}</div>
                <div class="verse-translation">${translation[i] ? translation[i].text : ''}</div>
            </div>
        `;
    }).join('');
}

function renderBookmarksPanel() {
    if (state.bookmarks.length === 0) {
        els.bookmarksList.innerHTML = '<p class="empty-state">No bookmarks yet. Tap the bookmark icon on any verse to save it.</p>';
        return;
    }

    els.bookmarksList.innerHTML = state.bookmarks.map((bm, i) => `
        <div class="bookmark-item" data-bm-index="${i}" data-surah="${bm.surahNumber}" data-ayah="${bm.ayahNumber}">
            <div class="bookmark-item-header">
                <span class="bookmark-item-surah">${bm.surahName} — Ayah ${bm.ayahNumber}</span>
                <button class="bookmark-item-remove" data-remove-bm="${i}" title="Remove bookmark">&times;</button>
            </div>
            <div class="bookmark-item-arabic">${bm.arabicText}</div>
            <div class="bookmark-item-translation">${bm.translationText}</div>
        </div>
    `).join('');
}

/* ---------- View States ---------- */
function showLoading() {
    els.welcomeScreen.style.display = 'none';
    els.versesContainer.style.display = 'none';
    els.loadingScreen.style.display = 'flex';
}

function showVerses() {
    els.welcomeScreen.style.display = 'none';
    els.loadingScreen.style.display = 'none';
    els.versesContainer.style.display = 'block';
}

function showWelcome() {
    els.versesContainer.style.display = 'none';
    els.loadingScreen.style.display = 'none';
    els.welcomeScreen.style.display = 'flex';
}

/* ---------- Sidebar ---------- */
function openSidebar() {
    els.sidebar.classList.add('open');
    els.sidebarOverlay.classList.add('active');
}

function closeSidebar() {
    els.sidebar.classList.remove('open');
    els.sidebarOverlay.classList.remove('active');
}

/* ---------- Panels ---------- */
function openPanel(panel) {
    closeAllPanels();
    panel.classList.add('active');
    els.panelOverlay.classList.add('active');
}

function closeAllPanels() {
    $$('.side-panel').forEach(p => p.classList.remove('active'));
    els.panelOverlay.classList.remove('active');
}

/* ---------- Audio ---------- */
function playAyah(index) {
    if (!state.audioVerses.length || index < 0 || index >= state.audioVerses.length) return;

    state.currentAudioIndex = index;
    const ayah = state.audioVerses[index];

    els.audioElement.src = ayah.audio;
    els.audioElement.play();
    state.isPlaying = true;
    updatePlayPauseUI();

    els.audioSurahName.textContent = state.currentSurah.englishName;
    els.audioAyahNum.textContent = `Ayah ${ayah.numberInSurah}`;

    // Highlight playing verse
    $$('.verse-action-btn[data-action="play"]').forEach(btn => btn.classList.remove('playing'));
    const playBtn = $(`.verse-action-btn[data-action="play"][data-ayah-index="${index}"]`);
    if (playBtn) playBtn.classList.add('playing');

    // Scroll to playing verse
    const verseCard = $(`.verse-card[data-ayah="${ayah.numberInSurah}"]`);
    if (verseCard) {
        verseCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

function togglePlayPause() {
    if (!state.audioVerses.length) return;

    if (state.currentAudioIndex === -1) {
        playAyah(0);
        return;
    }

    if (state.isPlaying) {
        els.audioElement.pause();
        state.isPlaying = false;
    } else {
        els.audioElement.play();
        state.isPlaying = true;
    }
    updatePlayPauseUI();
}

function updatePlayPauseUI() {
    const playIcon = els.playPauseBtn.querySelector('.play-icon');
    const pauseIcon = els.playPauseBtn.querySelector('.pause-icon');

    if (state.isPlaying) {
        playIcon.style.display = 'none';
        pauseIcon.style.display = 'block';
    } else {
        playIcon.style.display = 'block';
        pauseIcon.style.display = 'none';
    }
}

function nextAyah() {
    if (state.currentAudioIndex < state.audioVerses.length - 1) {
        playAyah(state.currentAudioIndex + 1);
    }
}

function prevAyah() {
    if (state.currentAudioIndex > 0) {
        playAyah(state.currentAudioIndex - 1);
    }
}

function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
}

/* ---------- Bookmarks ---------- */
function toggleBookmark(ayahNumber) {
    const existingIndex = state.bookmarks.findIndex(
        b => b.surahNumber === state.currentSurah.number && b.ayahNumber === ayahNumber
    );

    if (existingIndex >= 0) {
        state.bookmarks.splice(existingIndex, 1);
    } else {
        const arabic = state.currentArabicVerses.find(a => a.numberInSurah === ayahNumber);
        const translation = state.currentTranslationVerses.find(a => a.numberInSurah === ayahNumber);

        state.bookmarks.push({
            surahNumber: state.currentSurah.number,
            surahName: state.currentSurah.englishName,
            ayahNumber,
            arabicText: arabic ? arabic.text : '',
            translationText: translation ? translation.text : '',
        });
    }

    localStorage.setItem('quran-bookmarks', JSON.stringify(state.bookmarks));
    renderVerses(); // Re-render to update bookmark icons
}

function removeBookmark(index) {
    state.bookmarks.splice(index, 1);
    localStorage.setItem('quran-bookmarks', JSON.stringify(state.bookmarks));
    renderBookmarksPanel();

    // If we're viewing the surah that had the bookmark, re-render
    if (state.currentSurah) {
        renderVerses();
    }
}

/* ---------- Theme ---------- */
function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('quran-theme', theme);

    if (theme === 'dark') {
        els.darkThemeBtn.classList.add('active');
        els.lightThemeBtn.classList.remove('active');
    } else {
        els.lightThemeBtn.classList.add('active');
        els.darkThemeBtn.classList.remove('active');
    }
}

/* ---------- Font Size ---------- */
function applyFontSizes() {
    document.documentElement.style.setProperty('--arabic-size', state.arabicFontSize + 'px');
    document.documentElement.style.setProperty('--translation-size', state.translationFontSize + 'px');
    els.fontSizeDisplay.textContent = state.arabicFontSize + 'px';
    els.transFontSizeDisplay.textContent = state.translationFontSize + 'px';
}

function changeArabicFontSize(delta) {
    state.arabicFontSize = Math.max(18, Math.min(48, state.arabicFontSize + delta));
    localStorage.setItem('quran-arabic-size', state.arabicFontSize);
    applyFontSizes();
}

function changeTranslationFontSize(delta) {
    state.translationFontSize = Math.max(12, Math.min(28, state.translationFontSize + delta));
    localStorage.setItem('quran-translation-size', state.translationFontSize);
    applyFontSizes();
}

/* ---------- Search ---------- */
function filterSurahs(query) {
    const q = query.toLowerCase().trim();
    if (!q) {
        renderSurahList(state.surahs);
        return;
    }

    const filtered = state.surahs.filter(s =>
        s.englishName.toLowerCase().includes(q) ||
        s.englishNameTranslation.toLowerCase().includes(q) ||
        s.number.toString() === q ||
        s.name.includes(q)
    );

    renderSurahList(filtered);
}

/* ---------- Event Listeners ---------- */
function setupEventListeners() {
    // Surah list click (delegation)
    els.surahList.addEventListener('click', (e) => {
        const item = e.target.closest('.surah-item');
        if (item) {
            const num = parseInt(item.dataset.surah);
            loadSurah(num);
        }
    });

    // Search
    els.searchInput.addEventListener('input', (e) => {
        filterSurahs(e.target.value);
    });

    // Hamburger
    els.hamburgerBtn.addEventListener('click', () => {
        if (els.sidebar.classList.contains('open')) {
            closeSidebar();
        } else {
            openSidebar();
        }
    });

    // Sidebar overlay
    els.sidebarOverlay.addEventListener('click', closeSidebar);

    // Theme toggle (top bar)
    els.themeToggle.addEventListener('click', () => {
        applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    // Quick links
    $$('.quick-link').forEach(btn => {
        btn.addEventListener('click', () => {
            const num = parseInt(btn.dataset.surah);
            loadSurah(num);
        });
    });

    // Verse actions (delegation)
    els.versesList.addEventListener('click', (e) => {
        const btn = e.target.closest('.verse-action-btn');
        if (!btn) return;

        const action = btn.dataset.action;
        if (action === 'bookmark') {
            const ayahNum = parseInt(btn.dataset.ayah);
            toggleBookmark(ayahNum);
        } else if (action === 'play') {
            const index = parseInt(btn.dataset.ayahIndex);
            playAyah(index);
        }
    });

    // Audio controls
    els.playPauseBtn.addEventListener('click', togglePlayPause);
    els.nextAyahBtn.addEventListener('click', nextAyah);
    els.prevAyahBtn.addEventListener('click', prevAyah);

    // Audio element events
    els.audioElement.addEventListener('timeupdate', () => {
        if (els.audioElement.duration) {
            const pct = (els.audioElement.currentTime / els.audioElement.duration) * 100;
            els.audioProgress.value = pct;
            els.currentTime.textContent = formatTime(els.audioElement.currentTime);
            els.totalTime.textContent = formatTime(els.audioElement.duration);
        }
    });

    els.audioElement.addEventListener('ended', () => {
        // Auto play next ayah
        if (state.currentAudioIndex < state.audioVerses.length - 1) {
            playAyah(state.currentAudioIndex + 1);
        } else {
            state.isPlaying = false;
            updatePlayPauseUI();
            $$('.verse-action-btn[data-action="play"]').forEach(b => b.classList.remove('playing'));
        }
    });

    els.audioProgress.addEventListener('input', (e) => {
        if (els.audioElement.duration) {
            els.audioElement.currentTime = (e.target.value / 100) * els.audioElement.duration;
        }
    });

    // Panels
    els.bookmarksBtn.addEventListener('click', () => {
        renderBookmarksPanel();
        openPanel(els.bookmarksPanel);
    });

    els.settingsBtn.addEventListener('click', () => {
        openPanel(els.settingsPanel);
    });

    els.closeBmPanel.addEventListener('click', closeAllPanels);
    els.closeSettingsPanel.addEventListener('click', closeAllPanels);
    els.panelOverlay.addEventListener('click', closeAllPanels);

    // Bookmarks panel actions (delegation)
    els.bookmarksList.addEventListener('click', (e) => {
        const removeBtn = e.target.closest('.bookmark-item-remove');
        if (removeBtn) {
            e.stopPropagation();
            const idx = parseInt(removeBtn.dataset.removeBm);
            removeBookmark(idx);
            return;
        }

        const item = e.target.closest('.bookmark-item');
        if (item) {
            const surahNum = parseInt(item.dataset.surah);
            closeAllPanels();
            loadSurah(surahNum);
        }
    });

    // Settings
    els.fontIncrease.addEventListener('click', () => changeArabicFontSize(2));
    els.fontDecrease.addEventListener('click', () => changeArabicFontSize(-2));
    els.transFontIncrease.addEventListener('click', () => changeTranslationFontSize(2));
    els.transFontDecrease.addEventListener('click', () => changeTranslationFontSize(-2));

    els.darkThemeBtn.addEventListener('click', () => applyTheme('dark'));
    els.lightThemeBtn.addEventListener('click', () => applyTheme('light'));

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeAllPanels();
            closeSidebar();
        }
    });
}

/* ---------- Start ---------- */
init();
