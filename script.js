
/* ==================== Фоновая музыка ==================== */
const bgMusic = new Audio('music/music.mp3');
bgMusic.loop = true;   // зацикливается бесконечно
bgMusic.volume = 0.3;

// Пробуем включить сразу при загрузке страницы
bgMusic.play().catch(() => {
    // Автоплей заблокирован — включим на первом взаимодействии
    const startMusic = () => {
        bgMusic.play().catch(() => { });
        document.removeEventListener('pointerdown', startMusic);
        document.removeEventListener('keydown', startMusic);
    };
    document.addEventListener('pointerdown', startMusic);
    document.addEventListener('keydown', startMusic);
});

/* ==================== Звуки ==================== */
const flipOpenSound = new Audio('music/card_music_open.mp3');
flipOpenSound.volume = 0.6; // эффект не должен быть громче фона

const flipCloseSound = new Audio('music/card_music_close.mp3');
flipCloseSound.volume = 0.6; // эффект не должен быть громче фона

const flipWinSound = new Audio('music/card_music_win.mp3');
flipWinSound.volume = 0.6;

const winSound = new Audio('music/music_win.mp3');
winSound.volume = 0.6;

const loseSound = new Audio('music/music_lose.mp3');
loseSound.volume = 0.6;

const hoverSound = new Audio('music/music_click.mp3');
hoverSound.volume = 0.25;


/* ==================== Конфиг уровней ==================== */
const LEVELS = {
    easy: { name: 'Лёгкий', cols: 4, pairs: 6, gap: '0.6rem', limit: 12, color: '#73e945' },
    medium: { name: 'Средний', cols: 6, pairs: 12, gap: '0.6rem', limit: 26, color: '#f4d405' },
    hard: { name: 'Сложный', cols: 8, pairs: 16, gap: '0.85rem', limit: 38, color: '#d10713' }
};

const TOTAL_IMAGES = 34;
const allImages = Array.from({ length: TOTAL_IMAGES }, (_, i) => `img/base/${i + 1}.jpg`);

const DEAL_STEP_MS = 50;      // задержка между «раздачей» карточек
const DEAL_DURATION_MS = 500; // длительность анимации dealCard в CSS

/* ==================== DOM ==================== */
const menuEl = document.getElementById('menu');
const gameEl = document.getElementById('game');
const boardEl = document.getElementById('board');
const movesEl = document.getElementById('moves');
const foundEl = document.getElementById('found');
const totalEl = document.getElementById('total');
const levelNameEl = document.getElementById('level-name');
const restartBtn = document.getElementById('restart');
const backBtn = document.getElementById('back');
const resultScreen = document.getElementById('result-screen');
const resultImg = document.getElementById('result-img');

/* ==================== Состояние ==================== */
let currentLevel = null;
let firstCard = null;
let lockBoard = false;
let moves = 0;
let foundPairs = 0;
let totalPairs = 0;
let maxMoves = 0;
let gameOver = false;
let isAnimating = false;

/* Реестр игровых таймеров: чистится при старте/выходе,
   чтобы старые setTimeout не срабатывали после смены экрана */
const pendingTimers = new Set();

function setTimer(fn, delay) {
    const id = setTimeout(() => {
        pendingTimers.delete(id);
        fn();
    }, delay);
    pendingTimers.add(id);
}

function clearPendingTimers() {
    pendingTimers.forEach(clearTimeout);
    pendingTimers.clear();
}

/* ==================== Утилиты ==================== */
function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function pickRandom(arr, n) {
    return shuffle([...arr]).slice(0, n);
}

/* ==================== Создание карточки ==================== */
function createCard(imageSrc) {
    const card = document.createElement('div');
    card.className = 'card';
    card.dataset.image = imageSrc;
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');

    const inner = document.createElement('div');
    inner.className = 'card-inner';

    const back = document.createElement('div');
    back.className = 'card-back';

    const backImg = document.createElement('img');
    backImg.src = 'img/main_menu/question.png';
    backImg.alt = 'Закрытая карточка';
    backImg.draggable = false;
    back.appendChild(backImg);

    const front = document.createElement('div');
    front.className = 'card-front';

    const img = document.createElement('img');
    img.src = imageSrc;
    img.alt = 'Карточка';
    img.draggable = false;

    img.onerror = () => {
        img.style.display = 'none';
        front.style.background = '#6c63ff';
    };

    front.appendChild(img);
    inner.append(back, front);
    card.appendChild(inner);

    card.addEventListener('click', () => flipCard(card));
    card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            flipCard(card);
        }
    });

    return card;
}

/* ==================== Экран результата ==================== */
function showResult(isWin) {
    clearPendingTimers();
    gameOver = true;
    bgMusic.volume = 0.1;

    (isWin ? winSound : loseSound).play().catch(() => { });
    resultImg.src = isWin ? 'img/main_menu/win.png' : 'img/main_menu/lose.png';

    document.body.classList.remove('win', 'lose');
    document.body.classList.add(isWin ? 'win' : 'lose');

    if (!isWin) {
        boardEl.classList.add('hide-cards');
    }

    resultScreen.hidden = false;
    setTimeout(() => resultScreen.classList.add('show'), 50);
}

function hideResult(instant = false) {
    resultScreen.classList.remove('show');
    document.body.classList.remove('win', 'lose');

    if (instant) {
        resultScreen.hidden = true;
        boardEl.classList.remove('hide-cards');
    } else {
        // 400 мс = transition в CSS, иначе экран обрежется на середине фейда
        setTimer(() => { resultScreen.hidden = true; }, 400);
    }
}

