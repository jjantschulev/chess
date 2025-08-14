import type { ExperienceViewProps } from "@whop/react-native";
import { __internal_execSync } from "@whop/react-native";
import { useEffect } from "react";
import { StyleSheet, View, useColorScheme } from "react-native";
import { ChessBoard } from "../components/ChessBoard";
import { GameControls } from "../components/GameControls";
import { GameStatusBar } from "../components/GameStatusBar";
import { useChessGame } from "../hooks/useChessGame";

export function ExperienceView(props: ExperienceViewProps) {
	const colorScheme = useColorScheme();
	const isDark = colorScheme === "dark";
	const boardLight = isDark ? "#b68855" : "#f0d9b5";
	const boardDark = isDark ? "#7a4f2a" : "#b58863";
	const highlightFrom = "#f6f669";
	const highlightTo = "#a8e6cf";
	const highlightSelect = "#87cefa";
	const dangerRed = "#ff6b6b";

	const {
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
		newGame,
	} = useChessGame(2);

	useEffect(() => {
		try {
			__internal_execSync("setNavigationBarData", {
				title: "Chess",
				description: "Single-player vs AI",
			});
		} catch {}
	}, []);

	return (
		<View
			style={[
				styles.container,
				{ backgroundColor: isDark ? "#0b0b0c" : "#fafafa" },
			]}
		>
			<GameControls
				aiLevel={aiLevel}
				setAiLevel={setAiLevel}
				onNewGame={newGame}
				isDark={isDark}
			/>

			<ChessBoard
				pieces={board.pieces}
				selectedSquare={selectedSquare}
				legalMoves={legalMoves}
				lastMove={lastMove}
				kingInCheckSquare={kingInCheckSquare}
				isAiThinking={isAiThinking}
				selectSquare={selectSquare}
				lightColor={boardLight}
				darkColor={boardDark}
				highlightFrom={highlightFrom}
				highlightTo={highlightTo}
				highlightSelect={highlightSelect}
				dangerRed={dangerRed}
			/>

			<GameStatusBar
				statusText={statusText}
				isAiThinking={isAiThinking}
				isDark={isDark}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		paddingHorizontal: 16,
		paddingTop: 12,
	},
});
