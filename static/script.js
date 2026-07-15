/**
 * script.js
 * ---------
 * All client-side game logic for the Tic-Tac-Toe UI: board state, turn
 * handling, mode/symbol switching, scoreboard, win/tie detection for
 * rendering (highlighting + animations), and talking to the Flask
 * `/api/ai-move` endpoint whenever it's the computer's turn.
 *
 * The actual "intelligence" (Minimax + Alpha-Beta Pruning, single
 * evaluate() function) lives entirely server-side in ai.py. This file
 * never re-implements that search -- it only renders whatever move the
 * server sends back.
 */

(() => {
  'use strict';

  // ------------------------------------------------------------------ //
  // Constants
  // ------------------------------------------------------------------ //

  const EMPTY = '_';
  const WIN_LINES = [
    [[0, 0], [0, 1], [0, 2]], // rows
    [[1, 0], [1, 1], [1, 2]],
    [[2, 0], [2, 1], [2, 2]],
    [[0, 0], [1, 0], [2, 0]], // columns
    [[0, 1], [1, 1], [2, 1]],
    [[0, 2], [1, 2], [2, 2]],
    [[0, 0], [1, 1], [2, 2]], // diagonals
    [[0, 2], [1, 1], [2, 0]],
  ];

  // ------------------------------------------------------------------ //
  // DOM references
  // ------------------------------------------------------------------ //

  const boardEl = document.getElementById('board');
  const boardStageEl = document.querySelector('.board-stage');
  const winLineOverlay = document.getElementById('winLineOverlay');
  const winLinePath = document.getElementById('winLinePath');

  const turnIndicatorEl = document.getElementById('turnIndicator');
  const turnDotEl = document.getElementById('turnDot');
  const turnTextEl = document.getElementById('turnText');

  const scoreXEl = document.getElementById('scoreX');
  const scoreOEl = document.getElementById('scoreO');
  const scoreTieEl = document.getElementById('scoreTie');

  const resultOverlay = document.getElementById('resultOverlay');
  const resultCard = document.getElementById('resultCard');
  const resultIcon = document.getElementById('resultIcon');
  const resultText = document.getElementById('resultText');

  const modeSegmented = document.getElementById('modeSegmented');
  const symbolSegmented = document.getElementById('symbolSegmented');
  const firstSegmented = document.getElementById('firstSegmented');
  const pvcSymbolRow = document.getElementById('pvcSymbolRow');
  const pvcFirstRow = document.getElementById('pvcFirstRow');

  const resetGameBtn = document.getElementById('resetGameBtn');
  const resetScoreBtn = document.getElementById('resetScoreBtn');

  // ------------------------------------------------------------------ //
  // Game state
  // ------------------------------------------------------------------ //

  const state = {
    board: createEmptyBoard(),
    turn: 'x',
    mode: 'pvp',            // 'pvp' | 'pvc'
    humanSymbol: 'x',        // only relevant in 'pvc'
    aiSymbol: 'o',
    startingSymbol: 'x',
    gameOver: false,
    winner: null,            // 'x' | 'o' | 'tie' | null
    winningLine: null,       // array of [row, col] triples, or null
    aiThinking: false,
    scores: { x: 0, o: 0, tie: 0 },
  };

  function createEmptyBoard() {
    return [
      [EMPTY, EMPTY, EMPTY],
      [EMPTY, EMPTY, EMPTY],
      [EMPTY, EMPTY, EMPTY],
    ];
  }

  // ------------------------------------------------------------------ //
  // Win / tie detection (purely for UI rendering — the authoritative AI
  // decision-making still happens with ai.py's evaluate() on the server)
  // ------------------------------------------------------------------ //

  function findWinningLine(board) {
    for (const line of WIN_LINES) {
      const [[r1, c1], [r2, c2], [r3, c3]] = line;
      const a = board[r1][c1];
      const b = board[r2][c2];
      const c = board[r3][c3];
      if (a !== EMPTY && a === b && b === c) {
        return { symbol: a, line };
      }
    }
    return null;
  }

  function isBoardFull(board) {
    return board.every((row) => row.every((cell) => cell !== EMPTY));
  }

  // ------------------------------------------------------------------ //
  // Rendering
  // ------------------------------------------------------------------ //

  function buildBoardCells() {
    boardEl.innerHTML = '';
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'cell';
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-label', `Row ${r + 1}, Column ${c + 1}`);
        cell.addEventListener('click', onCellClick);
        boardEl.appendChild(cell);
      }
    }
  }

  function renderBoard() {
    const cells = boardEl.querySelectorAll('.cell');
    cells.forEach((cellEl) => {
      const r = Number(cellEl.dataset.row);
      const c = Number(cellEl.dataset.col);
      const value = state.board[r][c];

      cellEl.classList.remove('cell--x', 'cell--o', 'cell--filled', 'cell--win');
      cellEl.textContent = '';

      if (value === 'x') {
        cellEl.textContent = '✕';
        cellEl.classList.add('cell--x', 'cell--filled');
      } else if (value === 'o') {
        cellEl.textContent = '◯';
        cellEl.classList.add('cell--o', 'cell--filled');
      }

      const locked = state.gameOver || state.aiThinking || value !== EMPTY
        || (state.mode === 'pvc' && state.turn === state.aiSymbol);
      cellEl.classList.toggle('is-locked', locked);

      const isWinningCell = state.winningLine
        && state.winningLine.some(([wr, wc]) => wr === r && wc === c);
      if (isWinningCell) {
        cellEl.classList.add('cell--win');
      }
    });

    renderWinLine();
  }

  function renderWinLine() {
    if (!state.winningLine) {
      winLineOverlay.classList.remove('is-visible');
      return;
    }

    // Map the 3 winning cell coordinates to pixel centers on a 0-300 viewBox
    // (the board is a 3x3 grid, so each cell occupies a 100x100 slot).
    const [start, , end] = state.winningLine;
    const cellCenter = (idx) => idx * 100 + 50;

    winLinePath.setAttribute('x1', cellCenter(start[1]));
    winLinePath.setAttribute('y1', cellCenter(start[0]));
    winLinePath.setAttribute('x2', cellCenter(end[1]));
    winLinePath.setAttribute('y2', cellCenter(end[0]));

    winLineOverlay.classList.add('is-visible');
  }

  function renderTurnIndicator() {
    turnDotEl.classList.remove('dot--o', 'dot--thinking');

    if (state.gameOver) {
      turnTextEl.textContent = 'Game Over';
      return;
    }

    if (state.aiThinking) {
      turnDotEl.classList.add('dot--thinking');
      turnTextEl.textContent = 'Computer is thinking…';
      return;
    }

    const symbolLabel = state.turn === 'x' ? 'X' : 'O';
    if (state.turn === 'o') {
      turnDotEl.classList.add('dot--o');
    }

    if (state.mode === 'pvc' && state.turn === state.aiSymbol) {
      turnTextEl.textContent = `Computer's Turn (${symbolLabel})`;
    } else if (state.mode === 'pvc') {
      turnTextEl.textContent = `Your Turn (${symbolLabel})`;
    } else {
      turnTextEl.textContent = `${symbolLabel}'s Turn`;
    }
  }

  function renderScoreboard(bumpKey) {
    scoreXEl.textContent = String(state.scores.x);
    scoreOEl.textContent = String(state.scores.o);
    scoreTieEl.textContent = String(state.scores.tie);

    if (bumpKey) {
      const el = { x: scoreXEl, o: scoreOEl, tie: scoreTieEl }[bumpKey];
      const card = el.closest('.score-card');
      card.classList.remove('bump');
      // Force reflow so the animation can re-trigger on repeated wins.
      void card.offsetWidth;
      card.classList.add('bump');
    }
  }

  function renderResultOverlay() {
    if (!state.gameOver) {
      resultOverlay.classList.remove('is-visible');
      return;
    }

    resultCard.classList.remove('result-card--x', 'result-card--o', 'result-card--tie');

    if (state.winner === 'tie') {
      resultIcon.textContent = '🤝';
      resultText.textContent = "It's a Tie!";
      resultCard.classList.add('result-card--tie');
      boardStageEl.classList.add('is-tie');
      setTimeout(() => boardStageEl.classList.remove('is-tie'), 550);
    } else {
      const winnerLabel = state.winner === 'x' ? 'X' : 'O';
      resultIcon.textContent = '🏆';
      resultText.textContent = `${winnerLabel} Wins!`;
      resultCard.classList.add(state.winner === 'x' ? 'result-card--x' : 'result-card--o');
    }

    resultOverlay.classList.add('is-visible');
  }

  function renderAll(bumpKey) {
    renderBoard();
    renderTurnIndicator();
    renderScoreboard(bumpKey);
    renderResultOverlay();
  }

  // ------------------------------------------------------------------ //
  // Game flow
  // ------------------------------------------------------------------ //

  function evaluateBoardForUI() {
    const result = findWinningLine(state.board);
    if (result) {
      state.gameOver = true;
      state.winner = result.symbol;
      state.winningLine = result.line;
    } else if (isBoardFull(state.board)) {
      state.gameOver = true;
      state.winner = 'tie';
      state.winningLine = null;
    } else {
      state.gameOver = false;
      state.winner = null;
      state.winningLine = null;
    }
  }

  function recordScoreIfNeeded() {
    if (!state.gameOver || !state.winner) return null;
    state.scores[state.winner] += 1;
    return state.winner;
  }

  function switchTurn() {
    state.turn = state.turn === 'x' ? 'o' : 'x';
  }

  async function requestAiMove() {
    state.aiThinking = true;
    renderAll();

    try {
      // Small artificial delay so the "thinking" state is perceptible and
      // feels natural, rather than the AI responding instantaneously.
      const [response] = await Promise.all([
        fetch('/api/ai-move', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ board: state.board, ai_symbol: state.aiSymbol }),
        }),
        new Promise((resolve) => setTimeout(resolve, 380)),
      ]);

      if (!response.ok) {
        throw new Error(`AI move request failed with status ${response.status}`);
      }

      const data = await response.json();
      state.aiThinking = false;

      if (data.row === null || data.col === null) {
        renderAll();
        return;
      }

      state.board[data.row][data.col] = state.aiSymbol;
      evaluateBoardForUI();
      const bumpKey = recordScoreIfNeeded();

      if (!state.gameOver) {
        switchTurn();
      }

      renderAll(bumpKey);
    } catch (err) {
      state.aiThinking = false;
      console.error(err);
      turnTextEl.textContent = 'Connection error — try “New Game”.';
    }
  }

  function onCellClick(event) {
    if (state.gameOver || state.aiThinking) return;

    const r = Number(event.currentTarget.dataset.row);
    const c = Number(event.currentTarget.dataset.col);
    if (state.board[r][c] !== EMPTY) return;

    // In PvC mode, block clicks when it's not the human's turn.
    if (state.mode === 'pvc' && state.turn !== state.humanSymbol) return;

    state.board[r][c] = state.turn;
    evaluateBoardForUI();
    const bumpKey = recordScoreIfNeeded();

    if (!state.gameOver) {
      switchTurn();
    }

    renderAll(bumpKey);

    if (!state.gameOver && state.mode === 'pvc' && state.turn === state.aiSymbol) {
      requestAiMove();
    }
  }

  // ------------------------------------------------------------------ //
  // Game / settings reset
  // ------------------------------------------------------------------ //

  function resetGame() {
    state.board = createEmptyBoard();
    state.turn = state.startingSymbol;
    state.gameOver = false;
    state.winner = null;
    state.winningLine = null;
    state.aiThinking = false;

    renderAll();

    // If the computer is set to move first, kick off its opening move.
    if (state.mode === 'pvc' && state.turn === state.aiSymbol) {
      requestAiMove();
    }
  }

  function resetScoreboard() {
    state.scores = { x: 0, o: 0, tie: 0 };
    resetGame();
  }

  // ------------------------------------------------------------------ //
  // Settings (mode / symbol / first-move) — segmented control handling
  // ------------------------------------------------------------------ //

  function setActiveSegment(container, selector) {
    container.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.matches(selector));
    });
  }

  function updateDerivedSettings() {
    state.aiSymbol = state.humanSymbol === 'x' ? 'o' : 'x';
  }

  function applySettingsChange() {
    updateDerivedSettings();
    resetGame();
  }

  modeSegmented.addEventListener('click', (event) => {
    const btn = event.target.closest('.seg-btn');
    if (!btn) return;

    const mode = btn.dataset.mode;
    if (mode === state.mode) return;

    state.mode = mode;
    setActiveSegment(modeSegmented, `[data-mode="${mode}"]`);

    const showPvcOptions = mode === 'pvc';
    pvcSymbolRow.classList.toggle('is-visible', showPvcOptions);
    pvcFirstRow.classList.toggle('is-visible', showPvcOptions);

    if (mode === 'pvp') {
      state.startingSymbol = 'x';
    } else {
      const firstBtn = firstSegmented.querySelector('.seg-btn.is-active');
      state.startingSymbol = firstBtn && firstBtn.dataset.first === 'ai'
        ? state.aiSymbol
        : state.humanSymbol;
    }

    applySettingsChange();
  });

  symbolSegmented.addEventListener('click', (event) => {
    const btn = event.target.closest('.seg-btn');
    if (!btn) return;

    const symbol = btn.dataset.symbol;
    if (symbol === state.humanSymbol) return;

    state.humanSymbol = symbol;
    setActiveSegment(symbolSegmented, `[data-symbol="${symbol}"]`);
    updateDerivedSettings();

    const firstBtn = firstSegmented.querySelector('.seg-btn.is-active');
    state.startingSymbol = firstBtn && firstBtn.dataset.first === 'ai'
      ? state.aiSymbol
      : state.humanSymbol;

    applySettingsChange();
  });

  firstSegmented.addEventListener('click', (event) => {
    const btn = event.target.closest('.seg-btn');
    if (!btn) return;

    const first = btn.dataset.first;
    setActiveSegment(firstSegmented, `[data-first="${first}"]`);
    state.startingSymbol = first === 'ai' ? state.aiSymbol : state.humanSymbol;

    applySettingsChange();
  });

  resetGameBtn.addEventListener('click', resetGame);
  resetScoreBtn.addEventListener('click', resetScoreboard);

  // ------------------------------------------------------------------ //
  // Boot
  // ------------------------------------------------------------------ //

  buildBoardCells();
  resetGame();
})();
