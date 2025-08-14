import { __internal_execSync } from "@whop/react-native";
import { Game } from "js-chess-engine";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactNativeHapticFeedback from "react-native-haptic-feedback";

export type Square = `${"A" | "B" | "C" | "D" | "E" | "F" | "G" | "H"}${
	| 1
	| 2
	| 3
	| 4
	| 5
	| 6
	| 7
	| 8}`;

type MoveMap = Record<string, string[]>;

export interface BoardStatus {
	turn: "white" | "black";
	isFinished: boolean;
	check: boolean;
	checkMate: boolean;
	pieces: Record<string, string>;
	moves?: MoveMap;
}

const HAPTIC_OPTIONS = {
	enableVibrateFallback: true,
	ignoreAndroidSystemSettings: false,
};

function isUpperCase(letter: string): boolean {
	return letter === letter.toUpperCase();
}

function isWhitePiece(piece: string | undefined): boolean {
	if (!piece) return false;
	return isUpperCase(piece);
}

function getPieceLetter(piece: string): "P" | "R" | "N" | "B" | "Q" | "K" {
	const upper = piece.toUpperCase();
	if (
		upper === "P" ||
		upper === "R" ||
		upper === "N" ||
		upper === "B" ||
		upper === "Q" ||
		upper === "K"
	) {
		return upper;
	}
	return "P";
}

function findKingSquare(
	pieces: Record<string, string>,
	turn: "white" | "black",
): string | undefined {
	const target = turn === "white" ? "K" : "k";
	for (const [sq, p] of Object.entries(pieces)) {
		if (p === target) return sq;
	}
	return undefined;
}

export interface UseChessGameResult {
	board: BoardStatus;
	selectedSquare: string | null;
	legalMoves: string[];
	aiLevel: number;
	isAiThinking: boolean;
	lastMove: { from: string; to: string } | null;
	kingInCheckSquare?: string;
	statusText: string;
	setAiLevel: (lvl: number) => void;
	selectSquare: (square: string) => void;
	userMove: (from: string, to: string) => void;
	newGame: () => void;
}

