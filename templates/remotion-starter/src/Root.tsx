import { Composition } from "remotion";
import { Hello } from "./Hello";

export const Root: React.FC = () => (
	<>
		<Composition id="Hello-16x9" component={Hello} durationInFrames={90} fps={30} width={1920} height={1080} />
		<Composition id="Hello-9x16" component={Hello} durationInFrames={90} fps={30} width={1080} height={1920} />
		<Composition id="Hello-4x5" component={Hello} durationInFrames={90} fps={30} width={1080} height={1350} />
	</>
);