/* ==================== Логика хода ==================== */
function flipCard(card) {
    if (lockBoard || gameOver || isAnimating) return;
    if (card === firstCard) return;
    if (card.classList.contains('flipped') || card.classList.contains('matched')) return;

    card.classList.add('flipped');

    flipOpenSound.currentTime = 0; // всегда проигрываем с начала
    flipOpenSound.play().catch(() => { });

    if (!firstCard) {
        firstCard = card;
        return;
    }

    moves++;
    movesEl.textContent = moves;
    lockBoard = true;

    const a = firstCard;
    const b = card;

    if (a.dataset.image === b.dataset.image) {
        a.classList.add('matched');
        b.classList.add('matched');

        foundPairs++;
        foundEl.textContent = foundPairs;

        flipWinSound.currentTime = 0;
        flipWinSound.play().catch(() => { });

        setTimer(() => { a.classList.add('vanish'); b.classList.add('vanish'); }, 250);
        setTimer(() => { a.classList.add('gone'); b.classList.add('gone'); }, 850);

        resetTurn();

        if (foundPairs === totalPairs) {
            setTimer(() => showResult(true), 1000);
        }
    } else {
        setTimer(() => {
            flipCloseSound.currentTime = 0;
            flipCloseSound.play().catch(() => { });
            a.classList.remove('flipped');
            b.classList.remove('flipped');

            if (moves >= maxMoves && foundPairs < totalPairs) {
                gameOver = true;   // блокируем сразу, resetTurn не вызываем
                setTimer(() => showResult(false), 1600);
            } else {
                resetTurn();
            }
        }, 900);
    }
}

function resetTurn() {
    firstCard = null;
    lockBoard = false;
}

/* ==================== Запуск уровня ==================== */
function startGame(levelKey) {
    const level = LEVELS[levelKey];
    if (!level) return;

    currentLevel = levelKey;
    clearPendingTimers();

    firstCard = null;
    lockBoard = true; // блокируем клики на время раздачи
    gameOver = false;
    isAnimating = false;
    moves = 0;
    foundPairs = 0;
    totalPairs = level.pairs;
    maxMoves = level.limit;
    bgMusic.volume = 0.3;
    winSound.pause(); winSound.currentTime = 0;
    loseSound.pause(); loseSound.currentTime = 0;

    boardEl.classList.remove('hide-cards', 'suck-in');
    boardEl.innerHTML = '';

    hideResult(true);

    menuEl.hidden = true;
    menuEl.classList.remove('show');

    gameEl.hidden = false;
    document.body.classList.add('playing');

    document.documentElement.style.setProperty('--theme-glow', level.color);
    levelNameEl.textContent = level.name;

    movesEl.textContent = 0;
    foundEl.textContent = 0;
    totalEl.textContent = totalPairs;

    const rows = Math.ceil((level.pairs * 2) / level.cols);
    boardEl.style.setProperty('--cols', level.cols);
    boardEl.style.setProperty('--rows', rows);
    boardEl.style.setProperty('--gap', level.gap);

    const chosenImages = pickRandom(allImages, level.pairs);
    const deck = shuffle([...chosenImages, ...chosenImages]);

    deck.forEach((src, index) => {
        const card = createCard(src);
        card.style.animationDelay = `${index * DEAL_STEP_MS / 1000}s`;

        // снимаем задержку после раздачи, чтобы она не тормозила анимации pop/vanish
        card.addEventListener('animationend', () => {
            card.style.animationDelay = '';
        }, { once: true });

        boardEl.appendChild(card);
    });

    setTimer(() => { lockBoard = false; }, deck.length * DEAL_STEP_MS + DEAL_DURATION_MS);
}

/* ==================== Переходы между экранами ==================== */
function showMenu() {
    menuEl.hidden = false;
    setTimeout(() => menuEl.classList.add('show'), 50);
}

function goToMenu(instant = false) {
    if (instant) {
        clearPendingTimers();
        gameEl.hidden = true;
        menuEl.hidden = false;
        bgMusic.volume = 0.3;
        winSound.pause(); winSound.currentTime = 0;
        loseSound.pause(); loseSound.currentTime = 0;
        document.body.classList.remove('playing');
        boardEl.innerHTML = '';
        boardEl.classList.remove('hide-cards', 'suck-in');
        currentLevel = null;
        document.documentElement.style.removeProperty('--theme-glow');
        setTimeout(() => menuEl.classList.add('show'), 50);
        return;
    }

    if (!gameEl.hidden && !gameOver && boardEl.hasChildNodes()) {
        if (isAnimating) return;
        isAnimating = true;
        boardEl.classList.add('suck-in');
        setTimer(() => {
            isAnimating = false;
            goToMenu(true);
        }, 650);
    } else {
        hideResult();
        setTimer(() => goToMenu(true), 400);
    }
}

function restartGame() {
    if (!currentLevel) return;

    if (gameEl.hidden || gameOver || !boardEl.hasChildNodes()) {
        startGame(currentLevel);
        return;
    }

    if (isAnimating) return;
    isAnimating = true;
    boardEl.classList.add('suck-in');
    setTimer(() => {
        boardEl.classList.remove('suck-in');
        isAnimating = false;
        startGame(currentLevel);
    }, 650);
}

/* ==================== Обработчики ==================== */
showMenu();

document.querySelectorAll('.btn-level').forEach(btn => {
    btn.addEventListener('click', () => startGame(btn.dataset.level));
});

restartBtn.addEventListener('click', restartGame);
backBtn.addEventListener('click', () => goToMenu());


document.querySelectorAll('.btn-level, .btn').forEach(btn => {
    btn.addEventListener('mouseenter', () => {
        hoverSound.currentTime = 0;
        hoverSound.play().catch(() => {});
    });
});
