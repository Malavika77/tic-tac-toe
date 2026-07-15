"""
ai.py
-----
Tic-Tac-Toe AI engine.

Requirement (per professor's spec): this module must contain EXACTLY ONE
`evaluate(board)` function, used as the scoring/heuristic function inside a
Minimax search with Alpha-Beta Pruning. Everything else in this file is a
supporting helper function (move generation, recursion, pruning, best-move
selection) -- none of them re-implement or duplicate `evaluate`.

Board representation
---------------------
The board is a 3x3 list of lists using:
    'x'  -> cell occupied by X
    'o'  -> cell occupied by O
    '_'  -> empty cell

The AI is guaranteed to never lose: it performs a full-depth Minimax search
(the Tic-Tac-Toe game tree is small enough -- at most 9! states -- that a
complete search with Alpha-Beta pruning is instant) and always plays
optimally. Depth is factored into the score so that among equally "won"
outcomes the AI prefers the fastest win, and among equally "lost or drawn"
outcomes it prefers to delay a loss as long as possible (which, combined
with optimal play, means it will always force at least a draw).
"""

# --------------------------------------------------------------------------- #
# THE ONE AND ONLY evaluate() FUNCTION
# --------------------------------------------------------------------------- #

# Returns a value based on who is winning
# b[3][3] is the Tic-Tac-Toe board
def evaluate(b):

    # Checking for Rows for X or O victory.
    for row in range(0, 3):

        if b[row][0] == b[row][1] and b[row][1] == b[row][2] and b[row][0] != '_':

            if b[row][0] == 'x':
                return 10
            elif b[row][0] == 'o':
                return -10

    # Checking for Columns for X or O victory.
    for col in range(0, 3):

        if b[0][col] == b[1][col] and b[1][col] == b[2][col] and b[0][col] != '_':

            if b[0][col] == 'x':
                return 10
            elif b[0][col] == 'o':
                return -10

    # Checking for Diagonals for X or O victory.
    if b[0][0] == b[1][1] and b[1][1] == b[2][2] and b[0][0] != '_':

        if b[0][0] == 'x':
            return 10
        elif b[0][0] == 'o':
            return -10

    if b[0][2] == b[1][1] and b[1][1] == b[2][0] and b[0][2] != '_':

        if b[0][2] == 'x':
            return 10
        elif b[0][2] == 'o':
            return -10

    # Else if none of them have won then return 0
    return 0


# --------------------------------------------------------------------------- #
# Helper functions (support Minimax / Alpha-Beta -- do NOT duplicate evaluate)
# --------------------------------------------------------------------------- #

def is_moves_left(board):
    """Return True if there is at least one empty cell left on the board."""
    for row in board:
        if '_' in row:
            return True
    return False


def _minimax(board, depth, is_maximizing, alpha, beta):
    """
    Core recursive Minimax routine with Alpha-Beta Pruning.

    'x' is always treated as the maximizing player and 'o' as the minimizing
    player (this matches the sign convention already baked into evaluate()).
    find_best_move() below takes care of flipping the search so that this
    works correctly no matter which symbol the AI itself is playing.
    """
    score = evaluate(board)

    # Terminal states: someone has already won.
    # Subtracting/adding depth rewards quicker wins and slower losses.
    if score == 10:
        return score - depth
    if score == -10:
        return score + depth

    # Terminal state: no more moves left -> it's a draw.
    if not is_moves_left(board):
        return 0

    if is_maximizing:
        best = -1000
        for i in range(3):
            for j in range(3):
                if board[i][j] == '_':
                    board[i][j] = 'x'
                    best = max(best, _minimax(board, depth + 1, False, alpha, beta))
                    board[i][j] = '_'

                    alpha = max(alpha, best)
                    if beta <= alpha:
                        return best  # Beta cut-off: prune remaining branches
        return best
    else:
        best = 1000
        for i in range(3):
            for j in range(3):
                if board[i][j] == '_':
                    board[i][j] = 'o'
                    best = min(best, _minimax(board, depth + 1, True, alpha, beta))
                    board[i][j] = '_'

                    beta = min(beta, best)
                    if beta <= alpha:
                        return best  # Alpha cut-off: prune remaining branches
        return best


def find_best_move(board, ai_symbol):
    """
    Determine the optimal move for `ai_symbol` ('x' or 'o') on the given
    board using Minimax + Alpha-Beta Pruning.

    Returns a (row, col) tuple for the best move, or None if the board is
    already full.
    """
    best_move = None

    if ai_symbol == 'x':
        # AI is the maximizing player.
        best_value = -1000
        for i in range(3):
            for j in range(3):
                if board[i][j] == '_':
                    board[i][j] = 'x'
                    move_value = _minimax(board, 0, False, -1000, 1000)
                    board[i][j] = '_'

                    if move_value > best_value:
                        best_value = move_value
                        best_move = (i, j)
    else:
        # AI is the minimizing player.
        best_value = 1000
        for i in range(3):
            for j in range(3):
                if board[i][j] == '_':
                    board[i][j] = 'o'
                    move_value = _minimax(board, 0, True, -1000, 1000)
                    board[i][j] = '_'

                    if move_value < best_value:
                        best_value = move_value
                        best_move = (i, j)

    return best_move


# --------------------------------------------------------------------------- #
# Manual test / demo (kept from the original professor-supplied snippet)
# --------------------------------------------------------------------------- #
if __name__ == "__main__":

    board = [['x', '_', 'o'],
              ['_', 'x', 'o'],
              ['_', '_', 'x']]

    value = evaluate(board)
    print("The value of this board is", value)

    empty_board = [['_' for _ in range(3)] for _ in range(3)]
    print("Best opening move for 'x':", find_best_move(empty_board, 'x'))
