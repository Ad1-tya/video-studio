import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { C, EASE, SANS, SERIF } from "./brand";

// 3-second smoke test: a statement line and a caption, sized relative to the frame so every ratio works.
export const Hello: React.FC = () => {
	const frame = useCurrentFrame();
	const { fps, width, height } = useVideoConfig();
	const unit = Math.min(width, height); // size type from the short side so 16:9, 4:5 and 9:16 all fit
	const t = (from: number, dur = 0.6) =>
		interpolate(frame, [from * fps, (from + dur) * fps], [0, 1], {
			easing: EASE,
			extrapolateLeft: "clamp",
			extrapolateRight: "clamp",
		});

	return (
		<AbsoluteFill style={{ background: C.page, justifyContent: "center", alignItems: "center", fontFamily: SANS }}>
			<div
				style={{
					fontFamily: SERIF,
					fontSize: unit * 0.08,
					textAlign: "center",
					padding: "0 8%",
					color: C.ink,
					letterSpacing: "-0.02em",
					opacity: t(0.2),
					transform: `translateY(${(1 - t(0.2)) * 30}px)`,
				}}
			>
				Your story starts here
			</div>
			<div
				style={{
					position: "absolute",
					bottom: height * 0.22,
					background: C.ink,
					color: C.page,
					padding: "0.4em 0.8em",
					borderRadius: 10,
					fontSize: unit * 0.032,
					opacity: t(1, 0.4),
				}}
			>
				Made with <span style={{ color: C.accent }}>video-studio</span>
			</div>
		</AbsoluteFill>
	);
};
