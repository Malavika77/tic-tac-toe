"""
app.py
------
Flask backend for the Tic-Tac-Toe game.

Responsibilities:
  1. Serve the single-page game UI (templates/index.html + static assets).
  2. Expose a small JSON API the front-end JavaScript calls whenever it is
     the computer's turn:

        POST /api/ai-move
        body: { "board": [[...],[...],[...]], "ai_symbol": "x" | "o" }
        ->    { "row": int, "col": int }  or  { "row": null, "col": null }

     The actual "thinking" is 100% delegated to ai.py's Minimax +
     Alpha-Beta Pruning search (find_best_move). This file does no game
     logic of its own beyond basic input validation -- keeping a clean
     separation between "server plumbing" and "game intelligence".

Everything else (board rendering, turn handling, scoreboard, animations,
mode switching) lives client-side in static/script.js so the UI can be
fully custom (no Streamlit) and feel instant/responsive.
"""

from flask import Flask, render_template, request, jsonify

import ai  # our Minimax + Alpha-Beta engine (single evaluate() function lives here)

app = Flask(__name__)


def _validate_board(raw_board):
    """
    Defensive validation: make sure the board coming from the browser is a
    proper 3x3 grid containing only 'x', 'o', or '_'. Returns the cleaned
    board, or raises ValueError with a helpful message if malformed.
    """
    if not isinstance(raw_board, list) or len(raw_board) != 3:
        raise ValueError("Board must be a list of 3 rows.")

    cleaned = []
    for row in raw_board:
        if not isinstance(row, list) or len(row) != 3:
            raise ValueError("Each board row must have exactly 3 cells.")
        cleaned_row = []
        for cell in row:
            if cell not in ('x', 'o', '_'):
                raise ValueError("Board cells must be 'x', 'o', or '_'.")
            cleaned_row.append(cell)
        cleaned.append(cleaned_row)
    return cleaned


@app.route('/')
def index():
    """Serve the game's single page."""
    return render_template('index.html')


@app.route('/api/ai-move', methods=['POST'])
def ai_move():
    """
    Compute the AI's next move for the given board using Minimax with
    Alpha-Beta Pruning (ai.find_best_move -> ai.evaluate under the hood).
    """
    payload = request.get_json(silent=True) or {}

    try:
        board = _validate_board(payload.get('board'))
    except ValueError as exc:
        return jsonify({'error': str(exc)}), 400

    ai_symbol = payload.get('ai_symbol')
    if ai_symbol not in ('x', 'o'):
        return jsonify({'error': "ai_symbol must be 'x' or 'o'."}), 400

    # Guard: don't ask the engine to move on a board that's already decided.
    if ai.evaluate(board) != 0 or not ai.is_moves_left(board):
        return jsonify({'row': None, 'col': None})

    move = ai.find_best_move(board, ai_symbol)

    if move is None:
        return jsonify({'row': None, 'col': None})

    row, col = move
    return jsonify({'row': row, 'col': col})


if __name__ == '__main__':
    # debug=True is convenient for local development; turn off in production.
    app.run(debug=True)
