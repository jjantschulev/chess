import type { ExperienceViewProps } from "@whop/react-native";
import { __internal_execSync } from "@whop/react-native";
import { Game } from "js-chess-engine";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
	ActivityIndicator,
	Pressable,
	StyleSheet,
	Text,
	View,
	useColorScheme,
} from "react-native";
import ReactNativeHapticFeedback from "react-native-haptic-feedback";
import Svg, { Circle } from "react-native-svg";
import {
	BishopIcon,
	KingIcon,
	KnightIcon,
	PawnIcon,
	QueenIcon,
	RookIcon,
} from "../icons";

type Square =
	`${"A" | "B" | "C" | "D" | "E" | "F" | "G" | "H"}${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`;
type MoveMap = Record<string, string[]>;

interface BoardStatus {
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

const FILES: Array<"A" | "B" | "C" | "D" | "E" | "F" | "G" | "H"> = [
	"A",
	"B",
	"C",
	"D",
	"E",
	"F",
	"G",
	"H",
];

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

function toSquare(fileIndex: number, rank: number): Square {
	return `${FILES[fileIndex]}${rank}` as Square;
}

function getSquareColor(
	fileIndex: number,
	rank: number,
	light: string,
	dark: string,
): string {
	const isLight = (fileIndex + rank) % 2 === 0;
	return isLight ? light : dark;
}

function pieceFillColor(piece: string): string {
	return isWhitePiece(piece) ? "#f5f5f5" : "#222";
}

function pieceStrokeColor(piece: string): string {
	return isWhitePiece(piece) ? "#333" : "#ddd";
}

function renderPieceSvg(piece: string) {
	const color: "white" | "black" = isWhitePiece(piece) ? "white" : "black";
	const letter = getPieceLetter(piece);
	// Map columns: 0:Rook, 1:Knight, 2:Bishop, 3:Queen, 4:King, 5:Pawn (based on provided sheet order top row)
	const colByLetter: Record<string, 0 | 1 | 2 | 3 | 4 | 5> = {
		R: 0,
		N: 1,
		B: 2,
		Q: 3,
		K: 4,
		P: 5,
	} as const;
	const col = colByLetter[letter] ?? 5;

	switch (letter) {
		case "R":
			return <RookIcon color={color} />;
		case "N":
			return <KnightIcon color={color} />;
		case "B":
			return <BishopIcon color={color} />;
		case "Q":
			return <QueenIcon color={color} />;
		case "K":
			return <KingIcon color={color} />;
		case "P":
			return <PawnIcon color={color} />;
		default:
			return <PawnIcon color={color} />;
	}
}

export function ExperienceView(props: ExperienceViewProps) {
	const colorScheme = useColorScheme();
	const isDark = colorScheme === "dark";
	const boardLight = isDark ? "#b68855" : "#f0d9b5"; // classic light square
	const boardDark = isDark ? "#7a4f2a" : "#b58863"; // classic dark square
	const highlightFrom = "#f6f669";
	const highlightTo = "#a8e6cf";
	const highlightSelect = "#87cefa";
	const dangerRed = "#ff6b6b";

	const gameRef = useRef<Game | null>(null);
	const [board, setBoard] = useState<BoardStatus>(
		() => new Game().exportJson() as BoardStatus,
	);
	const [selected, setSelected] = useState<string | null>(null);
	const [legalMoves, setLegalMoves] = useState<string[]>([]);
	const [aiLevel, setAiLevel] = useState<number>(2);
	const [isAiThinking, setIsAiThinking] = useState<boolean>(false);
	const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(
		null,
	);

	// Initialize game once (attempt restore from cache)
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

	// Set navigation bar data (Whop internal)
	useEffect(() => {
		try {
			__internal_execSync("setNavigationBarData", {
				title: "Chess",
				description: "Single-player vs AI",
			});
		} catch {}
	}, []);

	const handleSelectSquare = useCallback(
		(square: string) => {
			if (!gameRef.current) return;
			if (isAiThinking) return;

			const piece = board.pieces[square];
			const isUsersTurn = board.turn === "white"; // user is white

			// If tapping a destination from current selection and it's legal → move
			if (selected && legalMoves.includes(square)) {
				handleUserMove(selected, square);
				return;
			}

			// Otherwise, update selection if it's user's piece and user's turn
			if (isUsersTurn && piece && isWhitePiece(piece)) {
				setSelected(square);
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
			if (selected) {
				setSelected(null);
				setLegalMoves([]);
			}
		},
		[board, selected, legalMoves, isAiThinking],
	);

	const handleUserMove = useCallback(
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
				setSelected(null);
				setLegalMoves([]);

				// Persist current game to cache
				try {
					const fen = gameRef.current.exportFEN();
					__internal_execSync("cacheSet", { key: "current_game", data: fen });
				} catch {}

				ReactNativeHapticFeedback.trigger(
					capture ? "impactHeavy" : "impactMedium",
					HAPTIC_OPTIONS,
				);

				// If game finished after player's move
				if (after.isFinished || after.checkMate) {
					ReactNativeHapticFeedback.trigger(
						"notificationSuccess",
						HAPTIC_OPTIONS,
					);
					return;
				}

				// Trigger AI move
				setIsAiThinking(true);
				// Let UI update before compute
				setTimeout(() => {
					const gameInstance = gameRef.current;
					if (!gameInstance) {
						setIsAiThinking(false);
						return;
					}
					try {
						const beforeAi = gameInstance.exportJson() as BoardStatus;
						const aiPlayed = gameInstance.aiMove(aiLevel);
						const [aiFrom, aiTo] = Object.entries(aiPlayed)[0] as [
							string,
							string,
						];
						const afterAi = gameInstance.exportJson() as BoardStatus;
						setBoard(afterAi);
						setLastMove({ from: aiFrom, to: aiTo });
						// Simple capture detection for AI
						const aiCapture = Boolean(beforeAi.pieces[aiTo]);
						ReactNativeHapticFeedback.trigger(
							aiCapture ? "impactHeavy" : "impactMedium",
							HAPTIC_OPTIONS,
						);

						// Persist after AI move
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
			} catch {
				ReactNativeHapticFeedback.trigger(
					"notificationWarning",
					HAPTIC_OPTIONS,
				);
			}
		},
		[aiLevel, isAiThinking],
	);

	const onNewGame = useCallback(() => {
		gameRef.current = new Game();
		const status = gameRef.current.exportJson() as BoardStatus;
		setBoard(status);
		setSelected(null);
		setLegalMoves([]);
		setLastMove(null);
		ReactNativeHapticFeedback.trigger("impactLight", HAPTIC_OPTIONS);
		try {
			const fen = gameRef.current.exportFEN();
			__internal_execSync("cacheSet", { key: "current_game", data: null });
		} catch {}
	}, []);

	const kingInCheckSquare = useMemo(
		() => (board.check ? findKingSquare(board.pieces, board.turn) : undefined),
		[board.check, board.pieces, board.turn],
	);

	const statusText = useMemo(() => {
		if (board.checkMate || board.isFinished) {
			// If it's checkmate and it's white's turn, white is checkmated → user lost.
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

	return (
		<View
			style={[
				styles.container,
				{ backgroundColor: isDark ? "#0b0b0c" : "#fafafa" },
			]}
		>
			{/* Controls */}
			<View style={styles.headerRow}>
				<View style={styles.levelContainer}>
					<Text
						style={[styles.levelLabel, { color: isDark ? "#bbb" : "#555" }]}
					>
						Difficulty
					</Text>
					<View style={styles.levelRow}>
						{[0, 1, 2, 3, 4].map((lvl) => (
							<Pressable
								key={lvl}
								onPress={() => setAiLevel(lvl)}
								style={[
									styles.levelPill,
									aiLevel === lvl && { backgroundColor: "#2e7d32" },
								]}
							>
								<Text
									style={[
										styles.levelText,
										{
											color:
												aiLevel === lvl ? "#fff" : isDark ? "#ddd" : "#333",
										},
									]}
								>
									{lvl}
								</Text>
							</Pressable>
						))}
					</View>
				</View>
				<Pressable onPress={onNewGame} style={styles.resetBtnLarge}>
					<Text style={styles.resetTextLarge}>New Game</Text>
				</Pressable>
			</View>

			{/* Board */}
			<View style={styles.boardWrapper}>
				<View style={styles.aspectBox}>
					{/* Ranks 8 to 1 (top to bottom) */}
					{Array.from({ length: 8 }).map((_, rowIndexFromTop) => {
						const rank = 8 - rowIndexFromTop;
						return (
							<View key={rank} style={styles.row}>
								{FILES.map((file, fileIndex) => {
									const square = `${file}${rank}` as Square;
									const piece = board.pieces[square];
									const isSelected = selected === square;
									const isLegal = legalMoves.includes(square);
									const lastFrom = lastMove?.from === square;
									const lastTo = lastMove?.to === square;
									const isCheckSquare = kingInCheckSquare === square;
									const bg = getSquareColor(
										fileIndex,
										rank,
										boardLight,
										boardDark,
									);
									const showOverlay =
										isSelected ||
										isLegal ||
										lastFrom ||
										lastTo ||
										isCheckSquare;
									const overlayColor = isSelected
										? highlightSelect
										: isLegal
											? highlightTo
											: lastFrom
												? highlightFrom
												: lastTo
													? highlightTo
													: isCheckSquare
														? dangerRed
														: undefined;
									return (
										<Pressable
											key={square}
											onPress={() => handleSelectSquare(square)}
											disabled={isAiThinking}
											style={[styles.cell, { backgroundColor: bg }]}
										>
											{showOverlay && (
												<View
													pointerEvents="none"
													style={[
														styles.overlay,
														{
															backgroundColor: overlayColor,
															opacity: isCheckSquare ? 0.25 : 0.18,
														},
													]}
												/>
											)}
											{piece && (
												<View style={styles.pieceContainer}>
													{renderPieceSvg(piece)}
												</View>
											)}
											{/* Legal move dot when empty */}
											{isLegal && !piece && (
												<Svg
													width="26"
													height="26"
													viewBox="0 0 100 100"
													style={styles.legalDot}
												>
													<Circle
														cx={50}
														cy={50}
														r={14}
														fill="#2e7d32"
														opacity={0.9}
													/>
												</Svg>
											)}
										</Pressable>
									);
								})}
							</View>
						);
					})}
				</View>
			</View>

			{/* Status row */}
			<View style={styles.statusRow}>
				<Text
					style={[styles.statusText, { color: isDark ? "#eaeaea" : "#222" }]}
				>
					{statusText}
				</Text>
				{isAiThinking && (
					<View style={styles.aiRow}>
						<ActivityIndicator size="small" color={isDark ? "#fff" : "#333"} />
						<Text style={[styles.aiText, { color: isDark ? "#ddd" : "#333" }]}>
							AI thinking…
						</Text>
					</View>
				)}
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		paddingHorizontal: 16,
		paddingTop: 12,
	},
	headerRow: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginBottom: 8,
	},
	title: {
		fontSize: 22,
		fontWeight: "700",
	},
	headerRight: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
	},
	levelContainer: {
		flexDirection: "column",
		alignItems: "flex-start",
		justifyContent: "center",
		gap: 6,
	},
	levelLabel: {
		fontSize: 11,
		fontWeight: "600",
		letterSpacing: 0.2,
		opacity: 0.9,
	},
	levelRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		marginRight: 6,
	},
	levelPill: {
		paddingHorizontal: 8,
		paddingVertical: 4,
		borderRadius: 6,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: "#4caf50",
		backgroundColor: "transparent",
	},
	levelText: {
		fontSize: 13,
		fontWeight: "600",
	},
	resetBtn: {
		paddingHorizontal: 10,
		paddingVertical: 6,
		borderRadius: 8,
		backgroundColor: "#1976d2",
	},
	resetBtnLarge: {
		paddingHorizontal: 16,
		paddingVertical: 10,
		borderRadius: 10,
		backgroundColor: "#1976d2",
	},
	resetText: {
		color: "#fff",
		fontWeight: "700",
	},
	resetTextLarge: {
		color: "#fff",
		fontWeight: "800",
		fontSize: 15,
		letterSpacing: 0.3,
	},
	boardWrapper: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
	},
	aspectBox: {
		width: "100%",
		aspectRatio: 1,
		borderRadius: 12,
		overflow: "hidden",
		elevation: 2,
	},
	row: {
		flex: 1,
		flexDirection: "row",
	},
	cell: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
	},
	pieceContainer: {
		width: "100%",
		height: "100%",
		alignItems: "center",
		justifyContent: "center",
	},
	overlay: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
	},
	legalDot: {
		position: "absolute",
	},
	statusRow: {
		height: 44,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginBottom: 48,
	},
	statusText: {
		fontSize: 15,
		fontWeight: "600",
	},
	aiRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
	},
	aiText: {
		fontSize: 13,
		fontWeight: "600",
	},
});