export function useChessGame(initialAiLevel = 2): UseChessGameResult {
	const gameRef = useRef<Game | null>(null);
	const [board, setBoard] = useState<BoardStatus>(
		() => new Game().exportJson() as BoardStatus,
	);
	const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
	const [legalMoves, setLegalMoves] = useState<string[]>([]);
	const [aiLevel, setAiLevel] = useState<number>(initialAiLevel);
	const [isAiThinking, setIsAiThinking] = useState<boolean>(false);
	const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(
		null,
	);

	useEffect(() => {
		try {
			const res = __internal_execSync("cacheGet", { key: "current_game" });
			const fen = res?.data;
			if (fen && typeof fen === "string" && fen.length > 10) {
				gameRef.current = new Game(fen);
				setBoard(gameRef.current.exportJson() as BoardStatus);
				return;
			}
		} catch {}
		gameRef.current = new Game();
		const status = gameRef.current.exportJson() as BoardStatus;
		setBoard(status);
	}, []);

	const selectSquare = useCallback(
		(square: string) => {
			if (!gameRef.current) return;
			if (isAiThinking) return;

			const piece = board.pieces[square];
			const isUsersTurn = board.turn === "white"; // user plays white

			// If tapping a destination from current selection and it's legal → move
			if (selectedSquare && legalMoves.includes(square)) {
				userMove(selectedSquare, square);
				return;
			}

			// Otherwise, update selection if it's user's piece and user's turn
			if (isUsersTurn && piece && isWhitePiece(piece)) {
				setSelectedSquare(square);
				try {
					const raw = gameRef.current?.moves(square) as unknown;
					const nextMoves = Array.isArray(raw) ? (raw as string[]) : [];
					setLegalMoves(nextMoves);
					ReactNativeHapticFeedback.trigger("selection", HAPTIC_OPTIONS);
				} catch {
					// ignore
				}
				return;
			}

			// Clear selection on invalid tap
			if (selectedSquare) {
				setSelectedSquare(null);
				setLegalMoves([]);
			}
		},
		[board, selectedSquare, legalMoves, isAiThinking],
	);

	const persistCurrentGame = useCallback(() => {
		try {
			const fen = gameRef.current?.exportFEN();
			__internal_execSync("cacheSet", { key: "current_game", data: fen });
		} catch {}
	}, []);

	const triggerAiMove = useCallback((level: number) => {
		setIsAiThinking(true);
		setTimeout(() => {
			const gameInstance = gameRef.current;
			if (!gameInstance) {
				setIsAiThinking(false);
				return;
			}
			try {
				const beforeAi = gameInstance.exportJson() as BoardStatus;
				const aiPlayed = gameInstance.aiMove(level);
				const [aiFrom, aiTo] = Object.entries(aiPlayed)[0] as [string, string];
				const afterAi = gameInstance.exportJson() as BoardStatus;
				setBoard(afterAi);
				setLastMove({ from: aiFrom, to: aiTo });
				const aiCapture = Boolean(beforeAi.pieces[aiTo]);
				ReactNativeHapticFeedback.trigger(
					aiCapture ? "impactHeavy" : "impactMedium",
					HAPTIC_OPTIONS,
				);

				try {
					const fenNow = gameInstance.exportFEN();
					__internal_execSync("cacheSet", {
						key: "current_game",
						data: fenNow,
					});
				} catch {}

				if (afterAi.check) {
					ReactNativeHapticFeedback.trigger(
						"notificationWarning",
						HAPTIC_OPTIONS,
					);
				}

				if (afterAi.isFinished || afterAi.checkMate) {
					ReactNativeHapticFeedback.trigger(
						"notificationError",
						HAPTIC_OPTIONS,
					);
				}
			} catch {
				// ignore
			} finally {
				setIsAiThinking(false);
			}
		}, 50);
	}, []);

	const userMove = useCallback(
		(from: string, to: string) => {
			if (!gameRef.current) return;
			if (isAiThinking) return;

			const before = gameRef.current.exportJson() as BoardStatus;
			const capture = Boolean(before.pieces[to]);
			try {
				const played = gameRef.current.move(from as Square, to as Square);
				const [mFrom, mTo] = Object.entries(played)[0] as [string, string];
				const after = gameRef.current.exportJson() as BoardStatus;
				setBoard(after);
				setLastMove({ from: mFrom, to: mTo });
				setSelectedSquare(null);
				setLegalMoves([]);

				persistCurrentGame();

				ReactNativeHapticFeedback.trigger(
					capture ? "impactHeavy" : "impactMedium",
					HAPTIC_OPTIONS,
				);

				if (after.isFinished || after.checkMate) {
					ReactNativeHapticFeedback.trigger(
						"notificationSuccess",
						HAPTIC_OPTIONS,
					);
					return;
				}

				triggerAiMove(aiLevel);
			} catch {
				ReactNativeHapticFeedback.trigger(
					"notificationWarning",
					HAPTIC_OPTIONS,
				);
			}
		},
		[aiLevel, isAiThinking, triggerAiMove, persistCurrentGame],
	);

	const newGame = useCallback(() => {
		gameRef.current = new Game();
		const status = gameRef.current.exportJson() as BoardStatus;
		setBoard(status);
		setSelectedSquare(null);
		setLegalMoves([]);
		setLastMove(null);
		ReactNativeHapticFeedback.trigger("impactLight", HAPTIC_OPTIONS);
		try {
			__internal_execSync("cacheSet", { key: "current_game", data: null });
		} catch {}
	}, []);

	const kingInCheckSquare = useMemo(
		() => (board.check ? findKingSquare(board.pieces, board.turn) : undefined),
		[board.check, board.pieces, board.turn],
	);

	const statusText = useMemo(() => {
		if (board.checkMate || board.isFinished) {
			const youLost = board.turn === "white";
			return youLost ? "Checkmate — You lost" : "Checkmate — You win!";
		}
		if (board.check) {
			return board.turn === "white"
				? "Check — Your king is threatened"
				: "Check — Opponent is threatened";
		}
		return board.turn === "white" ? "Your move" : "AI is thinking";
	}, [board]);

	return {
		board,
		selectedSquare,
		legalMoves,
		aiLevel,
		isAiThinking,
		lastMove,
		kingInCheckSquare,
		statusText,
		setAiLevel,
		selectSquare,
		userMove,
		newGame,
	};
}
