/** @param {NS} ns */
export async function main(ns) {
  let faction = ns.args[0] || "Netburners";
  let boardSize = ns.args[1] ||  7;
  while (true) {
    let result;
    ns.go.resetBoardState(faction, boardSize);
    let opponentResponse = { type: null }; //checking it in expansion's code
    let turnN = 0;
    do { //until result of turn is gameOver
      const board = ns.go.getBoardState();
      const validMoves = ns.go.analysis.getValidMoves();

      turnN++;
      if (turnN > 10 && (noNodes(board, 'X') || noNodes(board, 'O'))) {
        result = await ns.go.passTurn(); //there is no point in playing further
      } else {
        //let expSelected = false; //cheat api's turn fired only on expansion case
        //capture have priority
        let [x, y] = getCaptureMove(board, validMoves);
        //no captures? expansion
        if (x == undefined) {
          [x, y] = getExpansionMove(board, validMoves, opponentResponse.type);
          //expSelected = true;
        }
        //no expansions? random
        if (x == undefined) {
          //expSelected = false;
          [x, y] = getRandomMove(board, validMoves, boardSize);
        }
        //can't play? pass
        if (x == undefined) {
          result = await ns.go.passTurn();
        } else {
          //if chance is 100% - cheat api's double turn (two expansion moves at once)
          //if (turnN >= 2 && expSelected && ns.go.cheat.getCheatSuccessChance() >= 1.0) {
          //  let [m1, m2] = getExpansionMoves(board, validMoves, opponentResponse.type);
          //  if (m1[0] == m2[0] && m1[1] == m2[1]) {
          //    //sometimes only one move available, then don't cheat and play normally
          //    result = await ns.go.makeMove(x, y);
          //  } else {
          //    result = await ns.go.cheat.playTwoMoves(m1[0], m1[1], m2[0], m2[1]);
          //  }
          //} else {
            result = await ns.go.makeMove(x, y);
          //}
        }
      }

      await ns.go.opponentNextTurn().then(v => opponentResponse = v);
      //probably don't need this
      await ns.sleep(100);
    } while (result?.type !== "gameOver");
  }
}

function noNodes(board, who) {
  const size = board[0].length;
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      if (board[x][y] == who) {
        return false;
      }
    }
  }
  return true;
}

//liberties required by capture move
let liberties = 0; //will be set by getL method, so should be set to 0 before it called

/**
 * @param {Array<String>} board
 */
//ns.go.analysis.getLiberties() cost 16GB RAM
//todo: very ineffective. Better to calculate liberties for whole board once like in go.analyzis
function getL(board, x, y) {
  const size = board[0].length;
  if (x < 0 || y < 0 || x > size || y > size) {
    return;
  }
  let nextB = board.slice();
  if (board[x - 1]?.[y] == '.') {
    liberties++;
    nextB[x - 1] = nextB[x - 1].substring(0, y) + '#' + nextB[x - 1].substring(y + 1);
  }
  if (board[x + 1]?.[y] == '.') {
    liberties++;
    nextB[x + 1] = nextB[x + 1].substring(0, y) + '#' + nextB[x + 1].substring(y + 1);
  }
  if (board[x][y - 1] == '.') {
    liberties++;
    nextB[x] = nextB[x].substring(0, y - 1) + '#' + nextB[x].substring(y);
  }
  if (board[x][y + 1] == '.') {
    liberties++;
    nextB[x] = nextB[x].substring(0, y + 1) + '#' + nextB[x].substring(y + 2);
  }

  nextB[x] = nextB[x].substring(0, y) + '#' + nextB[x].substring(y + 1);
  if (liberties <= 1) {
    if (nextB[x - 1]?.[y] == 'O') {
      getL(nextB, x - 1, y);
    }
  }
  if (liberties <= 1) {
    if (nextB[x + 1]?.[y] == 'O') {
      getL(nextB, x + 1, y);
    }
  }
  if (liberties <= 1) {
    if (nextB[x][y - 1] == 'O') {
      getL(nextB, x, y - 1);
    }
  }
  if (liberties <= 1) {
    if (nextB[x][y + 1] == 'O') {
      getL(nextB, x, y + 1);
    }
  }
}

const getCaptureMove = (board, validMoves) => {
  const moveOptions = [];
  const size = board[0].length;

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const isValidMove = validMoves[x][y] === true;
      let isCapture = false;
      if (isValidMove) {
        if (board[x - 1]?.[y] == 'O') {
          liberties = 0;
          getL(board, x - 1, y);
          isCapture = liberties == 1;
        }
        if (!isCapture && board[x + 1]?.[y] == 'O') {
          liberties = 0;
          getL(board, x + 1, y);
          isCapture = liberties == 1;
        }
        if (!isCapture && board[x][y - 1] == 'O') {
          liberties = 0;
          getL(board, x, y - 1);
          isCapture = liberties == 1;
        }
        if (!isCapture && board[x][y + 1] == 'O') {
          liberties = 0;
          getL(board, x, y + 1);
          isCapture = liberties == 1;
        }
      }

      if (isValidMove && isCapture) {
        moveOptions.push([x, y]);
      }
    }
  }

  const randomIndex = Math.floor(Math.random() * moveOptions.length);
  return moveOptions[randomIndex] ?? [];
};

//for double turn
const getExpansionMoves = (board, validMoves, opRT) => {
  let move1 = getExpansionMove(board, validMoves, opRT);
  let move2 = [move1[0], move1[1]];
  let i = 0;
  while (move1[0] == move2[0] && move1[1] == move2[1] && i++ < 10) {
    move2 = getExpansionMove(board, validMoves, opRT);
  }
  return [move1, move2];
}

const getExpansionMove = (board, validMoves, opRT) => {
  const moveOptions = [];
  const size = board[0].length;

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const isValidMove = validMoves[x][y] === true;
      const isNotReservedSpace = x % 2 === 1 || y % 2 === 1;
      const isExpansion = board[x - 1]?.[y] == 'X' || board[x + 1]?.[y] == 'X' ||
        board[x][y - 1] == 'X' || board[x][y + 1] == 'X';
      const enemyNodeNearby = board[x - 1]?.[y] == 'O' || board[x + 1]?.[y] == 'O' ||
        board[x][y - 1] == 'O' || board[x][y + 1] == 'O';

      if (isValidMove && isExpansion &&
        (isNotReservedSpace || (opRT == "pass" && enemyNodeNearby))) {
        moveOptions.push([x, y]);
      }
    }
  }

  const randomIndex = Math.floor(Math.random() * moveOptions.length);
  return moveOptions[randomIndex] ?? [];
};

const getRandomMove = (board, validMoves, boardSize) => {
  const moveOptions = [];
  const size = board[0].length;

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const isValidMove = validMoves[x][y] === true;
      const isNotReservedSpace = x % 2 === 1 || y % 2 === 1;

      if (isValidMove && isNotReservedSpace) {
        moveOptions.push([x, y]);
      }
    }
  }

  moveOptions.sort((a, b) => dist(a[0], a[1], boardSize) - dist(b[0], b[1], boardSize));
  return moveOptions[0] ?? [];
};

const dist = (x, y, boardSize) => {
  return Math.sqrt(Math.pow(Math.abs(x - boardSize / 2), 2) + Math.pow(Math.abs(y - boardSize / 2), 2));
}